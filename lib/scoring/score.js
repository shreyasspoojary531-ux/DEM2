import { ScoreResultSchema } from "../contracts/index.js";
import { defaultConfig } from "./config.js";

/**
 * Deterministic scoring engine for an opportunity verification case.
 * Pure code: no I/O, no DB, no LLM, no randomness, no mutation of input.
 *
 * @param {object} snapshot - Case file snapshot containing findings
 * @param {object} [config=defaultConfig] - Frozen scoring configuration
 * @returns {import("../contracts/score-result.js").ScoreResult} Validated ScoreResult
 */
export function scoreCase(snapshot, config = defaultConfig) {
  const findings = Array.isArray(snapshot?.findings) ? snapshot.findings : [];

  // Step 1 & 2: Results and Eligibility
  let completedCount = 0;
  let eligibleCount = 0;

  for (const finding of findings) {
    if (!finding || typeof finding.status !== "string") {
      continue;
    }
    if (finding.status === "ok") {
      completedCount++;
      eligibleCount++;
    } else if (finding.status === "could_not_check") {
      eligibleCount++;
    }
  }

  // Step 3: Zero eligible
  if (eligibleCount === 0) {
    return ScoreResultSchema.parse({
      level: "cannot_verify",
      score: 0,
      confidence: "low",
      completedCount: 0,
      eligibleCount: 0,
      completionRatio: 0,
      rulesFired: [],
      flagPoints: [],
      classifierPoints: 0,
      confidenceCapped: false,
      reasonCodes: ["no_eligible_agents"],
      fallbackWeightFlags: [],
    });
  }

  const completionRatio = completedCount / eligibleCount;

  // Step 4: Collect flags only from "ok" results; deduplicate by flag id across agents and rounds
  /** @type {Map<string, { id: string, weight: number, points: number, status: "counted" | "group_suppressed" | "duplicate_ignored", agents: Set<string> }>} */
  const flagMap = new Map();
  const fallbackWeightFlagsSet = new Set();

  for (const finding of findings) {
    if (finding.status !== "ok" || !Array.isArray(finding.flags)) {
      continue;
    }
    for (const flag of finding.flags) {
      if (!flag || !flag.id) {
        continue;
      }
      if (!flagMap.has(flag.id)) {
        let weight;
        if (config.flagWeights && Object.prototype.hasOwnProperty.call(config.flagWeights, flag.id)) {
          weight = config.flagWeights[flag.id];
        } else {
          weight = (config.severityWeights && config.severityWeights[flag.severity]) ?? 0;
          fallbackWeightFlagsSet.add(flag.id);
        }
        flagMap.set(flag.id, {
          id: flag.id,
          weight,
          points: weight,
          status: "counted",
          agents: new Set(finding.agent ? [finding.agent] : []),
        });
      } else {
        const item = flagMap.get(flag.id);
        if (finding.agent) {
          item.agents.add(finding.agent);
        }
      }
    }
  }

  // Step 5: Groups - for each group, only the highest weight among present members counts
  if (config.flagGroups && typeof config.flagGroups === "object") {
    for (const groupName of Object.keys(config.flagGroups)) {
      const groupMembers = config.flagGroups[groupName];
      if (!Array.isArray(groupMembers)) {
        continue;
      }
      const present = groupMembers.filter((id) => flagMap.has(id));
      if (present.length > 1) {
        let winnerId = present[0];
        let maxWeight = flagMap.get(winnerId).weight;
        for (let i = 1; i < present.length; i++) {
          const mid = present[i];
          const mw = flagMap.get(mid).weight;
          if (mw > maxWeight) {
            maxWeight = mw;
            winnerId = mid;
          }
        }
        for (const mid of present) {
          const item = flagMap.get(mid);
          if (mid === winnerId) {
            item.status = "counted";
            item.points = item.weight;
          } else {
            item.status = "group_suppressed";
            item.points = 0;
          }
        }
      }
    }
  }

  // Step 6: Classifier points per D4
  let classifierPoints = 0;
  for (const finding of findings) {
    if (finding && finding.agent === "classifier_client" && finding.status === "ok") {
      if (finding.classifierResult && typeof finding.classifierResult.probability === "number") {
        const p = finding.classifierResult.probability;
        const { maxPoints, zeroAt, fullAt } = config.classifier;
        const ratio = Math.max(0, (p - zeroAt) / (fullAt - zeroAt));
        classifierPoints = Math.min(maxPoints, Math.max(0, Math.round(maxPoints * ratio)));
      }
      break;
    }
  }

  // Total raw score before hard rules
  let sumFlagPoints = 0;
  for (const item of flagMap.values()) {
    sumFlagPoints += item.points;
  }
  let score = Math.min(100, Math.max(0, Math.round(sumFlagPoints + classifierPoints)));

  // Step 7: Hard rules from config.hardRules (counted only if flag came from an ok result)
  const rulesFired = [];
  if (Array.isArray(config.hardRules)) {
    for (const ruleId of config.hardRules) {
      if (flagMap.has(ruleId)) {
        rulesFired.push(ruleId);
      }
    }
  }
  rulesFired.sort();

  const hardRuleFired = rulesFired.length > 0;
  if (hardRuleFired) {
    score = Math.max(score, config.thresholds.high);
  }

  // Step 8: Risk level
  let level;
  if (hardRuleFired) {
    level = "high";
  } else if (score < config.thresholds.medium) {
    level = "low";
  } else if (score < config.thresholds.high) {
    level = "medium";
  } else {
    level = "high";
  }

  // Step 9: Cannot verify rule
  if (!hardRuleFired && completionRatio < config.cannotVerifyRatio && score < config.thresholds.high) {
    level = "cannot_verify";
  }

  // Step 10: Confidence & D2 cap
  let confidence;
  if (completionRatio >= config.confidence.high) {
    confidence = "high";
  } else if (completionRatio >= config.confidence.medium) {
    confidence = "medium";
  } else {
    confidence = "low";
  }

  let confidenceCapped = false;
  if (confidence === "high") {
    const hasOkExternalAgent = findings.some(
      (f) =>
        f &&
        f.status === "ok" &&
        Array.isArray(config.externalEvidenceAgents) &&
        config.externalEvidenceAgents.includes(f.agent)
    );
    if (!hasOkExternalAgent) {
      confidence = "medium";
      confidenceCapped = true;
    }
  }

  if (level === "cannot_verify") {
    confidence = "low";
  }

  // Step 11: FlagPoints list sorted by points desc, then id asc
  const flagPoints = Array.from(flagMap.values()).map((item) => ({
    id: item.id,
    weight: item.weight,
    points: item.points,
    status: item.status,
    agents: Array.from(item.agents).sort(),
  }));

  flagPoints.sort((a, b) => {
    if (b.points !== a.points) {
      return b.points - a.points;
    }
    return a.id.localeCompare(b.id);
  });

  const fallbackWeightFlags = Array.from(fallbackWeightFlagsSet).sort();

  const result = {
    level,
    score,
    confidence,
    completedCount,
    eligibleCount,
    completionRatio,
    rulesFired,
    flagPoints,
    classifierPoints,
    confidenceCapped,
    reasonCodes: [],
    fallbackWeightFlags,
  };

  return ScoreResultSchema.parse(result);
}
