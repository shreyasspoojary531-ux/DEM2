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

export const validFixtures = [
  // Evidence
  {
    contract: "Evidence",
    schema: EvidenceSchema,
    name: "valid-quote-evidence",
    data: {
      type: "quote",
      value: "Selected candidates must pay a refundable training security deposit of Rs 2500.",
    },
  },
  {
    contract: "Evidence",
    schema: EvidenceSchema,
    name: "valid-url-evidence",
    data: {
      type: "url",
      value: "https://rdap.org/domain/scholarship-portal.example",
    },
  },

  // Flag
  {
    contract: "Flag",
    schema: FlagSchema,
    name: "valid-fee-flag",
    data: {
      id: "scholarship_fee_demand",
      title: "Scholarship Upfront Fee Demand",
      severity: "high",
      explanation: "A scholarship program demanded an upfront registration fee before release.",
      evidence: [
        {
          type: "quote",
          value: "Pay 500 rupees verification fee to activate scholarship disbursement",
        },
      ],
    },
  },
  {
    contract: "Flag",
    schema: FlagSchema,
    name: "valid-urgency-flag",
    data: {
      id: "urgency_pressure",
      title: "Urgency Pressure",
      severity: "low",
      explanation: "The offer demands payment within 2 hours or the seat is cancelled.",
      evidence: [
        {
          type: "quote",
          value: "Hurry! Offer valid only for 2 hours.",
        },
      ],
    },
  },

  // Entity
  {
    contract: "Entity",
    schema: EntitySchema,
    name: "valid-user-entity",
    data: {
      id: 1,
      checkId: "11111111-1111-4111-8111-111111111111",
      kind: "domain",
      value: "opportunity.example",
      source: "user",
      round: 0,
      confirmed: true,
    },
  },
  {
    contract: "Entity",
    schema: EntitySchema,
    name: "valid-discovered-entity",
    data: {
      id: 2,
      checkId: "11111111-1111-4111-8111-111111111111",
      kind: "company",
      value: "Apex Digital Solutions",
      source: "discovered",
      discoveredBy: "website_forensics",
      round: 1,
      confirmed: true,
      evidence: {
        type: "quote",
        value: "Copyright 2026 Apex Digital Solutions",
      },
    },
  },
  {
    contract: "Entity",
    schema: EntitySchema,
    name: "valid-upi-entity",
    data: {
      id: 3,
      checkId: "11111111-1111-4111-8111-111111111111",
      kind: "upi",
      value: "merchant.desk@okaxis",
      source: "user",
      round: 0,
      confirmed: true,
    },
  },
  {
    contract: "Entity",
    schema: EntitySchema,
    name: "valid-phone-entity",
    data: {
      id: 4,
      checkId: "11111111-1111-4111-8111-111111111111",
      kind: "phone",
      value: "+919876543210",
      source: "user",
      round: 0,
      confirmed: true,
    },
  },
  {
    contract: "Entity",
    schema: EntitySchema,
    name: "valid-youtube-url-entity",
    data: {
      id: 5,
      checkId: "11111111-1111-4111-8111-111111111111",
      kind: "youtube_url",
      value: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
      source: "user",
      round: 0,
      confirmed: true,
    },
  },

  // AgentResult
  {
    contract: "AgentResult",
    schema: AgentResultSchema,
    name: "valid-ok-agent-result",
    data: {
      id: 1,
      checkId: "11111111-1111-4111-8111-111111111111",
      agent: "message_analyst",
      kind: "agent",
      round: 1,
      status: "ok",
      flags: [
        {
          id: "scholarship_fee_demand",
          title: "Fee Demand Detected",
          severity: "high",
          explanation: "Candidate asked to pay 500 upfront.",
          evidence: [{ type: "quote", value: "Pay 500 registration fee" }],
        },
      ],
      verified: ["Message language analyzed"],
      newEntities: [
        {
          kind: "company",
          value: "Apex Digital Solutions",
          evidence: { type: "quote", value: "Apex Digital Solutions hiring team" },
        },
      ],
      processedEntities: ["domain:opportunity.example"],
      unchecked: [],
      manualChecks: [
        {
          label: "Verify scholarship portal",
          url: "https://scholarships.gov.in.example",
        },
      ],
      trace: [{ step: "analyzed text length", length: 150 }],
      notes: "Clear fee demand in first message.",
      durationMs: 420,
    },
  },
  {
    contract: "AgentResult",
    schema: AgentResultSchema,
    name: "valid-classifier-client-ok-agent-result",
    data: {
      id: 3,
      checkId: "11111111-1111-4111-8111-111111111111",
      agent: "classifier_client",
      kind: "check",
      round: 1,
      status: "ok",
      flags: [],
      verified: [],
      newEntities: [],
      processedEntities: [],
      unchecked: [],
      manualChecks: [],
      trace: [],
      notes: "Classifier model inference completed",
      durationMs: 45,
      classifierResult: {
        probability: 0.94,
        label: "suspicious",
        topTerms: ["registration fee", "deposit"],
        scamType: "scholarship_scam",
      },
    },
  },
  {
    contract: "AgentResult",
    schema: AgentResultSchema,
    name: "valid-skipped-agent-result",
    data: {
      id: 2,
      checkId: "11111111-1111-4111-8111-111111111111",
      agent: "official_verifier",
      kind: "check",
      round: 1,
      status: "skipped",
      reason: "No government scheme or institutional domain present to verify",
      flags: [],
      verified: [],
      newEntities: [],
      processedEntities: [],
      unchecked: [],
      manualChecks: [],
      trace: [],
      notes: "Deterministic check found no target",
      durationMs: 2,
    },
  },

  // Check
  {
    contract: "Check",
    schema: CheckSchema,
    name: "valid-created-check",
    data: {
      id: "11111111-1111-4111-8111-111111111111",
      status: "created",
      currentRound: 0,
      language: "en",
      createdAt: "2026-10-20T00:00:00.000Z",
      updatedAt: "2026-10-20T00:00:00.000Z",
      expiresAt: "2026-10-21T00:00:00.000Z",
    },
  },
  {
    contract: "Check",
    schema: CheckSchema,
    name: "valid-scored-check",
    data: {
      id: "22222222-2222-4222-8222-222222222222",
      status: "report_ready",
      currentRound: 1,
      language: "hi",
      riskLevel: "high",
      score: 85,
      confidence: "high",
      createdAt: "2026-10-20T00:00:00.000Z",
      updatedAt: "2026-10-20T00:05:00.000Z",
      expiresAt: "2026-10-21T00:00:00.000Z",
    },
  },

  // CheckSubmission & CheckInputRow
  {
    contract: "CheckSubmission",
    schema: CheckSubmissionSchema,
    name: "valid-submission-text-only",
    data: {
      text: "You have been selected for government scholarship. Please click link.",
      url: "https://apply-now.example",
      language: "en",
      consent: true,
    },
  },
  {
    contract: "CheckSubmission",
    schema: CheckSubmissionSchema,
    name: "valid-submission-with-images",
    data: {
      images: [
        {
          filename: "offer_letter.png",
          mimeType: "image/png",
          sizeBytes: 1048576,
        },
      ],
      language: "hi",
      consent: true,
    },
  },
  {
    contract: "CheckInputRow",
    schema: CheckInputRowSchema,
    name: "valid-input-row",
    data: {
      id: 1,
      checkId: "11111111-1111-4111-8111-111111111111",
      type: "text",
      value: "Selected candidate offer",
      createdAt: "2026-10-20T00:00:00.000Z",
    },
  },
  {
    contract: "CheckInputRow",
    schema: CheckInputRowSchema,
    name: "valid-image-input-row",
    data: {
      id: 2,
      checkId: "11111111-1111-4111-8111-111111111111",
      type: "image",
      filePath: "/uploads/chk_1/offer.png",
      mimeType: "image/png",
      sizeBytes: 204800,
      createdAt: "2026-10-20T00:00:00.000Z",
    },
  },

  // ClassifierResult
  {
    contract: "ClassifierResult",
    schema: ClassifierResultSchema,
    name: "valid-classifier-suspicious",
    data: {
      probability: 0.94,
      label: "suspicious",
      topTerms: ["registration fee", "refundable deposit", "whatsapp"],
      scamType: "scholarship_scam",
    },
  },
  {
    contract: "ClassifierResult",
    schema: ClassifierResultSchema,
    name: "valid-classifier-benign",
    data: {
      probability: 0.05,
      label: "benign",
      topTerms: ["interview scheduled", "official portal"],
      scamType: "unknown",
    },
  },

  // ScoreResult
  {
    contract: "ScoreResult",
    schema: ScoreResultSchema,
    name: "valid-score-high",
    data: {
      level: "high",
      score: 85,
      confidence: "high",
      completedCount: 4,
      eligibleCount: 4,
      completionRatio: 1.0,
      rulesFired: ["scholarship_fee_demand"],
      flagPoints: [
        {
          id: "scholarship_fee_demand",
          weight: 30,
          points: 30,
          status: "counted",
          agents: ["message_analyst"],
        },
      ],
      classifierPoints: 20,
      confidenceCapped: false,
      reasonCodes: [],
      fallbackWeightFlags: [],
    },
  },
  {
    contract: "ScoreResult",
    schema: ScoreResultSchema,
    name: "valid-score-cannot-verify",
    data: {
      level: "cannot_verify",
      score: 15,
      confidence: "low",
      completedCount: 1,
      eligibleCount: 4,
      completionRatio: 0.25,
      rulesFired: [],
      flagPoints: [],
      classifierPoints: 0,
      confidenceCapped: false,
      reasonCodes: [],
      fallbackWeightFlags: [],
    },
  },

  // Report
  {
    contract: "Report",
    schema: ReportSchema,
    name: "valid-report",
    data: {
      id: "33333333-3333-4333-8333-333333333333",
      checkId: "11111111-1111-4111-8111-111111111111",
      riskLevel: "high",
      confidence: "high",
      summary: "This offer shows major warning signs of an upfront fee scam.",
      flags: [
        {
          id: "scholarship_fee_demand",
          title: "Upfront Fee",
          severity: "high",
          explanation: "Fee requested before scholarship disbursement.",
          evidence: [{ type: "quote", value: "Pay 500 fee" }],
        },
      ],
      verifiedFindings: ["Official domain does not exist"],
      whatToVerifyNext: [
        {
          step: "Check National Scholarship Portal",
          description: "Verify if scheme is listed on official portal.",
          officialUrl: "https://scholarships.gov.in.example",
        },
      ],
      explanation: "Legitimate scholarships in India never demand an upfront processing fee.",
      createdAt: "2026-10-20T00:05:00.000Z",
    },
  },
  {
    contract: "Report",
    schema: ReportSchema,
    name: "valid-report-cannot-verify",
    data: {
      id: "44444444-4444-4444-8444-444444444444",
      checkId: "22222222-2222-4222-8222-222222222222",
      riskLevel: "cannot_verify",
      confidence: "low",
      summary: "We could not verify this offer due to insufficient details.",
      flags: [],
      verifiedFindings: [],
      whatToVerifyNext: [
        {
          step: "Request official email",
          description: "Ask the sender to contact you from their corporate email domain.",
        },
      ],
      explanation: "No website, official company name, or verifiable payment details were provided.",
      createdAt: "2026-10-20T00:05:00.000Z",
    },
  },

  // ProgressEvent & CheckEventRow
  {
    contract: "ProgressEvent",
    schema: ProgressEventSchema,
    name: "valid-agent-event",
    data: {
      type: "agent",
      round: 1,
      agent: "message_analyst",
      status: "completed",
    },
  },
  {
    contract: "ProgressEvent",
    schema: ProgressEventSchema,
    name: "valid-error-event",
    data: {
      type: "error",
      code: "BAD_REQUEST",
      message: "At least one input required",
    },
  },
  {
    contract: "CheckEventRow",
    schema: CheckEventRowSchema,
    name: "valid-event-row",
    data: {
      id: 1,
      checkId: "11111111-1111-4111-8111-111111111111",
      round: 1,
      type: "agent",
      agent: "message_analyst",
      status: "completed",
      summary: "Message Analyst completed with 1 flag",
      createdAt: "2026-10-20T00:02:00.000Z",
    },
  },
  {
    contract: "CheckEventRow",
    schema: CheckEventRowSchema,
    name: "valid-stage-event-row",
    data: {
      id: 2,
      checkId: "11111111-1111-4111-8111-111111111111",
      round: 0,
      type: "stage",
      summary: "Extraction started",
      createdAt: "2026-10-20T00:00:05.000Z",
    },
  },

  // ApiError
  {
    contract: "ApiError",
    schema: ApiErrorSchema,
    name: "valid-api-error-rate-limit",
    data: {
      code: "RATE_LIMITED",
      message: "Too many checks created from this IP. Please wait before retrying.",
    },
  },
  {
    contract: "ApiError",
    schema: ApiErrorSchema,
    name: "valid-api-error-not-found",
    data: {
      code: "NOT_FOUND",
      message: "Check id not found or has expired.",
      details: { checkId: "11111111-1111-4111-8111-111111111111" },
    },
  },

  // Feedback
  {
    contract: "Feedback",
    schema: FeedbackSchema,
    name: "valid-feedback-right",
    data: {
      id: 1,
      checkId: "11111111-1111-4111-8111-111111111111",
      verdict: "right",
      riskLevelShown: "high",
      comment: "Accurate assessment, they blocked me after asking about registration fees.",
      createdAt: "2026-10-20T00:10:00.000Z",
    },
  },
  {
    contract: "Feedback",
    schema: FeedbackSchema,
    name: "valid-feedback-wrong-anonymous",
    data: {
      verdict: "wrong",
      riskLevelShown: "cannot_verify",
      comment: null,
    },
  },

  // GraphNode, GraphEdge, GraphMatch
  {
    contract: "GraphNode",
    schema: GraphNodeSchema,
    name: "valid-graph-node",
    data: {
      id: 1,
      kind: "upi",
      value: "scammer@bankhandle",
      firstSeen: "2026-09-01T10:00:00.000Z",
      lastSeen: "2026-10-20T00:00:00.000Z",
      reportCount: 5,
    },
  },
  {
    contract: "GraphEdge",
    schema: GraphEdgeSchema,
    name: "valid-graph-edge",
    data: {
      id: 1,
      nodeA: 1,
      nodeB: 2,
      checkRef: "11111111-1111-4111-8111-111111111111",
      createdAt: "2026-10-20T00:00:00.000Z",
    },
  },
  {
    contract: "GraphMatch",
    schema: GraphMatchSchema,
    name: "valid-graph-match",
    data: {
      matched: true,
      nodeId: 1,
      kind: "upi",
      value: "scammer@bankhandle",
      reportCount: 5,
      connectedNodesCount: 2,
    },
  },

  // CaseFile
  {
    contract: "CaseFile",
    schema: CaseFileSchema,
    name: "valid-case-file-minimal",
    data: {
      check: {
        id: "11111111-1111-4111-8111-111111111111",
        status: "created",
        currentRound: 0,
        language: "en",
        createdAt: "2026-10-20T00:00:00.000Z",
        updatedAt: "2026-10-20T00:00:00.000Z",
        expiresAt: "2026-10-21T00:00:00.000Z",
      },
      inputs: [],
      entities: [],
      findings: [],
      events: [],
      control: {
        processedEntitiesByAgent: {},
      },
    },
  },
  {
    contract: "CaseFile",
    schema: CaseFileSchema,
    name: "valid-case-file-active",
    data: {
      check: {
        id: "11111111-1111-4111-8111-111111111111",
        status: "investigating",
        currentRound: 1,
        language: "en",
        createdAt: "2026-10-20T00:00:00.000Z",
        updatedAt: "2026-10-20T00:02:00.000Z",
        expiresAt: "2026-10-21T00:00:00.000Z",
      },
      inputs: [
        {
          id: 1,
          checkId: "11111111-1111-4111-8111-111111111111",
          type: "text",
          value: "Scholarship notification",
          createdAt: "2026-10-20T00:00:00.000Z",
        },
      ],
      entities: [
        {
          id: 1,
          checkId: "11111111-1111-4111-8111-111111111111",
          kind: "domain",
          value: "pm-scholarship.example",
          source: "user",
          round: 0,
          confirmed: true,
        },
      ],
      findings: [
        {
          id: 1,
          checkId: "11111111-1111-4111-8111-111111111111",
          agent: "website_forensics",
          kind: "check",
          round: 1,
          status: "ok",
          flags: [],
          verified: ["Domain resolved"],
          newEntities: [],
          processedEntities: ["domain:pm-scholarship.example"],
          unchecked: [],
          manualChecks: [],
          trace: [],
          notes: "Checked domain",
          durationMs: 120,
        },
      ],
      events: [
        {
          id: 1,
          checkId: "11111111-1111-4111-8111-111111111111",
          round: 1,
          type: "round",
          status: "started",
          createdAt: "2026-10-20T00:01:00.000Z",
        },
      ],
      control: {
        processedEntitiesByAgent: { website_forensics: ["domain:pm-scholarship.example"] },
      },
    },
  },

  // ToolResult
  {
    contract: "ToolResult",
    schema: ToolResultSchema,
    name: "tool-result-success",
    data: {
      ok: true,
      data: {
        registrationDate: "2024-01-15T00:00:00.000Z",
        registrar: "Example Registrar Ltd",
        ageDays: 1000,
      },
      cached: false,
      fetchedAt: "2026-10-20T12:00:00.000Z",
    },
  },
  {
    contract: "ToolResult",
    schema: ToolResultSchema,
    name: "tool-result-cached-success",
    data: {
      ok: true,
      data: { found: false },
      cached: true,
      fetchedAt: "2026-10-20T12:05:00.000Z",
    },
  },
  {
    contract: "ToolResult",
    schema: ToolResultSchema,
    name: "tool-result-failure-timeout",
    data: {
      ok: false,
      error: {
        code: "TIMEOUT",
        message: "RDAP lookup timed out after 10000ms",
      },
    },
  },
  {
    contract: "ToolResult",
    schema: ToolResultSchema,
    name: "tool-result-failure-no-key",
    data: {
      ok: false,
      error: {
        code: "NO_KEY",
        message: "URLHAUS_AUTH_KEY is not configured",
      },
    },
  },
];
