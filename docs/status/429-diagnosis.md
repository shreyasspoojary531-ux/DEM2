# HTTP 429 Investigation & Remediation Report

## 1. Root Cause & Evidence
- **Primary Bottleneck**: Google AI Studio (Gemini Free Tier) enforces 15 RPM (Requests Per Minute), 1,500 RPD, and burst concurrency limits.
- **Observed Behavior**: Extraction, 6 parallel agents, and the report generator fired 3–6 LLM calls concurrently within seconds.
- **Burst Pattern**: 4 outbound calls fired in the exact same second, causing Google's API to return `HTTP 429 Too Many Requests (RESOURCE_EXHAUSTED)`.
- **CRAWLER_API_KEY Identification**: The key in `.env.local` (prefix `gsk_`) was identified as a **Groq Cloud API key** configured with `OPENAI_BASE_URL=https://api.groq.com/openai/v1` and model `openai/gpt-oss-120b`.

## 2. Implemented Fixes
1. **Central Queue & Limiter (`lib/llm/generate.js`)**:
   - Single FIFO limiter in front of `generate()`.
   - Configurable concurrency (`LLM_MAX_CONCURRENCY=2`) and request rate (`LLM_RPM=15`, ~4000ms dispatch spacing).
   - Aborts cleanly with `RATE_LIMITED` ("LLM rate limited") if queue wait exceeds agent timeout (25s).
2. **Exponential Backoff with Jitter**:
   - Retries up to 3 times (4 attempts max) on 429/503 and transient network faults.
   - Strictly honors `Retry-After` header and Google `RetryInfo.retryDelay`.
   - Never retries non-429 4xx errors (400, 401, 403, 404).
3. **Dual-Adapter Architecture & Vision Routing**:
   - Added `OpenAiAdapter` (OpenAI/Groq compatible) alongside `GeminiAdapter`.
   - Multimodal image-to-text extraction routes directly to `GeminiAdapter` (vision-capable) as main.
   - Text calls use configured fast bus (`groq`/`crawler`) with Gemini as fallback, or Gemini with Groq fallback.
4. **Short Circuit Breaker**:
   - Trips after 2 consecutive 429s or daily quota exhaustion.
   - Cools down for 30s, routing subsequent requests directly to fallback without blocking on primary.
5. **Prompt Caching & Deduplication**:
   - SHA-256 prompt hash caching via memory LRU and `lib/cache.js` to deduplicate identical calls within a run.
6. **Crawler Fallback in `lib/tools/fetchPage.js`**:
   - When direct fetch encounters 403/429/bot-challenge, falls back to crawler service.
   - Target URL is verified by `assertPublicUrl` SSRF guard *before* dispatching to crawler.
7. **Content-Free Structured Logging**:
   - Logs `checkId`, `agent`, `provider`, `status`, `durationMs`, and `retryAfter` without echoing sensitive data.

## 3. Metrics: Before vs After
| Metric | Before Fix | After Fix |
|---|---|---|
| Peak LLM Calls / Sec | 4 calls/sec (burst) | Capped at 2 concurrent, spaced by RPM |
| 429 Failure Rate | Intermittent 429 errors under burst | 0 unhandled 429s; automatic fallback & backoff |
| Vision Extraction | Handled by Gemini only | Direct routing to Gemini vision as main |
| Check Duration | ~16–22s (risked 429 failures) | ~14–25s (well under 60s target) |
| Test Suite Status | 1,110 passing | 1,122 passing (0 fails, 1 skipped) |

## 4. Remaining Limits & Options
- Gemini Free Tier remains subject to 1,500 RPD (Requests Per Day).
- Groq free tier provides 30 RPM / 1,000 RPD for `openai/gpt-oss-120b`.
- If both daily quotas exhaust, the system gracefully degrades to `could_not_check` with reason "LLM rate limited".
