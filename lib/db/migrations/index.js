import * as m001 from "./001_initial_l0_schema.js";
import * as m002 from "./002_target_l1_schema.js";
import * as m003 from "./003_add_classifier_result_to_agent_results.js";

export const MIGRATIONS = [
  { version: 1, name: m001.name, up: m001.up },
  { version: 2, name: m002.name, up: m002.up },
  { version: 3, name: m003.name, up: m003.up },
];

/**
 * Runs all pending migrations forward in sequence.
 * Tracks applied migrations in `schema_migrations`.
 * Safe to run multiple times (idempotent).
 * @param {import("better-sqlite3").Database} db
 */
export function runMigrations(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at TEXT NOT NULL
    );
  `);

  const appliedRows = db.prepare(`SELECT version FROM schema_migrations`).all();
  const appliedVersions = new Set(appliedRows.map((r) => r.version));

  for (const migration of MIGRATIONS) {
    if (!appliedVersions.has(migration.version)) {
      // Run each migration inside an explicit transaction
      const runTx = db.transaction(() => {
        migration.up(db);
        db.prepare(
          `INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, datetime('now'))`
        ).run(migration.version, migration.name);
      });
      runTx();
    }
  }
}
