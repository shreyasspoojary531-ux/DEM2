import { EvidenceSchema } from "../../evidence.js";
import { FlagSchema } from "../../flag.js";
import { EntitySchema } from "../../entity.js";
import { AgentResultSchema } from "../../agent-result.js";
import { CheckSchema } from "../../check.js";
import { CheckSubmissionSchema, CheckInputRowSchema } from "../../submission.js";
import { ClassifierResultSchema } from "../../classifier-result.js";
import { ScoreResultSchema } from "../../score-result.js";
import { ReportSchema } from "../../report.js";
import { ProgressEventSchema, CheckEventRowSchema } from "../../events.js";
import { ApiErrorSchema } from "../../api-error.js";
import { FeedbackSchema } from "../../feedback.js";
import { GraphNodeSchema, GraphEdgeSchema, GraphMatchSchema } from "../../graph.js";
import { CaseFileSchema } from "../../case-file.js";
import { ToolResultSchema } from "../../tool-result.js";

export const invalidFixtures = [
  // 1. Evidence
  {
    contract: "Evidence",
    schema: EvidenceSchema,
    name: "evidence-javascript-url",
    data: {
      type: "url",
      value: "javascript:alert('pwned')",
    },
    expectedError: /URL evidence must be a valid HTTP or HTTPS URL/,
  },
  {
    contract: "Evidence",
    schema: EvidenceSchema,
    name: "evidence-quote-over-300-chars",
    data: {
      type: "quote",
      value: "A".repeat(301),
    },
    expectedError: /Quote evidence must not exceed 300 characters/,
  },
  {
    contract: "Evidence",
    schema: EvidenceSchema,
    name: "evidence-unknown-type",
    data: {
      type: "document",
      value: "file.pdf",
    },
    expectedError: /Invalid enum value/,
  },

  // 2. Flag
  {
    contract: "Flag",
    schema: FlagSchema,
    name: "flag-without-evidence",
    data: {
      id: "scholarship_fee_demand",
      title: "Fee Demand",
      severity: "high",
      explanation: "Demanded registration fee.",
      evidence: [],
    },
    expectedError: /Array must contain at least 1 element/,
  },
  {
    contract: "Flag",
    schema: FlagSchema,
    name: "flag-unknown-flag-id",
    data: {
      id: "invented_crypto_miner_flag",
      title: "Crypto Miner",
      severity: "high",
      explanation: "Invented scam flag.",
      evidence: [{ type: "quote", value: "run this miner" }],
    },
    expectedError: /Unknown flag id/,
  },
  {
    contract: "Flag",
    schema: FlagSchema,
    name: "flag-wrong-severity-for-id",
    data: {
      id: "scholarship_fee_demand", // Registry default is "high"
      title: "Fee Demand",
      severity: "low",
      explanation: "Demanded fee.",
      evidence: [{ type: "quote", value: "pay 500" }],
    },
    expectedError: /Flag severity mismatch for 'scholarship_fee_demand'/,
  },

  // 3. Entity
  {
    contract: "Entity",
    schema: EntitySchema,
    name: "entity-discovered-without-evidence",
    data: {
      checkId: "11111111-1111-4111-8111-111111111111",
      kind: "domain",
      value: "discovered.example",
      source: "discovered",
      discoveredBy: "website_forensics",
      round: 1,
      confirmed: true,
    },
    expectedError: /Discovered entities must include source evidence/,
  },
  {
    contract: "Entity",
    schema: EntitySchema,
    name: "entity-discovered-with-round-zero",
    data: {
      checkId: "11111111-1111-4111-8111-111111111111",
      kind: "domain",
      value: "discovered.example",
      source: "discovered",
      discoveredBy: "website_forensics",
      round: 0,
      confirmed: true,
      evidence: { type: "quote", value: "found on page" },
    },
    expectedError: /Discovered entities must have round 1 or 2/,
  },
  {
    contract: "Entity",
    schema: EntitySchema,
    name: "entity-user-with-round-one",
    data: {
      checkId: "11111111-1111-4111-8111-111111111111",
      kind: "upi",
      value: "user@bankhandle",
      source: "user",
      round: 1,
      confirmed: true,
    },
    expectedError: /Initial entities \(extracted, user\) must have round 0/,
  },
  {
    contract: "Entity",
    schema: EntitySchema,
    name: "entity-confirmed-missing",
    data: {
      checkId: "11111111-1111-4111-8111-111111111111",
      kind: "domain",
      value: "example.test",
      source: "user",
      round: 0,
      // confirmed missing
    },
    expectedError: /Required/,
  },
  {
    contract: "Entity",
    schema: EntitySchema,
    name: "entity-discovered-by-on-user-entity",
    data: {
      checkId: "11111111-1111-4111-8111-111111111111",
      kind: "domain",
      value: "example.test",
      source: "user",
      discoveredBy: "website_forensics",
      round: 0,
      confirmed: true,
    },
    expectedError: /Non-discovered entities must not have discoveredBy set/,
  },
  {
    contract: "Entity",
    schema: EntitySchema,
    name: "entity-discovered-invalid-kind-phone",
    data: {
      checkId: "11111111-1111-4111-8111-111111111111",
      kind: "phone",
      value: "+919876543210",
      source: "discovered",
      discoveredBy: "website_forensics",
      round: 1,
      confirmed: true,
      evidence: { type: "quote", value: "call +919876543210" },
    },
    expectedError: /Discovered entities may only be of kind 'domain', 'handle', or 'company'/,
  },
  {
    contract: "Entity",
    schema: EntitySchema,
    name: "entity-upi-value-in-phone",
    data: {
      checkId: "11111111-1111-4111-8111-111111111111",
      kind: "phone",
      value: "merchant@okaxis",
      source: "user",
      round: 0,
      confirmed: true,
    },
    expectedError: /Invalid phone entity value/,
  },
  {
    contract: "Entity",
    schema: EntitySchema,
    name: "entity-url-as-domain-entity",
    data: {
      checkId: "11111111-1111-4111-8111-111111111111",
      kind: "domain",
      value: "https://x.test/path",
      source: "user",
      round: 0,
      confirmed: true,
    },
    expectedError: /Invalid domain entity value/,
  },

  // 4. AgentResult
  {
    contract: "AgentResult",
    schema: AgentResultSchema,
    name: "agent-result-duplicate-flag-ids",
    data: {
      checkId: "11111111-1111-4111-8111-111111111111",
      agent: "message_analyst",
      kind: "agent",
      round: 1,
      status: "ok",
      flags: [
        {
          id: "scholarship_fee_demand",
          title: "Fee demand 1",
          severity: "high",
          explanation: "Explanation 1",
          evidence: [{ type: "quote", value: "pay 500" }],
        },
        {
          id: "scholarship_fee_demand",
          title: "Fee demand duplicate",
          severity: "high",
          explanation: "Explanation 2",
          evidence: [{ type: "quote", value: "pay 1000" }],
        },
      ],
      verified: [],
      newEntities: [],
      processedEntities: [],
      unchecked: [],
      manualChecks: [],
      durationMs: 100,
    },
    expectedError: /Duplicate flag id 'scholarship_fee_demand' found in AgentResult/,
  },
  {
    contract: "AgentResult",
    schema: AgentResultSchema,
    name: "agent-result-wrong-agent-flag",
    data: {
      checkId: "11111111-1111-4111-8111-111111111111",
      agent: "message_analyst",
      kind: "agent",
      round: 1,
      status: "ok",
      flags: [
        {
          id: "domain_new", // Emitter is website_forensics, not message_analyst
          title: "New Domain",
          severity: "medium",
          explanation: "Domain registered recently",
          evidence: [{ type: "url", value: "https://rdap.org.example" }],
        },
      ],
      verified: [],
      newEntities: [],
      processedEntities: [],
      unchecked: [],
      manualChecks: [],
      durationMs: 100,
    },
    expectedError: /Agent 'message_analyst' is not authorized to emit flag 'domain_new'/,
  },
  {
    contract: "AgentResult",
    schema: AgentResultSchema,
    name: "agent-result-missing-check-id",
    data: {
      agent: "message_analyst",
      kind: "agent",
      round: 1,
      status: "ok",
      flags: [],
      verified: [],
      newEntities: [],
      processedEntities: [],
      unchecked: [],
      manualChecks: [],
      durationMs: 100,
    },
    expectedError: /Required/,
  },
  {
    contract: "AgentResult",
    schema: AgentResultSchema,
    name: "agent-result-unknown-agent-name",
    data: {
      checkId: "11111111-1111-4111-8111-111111111111",
      agent: "arbitrary_external_bot",
      kind: "agent",
      round: 1,
      status: "ok",
      flags: [],
      verified: [],
      newEntities: [],
      processedEntities: [],
      unchecked: [],
      manualChecks: [],
      durationMs: 100,
    },
    expectedError: /Invalid enum value/,
  },
  {
    contract: "AgentResult",
    schema: AgentResultSchema,
    name: "agent-result-could-not-check-without-reason",
    data: {
      checkId: "11111111-1111-4111-8111-111111111111",
      agent: "website_forensics",
      kind: "check",
      round: 1,
      status: "could_not_check",
      flags: [],
      verified: [],
      newEntities: [],
      processedEntities: [],
      unchecked: [],
      manualChecks: [],
      durationMs: 100,
      // reason missing
    },
    expectedError: /AgentResult with status 'could_not_check' requires a non-empty reason/,
  },
  {
    contract: "AgentResult",
    schema: AgentResultSchema,
    name: "agent-result-skipped-with-flags",
    data: {
      checkId: "11111111-1111-4111-8111-111111111111",
      agent: "official_verifier",
      kind: "check",
      round: 1,
      status: "skipped",
      reason: "No portal link",
      flags: [
        {
          id: "not_on_official_portal",
          title: "Not On Portal",
          severity: "medium",
          explanation: "Not listed",
          evidence: [{ type: "url", value: "https://portal.gov.example" }],
        },
      ],
      verified: [],
      newEntities: [],
      processedEntities: [],
      unchecked: [],
      manualChecks: [],
      durationMs: 100,
    },
    expectedError: /AgentResult with status 'skipped' must have empty flags array/,
  },
  {
    contract: "AgentResult",
    schema: AgentResultSchema,
    name: "agent-result-six-new-entities",
    data: {
      checkId: "11111111-1111-4111-8111-111111111111",
      agent: "message_analyst",
      kind: "agent",
      round: 1,
      status: "ok",
      flags: [],
      verified: [],
      newEntities: [
        { kind: "domain", value: "d1.example", evidence: { type: "quote", value: "link1" } },
        { kind: "domain", value: "d2.example", evidence: { type: "quote", value: "link2" } },
        { kind: "domain", value: "d3.example", evidence: { type: "quote", value: "link3" } },
        { kind: "domain", value: "d4.example", evidence: { type: "quote", value: "link4" } },
        { kind: "domain", value: "d5.example", evidence: { type: "quote", value: "link5" } },
        { kind: "domain", value: "d6.example", evidence: { type: "quote", value: "link6" } },
      ],
      processedEntities: [],
      unchecked: [],
      manualChecks: [],
      durationMs: 100,
    },
    expectedError: /Array must contain at most 5 element\(s\)/,
  },
  {
    contract: "AgentResult",
    schema: AgentResultSchema,
    name: "agent-result-manual-check-missing-url",
    data: {
      checkId: "11111111-1111-4111-8111-111111111111",
      agent: "message_analyst",
      kind: "agent",
      round: 1,
      status: "ok",
      flags: [],
      verified: [],
      newEntities: [],
      processedEntities: [],
      unchecked: [],
      manualChecks: [
        {
          label: "Missing URL field",
        },
      ],
      durationMs: 100,
    },
    expectedError: /Required/,
  },

  // 5. Check
  {
    contract: "Check",
    schema: CheckSchema,
    name: "check-score-out-of-range",
    data: {
      id: "11111111-1111-4111-8111-111111111111",
      status: "scoring",
      currentRound: 1,
      language: "en",
      score: 105,
      createdAt: "2026-10-20T00:00:00.000Z",
      updatedAt: "2026-10-20T00:00:00.000Z",
      expiresAt: "2026-10-21T00:00:00.000Z",
    },
    expectedError: /Number must be less than or equal to 100/,
  },
  {
    contract: "Check",
    schema: CheckSchema,
    name: "check-invalid-status-enum",
    data: {
      id: "11111111-1111-4111-8111-111111111111",
      status: "finished", // Invalid status enum
      createdAt: "2026-10-20T00:00:00.000Z",
      updatedAt: "2026-10-20T00:00:00.000Z",
      expiresAt: "2026-10-21T00:00:00.000Z",
    },
    expectedError: /Invalid enum value/,
  },
  {
    contract: "Check",
    schema: CheckSchema,
    name: "check-invalid-uuid-id",
    data: {
      id: "not-a-valid-uuid",
      status: "created",
      createdAt: "2026-10-20T00:00:00.000Z",
      updatedAt: "2026-10-20T00:00:00.000Z",
      expiresAt: "2026-10-21T00:00:00.000Z",
    },
    expectedError: /Invalid uuid/,
  },

  // 6. CheckSubmission
  {
    contract: "CheckSubmission",
    schema: CheckSubmissionSchema,
    name: "submission-no-inputs-at-all",
    data: {
      language: "en",
      consent: true,
    },
    expectedError: /At least one primary input \(text, images, or url\) must be provided/,
  },
  {
    contract: "CheckSubmission",
    schema: CheckSubmissionSchema,
    name: "submission-consent-false",
    data: {
      text: "Opportunity text",
      language: "en",
      consent: false,
    },
    expectedError: /Consent must be explicitly set to true/,
  },
  {
    contract: "CheckSubmission",
    schema: CheckSubmissionSchema,
    name: "submission-text-over-10k-chars",
    data: {
      text: "X".repeat(10001),
      language: "en",
      consent: true,
    },
    expectedError: /Text must not exceed 10,000 characters/,
  },
  {
    contract: "CheckSubmission",
    schema: CheckSubmissionSchema,
    name: "submission-sixth-image",
    data: {
      images: [
        { filename: "img1.png", mimeType: "image/png", sizeBytes: 1000 },
        { filename: "img2.png", mimeType: "image/png", sizeBytes: 1000 },
        { filename: "img3.png", mimeType: "image/png", sizeBytes: 1000 },
        { filename: "img4.png", mimeType: "image/png", sizeBytes: 1000 },
        { filename: "img5.png", mimeType: "image/png", sizeBytes: 1000 },
        { filename: "img6.png", mimeType: "image/png", sizeBytes: 1000 },
      ],
      consent: true,
    },
    expectedError: /At most 5 images allowed/,
  },
  {
    contract: "CheckSubmission",
    schema: CheckSubmissionSchema,
    name: "submission-gif-image",
    data: {
      images: [
        { filename: "anim.gif", mimeType: "image/gif", sizeBytes: 1000 },
      ],
      consent: true,
    },
    expectedError: /Invalid enum value/,
  },

  // 7. CheckInputRow
  {
    contract: "CheckInputRow",
    schema: CheckInputRowSchema,
    name: "input-row-invalid-type",
    data: {
      checkId: "11111111-1111-4111-8111-111111111111",
      type: "audio_clip",
      value: "audio.mp3",
      createdAt: "2026-10-20T00:00:00.000Z",
    },
    expectedError: /Invalid enum value/,
  },
  {
    contract: "CheckInputRow",
    schema: CheckInputRowSchema,
    name: "input-row-non-uuid-check-id",
    data: {
      checkId: "12345",
      type: "text",
      value: "text",
      createdAt: "2026-10-20T00:00:00.000Z",
    },
    expectedError: /Invalid uuid/,
  },
  {
    contract: "CheckInputRow",
    schema: CheckInputRowSchema,
    name: "input-row-negative-size-bytes",
    data: {
      checkId: "11111111-1111-4111-8111-111111111111",
      type: "image",
      sizeBytes: -50,
      createdAt: "2026-10-20T00:00:00.000Z",
    },
    expectedError: /Number must be greater than 0/,
  },

  // 8. ClassifierResult
  {
    contract: "ClassifierResult",
    schema: ClassifierResultSchema,
    name: "classifier-probability-over-one",
    data: {
      probability: 1.5,
      label: "suspicious",
    },
    expectedError: /Probability must be <= 1/,
  },
  {
    contract: "ClassifierResult",
    schema: ClassifierResultSchema,
    name: "classifier-probability-negative",
    data: {
      probability: -0.1,
      label: "benign",
    },
    expectedError: /Probability must be >= 0/,
  },
  {
    contract: "ClassifierResult",
    schema: ClassifierResultSchema,
    name: "classifier-invalid-label",
    data: {
      probability: 0.5,
      label: "malicious",
    },
    expectedError: /Invalid enum value/,
  },

  // 9. ScoreResult
  {
    contract: "ScoreResult",
    schema: ScoreResultSchema,
    name: "score-result-negative-score",
    data: {
      score: -5,
      riskLevel: "low",
      confidence: "low",
      eligibleAgentsCount: 1,
      completedAgentsCount: 1,
    },
    expectedError: /Number must be greater than or equal to 0/,
  },
  {
    contract: "ScoreResult",
    schema: ScoreResultSchema,
    name: "score-result-invalid-risk-level",
    data: {
      score: 50,
      riskLevel: "safe", // "safe" is strictly forbidden by non-negotiable rules
      confidence: "high",
      eligibleAgentsCount: 1,
      completedAgentsCount: 1,
    },
    expectedError: /Invalid enum value/,
  },
  {
    contract: "ScoreResult",
    schema: ScoreResultSchema,
    name: "score-result-unknown-key",
    data: {
      score: 50,
      riskLevel: "medium",
      confidence: "high",
      eligibleAgentsCount: 1,
      completedAgentsCount: 1,
      rogueProperty: "violation",
    },
    expectedError: /Unrecognized key/,
  },

  // 10. Report
  {
    contract: "Report",
    schema: ReportSchema,
    name: "report-empty-summary",
    data: {
      id: "33333333-3333-4333-8333-333333333333",
      checkId: "11111111-1111-4111-8111-111111111111",
      riskLevel: "high",
      confidence: "high",
      summary: "",
      explanation: "Explanation",
      createdAt: "2026-10-20T00:00:00.000Z",
    },
    expectedError: /String must contain at least 1 character/,
  },
  {
    contract: "Report",
    schema: ReportSchema,
    name: "report-invalid-risk-level-safe",
    data: {
      id: "33333333-3333-4333-8333-333333333333",
      checkId: "11111111-1111-4111-8111-111111111111",
      riskLevel: "safe",
      confidence: "high",
      summary: "Looks safe",
      explanation: "No risk",
      createdAt: "2026-10-20T00:00:00.000Z",
    },
    expectedError: /Invalid enum value/,
  },
  {
    contract: "Report",
    schema: ReportSchema,
    name: "report-non-uuid-id",
    data: {
      id: "invalid-id",
      checkId: "11111111-1111-4111-8111-111111111111",
      riskLevel: "high",
      confidence: "high",
      summary: "Summary text",
      explanation: "Explanation",
      createdAt: "2026-10-20T00:00:00.000Z",
    },
    expectedError: /Invalid uuid/,
  },

  // 11. ProgressEvent & CheckEventRow
  {
    contract: "ProgressEvent",
    schema: ProgressEventSchema,
    name: "event-unknown-type",
    data: {
      type: "unrecognized_event",
      stage: "started",
    },
    expectedError: /Invalid discriminator value/,
  },
  {
    contract: "ProgressEvent",
    schema: ProgressEventSchema,
    name: "event-error-invalid-code",
    data: {
      type: "error",
      code: "UNKNOWN_CUSTOM_CODE",
      message: "An error occurred",
    },
    expectedError: /Invalid enum value/,
  },
  {
    contract: "CheckEventRow",
    schema: CheckEventRowSchema,
    name: "event-row-invalid-type",
    data: {
      checkId: "11111111-1111-4111-8111-111111111111",
      type: "custom_type",
      createdAt: "2026-10-20T00:00:00.000Z",
    },
    expectedError: /Invalid enum value/,
  },

  // 12. ApiError
  {
    contract: "ApiError",
    schema: ApiErrorSchema,
    name: "api-error-invalid-code",
    data: {
      code: "STATUS_500",
      message: "Server error",
    },
    expectedError: /Invalid enum value/,
  },
  {
    contract: "ApiError",
    schema: ApiErrorSchema,
    name: "api-error-empty-message",
    data: {
      code: "BAD_REQUEST",
      message: "",
    },
    expectedError: /String must contain at least 1 character/,
  },
  {
    contract: "ApiError",
    schema: ApiErrorSchema,
    name: "api-error-unknown-field",
    data: {
      code: "NOT_FOUND",
      message: "Not found",
      stack: "Error trace",
    },
    expectedError: /Unrecognized key/,
  },

  // 13. Feedback
  {
    contract: "Feedback",
    schema: FeedbackSchema,
    name: "feedback-invalid-verdict",
    data: {
      verdict: "helpful", // Must be "right" | "wrong"
      riskLevelShown: "high",
    },
    expectedError: /Invalid enum value/,
  },
  {
    contract: "Feedback",
    schema: FeedbackSchema,
    name: "feedback-comment-over-500-chars",
    data: {
      verdict: "wrong",
      riskLevelShown: "high",
      comment: "C".repeat(501),
    },
    expectedError: /Comment must not exceed 500 characters/,
  },
  {
    contract: "Feedback",
    schema: FeedbackSchema,
    name: "feedback-invalid-risk-level",
    data: {
      verdict: "right",
      riskLevelShown: "safe",
    },
    expectedError: /Invalid enum value/,
  },

  // 14. GraphNode, GraphEdge, GraphMatch
  {
    contract: "GraphNode",
    schema: GraphNodeSchema,
    name: "graph-node-invalid-kind",
    data: {
      kind: "bitcoin_wallet",
      value: "bc1q...",
      firstSeen: "2026-10-20T00:00:00.000Z",
      lastSeen: "2026-10-20T00:00:00.000Z",
    },
    expectedError: /Invalid enum value/,
  },
  {
    contract: "GraphEdge",
    schema: GraphEdgeSchema,
    name: "graph-edge-missing-check-ref",
    data: {
      nodeA: 1,
      nodeB: 2,
      createdAt: "2026-10-20T00:00:00.000Z",
    },
    expectedError: /Required/,
  },
  {
    contract: "GraphMatch",
    schema: GraphMatchSchema,
    name: "graph-match-unknown-field",
    data: {
      matched: true,
      extraScore: 100,
    },
    expectedError: /Unrecognized key/,
  },

  // 15. CaseFile
  {
    contract: "CaseFile",
    schema: CaseFileSchema,
    name: "case-file-missing-check",
    data: {
      inputs: [],
      entities: [],
      findings: [],
      events: [],
      control: {},
    },
    expectedError: /Required/,
  },
  {
    contract: "CaseFile",
    schema: CaseFileSchema,
    name: "case-file-invalid-check-status",
    data: {
      check: {
        id: "11111111-1111-4111-8111-111111111111",
        status: "processing", // Not valid status
        createdAt: "2026-10-20T00:00:00.000Z",
        updatedAt: "2026-10-20T00:00:00.000Z",
        expiresAt: "2026-10-21T00:00:00.000Z",
      },
      inputs: [],
      entities: [],
      findings: [],
      events: [],
      control: { processedEntitiesByAgent: {} },
    },
    expectedError: /Invalid enum value/,
  },
  {
    contract: "CaseFile",
    schema: CaseFileSchema,
    name: "case-file-cross-case-checkid-mismatch",
    data: {
      check: {
        id: "11111111-1111-4111-8111-111111111111",
        status: "created",
        createdAt: "2026-10-20T00:00:00.000Z",
        updatedAt: "2026-10-20T00:00:00.000Z",
        expiresAt: "2026-10-21T00:00:00.000Z",
      },
      inputs: [
        {
          id: 1,
          checkId: "22222222-2222-4222-8222-222222222222", // Mismatched checkId
          type: "text",
          value: "test",
          createdAt: "2026-10-20T00:00:00.000Z",
        },
      ],
      entities: [],
      findings: [],
      events: [],
      control: { processedEntitiesByAgent: {} },
    },
    expectedError: /Input row checkId '22222222-2222-4222-8222-222222222222' does not match check.id/,
  },
  {
    contract: "CaseFile",
    schema: CaseFileSchema,
    name: "case-file-duplicate-agent-round",
    data: {
      check: {
        id: "11111111-1111-4111-8111-111111111111",
        status: "investigating",
        currentRound: 1,
        createdAt: "2026-10-20T00:00:00.000Z",
        updatedAt: "2026-10-20T00:00:00.000Z",
        expiresAt: "2026-10-21T00:00:00.000Z",
      },
      inputs: [],
      entities: [],
      findings: [
        {
          checkId: "11111111-1111-4111-8111-111111111111",
          agent: "message_analyst",
          kind: "agent",
          round: 1,
          status: "ok",
          flags: [],
          verified: [],
          newEntities: [],
          processedEntities: [],
          unchecked: [],
          manualChecks: [],
          durationMs: 100,
        },
        {
          checkId: "11111111-1111-4111-8111-111111111111",
          agent: "message_analyst",
          kind: "agent",
          round: 1,
          status: "ok",
          flags: [],
          verified: [],
          newEntities: [],
          processedEntities: [],
          unchecked: [],
          manualChecks: [],
          durationMs: 100,
        },
      ],
      events: [],
      control: { processedEntitiesByAgent: {} },
    },
    expectedError: /Duplicate finding for agent 'message_analyst' in round 1/,
  },
  {
    contract: "AgentResult",
    schema: AgentResultSchema,
    name: "agent-result-kind-set-to-agent-name",
    data: {
      checkId: "11111111-1111-4111-8111-111111111111",
      agent: "message_analyst",
      kind: "message_analyst", // Invalid kind! Must be "check" | "llm_call" | "agent"
      round: 1,
      status: "ok",
      flags: [],
      verified: [],
      newEntities: [],
      processedEntities: [],
      unchecked: [],
      manualChecks: [],
      durationMs: 100,
    },
    expectedError: /Invalid enum value/,
  },
  {
    contract: "CaseFile",
    schema: CaseFileSchema,
    name: "case-file-processed-entities-mismatch",
    data: {
      check: {
        id: "11111111-1111-4111-8111-111111111111",
        status: "investigating",
        currentRound: 1,
        createdAt: "2026-10-20T00:00:00.000Z",
        updatedAt: "2026-10-20T00:00:00.000Z",
        expiresAt: "2026-10-21T00:00:00.000Z",
      },
      inputs: [],
      entities: [],
      findings: [
        {
          checkId: "11111111-1111-4111-8111-111111111111",
          agent: "website_forensics",
          kind: "check",
          round: 1,
          status: "ok",
          flags: [],
          verified: [],
          newEntities: [],
          processedEntities: ["domain:scam.example"],
          unchecked: [],
          manualChecks: [],
          durationMs: 100,
        },
      ],
      events: [],
      control: {
        processedEntitiesByAgent: {
          website_forensics: ["domain:different.example"], // Mismatch with findings!
        },
      },
    },
    expectedError: /does not match union of processedEntities from findings/,
  },
  {
    contract: "CaseFile",
    schema: CaseFileSchema,
    name: "case-file-unrecognized-property",
    data: {
      check: {
        id: "11111111-1111-4111-8111-111111111111",
        status: "created",
        createdAt: "2026-10-20T00:00:00.000Z",
        updatedAt: "2026-10-20T00:00:00.000Z",
        expiresAt: "2026-10-21T00:00:00.000Z",
      },
      inputs: [],
      entities: [],
      findings: [],
      events: [],
      control: { processedEntitiesByAgent: {} },
      extraMetadata: "not allowed in strict schema",
    },
    expectedError: /Unrecognized key/,
  },

  // 15. ToolResult
  {
    contract: "ToolResult",
    schema: ToolResultSchema,
    name: "tool-result-invalid-error-code",
    data: {
      ok: false,
      error: {
        code: "UNKNOWN_CODE",
        message: "Something broke",
      },
    },
    expectedError: /Invalid enum value/,
  },
  {
    contract: "ToolResult",
    schema: ToolResultSchema,
    name: "tool-result-empty-error-message",
    data: {
      ok: false,
      error: {
        code: "TIMEOUT",
        message: "",
      },
    },
    expectedError: /Error message must not be empty/,
  },
  {
    contract: "ToolResult",
    schema: ToolResultSchema,
    name: "tool-result-success-missing-cached-boolean",
    data: {
      ok: true,
      data: { result: "some data" },
      fetchedAt: "2026-10-20T12:00:00.000Z",
    },
    expectedError: /Required/,
  },
  {
    contract: "ToolResult",
    schema: ToolResultSchema,
    name: "tool-result-success-invalid-fetched-at",
    data: {
      ok: true,
      data: { result: "some data" },
      cached: false,
      fetchedAt: "not-a-datetime",
    },
    expectedError: /Invalid datetime/,
  },
];
