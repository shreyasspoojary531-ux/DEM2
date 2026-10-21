import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { runMigrations } from "./migrations/index.js";
import { assertTransition } from "./state-machine.js";
import { CheckSchema } from "../contracts/check.js";
import { CheckInputRowSchema } from "../contracts/submission.js";
import { EntitySchema } from "../contracts/entity.js";
import { AgentResultSchema } from "../contracts/agent-result.js";
import { CheckEventRowSchema } from "../contracts/events.js";
import { ReportSchema } from "../contracts/report.js";
import { FeedbackSchema } from "../contracts/feedback.js";
import { GraphNodeSchema, GraphEdgeSchema } from "../contracts/graph.js";
import { purge } from "../cache.js";

export { CHECK_STATUSES, ALLOWED_TRANSITIONS, canTransition, assertTransition } from "./state-machine.js";

let dbInstance = null;

/**
 * Returns the SQLite database instance, creating directories and running migrations if needed.
 * Sets journal_mode = WAL, foreign_keys = ON, and busy_timeout = 5000ms.
 * @param {string} [customPath]
 * @returns {Database.Database}
 */
export function getDb(customPath) {
  if (dbInstance && !customPath) {
    return dbInstance;
  }

  const dbPath = customPath || process.env.DB_PATH || "./data/app.db";
  const dir = path.dirname(dbPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new Database(dbPath);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.pragma("busy_timeout = 5000");

  runMigrations(db);

  if (!customPath) {
    dbInstance = db;
  }
  return db;
}

// -------------------------------------------------------------
// CHECK REPOSITORY
// -------------------------------------------------------------

/**
 * Creates a new check record with expires_at set to 24 hours after creation.
 * Validates check data via CheckSchema.
 *
 * @param {object} params
 * @param {string} [params.id] - Optional UUID, auto-generated if omitted
 * @param {string} [params.language='en']
 * @param {string} [params.status='created']
 * @param {Database.Database} [db]
 * @returns {object} CamelCased check object validated by CheckSchema
 */
export function createCheck({ id, language = "en", status = "created" } = {}, db = getDb()) {
  const checkId = id || crypto.randomUUID();
  const now = new Date();
  const createdAt = now.toISOString();
  const expiresAt = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString();

  const validated = CheckSchema.parse({
    id: checkId,
    status,
    currentRound: 0,
    language,
    createdAt,
    updatedAt: createdAt,
    expiresAt,
  });

  const stmt = db.prepare(`
    INSERT INTO checks (id, status, current_round, language, created_at, updated_at, expires_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  stmt.run(
    validated.id,
    validated.status,
    validated.currentRound,
    validated.language,
    validated.createdAt,
    validated.updatedAt,
    validated.expiresAt
  );

  return getCheck(validated.id, db);
}

/**
 * Gets a check by ID. Returns camelCased object validated by CheckSchema, or null.
 *
 * @param {string} id
 * @param {Database.Database} [db]
 * @returns {object | null}
 */
export function getCheck(id, db = getDb()) {
  const stmt = db.prepare(`SELECT * FROM checks WHERE id = ?`);
  const row = stmt.get(id);
  if (!row) return null;

  return CheckSchema.parse({
    id: row.id,
    status: row.status,
    currentRound: row.current_round,
    language: row.language,
    riskLevel: row.risk_level,
    score: row.score,
    confidence: row.confidence,
    failureReason: row.failure_reason,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    expiresAt: row.expires_at,
  });
}

/**
 * Updates a check's status, enforcing the state machine transitions.
 *
 * @param {string} id
 * @param {string} nextStatus
 * @param {Database.Database} [db]
 * @returns {object} Updated check
 */
export function updateStatus(id, nextStatus, db = getDb()) {
  const check = getCheck(id, db);
  if (!check) {
    throw new Error(`Check not found: ${id}`);
  }

  assertTransition(check.status, nextStatus);

  const updatedAt = new Date().toISOString();
  const stmt = db.prepare(`UPDATE checks SET status = ?, updated_at = ? WHERE id = ?`);
  stmt.run(nextStatus, updatedAt, id);

  return getCheck(id, db);
}

/**
 * Updates check results: riskLevel, score, confidence, failureReason, currentRound, status.
 *
 * @param {string} id
 * @param {object} updates
 * @param {Database.Database} [db]
 * @returns {object} Updated check
 */
export function updateCheckResult(id, updates = {}, db = getDb()) {
  const current = getCheck(id, db);
  if (!current) {
    throw new Error(`Check not found: ${id}`);
  }

  const nextStatus = updates.status !== undefined ? updates.status : current.status;
  if (nextStatus !== current.status) {
    assertTransition(current.status, nextStatus);
  }

  const updatedAt = new Date().toISOString();
  const candidate = {
    ...current,
    ...updates,
    status: nextStatus,
    updatedAt,
  };

  const validated = CheckSchema.parse(candidate);

  const stmt = db.prepare(`
    UPDATE checks
    SET status = ?, current_round = ?, language = ?, risk_level = ?, score = ?, confidence = ?, failure_reason = ?, updated_at = ?
    WHERE id = ?
  `);

  stmt.run(
    validated.status,
    validated.currentRound,
    validated.language,
    validated.riskLevel ?? null,
    validated.score ?? null,
    validated.confidence ?? null,
    validated.failureReason ?? null,
    validated.updatedAt,
    id
  );

  return getCheck(id, db);
}

// -------------------------------------------------------------
// CHECK INPUTS REPOSITORY
// -------------------------------------------------------------

/**
 * Saves input rows for a check inside an atomic transaction.
 *
 * @param {string} checkId
 * @param {Array<object>} inputs
 * @param {Database.Database} [db]
 * @returns {Array<object>} Saved inputs
 */
export function saveInputs(checkId, inputs, db = getDb()) {
  const now = new Date().toISOString();
  const validatedInputs = inputs.map((input) =>
    CheckInputRowSchema.parse({
      checkId,
      createdAt: input.createdAt || now,
      ...input,
    })
  );

  const insert = db.prepare(`
    INSERT INTO check_inputs (check_id, type, value, file_path, mime_type, size_bytes, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const tx = db.transaction((rows) => {
    for (const row of rows) {
      insert.run(
        row.checkId,
        row.type,
        row.value ?? null,
        row.filePath ?? null,
        row.mimeType ?? null,
        row.sizeBytes ?? null,
        row.createdAt
      );
    }
  });

  tx(validatedInputs);
  return getInputs(checkId, db);
}

/**
 * Gets all input rows for a check.
 *
 * @param {string} checkId
 * @param {Database.Database} [db]
 * @returns {Array<object>}
 */
export function getInputs(checkId, db = getDb()) {
  const stmt = db.prepare(`SELECT * FROM check_inputs WHERE check_id = ? ORDER BY id ASC`);
  const rows = stmt.all(checkId);

  return rows.map((row) =>
    CheckInputRowSchema.parse({
      id: row.id,
      checkId: row.check_id,
      type: row.type,
      value: row.value,
      filePath: row.file_path,
      mimeType: row.mime_type,
      sizeBytes: row.size_bytes,
      createdAt: row.created_at,
    })
  );
}

// -------------------------------------------------------------
// ENTITIES REPOSITORY
// -------------------------------------------------------------

/**
 * Atomically replaces entities for a check (or inserts if none exist).
 *
 * @param {string} checkId
 * @param {Array<object>} entities
 * @param {Database.Database} [db]
 * @returns {Array<object>}
 */
export function replaceEntities(checkId, entities, db = getDb()) {
  const validated = entities.map((entity) =>
    EntitySchema.parse({
      checkId,
      ...entity,
    })
  );

  const deleteStmt = db.prepare(`DELETE FROM entities WHERE check_id = ?`);
  const insertStmt = db.prepare(`
    INSERT INTO entities (check_id, kind, value, source, discovered_by, round, confirmed, evidence_json)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const tx = db.transaction((rows) => {
    deleteStmt.run(checkId);
    for (const row of rows) {
      insertStmt.run(
        row.checkId,
        row.kind,
        row.value,
        row.source,
        row.discoveredBy ?? null,
        row.round,
        row.confirmed ? 1 : 0,
        row.evidence ? JSON.stringify(row.evidence) : null
      );
    }
  });

  tx(validated);
  return getEntities(checkId, db);
}

/**
 * Gets all entities for a check, parsing evidence_json and converting confirmed integer to boolean.
 *
 * @param {string} checkId
 * @param {Database.Database} [db]
 * @returns {Array<object>}
 */
export function getEntities(checkId, db = getDb()) {
  const stmt = db.prepare(`SELECT * FROM entities WHERE check_id = ? ORDER BY id ASC`);
  const rows = stmt.all(checkId);

  return rows.map((row) => {
    let evidence = null;
    if (row.evidence_json) {
      try {
        evidence = JSON.parse(row.evidence_json);
      } catch {
        evidence = null;
      }
    }

    return EntitySchema.parse({
      id: row.id,
      checkId: row.check_id,
      kind: row.kind,
      value: row.value,
      source: row.source,
      discoveredBy: row.discovered_by,
      round: row.round,
      confirmed: Boolean(row.confirmed),
      evidence,
    });
  });
}

// -------------------------------------------------------------
// AGENT RESULTS REPOSITORY
// -------------------------------------------------------------

export class DuplicateAgentResultError extends Error {
  constructor(checkId, agent, round) {
    super(`Duplicate agent result for check '${checkId}', agent '${agent}', round ${round}`);
    this.name = "DuplicateAgentResultError";
    this.code = "DUPLICATE_AGENT_RESULT";
    this.checkId = checkId;
    this.agent = agent;
    this.round = round;
  }
}

/**
 * Saves an agent result for a check and round.
 * Rejects duplicate results for the same (check_id, agent, round) with DuplicateAgentResultError.
 *
 * @param {string} checkId
 * @param {object} result
 * @param {Database.Database} [db]
 * @returns {object}
 */
export function saveAgentResult(checkId, result, db = getDb()) {
  const validated = AgentResultSchema.parse({
    checkId,
    ...result,
  });

  const existingStmt = db.prepare(`
    SELECT id FROM agent_results WHERE check_id = ? AND agent = ? AND round = ?
  `);
  const existing = existingStmt.get(validated.checkId, validated.agent, validated.round);
  if (existing) {
    throw new DuplicateAgentResultError(validated.checkId, validated.agent, validated.round);
  }

  const stmt = db.prepare(`
    INSERT INTO agent_results (
      check_id, agent, round, kind, status, reason,
      flags_json, verified_json, new_entities_json, processed_json,
      unchecked_json, manual_checks_json, trace_json, notes, duration_ms,
      classifier_result_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  try {
    stmt.run(
      validated.checkId,
      validated.agent,
      validated.round,
      validated.kind,
      validated.status,
      validated.reason ?? null,
      JSON.stringify(validated.flags),
      JSON.stringify(validated.verified),
      JSON.stringify(validated.newEntities),
      JSON.stringify(validated.processedEntities),
      JSON.stringify(validated.unchecked),
      JSON.stringify(validated.manualChecks),
      JSON.stringify(validated.trace || []),
      validated.notes || "",
      validated.durationMs,
      validated.classifierResult !== undefined ? JSON.stringify(validated.classifierResult) : null
    );
  } catch (err) {
    if (err.code === "SQLITE_CONSTRAINT_UNIQUE" || err.message?.includes("UNIQUE constraint failed")) {
      throw new DuplicateAgentResultError(validated.checkId, validated.agent, validated.round);
    }
    throw err;
  }

  const getStmt = db.prepare(`
    SELECT * FROM agent_results WHERE check_id = ? AND agent = ? AND round = ?
  `);
  const row = getStmt.get(validated.checkId, validated.agent, validated.round);
  return mapAgentResultRow(row);
}

/**
 * Helper to parse and validate an agent_results SQLite row.
 */
function mapAgentResultRow(row) {
  if (!row) return null;
  const classifierResult = row.classifier_result_json
    ? JSON.parse(row.classifier_result_json)
    : undefined;
  return AgentResultSchema.parse({
    id: row.id,
    checkId: row.check_id,
    agent: row.agent,
    round: row.round,
    kind: row.kind,
    status: row.status,
    reason: row.reason,
    flags: JSON.parse(row.flags_json || "[]"),
    verified: JSON.parse(row.verified_json || "[]"),
    newEntities: JSON.parse(row.new_entities_json || "[]"),
    processedEntities: JSON.parse(row.processed_json || "[]"),
    unchecked: JSON.parse(row.unchecked_json || "[]"),
    manualChecks: JSON.parse(row.manual_checks_json || "[]"),
    trace: JSON.parse(row.trace_json || "[]"),
    notes: row.notes || "",
    durationMs: row.duration_ms,
    ...(classifierResult !== undefined ? { classifierResult } : {}),
  });
}

/**
 * Gets all agent results for a check.
 *
 * @param {string} checkId
 * @param {Database.Database} [db]
 * @returns {Array<object>}
 */
export function getAgentResults(checkId, db = getDb()) {
  const stmt = db.prepare(`
    SELECT * FROM agent_results WHERE check_id = ? ORDER BY round ASC, id ASC
  `);
  const rows = stmt.all(checkId);
  return rows.map(mapAgentResultRow);
}

// -------------------------------------------------------------
// CHECK EVENTS REPOSITORY
// -------------------------------------------------------------

/**
 * Appends an event to the check_events log.
 *
 * @param {string} checkId
 * @param {object} event
 * @param {Database.Database} [db]
 * @returns {object}
 */
export function appendEvent(checkId, event, db = getDb()) {
  const now = new Date().toISOString();
  const validated = CheckEventRowSchema.parse({
    checkId,
    createdAt: event.createdAt || now,
    ...event,
  });

  const stmt = db.prepare(`
    INSERT INTO check_events (check_id, round, type, agent, status, summary, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const info = stmt.run(
    validated.checkId,
    validated.round ?? null,
    validated.type,
    validated.agent ?? null,
    validated.status ?? null,
    validated.summary ?? null,
    validated.createdAt
  );

  return {
    ...validated,
    id: Number(info.lastInsertRowid),
  };
}

/**
 * Gets all events for a check.
 *
 * @param {string} checkId
 * @param {Database.Database} [db]
 * @returns {Array<object>}
 */
export function getEvents(checkId, db = getDb()) {
  const stmt = db.prepare(`
    SELECT * FROM check_events WHERE check_id = ? ORDER BY id ASC
  `);
  const rows = stmt.all(checkId);

  return rows.map((row) =>
    CheckEventRowSchema.parse({
      id: row.id,
      checkId: row.check_id,
      round: row.round,
      type: row.type,
      agent: row.agent,
      status: row.status,
      summary: row.summary,
      createdAt: row.created_at,
    })
  );
}

// -------------------------------------------------------------
// REPORT REPOSITORY
// -------------------------------------------------------------

/**
 * Saves a report for a check.
 *
 * @param {string} checkId
 * @param {object} report
 * @param {Database.Database} [db]
 * @returns {object}
 */
export function saveReport(checkId, report, db = getDb()) {
  const now = new Date().toISOString();
  const validated = ReportSchema.parse({
    checkId,
    createdAt: report.createdAt || now,
    ...report,
  });

  const stmt = db.prepare(`
    INSERT INTO reports (check_id, report_json, created_at)
    VALUES (?, ?, ?)
    ON CONFLICT(check_id) DO UPDATE SET
      report_json = excluded.report_json,
      created_at = excluded.created_at
  `);

  stmt.run(checkId, JSON.stringify(validated), validated.createdAt);
  return getReport(checkId, db);
}

/**
 * Gets the report for a check.
 *
 * @param {string} checkId
 * @param {Database.Database} [db]
 * @returns {object | null}
 */
export function getReport(checkId, db = getDb()) {
  const stmt = db.prepare(`SELECT * FROM reports WHERE check_id = ?`);
  const row = stmt.get(checkId);
  if (!row) return null;

  const parsed = JSON.parse(row.report_json);
  return ReportSchema.parse(parsed);
}

// -------------------------------------------------------------
// FEEDBACK REPOSITORY
// -------------------------------------------------------------

/**
 * Saves feedback for a check or anonymous feedback.
 *
 * @param {object} feedback
 * @param {Database.Database} [db]
 * @returns {object}
 */
export function saveFeedback(feedback, db = getDb()) {
  const now = new Date().toISOString();
  const validated = FeedbackSchema.parse({
    createdAt: feedback.createdAt || now,
    ...feedback,
  });

  const stmt = db.prepare(`
    INSERT INTO feedback (check_id, verdict, risk_level_shown, comment, created_at)
    VALUES (?, ?, ?, ?, ?)
  `);

  const info = stmt.run(
    validated.checkId ?? null,
    validated.verdict,
    validated.riskLevelShown,
    validated.comment ?? null,
    validated.createdAt
  );

  return {
    ...validated,
    id: Number(info.lastInsertRowid),
  };
}

// -------------------------------------------------------------
// GRAPH REPOSITORY
// -------------------------------------------------------------

/**
 * Inserts or updates a node in graph_nodes.
 *
 * @param {object} node
 * @param {Database.Database} [db]
 * @returns {object}
 */
export function upsertGraphNode(node, db = getDb()) {
  const now = new Date().toISOString();
  const candidate = {
    firstSeen: node.firstSeen || now,
    lastSeen: node.lastSeen || now,
    reportCount: node.reportCount || 1,
    ...node,
  };
  const validated = GraphNodeSchema.parse(candidate);

  const stmt = db.prepare(`
    INSERT INTO graph_nodes (kind, value, first_seen, last_seen, report_count)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(kind, value) DO UPDATE SET
      last_seen = excluded.last_seen,
      report_count = report_count + 1
  `);

  stmt.run(
    validated.kind,
    validated.value,
    validated.firstSeen,
    validated.lastSeen,
    validated.reportCount
  );

  const getStmt = db.prepare(`SELECT * FROM graph_nodes WHERE kind = ? AND value = ?`);
  const row = getStmt.get(validated.kind, validated.value);

  return GraphNodeSchema.parse({
    id: row.id,
    kind: row.kind,
    value: row.value,
    firstSeen: row.first_seen,
    lastSeen: row.last_seen,
    reportCount: row.report_count,
  });
}

/**
 * Adds an edge in graph_edges.
 *
 * @param {object} edge
 * @param {Database.Database} [db]
 * @returns {object}
 */
export function addGraphEdge(edge, db = getDb()) {
  const now = new Date().toISOString();
  const rawNodeA = edge.nodeA;
  const rawNodeB = edge.nodeB;

  if (rawNodeA === rawNodeB) {
    throw new Error(`Self-loop edges are not allowed: nodeA and nodeB are identical (${rawNodeA})`);
  }

  // Canonical ordering: nodeA < nodeB
  const nodeA = Math.min(rawNodeA, rawNodeB);
  const nodeB = Math.max(rawNodeA, rawNodeB);

  const validated = GraphEdgeSchema.parse({
    createdAt: edge.createdAt || now,
    ...edge,
    nodeA,
    nodeB,
  });

  const stmt = db.prepare(`
    INSERT INTO graph_edges (node_a, node_b, check_ref, created_at)
    VALUES (?, ?, ?, ?)
  `);

  const info = stmt.run(
    validated.nodeA,
    validated.nodeB,
    validated.checkRef,
    validated.createdAt
  );

  return {
    ...validated,
    id: Number(info.lastInsertRowid),
  };
}

// -------------------------------------------------------------
// CLEANUP & PURGE
// -------------------------------------------------------------

/**
 * Deletes expired checks and removes any uploaded image files associated with them.
 * Verifies that file paths are strictly within the designated uploads directory.
 *
 * @param {string} [uploadsDir] - Directory where uploads reside
 * @param {Database.Database} [db]
 * @returns {{ deletedCount: number, deletedFiles: string[] }}
 */
export function deleteExpired(uploadsDir = "./uploads", db = getDb()) {
  const now = new Date().toISOString();
  const resolvedUploadsDir = path.resolve(uploadsDir);

  // Find all expired checks
  const getExpiredStmt = db.prepare(`SELECT id FROM checks WHERE expires_at < ?`);
  const expiredRows = getExpiredStmt.all(now);
  const expiredCheckIds = expiredRows.map((r) => r.id);

  if (expiredCheckIds.length === 0) {
    return { deletedCount: 0, deletedFiles: [] };
  }

  // Find all associated files in check_inputs
  const placeholders = expiredCheckIds.map(() => "?").join(",");
  const getFilesStmt = db.prepare(
    `SELECT file_path FROM check_inputs WHERE check_id IN (${placeholders}) AND file_path IS NOT NULL`
  );
  const fileRows = getFilesStmt.all(...expiredCheckIds);

  const deletedFiles = [];
  for (const row of fileRows) {
    if (row.file_path) {
      const resolvedPath = path.resolve(row.file_path);
      // Strictly verify path containment inside uploadsDir to prevent directory traversal
      if (resolvedPath.startsWith(resolvedUploadsDir + path.sep)) {
        if (fs.existsSync(resolvedPath)) {
          fs.unlinkSync(resolvedPath);
          deletedFiles.push(resolvedPath);
        }
      } else {
        throw new Error(
          `Security violation: Attempted to delete file outside upload directory: ${resolvedPath}`
        );
      }
    }
  }

  // Delete checks in SQLite (foreign keys ON DELETE CASCADE cleans up check_inputs, entities, results, events, reports)
  const deleteStmt = db.prepare(`DELETE FROM checks WHERE id IN (${placeholders})`);
  const info = deleteStmt.run(...expiredCheckIds);

  return {
    deletedCount: info.changes,
    deletedFiles,
  };
}

/**
 * Purges expired cache entries.
 *
 * @param {Database.Database} [db]
 * @returns {number} Number of purged entries
 */
export function purgeCache(db = getDb()) {
  return purge(db);
}
