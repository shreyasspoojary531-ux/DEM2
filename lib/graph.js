/**
 * lib/graph.js
 *
 * Scam intelligence graph repository wrapper for Layer L2.
 *
 * Rules:
 * - Upserts and links entity nodes in `graph_nodes` and `graph_edges`.
 * - Validates write policy: only checks with risk_level === "high" and consent === true
 *   can be recorded into the scam graph.
 * - Allowed entity kinds for graph recording: domain, upi, phone, handle, company.
 * - checkRef is a SHA-256 hash (or hex string) of checkId; checkId is never stored as a foreign key in graph.
 * - Node values are normalized according to kind (domain -> normalizeDomain, upi -> normalizeUpi, etc.).
 * - Atomicity: linking all nodes from a report runs in a single transaction.
 */

import crypto from "node:crypto";
import { getDb, upsertGraphNode, addGraphEdge } from "./db/index.js";
import {
  normalizeDomain,
  normalizeUpi,
  normalizeHandle,
  normalizeCompany,
  isValidE164,
} from "./contracts/normalize.js";
import { parsePhoneNumberFromString } from "libphonenumber-js";

export const ALLOWED_GRAPH_KINDS = new Set(["domain", "upi", "phone", "handle", "company"]);

/**
 * Normalizes an identifier value based on its kind.
 *
 * @param {string} kind
 * @param {string} value
 * @returns {string | null} Normalized value or null if invalid
 */
export function normalizeGraphValue(kind, value) {
  if (typeof value !== "string" || !value.trim()) return null;
  const val = value.trim();

  switch (kind) {
    case "domain": {
      const norm = normalizeDomain(val);
      return norm || null;
    }
    case "upi": {
      const norm = normalizeUpi(val);
      return norm || null;
    }
    case "handle": {
      const norm = normalizeHandle(val);
      return norm || null;
    }
    case "company": {
      const norm = normalizeCompany(val);
      return norm || null;
    }
    case "phone": {
      if (isValidE164(val)) return val;
      const parsed = parsePhoneNumberFromString(val, "IN");
      if (parsed && parsed.isValid()) {
        return parsed.number;
      }
      return null;
    }
    default:
      return null;
  }
}

/**
 * Hashes checkId to produce an opaque checkRef.
 *
 * @param {string} checkId
 * @returns {string}
 */
export function computeCheckRef(checkId) {
  if (!checkId || typeof checkId !== "string") {
    throw new Error("checkId is required to compute checkRef");
  }
  return crypto.createHash("sha256").update(checkId.trim()).digest("hex").slice(0, 32);
}

/**
 * Upserts a graph node with value normalization.
 *
 * @param {string} kind
 * @param {string} value
 * @param {object} [options]
 * @param {string} [options.firstSeen]
 * @param {string} [options.lastSeen]
 * @param {number} [options.reportCount]
 * @param {object} [options.db]
 * @returns {object} The upserted GraphNode
 */
export function upsertNode(kind, value, { firstSeen, lastSeen, reportCount, db = getDb() } = {}) {
  if (!ALLOWED_GRAPH_KINDS.has(kind)) {
    throw new Error(`Entity kind '${kind}' is not allowed in scam graph`);
  }

  const normalizedValue = normalizeGraphValue(kind, value);
  if (!normalizedValue) {
    throw new Error(`Invalid or unparseable value for graph node of kind '${kind}': '${value}'`);
  }

  const now = new Date().toISOString();
  return upsertGraphNode({
    kind,
    value: normalizedValue,
    firstSeen: firstSeen || now,
    lastSeen: lastSeen || now,
    reportCount,
  }, db);
}

/**
 * Links a list of node IDs pairwise under checkRef.
 * Canonical ordering (nodeA < nodeB) and self-loop prevention are enforced by addGraphEdge.
 *
 * @param {number[]} nodeIds
 * @param {string} checkRef
 * @param {object} [options]
 * @param {object} [options.db]
 * @returns {Array<object>} Created graph edges
 */
export function link(nodeIds, checkRef, { db = getDb() } = {}) {
  if (!Array.isArray(nodeIds) || nodeIds.length < 2) {
    return [];
  }

  // Deduplicate and filter positive integer IDs
  const uniqueIds = Array.from(new Set(nodeIds.filter((id) => Number.isInteger(id) && id > 0)));
  if (uniqueIds.length < 2) {
    return [];
  }

  const edges = [];
  const checkEdgeStmt = db.prepare(`
    SELECT id FROM graph_edges WHERE node_a = ? AND node_b = ? AND check_ref = ?
  `);

  for (let i = 0; i < uniqueIds.length; i++) {
    for (let j = i + 1; j < uniqueIds.length; j++) {
      const nA = Math.min(uniqueIds[i], uniqueIds[j]);
      const nB = Math.max(uniqueIds[i], uniqueIds[j]);

      const existing = checkEdgeStmt.get(nA, nB, checkRef);
      if (!existing) {
        const edge = addGraphEdge({
          nodeA: nA,
          nodeB: nB,
          checkRef,
        }, db);
        edges.push(edge);
      }
    }
  }

  return edges;
}

/**
 * Looks up a graph node by kind and value, returning a GraphMatch contract shape.
 *
 * @param {string} kind
 * @param {string} value
 * @param {object} [options]
 * @param {object} [options.db]
 * @returns {import("./contracts/graph.js").GraphMatch}
 */
export function lookup(kind, value, { db = getDb() } = {}) {
  if (!ALLOWED_GRAPH_KINDS.has(kind)) {
    return {
      matched: false,
    };
  }

  const normalizedValue = normalizeGraphValue(kind, value);
  if (!normalizedValue) {
    return {
      matched: false,
    };
  }

  const nodeStmt = db.prepare(`SELECT * FROM graph_nodes WHERE kind = ? AND value = ?`);
  const row = nodeStmt.get(kind, normalizedValue);

  if (!row) {
    return {
      matched: false,
    };
  }

  // Count connected nodes in graph_edges
  const edgesStmt = db.prepare(`
    SELECT DISTINCT
      CASE WHEN node_a = ? THEN node_b ELSE node_a END AS connected_id
    FROM graph_edges
    WHERE node_a = ? OR node_b = ?
  `);
  const connectedRows = edgesStmt.all(row.id, row.id, row.id);

  return {
    matched: true,
    nodeId: row.id,
    kind: row.kind,
    value: row.value,
    reportCount: row.report_count,
    connectedNodesCount: connectedRows.length,
  };
}

/**
 * Records a report into the scam graph.
 *
 * Write policy:
 * - riskLevel must be "high".
 * - consent must be strictly true.
 * - Only identifiers with kinds in ALLOWED_GRAPH_KINDS are recorded.
 *
 * @param {object} params
 * @param {Array<{ kind: string, value: string }>} params.identifiers
 * @param {string} params.checkId
 * @param {string} params.riskLevel
 * @param {boolean} params.consent
 * @param {object} [options]
 * @param {object} [options.db]
 * @returns {{ recorded: boolean, reason?: string, nodeIds?: number[], edgeCount?: number }}
 */
export function recordReport({
  identifiers = [],
  checkId,
  riskLevel,
  consent,
}, { db = getDb() } = {}) {
  if (!checkId) {
    return { recorded: false, reason: "checkId is required" };
  }

  if (consent !== true) {
    return { recorded: false, reason: "User consent is required to record report in scam graph" };
  }

  if (riskLevel !== "high") {
    return { recorded: false, reason: `Only 'high' risk checks can be recorded into graph (got '${riskLevel}')` };
  }

  // Filter and normalize identifiers
  const validEntities = [];
  const seenKey = new Set();

  for (const item of identifiers) {
    if (!item || !ALLOWED_GRAPH_KINDS.has(item.kind)) continue;
    const norm = normalizeGraphValue(item.kind, item.value);
    if (!norm) continue;

    const key = `${item.kind}:${norm}`;
    if (!seenKey.has(key)) {
      seenKey.add(key);
      validEntities.push({ kind: item.kind, value: norm });
    }
  }

  if (validEntities.length === 0) {
    return { recorded: false, reason: "No valid graph identifiers provided" };
  }

  const checkRef = computeCheckRef(checkId);

  // Execute in single atomic transaction
  const tx = db.transaction(() => {
    const nodeIds = [];
    for (const ent of validEntities) {
      const node = upsertNode(ent.kind, ent.value, { db });
      nodeIds.push(node.id);
    }

    const createdEdges = link(nodeIds, checkRef, { db });
    return { nodeIds, edgeCount: createdEdges.length };
  });

  const { nodeIds, edgeCount } = tx();

  return {
    recorded: true,
    nodeIds,
    edgeCount,
  };
}
