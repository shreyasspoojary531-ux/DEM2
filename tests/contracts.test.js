import test from "node:test";
import assert from "node:assert/strict";

import {
  CHECK_STATUSES,
  ENTITY_KINDS,
  ENTITY_SOURCES,
  INPUT_TYPES,
  AGENT_NAMES,
  AGENT_KINDS,
  AGENT_STATUSES,
  SEVERITIES,
  RISK_LEVELS,
  CONFIDENCE_LEVELS,
  SCAM_TYPES,
  LANGUAGES,
  API_ERROR_CODES,
  EVENT_TYPES,
  FEEDBACK_VERDICTS,
  FLAG_REGISTRY,
  isFlagId,
  defaultSeverity,
  canEmit,
  normalizeDomain,
  normalizeUpi,
  normalizeEmail,
  normalizeHandle,
  normalizeCompany,
  normalizeAmount,
  classifyAtString,
  isValidE164,
  EvidenceSchema,
  FlagSchema,
  EntitySchema,
  AgentResultSchema,
  CheckSchema,
  CheckSubmissionSchema,
  CheckInputRowSchema,
  ClassifierResultSchema,
  ScoreResultSchema,
  ReportSchema,
  ProgressEventSchema,
  CheckEventRowSchema,
  ApiErrorSchema,
  FeedbackSchema,
  GraphNodeSchema,
  GraphEdgeSchema,
  GraphMatchSchema,
  CaseFileSchema,
} from "../lib/contracts/index.js";

import { validFixtures } from "../lib/contracts/fixtures/valid/valid-fixtures.js";
import { invalidFixtures } from "../lib/contracts/fixtures/invalid/invalid-fixtures.js";
import {
  clearScamScenario,
  genuineNoticeScenario,
  ambiguousThinEvidenceScenario,
} from "../lib/contracts/fixtures/scenarios/index.js";

test("Contract Registry: exactly 28 unique flags with valid severities and emitters", () => {
  const flagIds = Object.keys(FLAG_REGISTRY);
  assert.equal(flagIds.length, 28, "Flag registry must contain exactly 28 flags");

  const uniqueIds = new Set(flagIds);
  assert.equal(uniqueIds.size, 28, "All 28 flag IDs must be unique");

  // FLAG_REGISTRY must be frozen
  assert.ok(Object.isFrozen(FLAG_REGISTRY), "FLAG_REGISTRY object must be frozen");

  for (const [id, meta] of Object.entries(FLAG_REGISTRY)) {
    assert.ok(Object.isFrozen(meta), `FLAG_REGISTRY entry ${id} must be frozen`);
    assert.ok(Object.isFrozen(meta.emitters), `FLAG_REGISTRY emitters for ${id} must be frozen`);
    assert.equal(meta.id, id, `Flag id field must match key: ${id}`);
    assert.ok(SEVERITIES.includes(meta.severity), `Flag ${id} has invalid severity: ${meta.severity}`);
    assert.ok(Array.isArray(meta.emitters) && meta.emitters.length > 0, `Flag ${id} must have emitters`);
    for (const emitter of meta.emitters) {
      assert.ok(AGENT_NAMES.includes(emitter), `Flag ${id} emitter '${emitter}' must be in AGENT_NAMES`);
      assert.equal(canEmit(id, emitter), true, `canEmit should return true for registered emitter ${emitter}`);
    }
    assert.equal(canEmit(id, "non_existent_agent"), false);
    assert.equal(isFlagId(id), true, `isFlagId should return true for ${id}`);
    assert.equal(defaultSeverity(id), meta.severity, `defaultSeverity mismatch for ${id}`);
  }

  assert.equal(isFlagId("non_existent_flag"), false);
  assert.equal(defaultSeverity("non_existent_flag"), null);
  assert.equal(canEmit("non_existent_flag", "message_analyst"), false);
});

test("Contract Normalization: domain normalization order of operations, punycode, and invalid inputs", () => {
  assert.equal(normalizeDomain("https://evil.example/login@good.example"), "evil.example");
  assert.equal(normalizeDomain("https://good.example@evil.example/"), "evil.example");
  assert.equal(normalizeDomain("HTTPS://WWW.Example.TEST:8080/a?b#c"), "example.test");
  assert.equal(normalizeDomain("//host.example/path"), "host.example");
  assert.equal(normalizeDomain("bücher.example"), "xn--bcher-kva.example");
  assert.equal(normalizeDomain(""), "");
  assert.equal(normalizeDomain("not a domain"), "");
  assert.equal(normalizeDomain("1.2.3.4"), "");
  assert.equal(normalizeDomain("http://user:pass@sub.domain.org:8080/"), "sub.domain.org");
  assert.equal(normalizeDomain("WWW.Portal.Edu.IN."), "portal.edu.in");
});

test("Contract Normalization: amount digits-only integer string and decimal rejection", () => {
  assert.equal(normalizeAmount("Rs 5,000"), "5000");
  assert.equal(normalizeAmount("₹5000"), "5000");
  assert.equal(normalizeAmount("5,000.00"), "5000");
  assert.equal(normalizeAmount("abc"), "");
  assert.equal(normalizeAmount("5000.50"), "");
  assert.equal(normalizeAmount("100.01"), "");
  assert.equal(normalizeAmount(""), "");
});

test("Contract Normalization: upi, email, handle, company, and classifyAtString", () => {
  assert.equal(normalizeUpi("  User@OKAxis  "), "user@okaxis");
  assert.equal(normalizeEmail("  HR.Officer@Company.COM  "), "hr.officer@company.com");
  assert.equal(normalizeHandle("  @recruiter_desk  "), "recruiter_desk");
  assert.equal(normalizeHandle("@@@telegram_channel"), "telegram_channel");
  assert.equal(normalizeCompany("  Tata   Consultancy    Services  "), "Tata Consultancy Services");

  // classifyAtString: dot-after-@ rule
  assert.equal(classifyAtString("user@bankhandle"), "upi");
  assert.equal(classifyAtString("applicant@gmail.com"), "email");
  assert.equal(classifyAtString("student.affairs@university.ac.in"), "email");
  assert.equal(classifyAtString("cashdesk@paytm"), "upi");
  assert.equal(classifyAtString("invalid-no-at"), null);
  assert.equal(classifyAtString("invalid@double@at"), null);
});

test("Contract Normalization: E.164 phone regex check", () => {
  assert.equal(isValidE164("+919876543210"), true);
  assert.equal(isValidE164("+14155552671"), true);
  assert.equal(isValidE164("+1234567"), true, "Country code + 6 digits = 7 digits min allowed by regex");
  assert.equal(isValidE164("9876543210"), false, "Missing leading +");
  assert.equal(isValidE164("+0123456789"), false, "Country code cannot start with 0");
  assert.equal(isValidE164("+91-98765-43210"), false, "Hyphens not allowed in E.164");
  assert.equal(isValidE164("+12345"), false, "Fewer than 7 total digits");
});

test("Fixtures: every valid fixture passes strict zod validation", () => {
  for (const fixture of validFixtures) {
    const parseResult = fixture.schema.safeParse(fixture.data);
    assert.ok(
      parseResult.success,
      `Valid fixture '${fixture.name}' failed validation: ${JSON.stringify(parseResult.error?.issues)}`
    );
  }
});

test("Fixtures: every invalid fixture fails with expected error message", () => {
  for (const fixture of invalidFixtures) {
    const parseResult = fixture.schema.safeParse(fixture.data);
    assert.equal(
      parseResult.success,
      false,
      `Invalid fixture '${fixture.name}' unexpectedly passed validation`
    );
    const combinedErrors = parseResult.error.issues.map((i) => i.message).join(" | ");
    assert.match(
      combinedErrors,
      fixture.expectedError,
      `Invalid fixture '${fixture.name}' failed with unexpected error: ${combinedErrors}`
    );
  }
});

test("Scenarios: Clear Scam (Scenario A) validates against CaseFile and sub-schemas", () => {
  // 1. CheckSubmission validates
  const subParse = CheckSubmissionSchema.safeParse(clearScamScenario.submission);
  assert.ok(subParse.success, `Scenario A submission failed: ${JSON.stringify(subParse.error?.issues)}`);

  // 2. Entities validate
  for (const entity of clearScamScenario.entities) {
    const entParse = EntitySchema.safeParse(entity);
    assert.ok(entParse.success, `Scenario A entity failed: ${JSON.stringify(entParse.error?.issues)}`);
  }

  // 3. AgentResults validate
  for (const res of clearScamScenario.results) {
    const resParse = AgentResultSchema.safeParse(res);
    assert.ok(resParse.success, `Scenario A result (${res.agent}) failed: ${JSON.stringify(resParse.error?.issues)}`);
  }

  // 4. Assemble into CaseFile and validate
  const caseFile = {
    ...clearScamScenario.caseFile,
    entities: clearScamScenario.entities,
    findings: clearScamScenario.results,
  };
  const cfParse = CaseFileSchema.safeParse(caseFile);
  assert.ok(cfParse.success, `Scenario A CaseFile failed: ${JSON.stringify(cfParse.error?.issues)}`);
  assert.equal(clearScamScenario.expectedRiskLevel, "high");
});

test("Scenarios: Genuine Notice (Scenario B) validates against CaseFile and sub-schemas", () => {
  // 1. CheckSubmission validates
  const subParse = CheckSubmissionSchema.safeParse(genuineNoticeScenario.submission);
  assert.ok(subParse.success, `Scenario B submission failed: ${JSON.stringify(subParse.error?.issues)}`);

  // 2. Entities validate
  for (const entity of genuineNoticeScenario.entities) {
    const entParse = EntitySchema.safeParse(entity);
    assert.ok(entParse.success, `Scenario B entity failed: ${JSON.stringify(entParse.error?.issues)}`);
  }

  // 3. AgentResults validate
  for (const res of genuineNoticeScenario.results) {
    const resParse = AgentResultSchema.safeParse(res);
    assert.ok(resParse.success, `Scenario B result (${res.agent}) failed: ${JSON.stringify(resParse.error?.issues)}`);
  }

  // 4. Assemble into CaseFile and validate
  const caseFile = {
    ...genuineNoticeScenario.caseFile,
    entities: genuineNoticeScenario.entities,
    findings: genuineNoticeScenario.results,
  };
  const cfParse = CaseFileSchema.safeParse(caseFile);
  assert.ok(cfParse.success, `Scenario B CaseFile failed: ${JSON.stringify(cfParse.error?.issues)}`);
  assert.equal(genuineNoticeScenario.expectedRiskLevel, "low");
});

test("Scenarios: Ambiguous Thin Evidence (Scenario C) validates against CaseFile and sub-schemas", () => {
  // 1. CheckSubmission validates
  const subParse = CheckSubmissionSchema.safeParse(ambiguousThinEvidenceScenario.submission);
  assert.ok(subParse.success, `Scenario C submission failed: ${JSON.stringify(subParse.error?.issues)}`);

  // 2. Entities validate
  for (const entity of ambiguousThinEvidenceScenario.entities) {
    const entParse = EntitySchema.safeParse(entity);
    assert.ok(entParse.success, `Scenario C entity failed: ${JSON.stringify(entParse.error?.issues)}`);
  }

  // 3. AgentResults validate
  for (const res of ambiguousThinEvidenceScenario.results) {
    const resParse = AgentResultSchema.safeParse(res);
    assert.ok(resParse.success, `Scenario C result (${res.agent}) failed: ${JSON.stringify(resParse.error?.issues)}`);
  }

  // 4. Assemble into CaseFile and validate
  const caseFile = {
    ...ambiguousThinEvidenceScenario.caseFile,
    entities: ambiguousThinEvidenceScenario.entities,
    findings: ambiguousThinEvidenceScenario.results,
  };
  const cfParse = CaseFileSchema.safeParse(caseFile);
  assert.ok(cfParse.success, `Scenario C CaseFile failed: ${JSON.stringify(cfParse.error?.issues)}`);
  assert.equal(ambiguousThinEvidenceScenario.expectedRiskLevel, "cannot_verify");
});
