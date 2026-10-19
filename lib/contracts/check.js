import { z } from "zod";
import { CHECK_STATUSES, LANGUAGES, RISK_LEVELS, CONFIDENCE_LEVELS } from "./enums.js";

/**
 * Check contract schema:
 * Matches checks table row and CaseFile.check
 */
export const CheckSchema = z
  .object({
    id: z.string().uuid(),
    status: z.enum(CHECK_STATUSES).default("created"),
    currentRound: z.number().int().min(0).max(2).default(0),
    language: z.enum(LANGUAGES).default("en"),
    riskLevel: z.enum(RISK_LEVELS).nullable().optional(),
    score: z.number().int().min(0).max(100).nullable().optional(),
    confidence: z.enum(CONFIDENCE_LEVELS).nullable().optional(),
    failureReason: z.string().nullable().optional(),
    createdAt: z.string().datetime(),
    updatedAt: z.string().datetime(),
    expiresAt: z.string().datetime(),
  })
  .strict();
