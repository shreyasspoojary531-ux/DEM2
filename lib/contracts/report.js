import { z } from "zod";
import { RISK_LEVELS, CONFIDENCE_LEVELS } from "./enums.js";
import { FlagSchema } from "./flag.js";

const WhatToVerifyNextSchema = z
  .object({
    step: z.string().min(1),
    description: z.string().min(1),
    officialUrl: z.string().nullable().optional(),
  })
  .strict();

export const ReportSchema = z
  .object({
    id: z.string().uuid(),
    checkId: z.string().uuid(),
    riskLevel: z.enum(RISK_LEVELS),
    confidence: z.enum(CONFIDENCE_LEVELS),
    summary: z.string().min(1),
    flags: z.array(FlagSchema).default([]),
    verifiedFindings: z.array(z.string()).default([]),
    whatToVerifyNext: z.array(WhatToVerifyNextSchema).default([]),
    explanation: z.string().min(1),
    createdAt: z.string().datetime(),
  })
  .strict();
