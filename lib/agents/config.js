/**
 * Configuration constants for L4 Specialist Agents.
 * Frozen at load.
 */

export const AGENT_TIMEOUT_MS = 25000;
export const MAX_FLAGS_PER_AGENT = 20;
export const MAX_NEW_ENTITIES = 5;
export const ALLOWED_DISCOVERY_KINDS = Object.freeze(["domain", "handle", "company"]);
export const CLASSIFIER_HIGH_THRESHOLD = 0.80;

export const agentConfig = Object.freeze({
  AGENT_TIMEOUT_MS,
  MAX_FLAGS_PER_AGENT,
  MAX_NEW_ENTITIES,
  ALLOWED_DISCOVERY_KINDS,
  CLASSIFIER_HIGH_THRESHOLD,
});
