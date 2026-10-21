# L4 Progress Tracking: Agents Layer

| Item | Description | Commit | Status | Evidence (Test Name / Command) |
|---|---|:---:|:---:|---|
| **P0.1** | Change control order: ARCHITECTURE.md -> PRD.md -> docs/contracts.md | `8545ff7` | Complete | `git diff 8545ff7^ 8545ff7 -- ARCHITECTURE.md PRD.md docs/contracts.md` |
| **P0.2** | ARCHITECTURE.md section 12 gains Agent behavior rules block (R1-R6, deps injection), section 19 limiter, section 21 tests | `8545ff7` | Complete | `ARCHITECTURE.md` sections 12.1, 19, 21 |
| **P0.3** | PRD.md section 8 states R1-R6 rules concisely | `8545ff7` | Complete | `PRD.md` section 8 |
| **P0.4** | docs/contracts.md documents R1-R6 and Discovered Entity Limiter contract (`limitNewEntities`) | `8545ff7` | Complete | `docs/contracts.md` section 3.6 |
| **P0.5** | Grep proof of doc agreement across ARCHITECTURE.md, PRD.md, docs/contracts.md (25s, 5 entities, domain/handle/company) | `8545ff7` | Complete | Grep commands verified in Part 0 gate |
| **P1.1** | Frozen config in `lib/agents/config.js` (AGENT_TIMEOUT_MS, MAX_FLAGS_PER_AGENT, MAX_NEW_ENTITIES, ALLOWED_DISCOVERY_KINDS) | `b6fad8a` | Complete | `lib/agents/config.js` |
| **P1.2** | Base runner and helpers in `lib/agents/base.js` (`runAgent`, result builders, `getMessageText`, `getRound`, `hasResultFor`, `quoteInText`, `verifyEvidence`, `limitNewEntities`) | `b6fad8a` | Complete | `lib/agents/base.js` |
| **P1.3** | Unit tests in `tests/agents-base.test.js` covering all 18 required runner, entity limiter, and purity tests | `b6fad8a` | Complete | `node --test tests/agents-base.test.js` (18/18 passing) |
| **P1.4** | Gate checks: offline tests pass (160/160), lint clean, build clean, scope check clean | `b6fad8a` | Complete | `npm test`, `npm run lint`, `npm run build` |
| **P2.1** | Message Analyst agent in `lib/agents/message-analyst.js` (deterministic `canRun`, `run`, `wrapUntrusted`, quote verification, thinking budget, and schema validation) | `dd66489` | Complete | `lib/agents/message-analyst.js` |
| **P2.2** | Unit tests in `tests/agents-message-analyst.test.js` covering all 16 required tests | `dd66489` | Complete | `node --test tests/agents-message-analyst.test.js` (16/16 passing) |
| **P2.3** | Gate checks: offline tests pass (176/176), lint clean, build clean, scope check clean, purity verified | `dd66489` | Complete | `npm test`, `npm run lint`, `npm run build` |
| **P3.1** | Documentation of classifier_high rule (0.80 threshold and verbatim quote evidence requirement) across ARCHITECTURE.md, PRD.md, docs/contracts.md | `cdb18d1` | Complete | `grep -n "classifier_high flag is emitted only when classifier probability is at least 0.80" ARCHITECTURE.md PRD.md docs/contracts.md` |
| **P3.2** | Frozen constant `CLASSIFIER_HIGH_THRESHOLD = 0.80` added to `lib/agents/config.js` | `cdb18d1` | Complete | `lib/agents/config.js` |
| **P3.3** | Classifier client agent in `lib/agents/classifier-client.js` with deterministic `canRun`, `run`, quote verification (max 3), schema validation, and pure error handling | `cdb18d1` | Complete | `lib/agents/classifier-client.js` |
| **P3.4** | Unit tests in `tests/agents-classifier-client.test.js` covering all 16 required tests | `cdb18d1` | Complete | `node --test tests/agents-classifier-client.test.js` (16/16 passing) |
| **P3.5** | Gate checks: offline tests pass (192/192), lint clean, build clean, scope check clean, purity verified | `cdb18d1` | Complete | `npm test`, `npm run lint`, `npm run build` |

## Remaining Work for L4 (Incomplete)
Layer L4 is NOT marked complete. The following items remain:
1. `lib/agents/payment-entity.js` (Payment and Entity specialist agent)
2. `lib/agents/website-forensics.js` (Website Forensics specialist agent)
3. `lib/agents/official-verifier.js` (Official Verifier specialist agent)
4. `lib/agents/reputation-osint.js` (Reputation / OSINT specialist agent)
5. `lib/agents/index.js` (Agent registry exporting all specialist agents)
6. `scripts/run-agents.js` (Demonstration script executing agents against fixtures)
7. Final L4 gate verification, README.md update, and AGENTS.md layer status update.
