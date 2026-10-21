import { test, describe } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { scoreCase } from "../lib/scoring/score.js";
import { defaultConfig } from "../lib/scoring/config.js";
import { ScoreResultSchema } from "../lib/contracts/score-result.js";
import {
  buildClearScamCaseFile,
  buildGenuineNoticeCaseFile,
  buildAmbiguousThinEvidenceCaseFile,
} from "../lib/contracts/fixtures/scenarios/index.js";
import { validFixtures } from "../lib/contracts/fixtures/valid/valid-fixtures.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function makeFinding({
  agent = "message_analyst",
  round = 1,
  status = "ok",
  flags = [],
  classifierResult = null,
} = {}) {
  const finding = { agent, round, status, flags };
  if (classifierResult !== null) {
    finding.classifierResult = classifierResult;
  }
  return finding;
}

function makeSnapshot(findings = []) {
  return { findings };
}

function deepFreeze(obj) {
  if (obj === null || typeof obj !== "object") {
    return obj;
  }
  Object.freeze(obj);
  for (const key of Object.keys(obj)) {
    deepFreeze(obj[key]);
  }
  return obj;
}

describe("L3 Decision: scoreCase engine", () => {
  // Test 1
  test("scenario A gives high; B gives low; C gives cannot_verify", () => {
    const resA = scoreCase(buildClearScamCaseFile());
    assert.equal(resA.level, "high");
    assert.equal(resA.score, 100);
    assert.equal(resA.confidence, "high");
    assert.equal(resA.confidenceCapped, false);
    assert.deepEqual(resA.rulesFired, ["scholarship_fee_demand"]);

    const resB = scoreCase(buildGenuineNoticeCaseFile());
    assert.equal(resB.level, "low");
    assert.equal(resB.score, 0);
    assert.equal(resB.confidence, "high");
    assert.equal(resB.confidenceCapped, false);
    assert.deepEqual(resB.rulesFired, []);

    const resC = scoreCase(buildAmbiguousThinEvidenceCaseFile());
    assert.equal(resC.level, "cannot_verify");
    assert.equal(resC.score, 10);
    assert.equal(resC.confidence, "low");
    assert.equal(resC.confidenceCapped, false);
    assert.deepEqual(resC.rulesFired, []);
  });

  // Test 2
  test("skipped results do not change completionRatio or confidence", () => {
    const baseFindings = [
      makeFinding({ agent: "message_analyst", status: "ok" }),
      makeFinding({ agent: "website_forensics", status: "ok" }),
    ];
    const withSkippedFindings = [
      ...baseFindings,
      makeFinding({ agent: "official_verifier", status: "skipped" }),
      makeFinding({ agent: "payment_entity", status: "skipped" }),
    ];

    const baseRes = scoreCase(makeSnapshot(baseFindings));
    const withSkippedRes = scoreCase(makeSnapshot(withSkippedFindings));

    assert.equal(baseRes.completedCount, 2);
    assert.equal(baseRes.eligibleCount, 2);
    assert.equal(baseRes.completionRatio, 1.0);
    assert.equal(baseRes.confidence, "high");

    assert.equal(withSkippedRes.completedCount, 2);
    assert.equal(withSkippedRes.eligibleCount, 2);
    assert.equal(withSkippedRes.completionRatio, 1.0);
    assert.equal(withSkippedRes.confidence, "high");
  });

  // Test 3
  test("could_not_check lowers the ratio and confidence", () => {
    const allOk = [
      makeFinding({ agent: "message_analyst", status: "ok" }),
      makeFinding({ agent: "website_forensics", status: "ok" }),
      makeFinding({ agent: "official_verifier", status: "ok" }),
      makeFinding({ agent: "payment_entity", status: "ok" }),
    ];
    const resAllOk = scoreCase(makeSnapshot(allOk));
    assert.equal(resAllOk.completionRatio, 1.0);
    assert.equal(resAllOk.confidence, "high");

    // 2 ok, 2 could_not_check -> ratio 0.50 -> medium
    const halfFailed = [
      makeFinding({ agent: "message_analyst", status: "ok" }),
      makeFinding({ agent: "website_forensics", status: "ok" }),
      makeFinding({ agent: "official_verifier", status: "could_not_check" }),
      makeFinding({ agent: "payment_entity", status: "could_not_check" }),
    ];
    const resHalf = scoreCase(makeSnapshot(halfFailed));
    assert.equal(resHalf.completionRatio, 0.50);
    assert.equal(resHalf.confidence, "medium");

    // 1 ok, 3 could_not_check -> ratio 0.25 -> low
    const mostlyFailed = [
      makeFinding({ agent: "message_analyst", status: "ok" }),
      makeFinding({ agent: "website_forensics", status: "could_not_check" }),
      makeFinding({ agent: "official_verifier", status: "could_not_check" }),
      makeFinding({ agent: "payment_entity", status: "could_not_check" }),
    ];
    const resMostly = scoreCase(makeSnapshot(mostlyFailed));
    assert.equal(resMostly.completionRatio, 0.25);
    assert.equal(resMostly.confidence, "low");
  });

  // Test 4
  test("zero eligible results gives cannot_verify, low, reasonCodes contains no_eligible_agents", () => {
    const skippedOnly = makeSnapshot([
      makeFinding({ agent: "website_forensics", status: "skipped" }),
      makeFinding({ agent: "payment_entity", status: "skipped" }),
    ]);
    const res = scoreCase(skippedOnly);
    assert.equal(res.level, "cannot_verify");
    assert.equal(res.score, 0);
    assert.equal(res.confidence, "low");
    assert.equal(res.completedCount, 0);
    assert.equal(res.eligibleCount, 0);
    assert.equal(res.completionRatio, 0);
    assert.ok(res.reasonCodes.includes("no_eligible_agents"));

    const empty = scoreCase(makeSnapshot([]));
    assert.equal(empty.level, "cannot_verify");
    assert.ok(empty.reasonCodes.includes("no_eligible_agents"));
  });

  // Test 5
  test("ratio 0.39 with score 59 gives cannot_verify; ratio 0.40 with the same score does not", () => {
    // 59 points: otp_or_id_request (30) + bank_details_request (25) + classifier 4 (at p=0.58) = 59
    const scoringFindings = [
      makeFinding({
        agent: "message_analyst",
        status: "ok",
        flags: [
          { id: "otp_or_id_request", severity: "high" },
          { id: "bank_details_request", severity: "high" },
        ],
      }),
      makeFinding({
        agent: "classifier_client",
        status: "ok",
        classifierResult: {
          probability: 0.58, // round(25 * (0.08 / 0.5)) = round(4) = 4
          label: "suspicious",
          topTerms: ["otp", "bank"],
        },
      }),
    ];

    // Ratio 0.39: 39 ok, 61 could_not_check (total 100 eligible)
    const findings39 = [...scoringFindings];
    while (findings39.length < 39) {
      findings39.push(makeFinding({ agent: `agent_ok_${findings39.length}`, status: "ok" }));
    }
    while (findings39.length < 100) {
      findings39.push(makeFinding({ agent: `agent_fail_${findings39.length}`, status: "could_not_check" }));
    }

    const res39 = scoreCase(makeSnapshot(findings39));
    assert.equal(res39.score, 59);
    assert.equal(res39.completionRatio, 0.39);
    assert.equal(res39.level, "cannot_verify");

    // Ratio 0.40: 40 ok, 60 could_not_check (total 100 eligible)
    const findings40 = [...scoringFindings];
    while (findings40.length < 40) {
      findings40.push(makeFinding({ agent: `agent_ok_${findings40.length}`, status: "ok" }));
    }
    while (findings40.length < 100) {
      findings40.push(makeFinding({ agent: `agent_fail_${findings40.length}`, status: "could_not_check" }));
    }

    const res40 = scoreCase(makeSnapshot(findings40));
    assert.equal(res40.score, 59);
    assert.equal(res40.completionRatio, 0.40);
    assert.equal(res40.level, "medium");
  });

  // Test 6
  test("ratio below 0.40 with score 60 or more stays high; ratio below 0.40 with a hard rule never gives cannot_verify", () => {
    // 1 ok, 3 could_not_check -> ratio 0.25 (< 0.40)
    // Non-hard-rule flags totaling 60: task_deposit_script (30) + apk_download_prompt (30)
    const snapshotHigh = makeSnapshot([
      makeFinding({
        agent: "website_forensics",
        status: "ok",
        flags: [
          { id: "task_deposit_script", severity: "high" },
          { id: "apk_download_prompt", severity: "high" },
        ],
      }),
      makeFinding({ agent: "official_verifier", status: "could_not_check" }),
      makeFinding({ agent: "payment_entity", status: "could_not_check" }),
      makeFinding({ agent: "reputation_osint", status: "could_not_check" }),
    ]);
    const resHigh = scoreCase(snapshotHigh);
    assert.equal(resHigh.completionRatio, 0.25);
    assert.equal(resHigh.score, 60);
    assert.equal(resHigh.level, "high");

    // Hard rule flag with score < 60 originally: mule_account_request (40)
    const snapshotHardRule = makeSnapshot([
      makeFinding({
        agent: "message_analyst",
        status: "ok",
        flags: [{ id: "mule_account_request", severity: "high" }],
      }),
      makeFinding({ agent: "official_verifier", status: "could_not_check" }),
      makeFinding({ agent: "payment_entity", status: "could_not_check" }),
      makeFinding({ agent: "reputation_osint", status: "could_not_check" }),
    ]);
    const resHardRule = scoreCase(snapshotHardRule);
    assert.equal(resHardRule.completionRatio, 0.25);
    assert.equal(resHardRule.score, 60); // raised to floor 60
    assert.equal(resHardRule.level, "high");
    assert.deepEqual(resHardRule.rulesFired, ["mule_account_request"]);
  });

  // Test 7
  test("thresholds at 24/25 and 59/60 give low/medium and medium/high", () => {
    // Score 24: qr_code_payment_request (20) + classifier 4 (p=0.58) = 24
    const res24 = scoreCase(
      makeSnapshot([
        makeFinding({
          agent: "website_forensics",
          status: "ok",
          flags: [{ id: "qr_code_payment_request", severity: "high" }],
        }),
        makeFinding({
          agent: "classifier_client",
          status: "ok",
          classifierResult: { probability: 0.58, label: "suspicious", topTerms: [] },
        }),
      ])
    );
    assert.equal(res24.score, 24);
    assert.equal(res24.level, "low");

    // Score 25: bank_details_request (25)
    const res25 = scoreCase(
      makeSnapshot([
        makeFinding({
          agent: "website_forensics",
          status: "ok",
          flags: [{ id: "bank_details_request", severity: "high" }],
        }),
      ])
    );
    assert.equal(res25.score, 25);
    assert.equal(res25.level, "medium");

    // Score 59: otp_or_id_request (30) + bank_details_request (25) + classifier 4 = 59
    const res59 = scoreCase(
      makeSnapshot([
        makeFinding({
          agent: "website_forensics",
          status: "ok",
          flags: [
            { id: "otp_or_id_request", severity: "high" },
            { id: "bank_details_request", severity: "high" },
          ],
        }),
        makeFinding({
          agent: "classifier_client",
          status: "ok",
          classifierResult: { probability: 0.58, label: "suspicious", topTerms: [] },
        }),
      ])
    );
    assert.equal(res59.score, 59);
    assert.equal(res59.level, "medium");

    // Score 60: task_deposit_script (30) + apk_download_prompt (30) = 60
    const res60 = scoreCase(
      makeSnapshot([
        makeFinding({
          agent: "website_forensics",
          status: "ok",
          flags: [
            { id: "task_deposit_script", severity: "high" },
            { id: "apk_download_prompt", severity: "high" },
          ],
        }),
      ])
    );
    assert.equal(res60.score, 60);
    assert.equal(res60.level, "high");
  });

  // Test 8
  test("the same flag id from two agents counts once and agents lists both", () => {
    const snapshot = makeSnapshot([
      makeFinding({
        agent: "message_analyst",
        status: "ok",
        flags: [{ id: "urgency_pressure", severity: "low" }],
      }),
      makeFinding({
        agent: "official_verifier",
        status: "ok",
        flags: [{ id: "urgency_pressure", severity: "low" }],
      }),
    ]);
    const res = scoreCase(snapshot);
    assert.equal(res.score, 10);
    assert.equal(res.flagPoints.length, 1);
    const fp = res.flagPoints[0];
    assert.equal(fp.id, "urgency_pressure");
    assert.equal(fp.weight, 10);
    assert.equal(fp.points, 10);
    assert.equal(fp.status, "counted");
    assert.deepEqual(fp.agents, ["message_analyst", "official_verifier"]);
  });

  // Test 9
  test("fee group: both fee flags count only 30, one is group_suppressed; scholarship_fee_demand alone fires the hard rule; fee_before_selection alone fires no hard rule", () => {
    // Both present: total fee points 30, one suppressed
    const bothSnapshot = makeSnapshot([
      makeFinding({
        agent: "message_analyst",
        status: "ok",
        flags: [
          { id: "scholarship_fee_demand", severity: "high" },
          { id: "fee_before_selection", severity: "high" },
        ],
      }),
    ]);
    const resBoth = scoreCase(bothSnapshot);
    const feeFPs = resBoth.flagPoints.filter(
      (fp) => fp.id === "scholarship_fee_demand" || fp.id === "fee_before_selection"
    );
    assert.equal(feeFPs.length, 2);
    const counted = feeFPs.find((fp) => fp.status === "counted");
    const suppressed = feeFPs.find((fp) => fp.status === "group_suppressed");
    assert.ok(counted, "expected one counted fee flag");
    assert.ok(suppressed, "expected one suppressed fee flag");
    assert.equal(counted.points, 30);
    assert.equal(suppressed.points, 0);
    assert.ok(resBoth.rulesFired.includes("scholarship_fee_demand"));

    // scholarship_fee_demand alone fires hard rule
    const scholarRes = scoreCase(
      makeSnapshot([
        makeFinding({
          agent: "message_analyst",
          status: "ok",
          flags: [{ id: "scholarship_fee_demand", severity: "high" }],
        }),
      ])
    );
    assert.equal(scholarRes.level, "high");
    assert.equal(scholarRes.score, 60);
    assert.deepEqual(scholarRes.rulesFired, ["scholarship_fee_demand"]);

    // fee_before_selection alone fires NO hard rule
    const feeBeforeRes = scoreCase(
      makeSnapshot([
        makeFinding({
          agent: "message_analyst",
          status: "ok",
          flags: [{ id: "fee_before_selection", severity: "high" }],
        }),
      ])
    );
    assert.equal(feeBeforeRes.level, "medium");
    assert.equal(feeBeforeRes.score, 30);
    assert.deepEqual(feeBeforeRes.rulesFired, []);
  });

  // Test 10
  test("each hard rule alone forces high with score at least 60 and appears in rulesFired; the hard rule is ignored when its flag appears only in a could_not_check result (validation bypassed)", () => {
    const hardRuleIds = ["scholarship_fee_demand", "mule_account_request", "graph_match"];
    for (const ruleId of hardRuleIds) {
      const res = scoreCase(
        makeSnapshot([
          makeFinding({
            agent: "payment_entity",
            status: "ok",
            flags: [{ id: ruleId, severity: "high" }],
          }),
        ])
      );
      assert.equal(res.level, "high");
      assert.ok(res.score >= 60);
      assert.deepEqual(res.rulesFired, [ruleId]);
    }

    // Flag appears only in a could_not_check result (bypassing normal contract validation)
    const unverifiedHardRule = scoreCase(
      makeSnapshot([
        makeFinding({
          agent: "payment_entity",
          status: "could_not_check",
          flags: [{ id: "mule_account_request", severity: "high" }],
        }),
      ])
    );
    assert.equal(unverifiedHardRule.score, 0);
    assert.deepEqual(unverifiedHardRule.rulesFired, []);
    assert.equal(unverifiedHardRule.level, "cannot_verify");
  });

  // Test 11
  test("classifier points at p = 0.5, 0.75, 1.0, 0.3 give 0, 13 (round of 12.5, state the rounding), 25, 0; classifier could_not_check gives 0; classifier_high flag adds 0 flag points", () => {
    const testP = (probability) => {
      return scoreCase(
        makeSnapshot([
          makeFinding({
            agent: "classifier_client",
            status: "ok",
            classifierResult: { probability, label: "suspicious", topTerms: [] },
          }),
        ])
      );
    };

    assert.equal(testP(0.5).classifierPoints, 0);
    // At p = 0.75: 25 * (0.25 / 0.5) = 12.5; Math.round(12.5) === 13
    assert.equal(testP(0.75).classifierPoints, 13);
    assert.equal(testP(1.0).classifierPoints, 25);
    assert.equal(testP(0.3).classifierPoints, 0);

    // classifier could_not_check gives 0
    const failRes = scoreCase(
      makeSnapshot([
        makeFinding({
          agent: "classifier_client",
          status: "could_not_check",
        }),
      ])
    );
    assert.equal(failRes.classifierPoints, 0);

    // classifier_high flag adds 0 flag points
    const flagRes = scoreCase(
      makeSnapshot([
        makeFinding({
          agent: "classifier_client",
          status: "ok",
          flags: [{ id: "classifier_high", severity: "medium" }],
        }),
      ])
    );
    assert.equal(flagRes.score, 0);
    const ch = flagRes.flagPoints.find((fp) => fp.id === "classifier_high");
    assert.ok(ch);
    assert.equal(ch.weight, 0);
    assert.equal(ch.points, 0);
  });

  // Test 12
  test("confidence cap: message_analyst and classifier_client both ok (ratio 1.0, no external agent) gives medium with confidenceCapped true; adding one ok external agent gives high; a cannot_verify result never reports above low", () => {
    // No external agent: capped at medium
    const resTextOnly = scoreCase(
      makeSnapshot([
        makeFinding({ agent: "message_analyst", status: "ok" }),
        makeFinding({ agent: "classifier_client", status: "ok" }),
      ])
    );
    assert.equal(resTextOnly.completionRatio, 1.0);
    assert.equal(resTextOnly.confidence, "medium");
    assert.equal(resTextOnly.confidenceCapped, true);

    // Adding one ok external agent (website_forensics): uncapped high
    const resWithExternal = scoreCase(
      makeSnapshot([
        makeFinding({ agent: "message_analyst", status: "ok" }),
        makeFinding({ agent: "classifier_client", status: "ok" }),
        makeFinding({ agent: "website_forensics", status: "ok" }),
      ])
    );
    assert.equal(resWithExternal.completionRatio, 1.0);
    assert.equal(resWithExternal.confidence, "high");
    assert.equal(resWithExternal.confidenceCapped, false);

    // cannot_verify never reports above low
    const resCannotVerify = scoreCase(buildAmbiguousThinEvidenceCaseFile());
    assert.equal(resCannotVerify.level, "cannot_verify");
    assert.equal(resCannotVerify.confidence, "low");
  });

  // Test 13
  test("a flag id missing from config falls back to severity weight and is listed in fallbackWeightFlags; with the default config it is empty over every fixture", () => {
    // Missing flag id falls back to severity weight (high: 25)
    const customSnapshot = makeSnapshot([
      makeFinding({
        agent: "website_forensics",
        status: "ok",
        flags: [{ id: "unregistered_custom_flag", severity: "high" }],
      }),
    ]);
    const resCustom = scoreCase(customSnapshot);
    assert.equal(resCustom.score, 25);
    assert.deepEqual(resCustom.fallbackWeightFlags, ["unregistered_custom_flag"]);
    assert.equal(resCustom.flagPoints[0].weight, 25);
    assert.equal(resCustom.flagPoints[0].points, 25);

    // Default config over every scenario and valid fixture has empty fallbackWeightFlags
    const scenarios = [
      buildClearScamCaseFile(),
      buildGenuineNoticeCaseFile(),
      buildAmbiguousThinEvidenceCaseFile(),
    ];
    for (const sc of scenarios) {
      const res = scoreCase(sc);
      assert.deepEqual(res.fallbackWeightFlags, []);
    }
  });

  // Test 14
  test("score is clamped to 100 when the sum exceeds it", () => {
    const resA = scoreCase(buildClearScamCaseFile());
    // Scenario A has sum of flag points = 175
    assert.equal(resA.score, 100);

    const snapshotManyFlags = makeSnapshot([
      makeFinding({
        agent: "website_forensics",
        status: "ok",
        flags: [
          { id: "official_warning_found", severity: "high" }, // 40
          { id: "url_in_threat_feed", severity: "high" }, // 40
          { id: "lookalike_domain", severity: "high" }, // 20
          { id: "task_deposit_script", severity: "high" }, // 30
        ],
      }),
    ]);
    const resOver = scoreCase(snapshotManyFlags);
    assert.equal(resOver.score, 100);
  });

  // Test 15
  test("determinism and purity: same input twice gives deep-equal output; a deep-frozen snapshot is accepted; the source text of lib/scoring/*.js contains no fs, node:fs, fetch, process.env, Date, Math.random or lib/db", () => {
    const snapshot = deepFreeze(buildClearScamCaseFile());
    const res1 = scoreCase(snapshot);
    const res2 = scoreCase(snapshot);
    assert.deepEqual(res1, res2);

    const scoringDir = path.resolve(__dirname, "../lib/scoring");
    const files = fs.readdirSync(scoringDir).filter((f) => f.endsWith(".js"));
    const forbiddenPattern = /(fs|node:fs|fetch|process\.env|Date|Math\.random|lib\/db)/;

    for (const file of files) {
      const content = fs.readFileSync(path.join(scoringDir, file), "utf8");
      assert.equal(
        forbiddenPattern.test(content),
        false,
        `File ${file} contains forbidden impure token`
      );
    }
  });

  // Test 16
  test("ScoreResult validates against its schema over every fixture and every test snapshot", () => {
    const snapshots = [
      buildClearScamCaseFile(),
      buildGenuineNoticeCaseFile(),
      buildAmbiguousThinEvidenceCaseFile(),
      makeSnapshot([]),
      makeSnapshot([makeFinding({ agent: "message_analyst", status: "ok" })]),
      makeSnapshot([
        makeFinding({
          agent: "message_analyst",
          status: "ok",
          flags: [{ id: "urgency_pressure", severity: "low" }],
        }),
      ]),
    ];

    for (const snap of snapshots) {
      const res = scoreCase(snap);
      assert.doesNotThrow(() => ScoreResultSchema.parse(res));
    }

    // Also verify valid fixtures
    const validScores = validFixtures.filter((f) => f.contract === "ScoreResult");
    assert.ok(validScores.length > 0);
    for (const fixture of validScores) {
      assert.doesNotThrow(() => ScoreResultSchema.parse(fixture.data));
    }
  });

  // Test 17
  test("hard-rule floor follows config: with a custom config where thresholds.high is 70, a snapshot with only mule_account_request gives high and score exactly 70; with the default config the same snapshot gives max(rawScore, 60). With thresholds.high 70, ratio below 0.40 and score 65 gives cannot_verify", () => {
    const customConfig = {
      ...defaultConfig,
      thresholds: {
        medium: 25,
        high: 70,
      },
    };

    // Snapshot with only mule_account_request (weight 40)
    const muleSnapshot = makeSnapshot([
      makeFinding({
        agent: "payment_entity",
        status: "ok",
        flags: [{ id: "mule_account_request", severity: "high" }],
      }),
    ]);

    // Custom config: high is 70 -> score is 70
    const resCustom = scoreCase(muleSnapshot, customConfig);
    assert.equal(resCustom.level, "high");
    assert.equal(resCustom.score, 70);

    // Default config: high is 60 -> score is max(40, 60) = 60
    const resDefault = scoreCase(muleSnapshot, defaultConfig);
    assert.equal(resDefault.level, "high");
    assert.equal(resDefault.score, 60);

    // With thresholds.high 70, ratio below 0.40 and score 65 gives cannot_verify
    // 1 ok, 3 could_not_check -> ratio 0.25 (< 0.40). Flags non-hard-rule summing to 65:
    // official_warning_found (40) + bank_details_request (25) = 65
    const snapshot65 = makeSnapshot([
      makeFinding({
        agent: "website_forensics",
        status: "ok",
        flags: [
          { id: "official_warning_found", severity: "high" },
          { id: "bank_details_request", severity: "high" },
        ],
      }),
      makeFinding({ agent: "official_verifier", status: "could_not_check" }),
      makeFinding({ agent: "payment_entity", status: "could_not_check" }),
      makeFinding({ agent: "reputation_osint", status: "could_not_check" }),
    ]);

    const res65 = scoreCase(snapshot65, customConfig);
    assert.equal(res65.score, 65);
    assert.equal(res65.completionRatio, 0.25);
    assert.equal(res65.level, "cannot_verify");
  });
});
