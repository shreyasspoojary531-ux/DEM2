import { z } from "zod";
import { AGENT_KINDS, AGENT_STATUSES, ENTITY_KINDS } from "./enums.js";
import { FlagSchema } from "./flag.js";
import { EvidenceSchema, isHttpOrHttps } from "./evidence.js";

const ManualCheckItemSchema = z
  .object({
    label: z.string().min(1),
    url: z.string().refine(isHttpOrHttps, {
      message: "Manual check URL must be a valid HTTP or HTTPS URL",
    }),
  })
  .strict();

const DiscoveredEntitySchema = z
  .object({
    kind: z.enum(["domain", "handle", "company"]),
    value: z.string().min(1),
    evidence: EvidenceSchema,
  })
  .strict();

export const AgentResultSchema = z
  .object({
    id: z.number().int().positive().optional(),
    checkId: z.string().uuid().optional(),
    agent: z.string().min(1),
    kind: z.enum(AGENT_KINDS),
    round: z.number().int().min(1).max(2),
    status: z.enum(AGENT_STATUSES),
    reason: z.string().nullable().optional(),
    flags: z.array(FlagSchema).max(20).default([]),
    verified: z.array(z.string()).default([]),
    newEntities: z.array(DiscoveredEntitySchema).max(5).default([]),
    processedEntities: z.array(z.string()).default([]),
    unchecked: z.array(z.string()).default([]),
    manualChecks: z.array(ManualCheckItemSchema).default([]),
    trace: z.array(z.any()).default([]),
    notes: z.string().default(""),
    durationMs: z.number().int().nonnegative().optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    // 1. Unique flag IDs within one AgentResult
    const seenFlagIds = new Set();
    for (let i = 0; i < data.flags.length; i++) {
      const fid = data.flags[i].id;
      if (seenFlagIds.has(fid)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Duplicate flag id '${fid}' found in AgentResult. Flag IDs must be unique within one result.`,
          path: ["flags", i, "id"],
        });
      }
      seenFlagIds.add(fid);
    }

    // 2. Non-ok status rules:
    // When status is "skipped" or "could_not_check":
    // - reason is required (non-empty string)
    // - flags, verified, newEntities, processedEntities, unchecked, manualChecks must all be empty
    if (data.status !== "ok") {
      if (!data.reason || data.reason.trim().length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `AgentResult with status '${data.status}' requires a non-empty reason.`,
          path: ["reason"],
        });
      }
      if (data.flags.length > 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `AgentResult with status '${data.status}' must have empty flags array.`,
          path: ["flags"],
        });
      }
      if (data.verified.length > 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `AgentResult with status '${data.status}' must have empty verified array.`,
          path: ["verified"],
        });
      }
      if (data.newEntities.length > 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `AgentResult with status '${data.status}' must have empty newEntities array.`,
          path: ["newEntities"],
        });
      }
      if (data.processedEntities.length > 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `AgentResult with status '${data.status}' must have empty processedEntities array.`,
          path: ["processedEntities"],
        });
      }
      if (data.unchecked.length > 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `AgentResult with status '${data.status}' must have empty unchecked array.`,
          path: ["unchecked"],
        });
      }
      if (data.manualChecks.length > 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `AgentResult with status '${data.status}' must have empty manualChecks array.`,
          path: ["manualChecks"],
        });
      }
    }
  });
