# L2 Progress Tracking

| Item | Description | Status | Evidence |
|---|---|:---:|---|
| **0.1** | Change control order: ARCHITECTURE -> PRD -> docs/contracts.md -> code | Complete | Commit history & diffs |
| **0.2** | ARCHITECTURE section 11, 12, 19, 22: urlhaus, urlscanSearch, threat feeds, URLHAUS_AUTH_KEY | Complete | `ARCHITECTURE.md` |
| **0.3** | PRD section 8.3 & 14: URLhaus & urlscan.io, threat feeds, never safe | Complete | `PRD.md` |
| **0.4** | Contracts: `url_in_threat_feed` (29 flags total), `ToolResult` schema, fixtures & tests | Complete | `lib/contracts/tool-result.js`, `lib/contracts/flags.js`, `tests/contracts.test.js` |
| **0.5** | `lib/env.js` and `.env.example`: add URLHAUS_AUTH_KEY, remove SAFE_BROWSING_API_KEY, keep UPLOAD_DIR | Complete | `lib/env.js`, `.env.example`, `tests/foundation.test.js` |
| **1.1** | Audit `lib/llm/generate.js`: remove PROVISIONAL, support vision/text, prompt limit (50k), image allowlist | Complete | `lib/llm/generate.js` |
| **1.2** | Dynamic provider from env; never log secrets, prompts, or response bodies | Complete | `lib/llm/generate.js` |
| **1.3** | Structured error handling: ToolResult, retry on transient HTTP 429/503 and schema failure | Complete | `lib/llm/generate.js` |
| **1.4** | Comprehensive offline unit tests in `tests/llm.test.js` | Complete | `tests/llm.test.js` (10 tests pass offline) |
| **1.5** | Live LLM script `scripts/llm-live.js` with structured output | Complete | `scripts/llm-live.js` (verified against Gemini API) |
| **2.1** | Tool foundation `lib/tools/base.js`: ok, fail, withTimeout, cachedTool, createToolContext, logToolExecution | Complete | `lib/tools/base.js` |
| **2.2** | SSRF guard `lib/tools/ssrf.js`: assertPublicUrl, ipaddr.js, IPv4/IPv6, hex/octal/decimal unwrap, metadata | Complete | `lib/tools/ssrf.js` |
| **2.3** | Web page fetcher `lib/tools/fetchPage.js`: size limit (1MB), redirects (max 3), cheerio text/links extraction | Complete | `lib/tools/fetchPage.js` |
| **2.4** | Offline unit tests `tests/tools-fetch.test.js`: private IP blocking, DNS rebinding prevention, timeouts | Complete | `tests/tools-fetch.test.js` (11 tests pass offline) |
