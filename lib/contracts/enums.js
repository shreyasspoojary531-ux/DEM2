/**
 * Single source of truth for all domain enums.
 * Strictly mirrors docs/contracts.md section 2.
 */

export const CHECK_STATUSES = [
  "created",
  "extracting",
  "awaiting_confirmation",
  "investigating",
  "scoring",
  "report_ready",
  "failed",
];

export const ENTITY_KINDS = [
  "domain",
  "url",
  "upi",
  "email",
  "phone",
  "company",
  "handle",
  "amount",
  "youtube_url",
];

export const ENTITY_SOURCES = [
  "extracted",
  "user",
  "discovered",
];

export const INPUT_TYPES = [
  "text",
  "image",
  "url",
  "upi",
  "company",
  "handle",
  "phone",
  "youtube_url",
];

export const AGENT_NAMES = [
  "message_analyst",
  "website_forensics",
  "official_verifier",
  "reputation_osint",
  "payment_entity",
  "classifier_client",
];

export const AGENT_KINDS = [
  "check",
  "llm_call",
  "agent",
];

export const AGENT_STATUSES = [
  "ok",
  "skipped",
  "could_not_check",
];

export const SEVERITIES = [
  "low",
  "medium",
  "high",
];

export const RISK_LEVELS = [
  "low",
  "medium",
  "high",
  "cannot_verify",
];

export const CONFIDENCE_LEVELS = [
  "low",
  "medium",
  "high",
];

export const SCAM_TYPES = [
  "scholarship_scam",
  "recruitment_fraud",
  "task_scam",
  "mule_solicitation",
  "contest_fraud",
  "loan_scam",
  "generic_suspicious",
  "unknown",
];

export const LANGUAGES = [
  "en",
  "hi",
];

export const API_ERROR_CODES = [
  "BAD_REQUEST",
  "NOT_FOUND",
  "RATE_LIMITED",
  "CHECK_EXPIRED",
  "CHECK_FAILED",
  "INTERNAL_ERROR",
];

export const EVENT_TYPES = [
  "stage",
  "round",
  "agent",
  "complete",
  "error",
];

export const FEEDBACK_VERDICTS = [
  "right",
  "wrong",
];

export const TOOL_ERROR_CODES = [
  "TIMEOUT",
  "NETWORK",
  "RATE_LIMITED",
  "UPSTREAM_ERROR",
  "INVALID_INPUT",
  "BLOCKED",
  "NO_KEY",
  "AUTH",
  "BUDGET_EXCEEDED",
  "PARSE_ERROR",
];
