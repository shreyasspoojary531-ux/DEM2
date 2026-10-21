// Uses pure synchronous functions exported by lib/tools/ssrf.js: parseAndUnwrapIp, isForbiddenIp
import { parseAndUnwrapIp, isForbiddenIp } from "../tools/ssrf.js";
import { normalizeDomain, normalizeHandle, normalizeCompany } from "../contracts/normalize.js";
import { AgentResultSchema } from "../contracts/agent-result.js";
import {
  AGENT_TIMEOUT_MS,
  MAX_NEW_ENTITIES,
  ALLOWED_DISCOVERY_KINDS,
} from "./config.js";

const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "metadata.google.internal",
  "instance-data",
  "metadata",
]);

/**
 * Extracts the check ID from a snapshot.
 *
 * @param {object} snapshot
 * @returns {string} UUID string
 */
export function getCheckId(snapshot) {
  return (
    snapshot?.check?.id ??
    snapshot?.checkId ??
    "00000000-0000-0000-0000-000000000000"
  );
}

/**
 * Extracts the current round from a snapshot.
 *
 * @param {object} snapshot
 * @returns {number} Round (1 or 2)
 */
export function getRound(snapshot) {
  const r = snapshot?.check?.currentRound ?? snapshot?.round ?? 1;
  return r >= 2 ? 2 : 1;
}

/**
 * Checks if a snapshot already contains a finding for a given agent and optional round.
 *
 * @param {object} snapshot
 * @param {string} agentName
 * @param {number} [round]
 * @returns {boolean}
 */
export function hasResultFor(snapshot, agentName, round) {
  const findings = Array.isArray(snapshot?.findings) ? snapshot.findings : [];
  return findings.some(
    (f) =>
      f &&
      f.agent === agentName &&
      (round === undefined || f.round === round)
  );
}

/**
 * Extracts and consolidates all message text from a snapshot.
 *
 * @param {object} snapshot
 * @returns {string}
 */
export function getMessageText(snapshot) {
  const textParts = [];

  if (Array.isArray(snapshot?.inputs)) {
    for (const input of snapshot.inputs) {
      if (input && input.type === "text" && typeof input.value === "string") {
        const val = input.value.trim();
        if (val && !textParts.includes(val)) {
          textParts.push(val);
        }
      }
    }
  }

  if (
    textParts.length === 0 &&
    snapshot?.submission &&
    typeof snapshot.submission.text === "string"
  ) {
    const val = snapshot.submission.text.trim();
    if (val) {
      textParts.push(val);
    }
  }

  return textParts.join("\n\n");
}

/**
 * Collapses whitespace in a string and converts to lowercase.
 *
 * @param {string} s
 * @returns {string}
 */
export function collapseWhitespace(s) {
  if (typeof s !== "string") return "";
  return s.trim().replace(/\s+/g, " ").toLowerCase();
}

/**
 * Case-insensitive substring match with collapsed whitespace.
 * Conforms to the L5 quote evidence policy.
 *
 * @param {string} quote
 * @param {string} text
 * @returns {boolean}
 */
export function quoteInText(quote, text) {
  if (typeof quote !== "string" || typeof text !== "string") return false;
  const q = collapseWhitespace(quote);
  const t = collapseWhitespace(text);
  if (!q || !t) return false;
  return t.includes(q);
}

/**
 * Helper to verify an evidence item against known message text.
 *
 * @param {object} evidence
 * @param {string} text
 * @returns {boolean}
 */
export function verifyEvidence(evidence, text) {
  if (!evidence || typeof evidence !== "object") return false;
  if (evidence.type === "quote") {
    return quoteInText(evidence.value, text);
  }
  if (evidence.type === "url") {
    return (
      typeof evidence.value === "string" &&
      /^https?:\/\//i.test(evidence.value.trim())
    );
  }
  return false;
}

/**
 * Result builder for status 'ok'.
 *
 * @param {object} params
 * @returns {import("../contracts/agent-result.js").AgentResult}
 */
export function buildOkResult({
  checkId,
  agent,
  kind = "agent",
  round = 1,
  flags = [],
  verified = [],
  newEntities = [],
  processedEntities = [],
  unchecked = [],
  manualChecks = [],
  trace = [],
  notes = "",
  durationMs = 0,
  classifierResult,
}) {
  const result = {
    checkId,
    agent,
    kind,
    round,
    status: "ok",
    reason: null,
    flags,
    verified,
    newEntities,
    processedEntities,
    unchecked,
    manualChecks,
    trace,
    notes,
    durationMs,
  };

  if (classifierResult !== undefined) {
    result.classifierResult = classifierResult;
  }

  return AgentResultSchema.parse(result);
}

/**
 * Result builder for status 'skipped'.
 *
 * @param {object} params
 * @returns {import("../contracts/agent-result.js").AgentResult}
 */
export function buildSkippedResult({
  checkId,
  agent,
  kind = "agent",
  round = 1,
  reason,
  durationMs = 0,
}) {
  return AgentResultSchema.parse({
    checkId,
    agent,
    kind,
    round,
    status: "skipped",
    reason: reason || "skipped",
    flags: [],
    verified: [],
    newEntities: [],
    processedEntities: [],
    unchecked: [],
    manualChecks: [],
    trace: [],
    notes: "",
    durationMs,
  });
}

/**
 * Result builder for status 'could_not_check'.
 *
 * @param {object} params
 * @returns {import("../contracts/agent-result.js").AgentResult}
 */
export function buildCouldNotCheckResult({
  checkId,
  agent,
  kind = "agent",
  round = 1,
  reason,
  durationMs = 0,
}) {
  return AgentResultSchema.parse({
    checkId,
    agent,
    kind,
    round,
    status: "could_not_check",
    reason: reason || "error",
    flags: [],
    verified: [],
    newEntities: [],
    processedEntities: [],
    unchecked: [],
    manualChecks: [],
    trace: [],
    notes: "",
    durationMs,
  });
}

/**
 * Filters, normalizes, SSRF-checks, and limits newly discovered entities.
 *
 * @param {Array<object>} candidates
 * @param {object} [options]
 * @param {string} [options.agentName]
 * @param {Set<string> | Array<string>} [options.existingEntityKeys]
 * @returns {{ accepted: Array<object>, droppedCount: number }}
 */
export function limitNewEntities(
  candidates,
  { existingEntityKeys } = {}
) {
  if (!Array.isArray(candidates)) {
    return { accepted: [], droppedCount: 0 };
  }

  const existingSet = new Set(
    Array.isArray(existingEntityKeys)
      ? existingEntityKeys
      : existingEntityKeys instanceof Set
      ? Array.from(existingEntityKeys)
      : []
  );

  const accepted = [];
  let droppedCount = 0;
  const seenKeys = new Set();

  for (const candidate of candidates) {
    if (!candidate || typeof candidate !== "object") {
      droppedCount++;
      continue;
    }

    const { kind, value, evidence } = candidate;

    // 1. Allowed kinds only
    if (!ALLOWED_DISCOVERY_KINDS.includes(kind)) {
      droppedCount++;
      continue;
    }

    // 2. Evidence required (must be non-empty object with non-empty string value)
    if (
      !evidence ||
      typeof evidence !== "object" ||
      typeof evidence.value !== "string" ||
      evidence.value.trim().length === 0
    ) {
      droppedCount++;
      continue;
    }

    // 3. Normalization & SSRF check
    let normalized = "";
    if (kind === "domain") {
      const rawHost = String(value || "").trim().toLowerCase();
      if (
        BLOCKED_HOSTNAMES.has(rawHost) ||
        rawHost.endsWith(".internal") ||
        rawHost.endsWith(".local")
      ) {
        droppedCount++;
        continue;
      }
      const rawIp = parseAndUnwrapIp(rawHost);
      if (rawIp && isForbiddenIp(rawIp)) {
        droppedCount++;
        continue;
      }

      normalized = normalizeDomain(value);
      if (!normalized) {
        droppedCount++;
        continue;
      }

      if (
        BLOCKED_HOSTNAMES.has(normalized) ||
        normalized.endsWith(".internal") ||
        normalized.endsWith(".local")
      ) {
        droppedCount++;
        continue;
      }
      const normIp = parseAndUnwrapIp(normalized);
      if (normIp && isForbiddenIp(normIp)) {
        droppedCount++;
        continue;
      }
    } else if (kind === "handle") {
      normalized = normalizeHandle(value);
    } else if (kind === "company") {
      normalized = normalizeCompany(value);
    }

    if (!normalized || normalized.length === 0) {
      droppedCount++;
      continue;
    }

    // 4. Deduplication
    const key = `${kind}:${normalized}`;
    if (seenKeys.has(key) || existingSet.has(key) || existingSet.has(normalized)) {
      droppedCount++;
      continue;
    }

    // 5. Cap at MAX_NEW_ENTITIES
    if (accepted.length >= MAX_NEW_ENTITIES) {
      droppedCount++;
      continue;
    }

    seenKeys.add(key);
    accepted.push({
      kind,
      value: normalized,
      evidence: {
        type: evidence.type || "quote",
        value: evidence.value.trim(),
      },
    });
  }

  return { accepted, droppedCount };
}

/**
 * Executes an agent safely under a timeout with strict error wrapping and contract validation.
 *
 * @param {object} agent - Agent definition with name, kind, canRun, run
 * @param {object} snapshot - CaseFile snapshot
 * @param {object} [deps={}] - Injected dependencies { generate, classify, now }
 * @param {object} [options={}] - Execution options { timeoutMs }
 * @returns {Promise<import("../contracts/agent-result.js").AgentResult>}
 */
export async function runAgent(agent, snapshot, deps = {}, options = {}) {
  const checkId = getCheckId(snapshot);
  const round = getRound(snapshot);
  const agentName = agent?.name || "unknown_agent";
  const agentKind = agent?.kind || "agent";

  // Check eligibility first
  if (!agent || typeof agent.canRun !== "function" || !agent.canRun(snapshot)) {
    const reason =
      typeof agent?.skippedReason === "function"
        ? agent.skippedReason(snapshot)
        : "not_eligible";
    return buildSkippedResult({
      checkId,
      agent: agentName,
      kind: agentKind,
      round,
      reason: reason || "not_eligible",
      durationMs: 0,
    });
  }

  const timeoutMs = options.timeoutMs ?? AGENT_TIMEOUT_MS;
  const startTime = deps.now ? deps.now() : 0;

  let timer = null;
  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error("TIMEOUT_TRIGGERED"));
    }, timeoutMs);
  });

  try {
    const rawResult = await Promise.race([
      Promise.resolve(agent.run(snapshot, deps, options)),
      timeoutPromise,
    ]);

    if (timer) {
      clearTimeout(timer);
      timer = null;
    }

    const durationMs = deps.now
      ? Math.max(0, deps.now() - startTime)
      : rawResult?.durationMs ?? 0;

    // Validate result against AgentResultSchema
    const parseResult = AgentResultSchema.safeParse({
      ...rawResult,
      durationMs,
    });

    if (!parseResult.success) {
      return buildCouldNotCheckResult({
        checkId,
        agent: agentName,
        kind: agentKind,
        round,
        reason: "invalid_result",
        durationMs,
      });
    }

    return parseResult.data;
  } catch (err) {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }

    const durationMs = deps.now ? Math.max(0, deps.now() - startTime) : 0;
    const isTimeout =
      err &&
      (err.message === "TIMEOUT_TRIGGERED" || err.name === "TimeoutError");
    const reasonCode = isTimeout ? "timeout" : "error";

    return buildCouldNotCheckResult({
      checkId,
      agent: agentName,
      kind: agentKind,
      round,
      reason: reasonCode,
      durationMs,
    });
  }
}
