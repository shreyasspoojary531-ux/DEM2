import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import Database from "better-sqlite3";

import { runMigrations, MIGRATIONS } from "../lib/db/migrations/index.js";
import { up as upL0 } from "../lib/db/migrations/001_initial_l0_schema.js";
import { getDb } from "../lib/db/index.js";
import {
  CHECK_STATUSES,
  ENTITY_KINDS,
  ENTITY_SOURCES,
  INPUT_TYPES,
  AGENT_NAMES,
  AGENT_STATUSES,
  RISK_LEVELS,
  CONFIDENCE_LEVELS,
  LANGUAGES,
  FEEDBACK_VERDICTS,
} from "../lib/contracts/enums.js";

const TEST_MIGRATION_DB = "./data/test-migration.db";

test("Database Migrations: Pragmas, WAL, busy timeout, foreign keys, and cascade deletion", () => {
  if (fs.existsSync(TEST_MIGRATION_DB)) fs.unlinkSync(TEST_MIGRATION_DB);
  const db = getDb(TEST_MIGRATION_DB);

  // Check pragmas
  const journalMode = db.pragma("journal_mode", { simple: true });
  assert.equal(journalMode.toLowerCase(), "wal");

  const foreignKeys = db.pragma("foreign_keys", { simple: true });
  assert.equal(foreignKeys, 1);

  const busyTimeout = db.pragma("busy_timeout", { simple: true });
  assert.equal(busyTimeout, 5000);

  // Test cascade deletion: inserting check and child rows
  db.prepare(`
    INSERT INTO checks (id, status, language, created_at, updated_at, expires_at)
    VALUES ('chk-test-cascade', 'created', 'en', datetime('now'), datetime('now'), datetime('now', '+1 day'))
  `).run();

  db.prepare(`
    INSERT INTO check_inputs (check_id, type, value, created_at)
    VALUES ('chk-test-cascade', 'text', 'sample text', datetime('now'))
  `).run();

  db.prepare(`
    INSERT INTO entities (check_id, kind, value, source, confirmed)
    VALUES ('chk-test-cascade', 'domain', 'test.example', 'user', 1)
  `).run();

  db.prepare(`
    INSERT INTO agent_results (check_id, agent, round, kind, status, duration_ms)
    VALUES ('chk-test-cascade', 'message_analyst', 1, 'agent', 'ok', 100)
  `).run();

  db.prepare(`
    INSERT INTO reports (check_id, report_json, created_at)
    VALUES ('chk-test-cascade', '{"summary":"test"}', datetime('now'))
  `).run();

  db.prepare(`
    INSERT INTO check_events (check_id, type, created_at)
    VALUES ('chk-test-cascade', 'stage', datetime('now'))
  `).run();

  // Verify child rows exist
  assert.equal(db.prepare(`SELECT count(*) AS c FROM check_inputs WHERE check_id = 'chk-test-cascade'`).get().c, 1);
  assert.equal(db.prepare(`SELECT count(*) AS c FROM entities WHERE check_id = 'chk-test-cascade'`).get().c, 1);
  assert.equal(db.prepare(`SELECT count(*) AS c FROM agent_results WHERE check_id = 'chk-test-cascade'`).get().c, 1);
  assert.equal(db.prepare(`SELECT count(*) AS c FROM reports WHERE check_id = 'chk-test-cascade'`).get().c, 1);
  assert.equal(db.prepare(`SELECT count(*) AS c FROM check_events WHERE check_id = 'chk-test-cascade'`).get().c, 1);

  // Delete parent check -> all child rows must cascade delete
  db.prepare(`DELETE FROM checks WHERE id = 'chk-test-cascade'`).run();

  assert.equal(db.prepare(`SELECT count(*) AS c FROM check_inputs WHERE check_id = 'chk-test-cascade'`).get().c, 0);
  assert.equal(db.prepare(`SELECT count(*) AS c FROM entities WHERE check_id = 'chk-test-cascade'`).get().c, 0);
  assert.equal(db.prepare(`SELECT count(*) AS c FROM agent_results WHERE check_id = 'chk-test-cascade'`).get().c, 0);
  assert.equal(db.prepare(`SELECT count(*) AS c FROM reports WHERE check_id = 'chk-test-cascade'`).get().c, 0);
  assert.equal(db.prepare(`SELECT count(*) AS c FROM check_events WHERE check_id = 'chk-test-cascade'`).get().c, 0);

  db.close();
});

test("Database Migrations: Enum CHECK constraints match enums.js exactly", () => {
  if (fs.existsSync(TEST_MIGRATION_DB)) fs.unlinkSync(TEST_MIGRATION_DB);
  const db = getDb(TEST_MIGRATION_DB);

  const tables = db.prepare(`SELECT name, sql FROM sqlite_master WHERE type='table'`).all();
  const sqlByTable = Object.fromEntries(tables.map((t) => [t.name, t.sql]));

  // Helper extracting enum items from CHECK (col IN (...))
  function extractCheckEnum(sql, colName) {
    const re = new RegExp(`${colName}\\s+TEXT[^,)]*CHECK\\s*\\([^)]*${colName}\\s+IN\\s*\\(([^)]+)\\)`, "i");
    const m = sql.match(re);
    if (!m) return null;
    return m[1]
      .split(",")
      .map((s) => s.trim().replace(/^['"]|['"]$/g, ""))
      .sort();
  }

  // checks.status
  const checksStatus = extractCheckEnum(sqlByTable.checks, "status");
  assert.deepEqual(checksStatus, [...CHECK_STATUSES].sort());

  // checks.language
  const checksLang = extractCheckEnum(sqlByTable.checks, "language");
  assert.deepEqual(checksLang, [...LANGUAGES].sort());

  // check_inputs.type
  const inputTypes = extractCheckEnum(sqlByTable.check_inputs, "type");
  assert.deepEqual(inputTypes, [...INPUT_TYPES].sort());

  // entities.kind
  const entityKinds = extractCheckEnum(sqlByTable.entities, "kind");
  assert.deepEqual(entityKinds, [...ENTITY_KINDS].sort());

  // entities.source
  const entitySources = extractCheckEnum(sqlByTable.entities, "source");
  assert.deepEqual(entitySources, [...ENTITY_SOURCES].sort());

  // agent_results.agent
  const agentResultsAgent = extractCheckEnum(sqlByTable.agent_results, "agent");
  assert.deepEqual(agentResultsAgent, [...AGENT_NAMES].sort());

  // agent_results.status
  const agentResultsStatus = extractCheckEnum(sqlByTable.agent_results, "status");
  assert.deepEqual(agentResultsStatus, [...AGENT_STATUSES].sort());

  // feedback.verdict
  const feedbackVerdict = extractCheckEnum(sqlByTable.feedback, "verdict");
  assert.deepEqual(feedbackVerdict, [...FEEDBACK_VERDICTS].sort());

  db.close();
});

test("Database Migrations: L0 seed data preserves graph, feedback, and cache across migration 2, and migrations are idempotent", () => {
  const SEED_DB = "./data/test-seed.db";
  if (fs.existsSync(SEED_DB)) fs.unlinkSync(SEED_DB);

  // 1. Manually build L0 schema and seed rows
  const rawDb = new Database(SEED_DB);
  rawDb.exec(`
    CREATE TABLE schema_migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at TEXT NOT NULL
    );
  `);
  upL0(rawDb);
  rawDb.prepare(`INSERT INTO schema_migrations VALUES (1, '001_initial_l0_schema', datetime('now'))`).run();

  // Seed L0 rows
  rawDb.prepare(`
    INSERT INTO graph_nodes (id, kind, value, first_seen, report_count)
    VALUES ('node-1', 'domain', 'scammer.example', '2026-09-01T00:00:00.000Z', 5)
  `).run();

  rawDb.prepare(`
    INSERT INTO graph_nodes (id, kind, value, first_seen, report_count)
    VALUES ('node-2', 'upi', 'scammer@okaxis', '2026-09-01T00:00:00.000Z', 5)
  `).run();

  rawDb.prepare(`
    INSERT INTO graph_edges (id, node_a, node_b, check_ref, created_at)
    VALUES ('edge-1', 'node-1', 'node-2', 'chk-seed-1', '2026-09-01T00:00:00.000Z')
  `).run();

  rawDb.prepare(`
    INSERT INTO feedback (id, check_id, verdict, comment, created_at)
    VALUES ('fb-1', 'chk-seed-1', 'right', 'Great detection', '2026-09-02T00:00:00.000Z')
  `).run();

  rawDb.prepare(`
    INSERT INTO lookup_cache (key, result_json, fetched_at, ttl_seconds)
    VALUES ('cache-1', '{"ip":"1.2.3.4"}', '2026-10-20T00:00:00.000Z', 3600)
  `).run();

  rawDb.close();

  // 2. Open via getDb, running migration 2
  const migratedDb = getDb(SEED_DB);

  // Check version
  const versions = migratedDb.prepare(`SELECT version FROM schema_migrations ORDER BY version`).all();
  assert.deepEqual(versions.map((v) => v.version), [1, 2]);

  // Check graph_nodes preserved and last_seen populated
  const node = migratedDb.prepare(`SELECT * FROM graph_nodes WHERE value = 'scammer.example'`).get();
  assert.ok(node);
  assert.equal(typeof node.id, "number", "New node id must be integer");
  assert.equal(node.report_count, 5);
  assert.equal(node.last_seen, '2026-09-01T00:00:00.000Z');

  // Check graph_edges preserved with integer FKs and opaque check_ref
  const edge = migratedDb.prepare(`SELECT * FROM graph_edges`).get();
  assert.ok(edge);
  assert.equal(typeof edge.id, "number");
  assert.equal(edge.check_ref, "chk-seed-1");

  // Check feedback preserved with verdict 'right'
  const fb = migratedDb.prepare(`SELECT * FROM feedback`).get();
  assert.ok(fb);
  assert.equal(typeof fb.id, "number");
  assert.equal(fb.verdict, "right");
  assert.equal(fb.comment, "Great detection");

  // Check cache preserved with epoch integer fetched_at
  const cacheRow = migratedDb.prepare(`SELECT * FROM lookup_cache WHERE key = 'cache-1'`).get();
  assert.ok(cacheRow);
  assert.equal(typeof cacheRow.fetched_at, "number");

  // 3. Test idempotency: running migrations again changes nothing
  runMigrations(migratedDb);
  const versionsAgain = migratedDb.prepare(`SELECT version FROM schema_migrations ORDER BY version`).all();
  assert.deepEqual(versionsAgain.map((v) => v.version), [1, 2]);

  migratedDb.close();
});
