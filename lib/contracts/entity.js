import { z } from "zod";
import { ENTITY_KINDS, ENTITY_SOURCES } from "./enums.js";
import { EvidenceSchema } from "./evidence.js";

/**
 * Entity schema:
 * id: optional positive integer (set once persisted)
 * checkId: UUID string
 * kind: domain, url, upi, email, phone, company, handle, amount, youtube_url
 * value: string
 * source: extracted, user, discovered
 * discoveredBy: optional string (required when source === "discovered")
 * round: integer, 0 for extracted/user; 1 or 2 for discovered
 * confirmed: boolean
 * evidence: optional Evidence (required when source === "discovered")
 */
export const EntitySchema = z
  .object({
    id: z.number().int().positive().optional(),
    checkId: z.string().uuid(),
    kind: z.enum(ENTITY_KINDS),
    value: z.string().min(1),
    source: z.enum(ENTITY_SOURCES),
    discoveredBy: z.string().nullable().optional(),
    round: z.number().int().min(0).max(2).default(0),
    confirmed: z.boolean().default(true),
    evidence: EvidenceSchema.nullable().optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.source === "discovered") {
      if (!data.discoveredBy || data.discoveredBy.trim().length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Discovered entities must specify 'discoveredBy' agent name",
          path: ["discoveredBy"],
        });
      }
      if (!data.evidence) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Discovered entities must include source evidence",
          path: ["evidence"],
        });
      }
      if (data.round !== 1 && data.round !== 2) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Discovered entities must have round 1 or 2",
          path: ["round"],
        });
      }
    } else {
      // source is extracted or user
      if (data.round !== 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Initial entities (extracted, user) must have round 0",
          path: ["round"],
        });
      }
    }
  });
