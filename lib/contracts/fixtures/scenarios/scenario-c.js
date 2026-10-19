/**
 * Scenario C: Ambiguous Thin Evidence
 * - Short informal message received via Telegram offering flexible tasks
 * - Only 1 weak signal (off-platform contact / urgency)
 * - Most specialist agents skipped (no domain, no company name, no official portal)
 * - One eligible network tool fails or times out (could_not_check)
 * - Total completed eligible agents is low (< 40%) and score < 60
 *
 * Expected Outcome:
 * - Expected Risk Level: cannot_verify (Invariant: < 40% completed agents & score < 60)
 * - Expected Confidence: provisional until L3 (low)
 */

export const ambiguousThinEvidenceScenario = {
  name: "scenario-c-ambiguous-thin-evidence",
  description: "Informal short task job message with missing entity details resulting in cannot_verify",
  submission: {
    text: "Work from home part-time opportunity. Earn daily payout for online rating tasks. Reach out on telegram @remote_work_desk to get started right now.",
    handle: "remote_work_desk",
    language: "en",
    consent: true,
  },
  entities: [
    {
      id: 1,
      checkId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
      kind: "handle",
      value: "remote_work_desk",
      source: "user",
      round: 0,
      confirmed: true,
    },
  ],
  results: [
    // Round 1: Message Analyst (eligible, runs)
    {
      checkId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
      agent: "message_analyst",
      kind: "message_analyst",
      round: 1,
      status: "ok",
      flags: [
        {
          id: "off_platform_contact",
          title: "Off-Platform Contact",
          severity: "low",
          explanation: "Prompted to migrate conversation to Telegram handle.",
          evidence: [
            {
              type: "quote",
              value: "Reach out on telegram @remote_work_desk",
            },
          ],
        },
      ],
      verified: [],
      newEntities: [],
      processedEntities: [],
      unchecked: [],
      manualChecks: [],
      trace: [],
      notes: "Weak signal: off-platform Telegram contact, but insufficient text to confirm advance-fee or mule task scam",
      durationMs: 310,
    },

    // Round 1: Website Forensics (ineligible, skipped)
    {
      checkId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
      agent: "website_forensics",
      kind: "website_forensics",
      round: 1,
      status: "skipped",
      reason: "No website URL or domain provided in submission",
      flags: [],
      verified: [],
      newEntities: [],
      processedEntities: [],
      unchecked: [],
      manualChecks: [],
      trace: [],
      notes: "Deterministic eligibility check skipped",
      durationMs: 3,
    },

    // Round 1: Official Verifier (ineligible, skipped)
    {
      checkId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
      agent: "official_verifier",
      kind: "official_verifier",
      round: 1,
      status: "skipped",
      reason: "No institution or government entity to verify",
      flags: [],
      verified: [],
      newEntities: [],
      processedEntities: [],
      unchecked: [],
      manualChecks: [],
      trace: [],
      notes: "Deterministic eligibility check skipped",
      durationMs: 4,
    },

    // Round 1: Reputation OSINT (eligible for handle, but external lookup times out -> could_not_check)
    {
      checkId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
      agent: "reputation_osint",
      kind: "reputation_osint",
      round: 1,
      status: "could_not_check",
      reason: "Upstream reputation lookup service timed out after 25s",
      flags: [],
      verified: [],
      newEntities: [],
      processedEntities: [],
      unchecked: [],
      manualChecks: [],
      trace: [{ error: "ETIMEDOUT" }],
      notes: "Could not complete external reputation verification",
      durationMs: 25000,
    },

    // Round 1: Payment & Entity (eligible for handle, but network error -> could_not_check)
    {
      checkId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
      agent: "payment_entity",
      kind: "payment_entity",
      round: 1,
      status: "could_not_check",
      reason: "Graph lookup service unavailable",
      flags: [],
      verified: [],
      newEntities: [],
      processedEntities: [],
      unchecked: [],
      manualChecks: [],
      trace: [{ error: "ECONNREFUSED" }],
      notes: "Could not check entity against graph",
      durationMs: 1500,
    },
  ],
  caseFile: {
    check: {
      id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
      status: "report_ready",
      currentRound: 1,
      language: "en",
      riskLevel: "cannot_verify",
      score: 10,
      confidence: "low",
      createdAt: "2026-10-20T00:00:00.000Z",
      updatedAt: "2026-10-20T00:01:00.000Z",
      expiresAt: "2026-10-21T00:00:00.000Z",
    },
    inputs: [
      {
        id: 1,
        checkId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
        type: "text",
        value: "Work from home part-time opportunity. Earn daily payout for online rating tasks. Reach out on telegram @remote_work_desk to get started right now.",
        createdAt: "2026-10-20T00:00:00.000Z",
      },
      {
        id: 2,
        checkId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
        type: "handle",
        value: "remote_work_desk",
        createdAt: "2026-10-20T00:00:00.000Z",
      },
    ],
    entities: [],
    findings: [],
    events: [],
    control: {
      processedEntitiesByAgent: {},
    },
  },
  expectedRiskLevel: "cannot_verify",
  expectedConfidence: "low (provisional until L3)",
};
