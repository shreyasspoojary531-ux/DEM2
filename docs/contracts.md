# Contracts Specification: Student Opportunity Verifier

Companion to `ARCHITECTURE.md` and `PRD.md` · Layer L1 Specification

This document defines every shared data shape, type constraint, validation rule, state machine transition, fixed flag registry, and database table mapping for the Student Opportunity Verifier. All shared shapes are implemented as Zod schemas in `lib/contracts/` and verified with fixtures in `lib/contracts/fixtures/`.

---

## 1. Global Validation Rules & Limits

1. **Submission Limits & Rules (`CheckSubmission`):**
   - The user submission request is multipart form data.
   - `text`: User-submitted message text, optional, maximum 10,000 characters.
   - `images`: Optional array of uploaded screenshot metadata: `{ filename: string, mimeType: "image/png" | "image/jpeg", sizeBytes: number }`. Maximum 5 images, maximum 5 MB (5 * 1024 * 1024 bytes) per image. Binary image bytes are streamed to disk and verified by magic numbers in L5.
   - `url`: Optional website link, valid HTTP/HTTPS URL.
   - `upiId`: Optional UPI identifier string.
   - `company`: Optional company or organization name.
   - `handle`: Optional social or messaging handle.
   - `phone`: Optional contact number.
   - `youtubeUrl`: Optional YouTube video or channel URL.
   - `language`: Required, `"en"` (English) or `"hi"` (Hindi), default `"en"`.
   - `consent`: Required boolean, must be strictly `true` acknowledging that the output is a risk assessment, not a legal verdict.
   - **At-least-one rule:** At least one of `text`, `images` (length > 0), or `url` is strictly required.

2. **Entity Normalization & Formatting Rules:**
   - `domain`: Converted to ASCII (punycode), lowercased, stripped of protocol (`http://`, `https://`), userinfo, port, path, trailing slash, trailing dot, and leading `www.` (e.g. `scholarship-portal.org`).
   - `url`: Valid HTTP or HTTPS URL (no javascript, file, or other non-HTTP schemes).
   - `upi`: Lowercase string matching regex `^[a-z0-9._-]{2,256}@[a-z][a-z0-9]{2,64}$`. Disambiguation rule: a string `"x@y"` with no dot (`.`) after the `@` is classified as `upi`; if it contains a dot after the `@`, it is classified as `email`.
   - `email`: Valid lowercase email format.
   - `phone`: Validated E.164 string format matching regex `^\+[1-9]\d{6,14}$`. (Deep parsing via `libphonenumber-js` occurs in L2 tools).
   - `company`: Trimmed string, consecutive whitespace collapsed to single space, maximum 200 characters.
   - `handle`: Lowercase string with leading `@` removed (e.g. `@career_portal` -> `career_portal`).
   - `amount`: Cleaned digits-only string representing integer amount in INR. A trailing ".00" is accepted and dropped.
   - `youtube_url`: Valid HTTP/HTTPS YouTube link.

3. **Entity Creation & Sources:**
   - A submitted `url` in the form creates both a `url` entity and a derived `domain` entity.
   - Fields submitted in the initial form (`upiId`, `company`, `handle`, `phone`, `youtubeUrl`) create entities with source `"user"` and round 0.
   - Website-related agents key their processed lists on the `domain` entity.
   - Sources:
     - `"extracted"`: Found by extraction pipeline (regex or vision model).
     - `"user"`: Added or confirmed/edited by user during confirmation.
     - `"discovered"`: Discovered by specialist agents during investigation rounds.
   - **Discovery Constraints:** Agents may discover at most 5 entities per agent per round. Discovery kinds are strictly restricted to `"domain"`, `"handle"`, and `"company"`. Every discovered entity requires verifiable `evidence`.

4. **Evidence & Content String Limits:**
   - `Evidence.quote`: Verbatim quote, maximum 300 characters.
   - `Evidence.url`: Valid HTTP or HTTPS URL.
   - `Evidence Policy for Code-Derived Flags:` Flags produced by deterministic tools (such as `domain_new`, `domain_no_history`, `ssl_anomaly`, `lookalike_domain`, `foreign_or_voip_number`, and `graph_match`) must attach either a public verification URL that the user can open (for example RDAP, Wayback Machine, or crt.sh for the domain) or a quote of the identifier exactly as the user supplied it.
   - `L5 Quote Verification Rule:` Quotes are compared after collapsing whitespace and ignoring case against all input values, entity values, and message text stored in the case file. The coordinator rejects any quote evidence that is not a match.
   - `Flag.title`: Maximum 120 characters. Unique per flag ID within one `AgentResult`.
   - `Flag.explanation`: Maximum 500 characters.
   - `Flag.evidence`: Array of `Evidence` with at least 1 item.
   - `Flag.severity`: Must strictly equal the registry default for that flag ID.
   - Maximum 20 flags per `AgentResult`.

---

## 2. Check Lifecycle & State Machine

A check moves deterministically through these states. `created` is the initial state; `report_ready` and `failed` are terminal states. Any state may transition to `failed` upon unrecoverable error.

```
       created
          │
          ▼
      extracting
          │
          ▼
 awaiting_confirmation
          │
          ▼
    investigating
          │
          ▼
       scoring
          │
          ▼
    report_ready   (terminal)

[ Any State ] ──────► failed   (terminal)
```

### Transition Table

| Current State (`from`) | Allowed Next States (`to`) | Trigger Condition |
|---|---|---|
| `created` | `extracting`, `failed` | Inputs stored in SQLite |
| `extracting` | `awaiting_confirmation`, `failed` | Extraction (regex + vision) completed |
| `awaiting_confirmation` | `investigating`, `failed` | User confirms/edits entities |
| `investigating` | `scoring`, `failed` | All eligible agents finish or time out |
| `scoring` | `report_ready`, `failed` | Score and report generated and stored |
| `report_ready` | *(none - terminal)* | Check investigation completed |
| `failed` | *(none - terminal)* | Unrecoverable error encountered |

---

## 3. Core Contract Schemas

### 3.1 Check & CheckStatus
Represents the core investigation record.

```typescript
type CheckStatus =
  | "created"
  | "extracting"
  | "awaiting_confirmation"
  | "investigating"
  | "scoring"
  | "report_ready"
  | "failed";

type Check = {
  id: string; // UUID (crypto.randomUUID)
  status: CheckStatus;
  currentRound: number; // Integer, default 0
  language: "en" | "hi";
  riskLevel?: "low" | "medium" | "high" | "cannot_verify" | null;
  score?: number | null; // Integer, CHECK 0..100
  confidence?: "low" | "medium" | "high" | null;
  failureReason?: string | null; // Explanatory reason if status === "failed"
  createdAt: string; // ISO 8601
  updatedAt: string; // ISO 8601
  expiresAt: string; // ISO 8601 (createdAt + 24 hours)
};
```

### 3.2 CheckSubmission & CheckInputRow
Distinguishes the incoming multipart API submission metadata from the persistent input row.

```typescript
// Incoming API request (POST /api/checks)
type CheckSubmission = {
  text?: string; // Max 10,000 chars
  images?: Array<{
    filename: string;
    mimeType: "image/png" | "image/jpeg";
    sizeBytes: number; // Max 5 MB
  }>; // Max 5 images
  url?: string;
  upiId?: string;
  company?: string;
  handle?: string;
  phone?: string;
  youtubeUrl?: string;
  language: "en" | "hi";
  consent: true; // Must be true
  // Enforces: at least one of text, images, or url must be present
};

// Stored row in check_inputs table
type CheckInputRow = {
  id: number; // Integer primary key
  checkId: string; // UUID
  type: "text" | "image" | "url" | "upi" | "company" | "handle" | "phone" | "youtube_url";
  value: string | null;
  filePath?: string | null; // Temporary image file path (deleted after extraction)
  mimeType?: string | null;
  sizeBytes?: number | null;
  createdAt: string; // ISO 8601
};
```

### 3.3 Evidence
Verifiable foundation attached to every flag and discovered entity.

```typescript
type Evidence = {
  type: "quote" | "url";
  value: string; // Max 300 chars for quote; valid http(s) URL for url
};
```

### 3.4 Entity
Structured identifier in the case file.

```typescript
type EntityKind =
  | "domain"
  | "url"
  | "upi"
  | "email"
  | "phone"
  | "company"
  | "handle"
  | "amount"
  | "youtube_url";

type EntitySource = "extracted" | "user" | "discovered";

type Entity = {
  id: number; // Integer primary key
  checkId: string; // UUID
  kind: EntityKind;
  value: string; // Normalized representation
  source: EntitySource;
  discoveredBy?: string | null; // Agent name if source === "discovered"
  round: number; // 0 for extracted/user; 1 or 2 for discovered
  confirmed: boolean;
  evidence?: Evidence | null; // Required when source === "discovered", optional otherwise
};
```

### 3.5 Flag
Specific risk factor detected by an agent.

```typescript
type Severity = "low" | "medium" | "high";

type Flag = {
  id: FlagId; // Must match an ID from the fixed Flag Registry
  title: string; // Max 120 chars
  severity: Severity; // MUST strictly equal the registry default for this flag id
  explanation: string; // Max 500 chars
  evidence: [Evidence, ...Evidence[]]; // At least one verifiable evidence item
};
```

### 3.6 AgentResult
Standard output returned by every specialist agent for a given round.

```typescript
type AgentKind = "check" | "llm_call" | "agent";
type AgentStatus = "ok" | "skipped" | "could_not_check";

type NewEntity = {
  kind: "domain" | "handle" | "company"; // Restricted discovery kinds
  value: string;
  evidence: Evidence; // Required source evidence for discovery
};

type AgentResult = {
  id?: number; // Integer primary key in DB
  checkId: string; // UUID
  agent: string; // Registered agent name
  round: number; // 1 or 2
  kind: AgentKind;
  status: AgentStatus;
  reason?: string; // Required when status is "skipped" or "could_not_check"
  flags: Flag[]; // Max 20; unique flag IDs; MUST be empty when status !== "ok"
  verified: string[]; // MUST be empty when status !== "ok"
  newEntities: NewEntity[]; // Max 5; MUST be empty when status !== "ok"
  processedEntities: string[]; // "kind:value" pairs; MUST be empty when status !== "ok"
  unchecked: string[]; // Entity keys left unchecked; MUST be empty when status !== "ok"
  manualChecks: Array<{ label: string; url: string }>; // Required http/https url; MUST be empty when status !== "ok"
  trace?: unknown[]; // Optional execution trace
  notes?: string;
  durationMs: number;
  classifierResult?: ClassifierResult; // Optional; allowed ONLY when agent is "classifier_client" AND status is "ok"; absent otherwise
};
```
*Eligibility & Round Execution Rules:*
- When `status` is `"skipped"` or `"could_not_check"`: `flags`, `verified`, `newEntities`, `processedEntities`, `unchecked`, and `manualChecks` must all be empty arrays `[]`, and `classifierResult` must be absent.
- `classifierResult` is allowed ONLY when `agent === "classifier_client"` AND `status === "ok"`. For any other agent and for non-ok statuses, it must be absent.
- Message-text agents (`Message Analyst`, `Classifier client`) run in round 1 only.
- The classifier_high flag is emitted only when classifier probability is at least 0.80 and at least one top contributing term appears verbatim in the message text as quote evidence (at most 3 terms).
- In round 2, the coordinator runs and records results only for agents that became newly eligible based on newly discovered entities; it writes no skipped rows for the rest.
- For scoring, each `(agent, round)` result with status `ok` or `could_not_check` counts once toward eligibility; skipped results are not counted.
- **Agent Behavior Rules (R1–R6):**
  - **R1 Eligibility:** Synchronous, cheap `canRun(snapshot)` check (no I/O, no LLM). Returns `skipped` with a fixed reason when no work is present.
  - **R2 Single writer:** Agents return findings only. Only the coordinator writes to SQLite and the case file.
  - **R3 Execution safety:** 25-second timeout (`AGENT_TIMEOUT_MS = 25000`). Agents never throw; unhandled errors become `could_not_check`. Discovered entities are capped at 5 per agent per round, restricted to kinds `domain`, `handle`, and `company` with evidence, normalized, deduplicated, and domains pass a synchronous SSRF host check before being returned. Maximum 2 rounds.
  - **R4 Registry flags only:** Agents emit only from the 29 registered flag IDs authorized by `canEmit(flagId, agentName)`. Title and severity come strictly from registry.
  - **R5 Result rules:** `ok` returns findings; `skipped` when `canRun` is false; `could_not_check` on failure. Non-ok statuses have empty arrays and no `classifierResult`.
  - **R6 Language:** Explanations generated in English; L5 report writer handles translation.
  - **Dependency injection:** Second argument `deps` defaults to `{ generate, classify, now }` for offline test isolation.

*Discovered Entity Limiter Contract (`limitNewEntities`):*
- **Input:**
  - `candidates`: `Array<{ kind: string, value: string, evidence: Evidence }>`
  - `options`: `{ agentName: string, existingEntityKeys?: Set<string> | string[] }`
- **Output:**
  - `{ accepted: Array<{ kind: "domain" | "handle" | "company", value: string, evidence: Evidence }>, droppedCount: number }`
- **Invariants:**
  - Restricted to kinds `domain`, `handle`, `company` only.
  - Non-empty evidence required.
  - Normalization via `normalizeDomain`, `normalizeHandle`, `normalizeCompany`.
  - Deduplication across candidate list and against `existingEntityKeys` (`<kind>:<normalizedValue>`).
  - Synchronous SSRF host check: drops IP literals (`127.0.0.1`, `10.0.0.5`, `192.168.1.1`, `169.254.169.254`), `localhost`, and internal hostnames.
  - Capped at 5 (`MAX_NEW_ENTITIES = 5`); input order preserved.

### 3.7 ClassifierResult
Output from the ML classifier service (`services/classifier/` and `lib/classifier.js`).

```typescript
type ClassifierResult = {
  probability: number; // Float between 0.0 and 1.0 (P(scam); NaN rejected)
  label: "suspicious" | "benign";
  topTerms: string[];
  scamType?: string; // Informational string, not used by scoring
};
```

### 3.8 ScoreResult
Pure code scoring engine output (`lib/scoring/score.js`).

```typescript
type RiskLevel = "low" | "medium" | "high" | "cannot_verify";
type ConfidenceLevel = "low" | "medium" | "high";
type FlagPointStatus = "counted" | "group_suppressed" | "duplicate_ignored";

type FlagPointItem = {
  id: string;
  weight: number;
  points: number;
  status: FlagPointStatus;
  agents: string[];
};

type ScoreResult = {
  level: RiskLevel;
  score: number; // Integer 0 to 100
  confidence: ConfidenceLevel;
  completedCount: number;
  eligibleCount: number;
  completionRatio: number; // completedCount / eligibleCount (0 if eligibleCount is 0)
  rulesFired: string[]; // Hard rules fired
  flagPoints: FlagPointItem[]; // Deterministic: sorted by points desc then id asc
  classifierPoints: number; // 0..25 from probability per D4
  confidenceCapped: boolean; // true if capped at medium by external-evidence rule
  reasonCodes: string[]; // e.g. ["no_eligible_agents"]
  fallbackWeightFlags: string[]; // flags that used severity fallback weights
};
```

*Scoring Invariants & Rules:*
1. **Eligibility:** Each `(agent, round)` result with status `ok` or `could_not_check` counts toward `eligibleCount`. Skipped results are not counted. `completedCount` counts `ok` results.
2. **Zero eligible:** When `eligibleCount === 0`, result is `level: "cannot_verify"`, `score: 0`, `confidence: "low"`, `reasonCodes: ["no_eligible_agents"]`.
3. **Flag deduplication & groups (D1):**
   - Flags collected only from `ok` results.
   - Deduplicated across agents and rounds by `id`. Additional instances marked `duplicate_ignored`.
   - Fee group: `scholarship_fee_demand` and `fee_before_selection` form group `fee`. Only the highest weight among present members counts toward score; other group members receive 0 points with status `group_suppressed`.
   - Weights come from `config.flagWeights[id]`, falling back to `config.severityWeights[severity]` if missing (populating `fallbackWeightFlags`).
4. **Classifier points (D4):**
   - Scaled from `classifierResult.probability` (P(scam)) when `classifier_client` status is `ok`:
     `classifierPoints = Math.round(25 * Math.max(0, (probability - 0.5) / 0.5))`
   - 0 points when probability <= 0.5; 25 points at probability 1.0. No ok classifier result means 0 points.
   - Total score: `clamp(Math.round(sum of flag points + classifierPoints), 0, 100)`.
5. **Hard rules (D5):**
   - Hard rules in `config.hardRules`: `scholarship_fee_demand`, `mule_account_request`, `graph_match` (from `ok` results).
   - If any hard rule fires: `level` is `"high"`, `score = Math.max(score, config.thresholds.high)` (floor 60 by default), rule listed in `rulesFired`, and `cannot_verify` is never applied.
   - `scholarship_fee_demand` hard rule triggers even if suppressed in the fee group for points.
6. **Thresholds:**
   - Below 25: `low`.
   - 25 up to below 60: `medium`.
   - 60 and above: `high`.
7. **Cannot verify rule:**
   - If `(completedCount / eligibleCount) < 0.40` AND `score < 60` AND no hard rule fired: level is `cannot_verify`.
8. **Confidence & cap (D2):**
   - Base confidence: `>= 0.80` is `high`, `>= 0.50` is `medium`, else `low`.
   - Cap: Capped at `medium` (`confidenceCapped = true`) unless at least one external-evidence agent (`website_forensics`, `official_verifier`, `reputation_osint`, `payment_entity`) completed with status `ok`. A text-only Low result stays Low; the cap only affects confidence.
   - If `level` is `cannot_verify`, confidence is `low`.

### 3.8.1 Starting Weight Table & Config Values
- **High flags (16):**
  - `scholarship_fee_demand`: 30
  - `fee_before_selection`: 30
  - `mule_account_request`: 40
  - `bank_details_request`: 25
  - `otp_or_id_request`: 30
  - `authority_impersonation`: 25
  - `task_deposit_script`: 30
  - `apk_download_prompt`: 30
  - `qr_code_payment_request`: 20
  - `lookalike_domain`: 20
  - `non_gov_domain_claiming_gov`: 25
  - `personal_payment_id`: 25
  - `official_warning_found`: 40
  - `scam_reports_found`: 25
  - `graph_match`: 40
  - `url_in_threat_feed`: 40
- **Medium flags (8):**
  - `no_interview_selection`: 15
  - `guaranteed_income`: 15
  - `free_email_recruiter`: 15
  - `domain_new`: 20
  - `not_on_official_portal`: 20
  - `review_burst`: 10
  - `copied_content`: 10
  - `classifier_high`: 0
- **Low flags (5):**
  - `urgency_pressure`: 10
  - `off_platform_contact`: 10
  - `domain_no_history`: 5
  - `ssl_anomaly`: 5
  - `foreign_or_voip_number`: 5
- **Severity fallback weights:** high 25, medium 15, low 5.
- **Config shape:**
  ```javascript
  {
    thresholds: { medium: 25, high: 60 },
    cannotVerifyRatio: 0.40,
    classifier: { maxPoints: 25, zeroAt: 0.5, fullAt: 1.0 },
    confidence: { high: 0.80, medium: 0.50 },
    flagGroups: { fee: ["scholarship_fee_demand", "fee_before_selection"] },
    hardRules: ["scholarship_fee_demand", "mule_account_request", "graph_match"],
    externalEvidenceAgents: ["website_forensics", "official_verifier", "reputation_osint", "payment_entity"]
  }
  ```

### 3.9 Report
The user-facing report.

```typescript
type ScamTypeGuess =
  | "scholarship"
  | "internship"
  | "task_job"
  | "mule_offer"
  | "competition"
  | "overseas_agent"
  | "unknown";

type ChecklistItem = {
  text: string;
  url?: string; // Optional direct registry or verification link
};

type ActionItem = {
  id: "college_email" | "fraud_help" | "copy_checklist";
  label: string;
};

type Report = {
  checkId: string; // UUID
  riskLevel: RiskLevel;
  score: number; // Integer 0 to 100
  confidence: ConfidenceLevel;
  scamTypeGuess: ScamTypeGuess;
  language: "en" | "hi";
  summary: string;
  flags: Flag[];
  verified: string[];
  couldNotCheck: string[]; // Checks that failed or timed out
  notApplicable: string[]; // Checks that were skipped
  checklist: ChecklistItem[]; // Array of { text, url? }
  actions: ActionItem[];
  disclaimer: string;
  generatedAt: string; // ISO 8601
};
```

### 3.10 ProgressEvent
Server-Sent Events (SSE) union for `/api/checks/:id/stream`.

```typescript
type ProgressEventType = "stage" | "round" | "agent" | "complete" | "error";

type AgentProgressEvent = {
  type: "agent";
  agent: string;
  round: number;
  status: "started" | "done" | "skipped" | "could_not_check";
  summary?: string | null;
};

type RoundProgressEvent = {
  type: "round";
  round: number; // 1 or 2
};

type StageProgressEvent = {
  type: "stage";
  stage: "extracting" | "investigating" | "scoring" | "writing_report";
};

type CompleteProgressEvent = {
  type: "complete";
  checkId: string;
  riskLevel: RiskLevel;
};

type ErrorProgressEvent = {
  type: "error";
  code: ApiErrorCode; // Strictly uses ApiErrorCode enum
  message: string;
};

type ProgressEvent =
  | AgentProgressEvent
  | RoundProgressEvent
  | StageProgressEvent
  | CompleteProgressEvent
  | ErrorProgressEvent;
```

### 3.11 ApiError
Standardized error response.

```typescript
type ApiErrorCode =
  | "VALIDATION_ERROR"
  | "NOT_FOUND"
  | "INVALID_STATE"
  | "EXPIRED"
  | "RATE_LIMITED"
  | "INTERNAL";

type ApiError = {
  error: string; // User-safe message
  code: ApiErrorCode;
  details?: unknown; // MUST NEVER echo user content or internal stack traces
};
```

### 3.12 Feedback
User feedback surviving check deletion.

```typescript
type Feedback = {
  id: number; // Integer primary key
  checkId: string | null; // Nullable; SET NULL when check is deleted
  verdict: "right" | "wrong"; // Strictly "right" or "wrong"
  riskLevelShown: RiskLevel;
  comment: string | null; // Max 500 characters
  createdAt: string; // ISO 8601
};
```

### 3.13 GraphMatch & GraphNode
Scam intelligence graph lookup result.

```typescript
type GraphNode = {
  id: number; // Integer primary key
  kind: "upi" | "domain" | "handle" | "phone" | "company";
  value: string;
  firstSeen: string; // ISO 8601
  lastSeen: string; // ISO 8601, NOT NULL
  reportCount: number;
};

type GraphMatch = {
  matched: boolean;
  node?: GraphNode;
  linkedNodes: GraphNode[];
  earlierReportCount: number;
};
```

### 3.14 CaseFile (Snapshot)
The shared blackboard representing everything known about a check.

```typescript
type CaseFileEvent = {
  id: number; // Integer ID
  round: number;
  type: "stage" | "round" | "agent" | "complete" | "error";
  agent?: string | null;
  status?: string | null;
  summary?: string | null;
  createdAt: string;
};

type CaseFile = {
  check: {
    id: string; // UUID
    status: CheckStatus;
    currentRound: number; // Integer, 0, 1, or 2
    language: "en" | "hi";
    riskLevel?: RiskLevel | null;
    score?: number | null; // Integer, 0..100
    confidence?: ConfidenceLevel | null;
    failureReason?: string | null;
    createdAt: string;
    updatedAt: string;
    expiresAt: string;
  };
  inputs: CheckInputRow[];
  entities: Entity[];
  findings: AgentResult[];
  events: CaseFileEvent[];
  control: {
    processedEntitiesByAgent: Record<string, string[]>; // agentName -> ["kind:value"]
  };
};
```

### 3.15 ToolResult
Standardized result contract for all external and internal tool operations in L2.

```typescript
type ToolErrorCode =
  | "TIMEOUT"
  | "NETWORK"
  | "RATE_LIMITED"
  | "UPSTREAM_ERROR"
  | "INVALID_INPUT"
  | "BLOCKED"
  | "NO_KEY"
  | "AUTH"
  | "BUDGET_EXCEEDED"
  | "PARSE_ERROR";

type ToolResult<T = unknown> =
  | {
      ok: true;
      data: T;
      cached: boolean;
      fetchedAt: string; // ISO 8601
    }
  | {
      ok: false;
      error: {
        code: ToolErrorCode;
        message: string; // Must NEVER contain secrets, request URLs with keys, or response bodies
      };
    };
```

---

## 4. Fixed Flag Registry (29 Flags)

Flag IDs and severities are strictly fixed. Agents must emit exact IDs, and flag severities must strictly equal the registry default.

| Flag ID | Default Severity | Emitted By | Evidence Requirement & Trigger Description |
|---|---|---|---|
| `scholarship_fee_demand` | `high` | Message Analyst | Upfront application, registration, or processing fee demanded for a scholarship. Evidence: quoted message text. (Hard rule) |
| `fee_before_selection` | `high` | Message Analyst | Registration, training, or security fee requested before offer or interview. Evidence: quoted message text. |
| `mule_account_request` | `high` | Message Analyst | Soliciting bank account rental, SIM card handover, or ATM card forwarding. Evidence: quoted message text. (Hard rule) |
| `bank_details_request` | `high` | Message Analyst | Requesting bank password, net banking credentials, ATM PIN, or card details. Evidence: quoted message text. |
| `otp_or_id_request` | `high` | Message Analyst | Soliciting OTP, Aadhaar, PAN, or personal credentials for "verification". Evidence: quoted message text. |
| `authority_impersonation` | `high` | Message Analyst / Official Verifier | Posing as an official ministry, government authority, or reputable institution. Evidence: quoted message text or official URL. |
| `task_deposit_script` | `high` | Message Analyst | Small payout followed by mandatory deposit for VIP/premium tasks. Evidence: quoted message text. |
| `apk_download_prompt` | `high` | Message Analyst | Prompting user to download or install an out-of-store Android APK. Evidence: quoted message text or link. |
| `url_in_threat_feed` | `high` | Website Forensics / Reputation | URL or host confirmed in a threat feed (URLhaus, urlscan). Evidence: threat feed lookup URL or reference. (A miss is not a flag) |
| `qr_code_payment_request` | `high` | Message Analyst | Sending a QR code to "receive" funds (reverse UPI collection fraud). Evidence: quoted message text. |
| `lookalike_domain` | `high` | Website Forensics | Domain visually or phonetically impersonating a legitimate institution. Evidence: verification URL or quoted domain identifier. |
| `non_gov_domain_claiming_gov` | `high` | Official Verifier / Website Forensics | Claiming to be an official Indian government scheme on a non-`.gov.in` domain. Evidence: quoted domain identifier or official portal URL. |
| `personal_payment_id` | `high` | Payment & Entity | Payment requested to a personal UPI handle or individual bank account. Evidence: quoted payment identifier. |
| `official_warning_found` | `high` | Official Verifier / Reputation | PIB Fact Check or institution advisory warning against this specific offer. Evidence: official source URL. |
| `scam_reports_found` | `high` | Reputation / OSINT | Multiple corroborated public scam complaints on forums, Reddit, or consumer sites. Evidence: complaint source URL. |
| `graph_match` | `high` | Payment & Entity | Identifier matches known scam entity in the scam intelligence graph. Evidence: quoted identifier matching graph node. (Hard rule) |
| `no_interview_selection` | `medium` | Message Analyst | Direct selection or job offer letter issued without interview or application. Evidence: quoted message text. |
| `guaranteed_income` | `medium` | Message Analyst | Unrealistic promises of guaranteed daily/weekly earnings for minimal effort. Evidence: quoted message text. |
| `free_email_recruiter` | `medium` | Payment & Entity | Recruiter contacting from free webmail (gmail/yahoo/outlook) claiming enterprise identity. Evidence: quoted email identifier. |
| `domain_new` | `medium` | Website Forensics | Website domain registered fewer than 30 days ago. Evidence: RDAP lookup URL or quoted domain identifier. |
| `not_on_official_portal` | `medium` | Official Verifier | Claimed scholarship or program absent from official portal (e.g. NSP). Evidence: official registry search URL. |
| `review_burst` | `medium` | Reputation / OSINT | Suspicious temporal cluster of identical 5-star reviews on Trustpilot/YouTube. Evidence: review page URL. |
| `copied_content` | `medium` | Website Forensics / Reputation | Verbatim about-us or policy text copied from another established organization. Evidence: source comparison URL or quote. |
| `classifier_high` | `medium` | Classifier Client | ML classifier scam probability > 0.80. Weight is 0 in scoring (informational only). Evidence: quoted top contributing terms present in message text. |
| `urgency_pressure` | `low` | Message Analyst | Artificial countdown or deadline pressure to act before verifying. Evidence: quoted message text. |
| `off_platform_contact` | `low` | Message Analyst | Pressure to move communication to personal Telegram or WhatsApp channels. Evidence: quoted message text. |
| `domain_no_history` | `low` | Website Forensics | Domain has no prior archived snapshot records in the Wayback Machine. Evidence: Wayback Machine check URL or quoted domain identifier. |
| `ssl_anomaly` | `low` | Website Forensics | Missing, self-signed, invalid, or mismatched SSL/TLS certificate. Evidence: crt.sh/SSL verification URL or quoted domain identifier. |
| `foreign_or_voip_number` | `low` | Payment & Entity | Non-Indian country code or a number type reported as VoIP or unknown. Evidence: quoted phone number identifier. |

---

## 5. Database Mapping & L0 Gap Analysis

Every contract field maps to target SQLite tables and columns. Below is the full mapping specification:

| Contract | Field | SQLite Table | SQLite Column | Target Type / Constraint | L0 Provisional Code Status / Conflict |
|---|---|---|---|---|---|
| `Check` | `id` | `checks` | `id` | `TEXT PRIMARY KEY` | Conforms (UUID string) |
| `Check` | `status` | `checks` | `status` | `TEXT NOT NULL` | Conforms |
| `Check` | `currentRound` | `checks` | `current_round` | `INTEGER NOT NULL DEFAULT 0` | **Missing in L0** (`checks` has no `current_round`) |
| `Check` | `language` | `checks` | `language` | `TEXT NOT NULL DEFAULT 'en'` | Conforms |
| `Check` | `riskLevel` | `checks` | `risk_level` | `TEXT` | Conforms |
| `Check` | `score` | `checks` | `score` | `INTEGER CHECK (score >= 0 AND score <= 100)` | **Conflict in L0** (L0 defines `score REAL` without `CHECK` constraint) |
| `Check` | `confidence` | `checks` | `confidence` | `TEXT` | Conforms |
| `Check` | `failureReason`| `checks` | `failure_reason`| `TEXT` | **Missing in L0** (`checks` has no `failure_reason`) |
| `Check` | `createdAt` | `checks` | `created_at` | `TEXT NOT NULL` | Conforms |
| `Check` | `updatedAt` | `checks` | `updated_at` | `TEXT NOT NULL` | **Missing in L0** (`checks` has no `updated_at`) |
| `Check` | `expiresAt` | `checks` | `expires_at` | `TEXT NOT NULL` | Conforms |
| `CheckInputRow` | `id` | `check_inputs` | `id` | `INTEGER PRIMARY KEY AUTOINCREMENT` | **Conflict in L0** (L0 defines `id TEXT PRIMARY KEY`) |
| `CheckInputRow` | `checkId` | `check_inputs` | `check_id` | `TEXT NOT NULL` | Conforms (`FK -> checks(id) ON DELETE CASCADE`) |
| `CheckInputRow` | `type` | `check_inputs` | `type` | `TEXT NOT NULL` | **Conflict in L0** (L0 missing `"youtube_url"` in types) |
| `CheckInputRow` | `value` | `check_inputs` | `value` | `TEXT` | Conforms |
| `CheckInputRow` | `filePath` | `check_inputs` | `file_path` | `TEXT` | Conforms |
| `CheckInputRow` | `mimeType` | `check_inputs` | `mime_type` | `TEXT` | **Missing in L0** (`check_inputs` has no `mime_type`) |
| `CheckInputRow` | `sizeBytes` | `check_inputs` | `size_bytes` | `INTEGER` | **Missing in L0** (`check_inputs` has no `size_bytes`) |
| `CheckInputRow` | `createdAt` | `check_inputs` | `created_at` | `TEXT NOT NULL` | **Missing in L0** (`check_inputs` has no `created_at`) |
| `Entity` | `id` | `entities` | `id` | `INTEGER PRIMARY KEY AUTOINCREMENT` | **Conflict in L0** (L0 defines `id TEXT PRIMARY KEY`) |
| `Entity` | `checkId` | `entities` | `check_id` | `TEXT NOT NULL` | Conforms (`FK -> checks(id) ON DELETE CASCADE`) |
| `Entity` | `kind` | `entities` | `kind` | `TEXT NOT NULL` | Conforms |
| `Entity` | `value` | `entities` | `value` | `TEXT NOT NULL` | Conforms |
| `Entity` | `source` | `entities` | `source` | `TEXT NOT NULL` | Conforms |
| `Entity` | `discoveredBy` | `entities` | `discovered_by` | `TEXT` | **Missing in L0** (`entities` has no `discovered_by`) |
| `Entity` | `round` | `entities` | `round` | `INTEGER NOT NULL DEFAULT 0` | **Missing in L0** (`entities` has no `round`) |
| `Entity` | `confirmed` | `entities` | `confirmed` | `INTEGER NOT NULL DEFAULT 0` | Conforms |
| `Entity` | `evidence` | `entities` | `evidence_json` | `TEXT` | **Missing in L0** (`entities` has no `evidence_json`) |
| *(Constraint)* | | `entities` | | `UNIQUE(check_id, kind, value)` | **Missing in L0** (`entities` lacks unique index) |
| `AgentResult` | `id` | `agent_results` | `id` | `INTEGER PRIMARY KEY AUTOINCREMENT` | **Conflict in L0** (L0 defines `id TEXT PRIMARY KEY`) |
| `AgentResult` | `checkId` | `agent_results` | `check_id` | `TEXT NOT NULL` | Conforms (`FK -> checks(id) ON DELETE CASCADE`) |
| `AgentResult` | `agent` | `agent_results` | `agent` | `TEXT NOT NULL` | Conforms |
| `AgentResult` | `round` | `agent_results` | `round` | `INTEGER NOT NULL` | **Missing in L0** (`agent_results` has no `round`) |
| `AgentResult` | `kind` | `agent_results` | `kind` | `TEXT NOT NULL` | **Missing in L0** (`agent_results` has no `kind`) |
| `AgentResult` | `status` | `agent_results` | `status` | `TEXT NOT NULL` | Conforms |
| `AgentResult` | `reason` | `agent_results` | `reason` | `TEXT` | **Missing in L0** (`agent_results` has no `reason`) |
| `AgentResult` | `flags` | `agent_results` | `flags_json` | `TEXT NOT NULL DEFAULT '[]'` | Conforms |
| `AgentResult` | `verified` | `agent_results` | `verified_json` | `TEXT NOT NULL DEFAULT '[]'` | Conforms |
| `AgentResult` | `newEntities` | `agent_results` | `new_entities_json` | `TEXT NOT NULL DEFAULT '[]'` | **Missing in L0** (`agent_results` has no `new_entities_json`) |
| `AgentResult` | `processedEntities` | `agent_results` | `processed_json` | `TEXT NOT NULL DEFAULT '[]'` | **Missing in L0** (`agent_results` has no `processed_json`) |
| `AgentResult` | `unchecked` | `agent_results` | `unchecked_json` | `TEXT NOT NULL DEFAULT '[]'` | **Missing in L0** (`agent_results` has no `unchecked_json`) |
| `AgentResult` | `manualChecks` | `agent_results` | `manual_checks_json` | `TEXT NOT NULL DEFAULT '[]'` | **Missing in L0** (`agent_results` has no `manual_checks_json`) |
| `AgentResult` | `trace` | `agent_results` | `trace_json` | `TEXT` | **Missing in L0** (`agent_results` has no `trace_json`) |
| `AgentResult` | `notes` | `agent_results` | `notes` | `TEXT` | Conforms |
| `AgentResult` | `durationMs` | `agent_results` | `duration_ms` | `INTEGER` | Conforms |
| *(Constraint)* | | `agent_results` | | `UNIQUE(check_id, agent, round)` | **Missing in L0** (`agent_results` lacks unique index) |
| `CaseFileEvent` | `id` | `check_events` | `id` | `INTEGER PRIMARY KEY AUTOINCREMENT` | **Missing in L0** (`check_events` table does not exist) |
| `CaseFileEvent` | `checkId` | `check_events` | `check_id` | `TEXT NOT NULL` | **Missing in L0** |
| `CaseFileEvent` | `round` | `check_events` | `round` | `INTEGER NOT NULL` | **Missing in L0** |
| `CaseFileEvent` | `type` | `check_events` | `type` | `TEXT NOT NULL` | **Missing in L0** |
| `CaseFileEvent` | `agent` | `check_events` | `agent` | `TEXT` | **Missing in L0** |
| `CaseFileEvent` | `status` | `check_events` | `status` | `TEXT` | **Missing in L0** |
| `CaseFileEvent` | `summary` | `check_events` | `summary` | `TEXT` | **Missing in L0** |
| `CaseFileEvent` | `createdAt` | `check_events` | `created_at` | `TEXT NOT NULL` | **Missing in L0** |
| `Report` | `checkId` | `reports` | `check_id` | `TEXT PRIMARY KEY` | Conforms (`FK -> checks(id) ON DELETE CASCADE`) |
| `Report` | `*` | `reports` | `report_json` | `TEXT NOT NULL` | Conforms |
| `Report` | `generatedAt` | `reports` | `created_at` | `TEXT NOT NULL` | Conforms |
| `Feedback` | `id` | `feedback` | `id` | `INTEGER PRIMARY KEY AUTOINCREMENT` | **Conflict in L0** (L0 defines `id TEXT PRIMARY KEY`) |
| `Feedback` | `checkId` | `feedback` | `check_id` | `TEXT` | **Conflict in L0** (L0 defines `check_id TEXT NOT NULL` with no FK; target is nullable with `FK -> checks(id) ON DELETE SET NULL`) |
| `Feedback` | `verdict` | `feedback` | `verdict` | `TEXT NOT NULL` | **Conflict in L0** (L0 allows arbitrary text; target is strictly `"right" \| "wrong"`) |
| `Feedback` | `riskLevelShown` | `feedback` | `risk_level_shown` | `TEXT NOT NULL` | **Missing in L0** (`feedback` has no `risk_level_shown`) |
| `Feedback` | `comment` | `feedback` | `comment` | `TEXT CHECK (comment IS NULL OR length(comment) <= 500)` | **Conflict in L0** (L0 has unconstrained `comment`) |
| `Feedback` | `createdAt` | `feedback` | `created_at` | `TEXT NOT NULL` | Conforms |
| `GraphNode` | `id` | `graph_nodes` | `id` | `INTEGER PRIMARY KEY AUTOINCREMENT` | **Conflict in L0** (L0 defines `id TEXT PRIMARY KEY`) |
| `GraphNode` | `kind` | `graph_nodes` | `kind` | `TEXT NOT NULL` | Conforms |
| `GraphNode` | `value` | `graph_nodes` | `value` | `TEXT NOT NULL` | Conforms |
| `GraphNode` | `firstSeen` | `graph_nodes` | `first_seen` | `TEXT NOT NULL` | Conforms |
| `GraphNode` | `lastSeen` | `graph_nodes` | `last_seen` | `TEXT NOT NULL` | **Missing in L0** (`graph_nodes` has no `last_seen`) |
| `GraphNode` | `reportCount` | `graph_nodes` | `report_count` | `INTEGER NOT NULL DEFAULT 1` | Conforms |
| *(Constraint)* | | `graph_nodes` | | `UNIQUE(kind, value)` | Conforms |
| `GraphEdge` | `id` | `graph_edges` | `id` | `INTEGER PRIMARY KEY AUTOINCREMENT` | **Conflict in L0** (L0 defines `id TEXT PRIMARY KEY`) |
| `GraphEdge` | `nodeA` | `graph_edges` | `node_a` | `INTEGER NOT NULL` | **Conflict in L0** (L0 node_a matches TEXT ids; target is integer FK) |
| `GraphEdge` | `nodeB` | `graph_edges` | `node_b` | `INTEGER NOT NULL` | **Conflict in L0** (L0 node_b matches TEXT ids; target is integer FK) |
| `GraphEdge` | `checkRef` | `graph_edges` | `check_ref` | `TEXT NOT NULL` | **Conflict in L0** (L0 check_ref is nullable; target is `NOT NULL` and deliberately NOT a foreign key) |
| `GraphEdge` | `createdAt` | `graph_edges` | `created_at` | `TEXT NOT NULL` | Conforms |
| `CacheEntry` | `key` | `lookup_cache` | `key` | `TEXT PRIMARY KEY` | Conforms |
| `CacheEntry` | `value` | `lookup_cache` | `result_json` | `TEXT NOT NULL` | Conforms |
| `CacheEntry` | `fetchedAt` | `lookup_cache` | `fetched_at` | `INTEGER NOT NULL` | **Conflict in L0** (L0 stores ISO text; target is integer epoch seconds) |
| `CacheEntry` | `ttlSeconds` | `lookup_cache` | `ttl_seconds` | `INTEGER NOT NULL` | Conforms |

---

## 6. Implementation Notes for Step C (Database & Migrations)

*(These notes guide Step C implementation and will not contain active code until Step C starts)*:
1. **Foreign Keys Enforcement:** Verify `PRAGMA foreign_keys = ON;` is explicitly executed on every SQLite connection, with an automated integration test verifying cascade deletion of child records.
2. **Expired Checks Deletion:** The `deleteExpired()` maintenance query must delete the file paths stored in `check_inputs.file_path` only after verifying that each path is strictly resolved within the configured upload directory (no hardcoded `uploads/`, preventing directory traversal), before deleting database rows across cascaded tables.
3. **Migration 2 Table Rebuild Pattern:** Because SQLite alters are limited, Migration 2 will upgrade table schemas (converting child row IDs to `INTEGER PRIMARY KEY AUTOINCREMENT`, adding unique constraints, and nullable cascade set null on `feedback`) using SQLite's canonical table rebuild pattern:
   - Temporarily disable foreign keys (`PRAGMA foreign_keys = OFF;`).
   - Create new target tables `_new`.
   - Copy existing records across.
   - Drop old tables and rename `_new` tables to standard names.
   - Re-enable foreign keys (`PRAGMA foreign_keys = ON;`) and check consistency with `PRAGMA foreign_key_check;`.
