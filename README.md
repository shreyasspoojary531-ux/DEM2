# Student Opportunity Verifier

A website where students and parents can submit suspicious scholarships, internships, task-jobs, mule-account solicitations, or competitions to receive an evidence-backed risk assessment, source citations, and actionable next steps.

---

## 1. Setup & Installation

### Requirements
- **Node.js**: `v20.0.0+`
- **npm**: `v10.0.0+`

### Installation
Clone the repository and install dependencies:
```bash
npm install
```

Copy the example environment template:
```bash
cp .env.example .env.local
```

Configure your LLM credentials in `.env.local` (e.g. Gemini API key).

---

## 2. Environment Variables

| Variable | Required | Default | Description |
|---|---|---|---|
| `LLM_PROVIDER` | **Yes** | `gemini` | LLM adapter (`gemini`, `openai`) |
| `LLM_API_KEY` | **Yes** | - | API key for LLM calls |
| `LLM_MODEL` | **Yes** | `gemini-2.5-flash` | Model identifier |
| `SEARCH_PROVIDER` | No (L2) | - | Search provider for OSINT (`serper`) |
| `SEARCH_API_KEY` | No (L2) | - | Search API credentials (serper.dev) |
| `URLHAUS_AUTH_KEY` | No (L2) | - | abuse.ch URLhaus threat feed Auth-Key |
| `URLSCAN_API_KEY` | No (L2) | - | urlscan.io API key for public search |
| `CLASSIFIER_URL` | No (L2) | `http://localhost:8000` | Address of Python scikit-learn classifier service |
| `DB_PATH` | No | `./data/app.db` | Local SQLite database file location |
| `YOUTUBE_API_KEY` | No | - | Official YouTube Data API for comment analysis (deferred) |

All environment variables are validated through [`lib/env.js`](file:///home/shreyas_95/Documents/PROJECTS/MY%20PROJECTS/DEM/lib/env.js). Missing required variables fail clearly with specific error messages and never print secret values.

---

## 3. How to Run

### Development Server
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) to view the application.

### Linting
```bash
npm run lint
```

### Unit Tests
```bash
npm test
```

### Contract Validation
```bash
node scripts/validate-contracts.js
```
Validates all 100 valid/invalid fixtures, relational constraints, and end-to-end scenario CaseFiles against Zod schemas.

### Smoke Test
```bash
node scripts/smoke.js
```
The smoke test verifies check creation in SQLite, state retention, 24-hour expiration calculation, and (if `LLM_API_KEY` is present) calls `generate()` with a strict Zod schema.

---

## 4. Project Structure

```
.
├── AGENTS.md               # Product rules, layer boundaries, and invariants
├── ARCHITECTURE.md         # Technical architecture and layer definitions
├── PRD.md                  # Product requirements and data specifications
├── app/
│   └── api/
│       ├── health/route.js # Health probe (?llm=1 runs small generate() test)
│       └── checks/
│           ├── route.js    # POST /api/checks (CheckSubmission validation)
│           └── [id]/route.js # GET /api/checks/:id
├── lib/
│   ├── env.js              # Single place reading and validating process.env with Zod
│   ├── contracts/          # Zod schemas, 28-flag registry, normalizers, fixtures
│   ├── db/
│   │   ├── index.js        # Typed SQLite repositories, check lifecycle, cleanup
│   │   ├── state-machine.js # Deterministic 7-state transitions & matrix assertion
│   │   └── migrations/     # Versioned idempotent SQLite migrations (001, 002)
│   ├── caseFile.js         # CaseFile assembly from SQLite & pure renderMarkdown
│   ├── data/
│   │   └── seed-graph.json # Curated scam graph seed data (placeholder, fake, replace from public advisories)
│   ├── graph.js            # Scam graph repository wrapper and write policy enforcement
│   ├── logger.js           # Structured pino logger with secret & user-content redaction
│   ├── cache.js            # TTL cache implementation on lookup_cache table
│   └── llm/
│       └── generate.js     # Unified generate() wrapper, retry, and wrapUntrusted()
├── scripts/
│   ├── validate-contracts.js # Full contract & scenario fixture validation script
│   └── smoke.js            # End-to-end smoke test script
├── tests/
│   ├── contracts.test.js   # Zod contract, normalization, and scenario tests
│   ├── migrations.test.js  # Schema migrations, pragmas, and idempotency tests
│   ├── repositories.test.js # Typed db repositories, cascade, and cleanup tests
│   ├── state-machine.test.js # 7x7 state machine Cartesian matrix test
│   ├── case-file.test.js   # Case file assembly and markdown rendering tests
│   ├── logger.test.js      # Structured logger redaction tests
│   └── api.test.js         # API route validation & error handling tests
└── .env.example            # Environment template
```

---

## 5. Layer Progress

- [x] **L0 Foundation** (Passed: Next.js init, env validation, SQLite baseline schema, LLM adapter, cache, API routes, lint & smoke tests)
- [x] **L1 Contracts and data** (Passed: Zod schemas, 28-flag registry, normalization rules, fixtures, versioned migrations, state machine matrix, typed repositories, case file assembly & markdown, structured logger, API validation)
- [x] **L2 Services** (Passed: live proof for RDAP, DNS, SSL, Wayback, Serper, URLhaus, urlscan, classifier, and Gemini LLM; 112 offline unit tests passing; zero secret leaks)
- [ ] L3 Decision
- [ ] L4 Agents
- [ ] L5 Pipeline
- [ ] L6 API (backend) and UI (later)
- [ ] L7 Features and hardening
