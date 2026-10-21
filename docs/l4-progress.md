# L4 Progress Tracking: Agents Layer

| Item | Description | Commit | Status | Evidence (Test Name / Command) |
|---|---|:---:|:---:|---|
| **P0.1** | Change control order: ARCHITECTURE.md -> PRD.md -> docs/contracts.md | `Pending` | Complete | `git diff` shows ARCHITECTURE.md, PRD.md, docs/contracts.md updated |
| **P0.2** | ARCHITECTURE.md section 12 gains Agent behavior rules block (R1-R6, deps injection), section 19 limiter, section 21 tests | `Pending` | Complete | `ARCHITECTURE.md` sections 12, 19, 21 |
| **P0.3** | PRD.md section 8 states R1-R6 rules concisely | `Pending` | Complete | `PRD.md` section 8 |
| **P0.4** | docs/contracts.md documents R1-R6 and Discovered Entity Limiter contract (`limitNewEntities`) | `Pending` | Complete | `docs/contracts.md` section 3.6 |
| **P0.5** | Grep proof of doc agreement across ARCHITECTURE.md, PRD.md, docs/contracts.md (25s, 5 entities, domain/handle/company) | `Pending` | Complete | Grep checks verified |
| **P1.1** | Frozen config in `lib/agents/config.js` (AGENT_TIMEOUT_MS, MAX_FLAGS_PER_AGENT, MAX_NEW_ENTITIES, ALLOWED_DISCOVERY_KINDS) | NOT VERIFIED | Pending | `lib/agents/config.js` |
| **P1.2** | Base runner and helpers in `lib/agents/base.js` (`runAgent`, result builders, `getMessageText`, `getRound`, `hasResultFor`, `quoteInText`, `verifyEvidence`, `limitNewEntities`) | NOT VERIFIED | Pending | `lib/agents/base.js` |
| **P1.3** | Unit tests in `tests/agents-base.test.js` covering all required runner, entity limiter, and purity tests | NOT VERIFIED | Pending | `tests/agents-base.test.js` |
| **P1.4** | Gate checks: offline tests pass, lint clean, build clean, scope check clean | NOT VERIFIED | Pending | `npm test`, `npm run lint`, `npm run build` |
