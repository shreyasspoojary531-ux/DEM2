# L3 Progress Tracking: Decision Layer

| Item | Description | Status | Evidence |
|---|---|:---:|---|
| **P0.1** | Change control order: ARCHITECTURE -> PRD -> docs/contracts.md | Complete | `git diff` shows ARCHITECTURE.md, PRD.md, docs/contracts.md updated |
| **P0.2** | ARCHITECTURE.md section 12: AgentResult optional `classifierResult` (classifier_client + ok only) | Complete | `ARCHITECTURE.md` section 12 |
| **P0.3** | ARCHITECTURE.md section 13: rewritten to exact scoring algorithm, D1-D5, weight table, config shape | Complete | `ARCHITECTURE.md` section 13 |
| **P0.4** | ARCHITECTURE.md section 21: mentions L3 unit tests | Complete | `ARCHITECTURE.md` section 21 |
| **P0.5** | PRD.md sections 8, 9, 10: updated consistently (fee group, confidence cap, classifier scaling, hard rule floor 60, D6 classifier contract) | Complete | `PRD.md` sections 8, 9, 10 |
| **P0.6** | docs/contracts.md: AgentResult, ClassifierResult (per D6), ScoreResult, config shape, weight table | Complete | `docs/contracts.md` sections 3.6, 3.7, 3.8 |
| **P0.7** | Grep proof of doc agreement: weights table, 25/60 thresholds, 40% rule, 25 classifier points, cap rule, D6 wording | Complete | Grep commands verified in Part 0 gate |
| **P1.1** | AgentResult schema in `lib/contracts/agent-result.js`: optional `classifierResult` with superRefine (classifier_client + ok only) | Complete | `lib/contracts/agent-result.js`, tests in `tests/contracts.test.js` |
| **P1.2** | ClassifierResult schema in `lib/contracts/classifier-result.js`: probability 0..1, NaN rejected, label suspicious/benign, topTerms string[], optional scamType | Complete | `lib/contracts/classifier-result.js`, tests in `tests/contracts.test.js` |
| **P1.3** | Migration 003 in `lib/db/migrations/003_add_classifier_result_to_agent_results.js`: nullable column `classifier_result_json` | Complete | `lib/db/migrations/003_add_classifier_result_to_agent_results.js`, `lib/db/migrations/index.js` |
| **P1.4** | Agent results repository in `lib/db/index.js`: write and read with validation on write and JSON read | Complete | `lib/db/index.js` (`saveAgentResult`, `mapAgentResultRow`), `tests/repositories.test.js` |
| **P1.5** | `lib/caseFile.js`: markdown rendering shows classifier probability line only | Complete | `lib/caseFile.js` (`renderMarkdown`), verified in `tests/repositories.test.js` |
| **P1.6** | ScoreResult schema and fixtures in `lib/contracts/score-result.js` and `lib/contracts/fixtures/`: 1 valid fixture and invalid fixtures (bad level, score 101, negative points) | Complete | `lib/contracts/score-result.js`, `lib/contracts/fixtures/valid/valid-fixtures.js`, `lib/contracts/fixtures/invalid/invalid-fixtures.js` |
| **P1.7** | Tests added and passing (specific names required in prompt) | Complete | `npm test` (119 passing tests, including all 7 required named tests) |
| **P2.1** | Config in `lib/scoring/config.js`: 29 registry flag weights, groups, hardRules, thresholds 25/60, externalEvidenceAgents, deeply frozen and schema validated | Complete | `lib/scoring/config.js` |
| **P2.2** | Config tests in `tests/scoring-config.test.js`: 6 named unit tests passing | Complete | `tests/scoring-config.test.js` |
| **P3.1** | Pure scoring engine in `lib/scoring/score.js`: `scoreCase(snapshot, config = defaultConfig)`, pure code, zero matches for `60` literal, zero impure tokens | Complete | `lib/scoring/score.js` |
| **P3.2** | Exhaustive scoring test suite in `tests/scoring.test.js`: all 17 named tests implemented and passing | Complete | `tests/scoring.test.js` (17 tests passing) |
| **P3.3** | Gate checks: offline tests pass (142/142), lint clean, build clean, scope check clean | Complete | `npm test`, `npm run lint`, `npm run build` |
