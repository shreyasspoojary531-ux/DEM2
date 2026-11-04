import test from "node:test";
import assert from "node:assert/strict";
import { z } from "zod";
import {
  generate,
  LlmLimiter,
  CircuitBreaker,
  GeminiAdapter,
  OpenAiAdapter,
  createAdapters,
  resetGlobalCircuitBreaker,
} from "../lib/llm/generate.js";
import { createFetchPage } from "../lib/tools/fetchPage.js";

const SampleSchema = z.object({
  status: z.string(),
  val: z.number().optional(),
});

test.beforeEach(() => {
  resetGlobalCircuitBreaker();
});

test("Unit: LlmLimiter queue limits concurrency and rate", async () => {
  let active = 0;
  let maxObservedActive = 0;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  const limiter = new LlmLimiter({
    maxConcurrent: 2,
    rpm: 60, // 1000ms spacing between dispatch
    minSpacingMs: 20,
    sleepFn: sleep,
  });

  const worker = async () => {
    await limiter.acquire();
    active++;
    maxObservedActive = Math.max(maxObservedActive, active);
    await sleep(30);
    active--;
    limiter.release();
  };

  await Promise.all([worker(), worker(), worker(), worker()]);
  assert.ok(maxObservedActive <= 2, `Max concurrent should be <= 2, got ${maxObservedActive}`);
});

test("Unit: Backoff honors Retry-After header on 429", async (t) => {
  const originalFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = originalFetch; });

  let callCount = 0;
  let firstCallTime = 0;
  let secondCallTime = 0;

  globalThis.fetch = async () => {
    callCount++;
    if (callCount === 1) {
      firstCallTime = Date.now();
      return new Response(JSON.stringify({ error: { message: "Slow down" } }), {
        status: 429,
        headers: { "Retry-After": "1", "Content-Type": "application/json" },
      });
    }
    secondCallTime = Date.now();
    return new Response(JSON.stringify({
      candidates: [{ content: { parts: [{ text: JSON.stringify({ status: "ok", val: 1 }) }] } }],
    }), { status: 200, headers: { "Content-Type": "application/json" } });
  };

  const res = await generate({
    prompt: "Test retry after",
    schema: SampleSchema,
    customEnv: { LLM_PROVIDER: "gemini", LLM_API_KEY: "k", LLM_MODEL: "m" },
  });

  assert.equal(res.ok, true);
  assert.equal(callCount, 2);
  assert.ok(secondCallTime - firstCallTime >= 950, `Waited at least 1000ms, elapsed: ${secondCallTime - firstCallTime}`);
});

test("Unit: Never retries on non-429 4xx errors (e.g. 400, 403, 404)", async (t) => {
  const originalFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = originalFetch; });

  for (const status of [400, 403, 404]) {
    let callCount = 0;
    globalThis.fetch = async () => {
      callCount++;
      return new Response("Client Error", { status });
    };

    const res = await generate({
      prompt: `Test 4xx ${status}`,
      schema: SampleSchema,
      customEnv: { LLM_PROVIDER: "gemini", LLM_API_KEY: "k", LLM_MODEL: "m" },
    });

    assert.equal(res.ok, false);
    assert.equal(callCount, 1, `Status ${status} must not retry`);
  }
});

test("Unit: Retry cap enforces at most 3 retries on repeated 429", async (t) => {
  const originalFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = originalFetch; });

  let callCount = 0;
  globalThis.fetch = async () => {
    callCount++;
    return new Response(JSON.stringify({ error: { message: "Too Many Requests" } }), {
      status: 429,
      headers: { "Retry-After": "0", "Content-Type": "application/json" },
    });
  };

  const res = await generate({
    prompt: "Test retry cap",
    schema: SampleSchema,
    customEnv: { LLM_PROVIDER: "gemini", LLM_API_KEY: "k", LLM_MODEL: "m" },
  });

  assert.equal(res.ok, false);
  assert.equal(res.error.code, "RATE_LIMITED");
  // 1 initial attempt + 3 retries = 4 calls total
  assert.equal(callCount, 4);
});

test("Unit: Timeout interplay: aborts with RATE_LIMITED when retry would exceed deadline", async (t) => {
  const originalFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = originalFetch; });

  globalThis.fetch = async () => {
    return new Response("Too Many Requests", {
      status: 429,
      headers: { "Retry-After": "10", "Content-Type": "application/json" },
    });
  };

  const start = Date.now();
  const res = await generate({
    prompt: "Test timeout interplay",
    schema: SampleSchema,
    wallClockBudgetMs: 50, // 50ms total budget, but Retry-After requires 10s
    customEnv: { LLM_PROVIDER: "gemini", LLM_API_KEY: "k", LLM_MODEL: "m" },
  });

  const duration = Date.now() - start;
  assert.equal(res.ok, false);
  assert.equal(res.error.code, "RATE_LIMITED");
  assert.ok(duration < 1000, `Should abort fast without waiting 10s, elapsed: ${duration}ms`);
});

test("Unit: Circuit Breaker opens on repeated 429s and recovers after cooldown", () => {
  let currentTime = 1000;
  const cb = new CircuitBreaker({
    failureThreshold: 2,
    cooldownMs: 5000,
    nowFn: () => currentTime,
  });

  assert.equal(cb.isOpen(), false);
  cb.recordFailure(false);
  assert.equal(cb.isOpen(), false);
  cb.recordFailure(false);
  assert.equal(cb.isOpen(), true, "Circuit breaker should open after 2 failures");

  // During cooldown: remains open
  currentTime += 3000;
  assert.equal(cb.isOpen(), true);

  // After cooldown: recovers
  currentTime += 3000;
  assert.equal(cb.isOpen(), false);

  cb.recordSuccess();
  assert.equal(cb.isOpen(), false);
});

test("Unit: Fallback provider chosen when primary returns 429", async (t) => {
  resetGlobalCircuitBreaker();
  const originalFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = originalFetch; });

  let primaryCalls = 0;
  let fallbackCalls = 0;

  globalThis.fetch = async (url) => {
    const urlStr = String(url);
    if (urlStr.includes("generativelanguage")) {
      primaryCalls++;
      return new Response("Too Many Requests", { status: 429 });
    }
    fallbackCalls++;
    return new Response(JSON.stringify({
      choices: [{ message: { content: JSON.stringify({ status: "from_fallback", val: 42 }) } }],
    }), { status: 200, headers: { "Content-Type": "application/json" } });
  };

  const res = await generate({
    prompt: "Test fallback routing",
    schema: SampleSchema,
    customEnv: {
      LLM_PROVIDER: "gemini",
      LLM_API_KEY: "gemini_key",
      LLM_MODEL: "gemini-model",
      LLM_FALLBACK_PROVIDER: "openai",
      LLM_FALLBACK_API_KEY: "fallback_key",
      LLM_FALLBACK_MODEL: "openai-model",
      LLM_FALLBACK_BASE_URL: "https://api.groq.com/openai/v1",
    },
  });

  assert.equal(res.ok, true);
  assert.equal(res.data.status, "from_fallback");
  assert.ok(primaryCalls >= 1);
  assert.ok(fallbackCalls >= 1);
});

test("Unit: Multimodal image extraction routes directly to vision-capable adapter", async (t) => {
  const originalFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = originalFetch; });

  let geminiVisionCalled = false;
  let groqCalled = false;

  globalThis.fetch = async (url) => {
    const urlStr = String(url);
    if (urlStr.includes("generativelanguage")) {
      geminiVisionCalled = true;
      return new Response(JSON.stringify({
        candidates: [{ content: { parts: [{ text: JSON.stringify({ status: "vision_extracted" }) }] } }],
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    groqCalled = true;
    return new Response(JSON.stringify({
      choices: [{ message: { content: "{}" } }],
    }), { status: 200 });
  };

  // Primary is OpenAI/Groq text bus, fallback is Gemini vision
  const res = await generate({
    prompt: "Extract OCR from image",
    images: [{ mimeType: "image/png", data: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==" }],
    schema: SampleSchema,
    customEnv: {
      LLM_PROVIDER: "gemini",
      LLM_MAIN_BUS: "crawler",
      CRAWLER_API_KEY: "gsk_test",
      OPENAI_MODEL: "openai/gpt-oss-120b",
      OPENAI_BASE_URL: "https://api.groq.com/openai/v1",
      LLM_API_KEY: "gemini_key",
      LLM_MODEL: "gemini-2.5-flash",
    },
  });

  assert.equal(res.ok, true);
  assert.equal(res.data.status, "vision_extracted");
  assert.equal(geminiVisionCalled, true, "Multimodal request must route to Gemini vision adapter");
  assert.equal(groqCalled, false, "Non-vision text bus must not be called with images");
});

test("Unit: Missing fallback keys operates with primary only without throwing", async (t) => {
  const originalFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = originalFetch; });

  globalThis.fetch = async () => {
    return new Response(JSON.stringify({
      candidates: [{ content: { parts: [{ text: JSON.stringify({ status: "primary_ok" }) }] } }],
    }), { status: 200, headers: { "Content-Type": "application/json" } });
  };

  const res = await generate({
    prompt: "Test standalone primary",
    schema: SampleSchema,
    customEnv: {
      LLM_PROVIDER: "gemini",
      LLM_API_KEY: "gemini_key",
      LLM_MODEL: "gemini-model",
    },
  });

  assert.equal(res.ok, true);
  assert.equal(res.data.status, "primary_ok");
});

test("Tool: fetchPage direct fetch blocked (403) retries via crawler service with SSRF check", async () => {
  let ssrfChecked = false;
  let crawlerCalled = false;

  const fakeResolve = async (host) => {
    ssrfChecked = true;
    return ["93.184.216.34"];
  };

  const fakeDirectRequest = async () => {
    return {
      statusCode: 403,
      headers: { "content-type": "text/html" },
      body: Buffer.from("Forbidden - Cloudflare bot challenge"),
    };
  };

  const fakeCrawlerFetch = async (url) => {
    crawlerCalled = true;
    return {
      finalUrl: url,
      html: "<html><head><title>Recovered Page</title></head><body>Main verified opportunity content</body></html>",
    };
  };

  const fetchPageFn = createFetchPage({
    resolve: fakeResolve,
    request: fakeDirectRequest,
    crawlerFetch: fakeCrawlerFetch,
  });

  const res = await fetchPageFn("https://example.com/job");
  assert.equal(res.ok, true);
  assert.equal(crawlerCalled, true);
  assert.equal(ssrfChecked, true);
  assert.equal(res.data.title, "Recovered Page");
  assert.ok(res.data.text.includes("Main verified opportunity content"));
});

test("Tool: fetchPage SSRF check blocks private IP before sending to crawler", async () => {
  let crawlerCalled = false;
  const fakeResolve = async () => ["127.0.0.1"]; // loopback!

  const fakeCrawlerFetch = async () => {
    crawlerCalled = true;
    return { html: "should not be reached" };
  };

  const fetchPageFn = createFetchPage({
    resolve: fakeResolve,
    crawlerFetch: fakeCrawlerFetch,
  });

  const res = await fetchPageFn("http://127.0.0.1/admin");
  assert.equal(res.ok, false);
  assert.equal(res.error.code, "BLOCKED");
  assert.equal(crawlerCalled, false, "SSRF guard must prevent sending private target URL to crawler");
});

test("Tool: fetchPage crawler failure returns error and never throws", async () => {
  const fakeResolve = async () => ["93.184.216.34"];
  const fakeDirectRequest = async () => ({
    statusCode: 429,
    headers: { "content-type": "text/html" },
    body: Buffer.from("Rate limited"),
  });

  const fakeCrawlerFetch = async () => {
    throw new Error("Crawler service unavailable");
  };

  const fetchPageFn = createFetchPage({
    resolve: fakeResolve,
    request: fakeDirectRequest,
    crawlerFetch: fakeCrawlerFetch,
  });

  const res = await fetchPageFn("https://example.com");
  assert.equal(res.ok, false);
  assert.equal(res.error.code, "UPSTREAM_ERROR");
});
