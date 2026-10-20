# L2 Progress Tracking

| Item | Description | Status | Evidence |
|---|---|:---:|---|
| **0.1** | Change control order: ARCHITECTURE -> PRD -> docs/contracts.md -> code | Complete | Commit history & diffs |
| **0.2** | ARCHITECTURE section 11, 12, 19, 22: urlhaus, urlscanSearch, threat feeds, URLHAUS_AUTH_KEY | Complete | `ARCHITECTURE.md` |
| **0.3** | PRD section 8.3 & 14: URLhaus & urlscan.io, threat feeds, never safe | Complete | `PRD.md` |
| **0.4** | Contracts: `url_in_threat_feed` (29 flags total), `ToolResult` schema, fixtures & tests | Complete | `lib/contracts/tool-result.js`, `lib/contracts/flags.js`, `tests/contracts.test.js` |
| **0.5** | `lib/env.js` and `.env.example`: add URLHAUS_AUTH_KEY, remove SAFE_BROWSING_API_KEY, keep UPLOAD_DIR | Complete | `lib/env.js`, `.env.example`, `tests/foundation.test.js` |
