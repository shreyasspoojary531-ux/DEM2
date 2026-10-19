import { z } from "zod";
import { SCAM_TYPES } from "./enums.js";

export const ClassifierResultSchema = z
  .object({
    probability: z
      .number()
      .min(0, "Probability must be >= 0")
      .max(1, "Probability must be <= 1"),
    label: z.enum(["suspicious", "benign"]),
    topTerms: z.array(z.string()).default([]),
    scamType: z.enum(SCAM_TYPES).default("unknown"),
  })
  .strict();
