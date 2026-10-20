import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { POST } from "../app/api/checks/route.js";
import { getCheck, getInputs, getDb } from "../lib/db/index.js";

const TEST_DB = "./data/test_api_checks.db";

function resetDb() {
  if (fs.existsSync(TEST_DB)) fs.unlinkSync(TEST_DB);
  process.env.DB_PATH = TEST_DB;
  return getDb(TEST_DB);
}

test("API: POST /api/checks creates check from valid CheckSubmission", async () => {
  const db = resetDb();

  const req = new Request("http://localhost:3000/api/checks", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      text: "Offer letter asking for payment on UPI",
      url: "https://example.com/jobs",
      upiId: "fee@okaxis",
      language: "en",
      consent: true,
    }),
  });

  const res = await POST(req);
  assert.equal(res.status, 201);
  const data = await res.json();

  assert.ok(data.checkId);
  assert.equal(data.status, "created");

  // Verify created in db
  const check = getCheck(data.checkId, db);
  assert.ok(check);
  assert.equal(check.status, "created");

  // Verify initial inputs were saved
  const inputs = getInputs(data.checkId, db);
  assert.equal(inputs.length, 3);
});

test("API: POST /api/checks returns ApiError with VALIDATION_ERROR on missing consent", async () => {
  resetDb();

  const req = new Request("http://localhost:3000/api/checks", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      text: "Some text",
      consent: false,
    }),
  });

  const res = await POST(req);
  assert.equal(res.status, 400);
  const data = await res.json();

  assert.equal(data.code, "VALIDATION_ERROR");
  assert.ok(data.error.includes("Consent"));
  assert.ok(Array.isArray(data.details));
});

test("API: POST /api/checks returns ApiError with VALIDATION_ERROR when no primary input is provided", async () => {
  resetDb();

  const req = new Request("http://localhost:3000/api/checks", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      company: "Acme Corp",
      consent: true,
    }),
  });

  const res = await POST(req);
  assert.equal(res.status, 400);
  const data = await res.json();

  assert.equal(data.code, "VALIDATION_ERROR");
  assert.ok(data.error.includes("At least one primary input"));
});

test("API: POST /api/checks returns ApiError with VALIDATION_ERROR on invalid JSON", async () => {
  resetDb();

  const req = new Request("http://localhost:3000/api/checks", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "invalid-json{",
  });

  const res = await POST(req);
  assert.equal(res.status, 400);
  const data = await res.json();

  assert.equal(data.code, "VALIDATION_ERROR");
  assert.equal(data.error, "Invalid JSON body");
});
