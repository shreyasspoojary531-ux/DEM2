/**
 * Scenario B: Genuine Official Notice
 * - Legitimate scholarship notification from an established institute
 * - No upfront fee demanded
 * - Official domain (.edu.example / verifiable history)
 *
 * Expected Outcome:
 * - Expected Risk Level: Low (score < 25)
 * - Expected Confidence: provisional until L3
 */

export const genuineNoticeScenario = {
  name: "scenario-b-genuine-notice",
  description: "Official merit fellowship announcement with no upfront fees and verifiable institutional domain",
  submission: {
    text: "Applications are invited for the 2026 Academic Research Fellowship. Shortlisted candidates will be invited for an in-person panel interview. No application fee or processing charge is applicable.",
    url: "https://research-portal.institute.edu.example/fellowships",
    company: "National Research Institute",
    language: "en",
    consent: true,
  },
  entities: [
    {
      id: 1,
      checkId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      kind: "url",
      value: "https://research-portal.institute.edu.example/fellowships",
      source: "user",
      round: 0,
      confirmed: true,
    },
    {
      id: 2,
      checkId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      kind: "domain",
      value: "research-portal.institute.edu.example",
      source: "user",
      round: 0,
      confirmed: true,
    },
    {
      id: 3,
      checkId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      kind: "company",
      value: "National Research Institute",
      source: "user",
      round: 0,
      confirmed: true,
    },
  ],
  results: [
    // Round 1: Message Analyst
    {
      checkId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      agent: "message_analyst",
      kind: "message_analyst",
      round: 1,
      status: "ok",
      flags: [],
      verified: [
        "No upfront fee demand detected",
        "Clear interview process stated",
        "No artificial countdown urgency",
      ],
      newEntities: [],
      processedEntities: [],
      unchecked: [],
      manualChecks: [],
      trace: [],
      notes: "Clean announcement text with zero suspicious trigger words",
      durationMs: 290,
    },

    // Round 1: Website Forensics
    {
      checkId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      agent: "website_forensics",
      kind: "website_forensics",
      round: 1,
      status: "ok",
      flags: [],
      verified: [
        "Domain registered over 8 years ago",
        "Valid SSL/TLS certificate issued by trusted CA",
        "Over 120 historical snapshots found in Wayback Machine",
      ],
      newEntities: [],
      processedEntities: ["domain:research-portal.institute.edu.example"],
      unchecked: [],
      manualChecks: [
        {
          label: "View Wayback Machine history",
          url: "https://web.archive.org.example/web/*/institute.edu.example",
        },
      ],
      trace: [],
      notes: "Established academic domain with long tenure",
      durationMs: 410,
    },

    // Round 1: Official Verifier
    {
      checkId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      agent: "official_verifier",
      kind: "official_verifier",
      round: 1,
      status: "ok",
      flags: [],
      verified: [
        "Organization verified against higher education council directory",
        "Fellowship listed on official academic announcements page",
      ],
      newEntities: [],
      processedEntities: [
        "domain:research-portal.institute.edu.example",
        "company:National Research Institute",
      ],
      unchecked: [],
      manualChecks: [
        {
          label: "Official Institute Fellowship Directory",
          url: "https://institute.edu.example/announcements",
        },
      ],
      trace: [],
      notes: "Program confirmed active and publicly listed",
      durationMs: 350,
    },

    // Round 1: Payment & Entity
    {
      checkId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      agent: "payment_entity",
      kind: "payment_entity",
      round: 1,
      status: "skipped",
      reason: "No payment identifiers (UPI, bank details, phone, or recruiter email) submitted for verification",
      flags: [],
      verified: [],
      newEntities: [],
      processedEntities: [],
      unchecked: [],
      manualChecks: [],
      trace: [],
      notes: "Skipped deterministically",
      durationMs: 5,
    },

    // Round 1: Reputation OSINT
    {
      checkId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      agent: "reputation_osint",
      kind: "reputation_osint",
      round: 1,
      status: "ok",
      flags: [],
      verified: [
        "No negative scam or fraud complaints found across forums",
        "Active verified social presence",
      ],
      newEntities: [],
      processedEntities: ["company:National Research Institute"],
      unchecked: [],
      manualChecks: [],
      trace: [],
      notes: "Clean public reputation profile",
      durationMs: 320,
    },
  ],
  caseFile: {
    check: {
      id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      status: "report_ready",
      currentRound: 1,
      language: "en",
      riskLevel: "low",
      score: 0,
      confidence: "high",
      createdAt: "2026-10-20T00:00:00.000Z",
      updatedAt: "2026-10-20T00:01:45.000Z",
      expiresAt: "2026-10-21T00:00:00.000Z",
    },
    inputs: [
      {
        id: 1,
        checkId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
        type: "text",
        value: "Applications are invited for the 2026 Academic Research Fellowship. Shortlisted candidates will be invited for an in-person panel interview. No application fee or processing charge is applicable.",
        createdAt: "2026-10-20T00:00:00.000Z",
      },
      {
        id: 2,
        checkId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
        type: "url",
        value: "https://research-portal.institute.edu.example/fellowships",
        createdAt: "2026-10-20T00:00:00.000Z",
      },
      {
        id: 3,
        checkId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
        type: "company",
        value: "National Research Institute",
        createdAt: "2026-10-20T00:00:00.000Z",
      },
    ],
    entities: [],
    findings: [],
    events: [],
    control: {
      processedEntitiesByAgent: {
        website_forensics: ["domain:research-portal.institute.edu.example"],
        official_verifier: [
          "domain:research-portal.institute.edu.example",
          "company:National Research Institute",
        ],
        reputation_osint: ["company:National Research Institute"],
      },
    },
  },
  expectedRiskLevel: "low",
  expectedConfidence: "high (provisional until L3)",
};
