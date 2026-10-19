import { z } from "zod";
import { RISK_LEVELS, CONFIDENCE_LEVELS } from "./enums.js";

const ContributingFactorSchema = z
  .object({
    rule: z.string().min(1),
    points: z.number(),
    description: z.string().min(1),
  })
  .strict();

export const ScoreResultSchema = z
  .object({
    score: z.number().int().min(0).max(100),
    riskLevel: z.enum(RISK_LEVELS),
    confidence: z.enum(CONFIDENCE_LEVELS),
    contributingFactors: z.array(ContributingFactorSchema).default([]),
    hardRuleTriggered: z.string().nullable().default(null),
    eligibleAgentsCount: z.number().int().nonnegative(),
    completedAgentsCount: z.number().int().nonnegative(),
  })
  .strict();
