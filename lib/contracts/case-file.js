import { z } from "zod";
import { CheckSchema } from "./check.js";
import { CheckInputRowSchema } from "./submission.js";
import { EntitySchema } from "./entity.js";
import { AgentResultSchema } from "./agent-result.js";
import { CheckEventRowSchema } from "./events.js";

const CaseFileControlSchema = z
  .object({
    completedAgentKeys: z.array(z.string()).default([]),
    discoveredEntitiesCountByAgent: z.record(z.string(), z.number()).default({}),
    processedEntitiesByAgent: z.record(z.string(), z.array(z.string())).default({}),
  })
  .strict();

export const CaseFileSchema = z
  .object({
    check: CheckSchema,
    inputs: z.array(CheckInputRowSchema).default([]),
    entities: z.array(EntitySchema).default([]),
    findings: z.array(AgentResultSchema).default([]),
    events: z.array(CheckEventRowSchema).default([]),
    control: CaseFileControlSchema.default({
      completedAgentKeys: [],
      discoveredEntitiesCountByAgent: {},
      processedEntitiesByAgent: {},
    }),
  })
  .strict();
