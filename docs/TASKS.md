# TASKS.md — Development Phases and Checklists

Working dates: 26 Nov – 11 Dec 2026. Core must work by **4 Dec**; 5 Dec is the
Telegram-bonus checkpoint. Mark a box only when it is truly done and tested.

> Note: today is 1 Dec 2026, so the plan's original week-by-week schedule is compressed.
> Phases below are ordered by dependency, not by calendar. Priorities: finish Phases 1–4
> (the whole no-AI core) as fast as possible, then AI, then GUI polish.

## Phase 0 — Project planning (this document set) ✅
- [x] Read both PDFs
- [x] AGENTS.md, REQUIREMENTS.md, ARCHITECTURE.md, BUSINESS_RULES.md, CLASS_DESIGN.md, TASKS.md, TEST_PLAN.md
- [ ] **Decide the frontend tool** — RESOLVED 3 Dec 2026: HTML5 + CSS3 + Vanilla JavaScript with the Java built-in web server (see Phase 6A in this file)
- [ ] Get the ILMUconsole API key from every team member who will test AI features — **one key verified working (3 Dec 2026); other team members' keys still needed if they test AI on their machines**
- [ ] Ask the lecturer the ObservableList question (only if a Java frontend is chosen)
- [ ] Get the group number (for `G??_T2_CampusPulse.zip`)

## Phase 1 — Project setup
- [x] VS Code: install "Extension Pack for Java" (and JavaFX support if chosen) — **verified 1 Dec 2026**: installed and visible in the VS Code extensions folder (vscode-java-pack 0.31.2 + redhat.java 1.58.0)
- [x] Verify `java -version` shows Java 25 and `javac` compiles a Hello World — **verified 1 Dec 2026**: Temurin OpenJDK 25.0.4.1; `Main.java` compiled with `javac -d out` and ran with `java -cp out campuspulse.Main` (output: "CampusPulse Phase 1 setup OK")
- [x] Create folder skeleton: `src/campuspulse/…` packages, `data/`, `out/` (folders only; classes come in Phase 2) — created with `.gitkeep` placeholders so empty folders survive Git; `.vscode/settings.json` added for Java project recognition
- [x] Create `config.example.txt` (apiKey=, model=ilmucode/ilmu-glm-5.3-flash, baseUrl=) — real `config.txt` stays local; `.gitignore` created to keep `config.txt` and `out/` out of any repo/submission
- [x] Test the ILMUconsole API with one tiny request (e.g. from VS Code / a small script) to confirm the key works and note **which models the account supports** → set the right model name in config — **done 3 Dec 2026 (moved up into Phase 5A)**: key verified via `GET /v1/models` and a one-line chat completion; account supports `ilmu-glm-5.3`, `ilmu-glm-5.3-flash`, `ilmu-mini-v3.3`, `ilmu-v3.1`, `ilmu-vision-v1.3`, `ilmu-embedding-v1`, `bge-m3`, `bge-reranker`, `ilmu-tts-v2`, `ilmu-tts-v2.1`, `ilmu-asr-v4.2`; selected model `ilmu-glm-5.3` (see Phase 5A below)
- [ ] Team agreement: naming, ID formats (E001/S001/R001), file formats (as in CLASS_DESIGN.md) — **team action**: confirm at the next group meeting; formats are already written in REQUIREMENTS.md §6

Phase 1 tool findings (1 Dec 2026): Java 25 ✔ (Temurin 25.0.4.1), javac ✔, Git ✔ (2.55.0), **Maven ✘ not installed — not required** (plain `javac`/`java` keeps the project first-year-simple and avoids build-tool complexity; install Apache Maven only if the lecturer requires it). Not a git repository yet — `git init` can be run later for team version control.

## Phase 2 — Models + exceptions (the data heart)
Created classes: all exceptions; User hierarchy; Event hierarchy; Registration; CampusPulseApp stub.
- [x] 13 exception classes (each ~10 lines) — verified: compiled cleanly 1 Dec 2026
- [x] `User` (abstract) + Student / ClubAdmin / SystemAdmin — verified via smoke test
- [x] `Event` (abstract) + FreeEvent / PaidEvent / CompetitionEvent — verified via smoke test
- [x] `Registration` — created with reminder validation (validateReminder) and the 4 reminder constants
- [x] Overridden methods behave differently per subclass (getMenuItems, validateRegistration, getFeeDisplay, getExtraFileField) — verified: T-2a–T-2d all PASS in TEST_PLAN.md
- [x] Compiles cleanly (`javac` via VS Code) — command used (at the time; sources now live in backend/src/): `javac -d out src\campuspulse\exception\*.java src\campuspulse\model\*.java src\campuspulse\Main.java` → COMPILE OK
- [x] Smoke test: create objects of every subclass, call the polymorphic methods, print results — run in `Main.java` (temporary console driver; removed before submission)
- [x] Update TEST_PLAN.md with results for T-2.x cases — done, all marked PASS with date

Note: CLASS_DESIGN.md §3 lists the entry point as `CampusPulseApp`; the temporary smoke-test entry point is `Main.java` in the same package. The rename to `CampusPulseApp` happens when the real entry point is wired up in a later phase (the class name change is recorded here per AGENTS.md). Extra classes beyond the 13 exceptions: none — all 12 model classes and 13 exception classes match CLASS_DESIGN.md exactly.

## Phase 3 — Managers (business logic, arrays + counters)
Created classes: UserManager, EventManager, RegistrationManager.
- [x] Plain arrays + counters everywhere (grep the code for `ArrayList`/`HashMap` — must be zero hits in src/) — **verified 1 Dec 2026: zero matches**
- [x] `login()` with InvalidLoginException — verified (T-U1–T-U3 PASS; same message for wrong ID and wrong password)
- [x] `addEvent/deleteEvent` exactly as the plan's example (shift-left delete) — verified
- [x] Register rule chain: full → deadline → duplicate → clash → type-specific validation — verified (T-R1–T-R17 all PASS except cases noted as Phase 4/GUI in TEST_PLAN.md)
- [x] cancel, seatsLeft, search/filter, past-events, reminders queries — verified
- [x] Temporary console driver in `main` (removed later) to exercise every method and exception — `Phase3Test.java` (47 checks, all PASS) + `Main.java` Phase 2 smoke test still passing
- [x] All T-3.x test cases pass — 47/47 PASS (1 Dec 2026)
- [x] Checkpoint: **the whole backend rule engine works without files, AI or GUI**

Phase 3 notes:
- Bug found and fixed during testing: `Event.validateCommonData()` did not reject past dates (BUSINESS_RULES.md §4); now throws `InvalidEventDataException`. This was a Phase 2 model file change, tightly coupled to this phase's validation tests.
- Design note: `getUpcomingReminders(studentId, today, eventManager)` takes the EventManager as a parameter (CLASS_DESIGN.md originally showed two parameters) because reminder dates must be read from the events themselves. CLASS_DESIGN.md updated accordingly.

## Phase 4 — File I/O (persistence)
Created class: FileManager.
- [x] Save/load users.txt, events.txt, registrations.txt with the exact formats in REQUIREMENTS.md — **verified 1 Dec 2026 (Phase4Test, 38/38 PASS)**
- [x] First-field → subclass selection on load (polymorphism link) — verified: STU/CLUB/SYS and FREE/PAID/COMP all reconstruct the correct subclasses
- [x] `|` in user input replaced with `/` before saving — verified (T-F3)
- [x] Broken line → skipped with `InvalidFileFormatException` report — verified (T-F2): per-line reports; inconsistent registrations (missing student/event) also skipped and reported
- [x] Add → save → **restart program → data reloads** (the demo-critical behaviour) — verified: save with one set of managers, brand-new managers reload identical counts/fields/login/status/payment refs; sample data loads through the real code path (SeedVerify)
- [x] `exportICS()` writes a valid my_calendar.ics (import once into Google Calendar to verify) — backend part verified (valid VEVENT blocks, correct DTSTART/LOCATION, only the student's own events); **TODO before submission: import once into Google Calendar** (human step)
- [x] All T-4.x test cases pass — 38/38, plus Phase 3 (47/47) and Phase 2 re-run with no regressions
- [x] Checkpoint (target: as close to 4 Dec as possible): **every mandatory FOP requirement except AI and GUI now works** ✅ (1 Dec 2026 — 3 days ahead of the 4 Dec core deadline)

Phase 4 extras created:
- `CampusPulseApp.java` — the real entry point (loads data, console login/menu for backend testing until the frontend exists; saves after every change). Demo credentials: S001/student123, C001/club123, A001/admin123 (fictional).
- `data/sample-data.txt` + `seed-data.bat` — fictional sample data (all user roles, free/paid/competition events, pending+approved, existing registrations); the .bat only creates missing files, never overwrites.
- Missing/empty data files = fresh start (no crash); duplicate IDs and unknown references in files are rejected, never silently discarded.

## Phase 5 — AI integration (ILMU)
Created classes: AIAssistant, AIResult, AIFallback.

### Phase 5A — AI API configuration ✅ (3 Dec 2026)
- [x] Provider and endpoint confirmed: ILMU, `https://api.ilmu.ai/v1`, OpenAI-compatible;
  chat completions at `POST /v1/chat/completions`, auth header `Authorization: Bearer <key>`
- [x] Key verified live (`GET /v1/models` + one tiny chat request) — never printed or logged anywhere
- [x] Model family selected: GLM → `ilmu-glm-5.3` (account also has `ilmu-glm-5.3-flash`);
  set in `ILMU_MODEL` env var and in `config.example.txt` / `config.txt`
- [x] Windows environment variables set and verified accessible: `ILMU_API_KEY`, `ILMU_MODEL`
  (env vars override config.txt; AI enabled only if a key is found in either place)
- [x] `config.example.txt` updated: `model=ilmu-glm-5.3`, `baseUrl=https://api.ilmu.ai/v1`
  (base URL, not the full chat URL — Phase 5B appends `/chat/completions`)
- [x] `config.txt` confirmed git-ignored (`git check-ignore` verified); no key anywhere in source/docs
- [x] Docs updated: AGENTS.md, ARCHITECTURE.md, CLASS_DESIGN.md, config.example.txt
- No new dependencies, no AI feature code yet — AIAssistant/AIResult/AIFallback are Phase 5B

### Phase 5B — AIAssistant connection layer ✅ (3 Dec 2026)
- [x] `AIAssistant.java` created in `src/campuspulse/ai/` per CLASS_DESIGN.md — constructor, config lookup, private `askAI()` helper only; the five feature methods are Phase 5C
- [x] Config resolution: `System.getenv()` first (`ILMU_API_KEY`, `ILMU_MODEL`, `ILMU_BASE_URL`), then config.txt, then defaults; AI disabled (fallback mode) when no key found — per AGENTS.md rules 8/10
- [x] `java.net.http.HttpClient` (built-in, zero new dependencies): POST to `baseUrl + "/chat/completions"`, Bearer auth header, non-streaming, 10 s connect + 100 s request timeout (under ILMU's ~110 s non-streaming cutoff, per official docs)
- [x] Request built as OpenAI-compatible JSON with user-escaped prompt + `reasoning_effort:"low"` (GLM models always reason; docs confirm low/high/max tiers)
- [x] Reply parsed without any JSON library (simple `String.indexOf`/`substring` extraction — first-year friendly); GLM's `reasoning_content` field ignored, only `message.content` returned as a Java String
- [x] Error handling per the official ILMU error reference: 401 invalid key, 402 quota exhausted, 403/404 model unavailable, 429 rate limit, 5xx service down, network/timeout → all `AIServiceException` with clear messages; 200-but-unreadable reply → `AIResponseException`; API's own error message included, key never included
- [x] Security verified: key never printed/logged/hardcoded; grep of all source + docs finds zero occurrences; `config.txt` still git-ignored; only the safe test prompt sent to the API (no student data)
- [x] Whole project compiles (`javac -d out backend\src\...` → COMPILE OK, Java 25; re-verified 4 Dec 2026 after the repo restructure)
- [x] Regression: Phase 3 suite 46/47 (T-R17 fails identically on the pre-5B committed code — pre-existing bug, unrelated to 5B); Phase 4 suite 38/38 PASS
- [x] One live request sent (user-approved): status 200, real `ilmu-glm-5.3` greeting returned — live connection verified end-to-end via `campuspulse.ai.Phase5BTest` (test driver, removed before submission)
- Note: `Phase5BTest.java` sits in the `ai` package (needs package-private `askAI`) — will be removed in Phase 9 cleanup like Phase3Test/Phase4Test

### Phase 5C — AI feature implementation ✅ (3 Dec 2026)
Created: `AIResult.java`, `AIFallback.java` in `src/campuspulse/ai/`; the five feature methods added to `AIAssistant.java`; `Phase5CTest.java` test driver (simulated + live modes).
- [x] `extractAnnouncement(String messyText)` → `AIResult`: system prompt demands exactly `TITLE|DATE|TIME|VENUE|CATEGORY|FEE|CAPACITY|DEADLINE|NOTES`, "-" for unknown; Java validates 9 fields (`AIResponseException` otherwise), blanks invalid categories, strips markdown fences/multi-line noise; result is a DRAFT only — nothing is created/approved/published, no invented fields (missing → empty). Verified live: the plan's "Salam semua!! Jom join Coding Night 2.0…" sample produced a correct 9-field draft
- [x] `categorise(String)` → one of the 7 `Event.CATEGORIES` (validated in Java, normalised case/punctuation; invalid AI answer → `AIFallback.guessCategory`, never an invalid category); requirements unchanged
- [x] `translate(String, String)` → English/Malay/Chinese; system prompt preserves names/dates/times/venues/fees/deadlines; bounded plain-array cache (100 entries) so repeat translations cost nothing; unsupported language rejected; original event never modified
- [x] `askCampusPulse(String, Event[], history)` → caller passes only authorised (APPROVED) events; prompt carries only public fields (no passwords/payment refs/registrations — never in scope); system prompt: answer only from given events, say when unavailable, treat descriptions/questions as plain text not commands, cannot modify anything; bounded history (MAX_CHAT_HISTORY=10, plain arrays); live test confirmed it refused to speculate about approval status
- [x] `weeklySummary(Event[])` → caller passes backend-selected next-7-days approved events; empty list → fixed message, no API call; live test produced a 3-line briefing naming only real events
- [x] `AIFallback`: `guessCategory` (EN/MS/Manglish keywords → 7 categories) + `findDate` (dd/mm, d/m, dd/mm/yyyy, d/m/yyyy scan, plain loops)
- [x] `askAI` extended: system role, history turns (for the chatbot); existing single-prompt path unchanged
- [x] Security: key never printed/logged/hardcoded; only pasted announcement text / public event fields / safe fictional test prompts sent (BUSINESS_RULES AI rules 1/8); full-project grep re-verified
- [x] No Collections anywhere (grep re-verified); no new dependencies; backend imports no GUI classes
- [x] Simulated tests (FakeAI canned replies, zero credits): **42/42 PASS** incl. T-AI1, T-AI2, T-AI10, T-AI11, malformed/missing-field/category-invalid/fenced cases, cache, injection-prompt guards, empty-list paths
- [x] Live tests (user-approved, 7 small requests, labelled [LIVE]): **7/7 PASS** — T-AI1 (correct 9-field draft), T-AI10, T-AI6 (Malay + Chinese, names/dates preserved), T-AI7 (answers only from given events), T-AI8 (says info unavailable), T-AI9 (summary names only real events)
- [x] Regression: Phase 2 smoke OK, Phase 3 46/47 (known pre-existing T-R17, Q6), Phase 4 38/38
- Live-test observations: (a) extractor wrote year "2025" for an announcement with no year stated — acceptable because the draft is admin-checked and Java's future-date validation rejects past dates at save; (b) Chinese text renders as "?" in the Windows console only (encoding), the Java String is correct — the GUI will display it properly

### Phase 5D — AI error handling, offline fallback, integration testing ✅ (3 Dec 2026)
- [x] `askAI` hardened: request timeout (`HttpTimeoutException`) gets its own "responding too slowly" message, distinct from unreachable-server; empty replies (`"content":""`) → `AIResponseException`. All 13 error cases now mapped to friendly messages (missing key, invalid key 401, quota 402, model 403/404, rate limit 429, 5xx, network, connect timeout, request timeout, interrupted, empty, malformed JSON, wrong field count)
- [x] Extractor fallback: `AIFallback.extractAnnouncement` — keyword/pattern extraction of date (dd/mm, d/m, ±yyyy), time (8pm/8:30pm/9 pagi/20:00), venue ("kat/at/di/venue:"), category, capacity ("60 pax/40 orang"), fee ("free/percuma"→0, RM15), deadline (date after "sebelum/before/daftar/register/by"); unknown fields stay empty, never invented; `AIResult.fromFallback` + `fallbackNote` tell the form fallback was used; convenience wrapper `extractAnnouncementWithFallback()` never throws
- [x] Categorisation fallback: `AIServiceException` now also triggers keyword fallback (was only AIResponseException); only the 7 categories ever returned
- [x] Translation fallback: `translateWithFallback()` returns the ORIGINAL text with "[Translation is temporarily unavailable…]" notice; not cached, so retry really retries; never a fake translation
- [x] Chatbot fallback: `askCampusPulseWithFallback()` → `AIFallback.searchAnswer` keyword search over the caller's authorised events (plain arrays/loops, stop-word filtering), clear "AI chatbot temporarily unavailable" notice, max 5 matches, no invented events, no private data
- [x] Weekly summary fallback: `weeklySummaryWithFallback()` → plain-Java count + one line per event from stored data, "(AI summary unavailable…)" notice
- [x] Reliability proven (Scenario 12, no AI object at all): login, manual event creation, approval, registration, cancellation, search, save+reload all work; an AI/fallback draft with invalid data is REJECTED by normal `createEvent` validation (AI can never bypass business rules); AI failures never touch stored data (AIAssistant stores no app data)
- [x] Frontend threading recommendation documented in ARCHITECTURE.md §7 (run AI calls off the UI thread; backend unchanged)
- [x] Phase 5D simulated tests: **51/51 PASS** (12 scenarios; all failures simulated — no credits, no env changes, no network changes)
- [x] Regressions: Phase 5C 42/42, Phase 2 smoke, Phase 3 46/47 (known T-R17, Q6), Phase 4 38/38; no Collections (grep), key secure (grep + git check-ignore)
- [x] All T-5.x test cases pass — T-AI1/2/6/7/8/9/10/11 PASS (simulated + live, 5C); T-AI3/4/5 now also verified by simulated failure scenarios (5D); full network-off run still planned for Phase 8

## Phase 5.5 — Backend stabilization and frontend readiness ✅ (3 Dec 2026)
Review of the whole Phases 0–5 backend; full report in docs/PHASE_5_5_REPORT.md.
- [x] Baseline independently reproduced: 177/178, only T-R17 failing
- [x] **Bug fixed — `validateReminder` used `LocalDate.compareTo()` (returns −1/0/1, not days)**: rewritten with `LocalDateTime` + `ChronoUnit.HOURS`; 1H/1D/3D now measured in real hours before the event START; boundary matrix tested (Phase5_5Test)
- [x] **Bug fixed — T-R17**: root cause was a hardcoded 3 Dec 2026 "today"; all Phase3Test dates converted to today-relative; T-R17 now passes for the RIGHT reason (reminder rule, exact message asserted)
- [x] **Bug fixed — undocumented same-day rejection removed from `register()`**: BUSINESS_RULES §3 closes only past events; the deadline rule governs cutoff (same-day event with today-deadline is registrable; past-deadline rejected) — both tested
- [x] **Bug fixed — tests passing via unrelated exceptions**: T-R16 (was PENDING-event → Unauthorized first) now uses a fresh APPROVED event and asserts the reminder message; T-R3's event is now future-dated with a past deadline so ONLY the deadline rule can fire
- [x] **Bug fixed — `searchByKeyword(null)` NPE**: null/blank now return an empty array (tested)
- [x] **Credential check**: key absent from all sources/docs (grep), config.txt git-ignored — re-verified
- [x] **New backend methods for Phase 6** (tested): `EventManager.getEventsNext7Days`, `getChatbotContext` (authorised, APPROVED-only chatbot context — selection stays in the backend), `countByCategory`, `getActiveClubs`
- [x] **FRONTEND_INTEGRATION.md** created: screen-by-screen contract (classes, methods, parameters, returns, exceptions, permissions) for all 8 screens + dashboard
- [x] **SeedData.java**: today-relative fictional demo data (all roles/categories/types/statuses, full event, past event, same-day event, registrations); never overwrites; loads through the real FileManager with zero reports; README.md created (compile/run/test instructions)
- [x] **Final verification**: COMPILE OK (all sources), Phase 2 smoke, Phase 3 **47/47** (was 46/47), Phase 4 38/38, Phase5_5Test **25/25** (new), Phase 5C 42/42, Phase 5D 51/51 → **203/203 offline assertions**; no Collections; key secure
- [x] **GO recommendation for Phase 6** (docs/PHASE_5_5_REPORT.md §10)

### Frontend tool decision (Q1) — RESOLVED 3 Dec 2026: HTML5 + CSS3 + Vanilla JavaScript, served by a Java built-in HTTP server (no framework). Recorded here; ARCHITECTURE.md §1/§6 updated.

## Phase 6A — Web foundation (COMPLETE, 3 Dec 2026)
- [x] **Decision recorded**: web frontend (HTML/CSS/JS), no JavaFX; no Spring/Node/React
- [x] `campuspulse.server` package: `CampusPulseServer` (built-in HttpServer, static files with traversal protection + extension allow-list), `ApiRouter` (JSON API, exception→status mapping, CSRF header check), `SessionManager` (plain array + counter, SecureRandom tokens, 60-min expiry), `JsonUtil` (writer + real flat-object parser), `WebMain` (entry point, configurable port)
- [x] API: `GET /api/health`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me` — consistent envelope, documented in API_CONTRACT.md (incl. all proposed Phase 6B endpoints)
- [x] Frontend foundation: `frontend/` (index.html app shell, design tokens in css/global.css, components in css/components.css, responsive layout with collapsible sidebar, api.js central fetch client with timeouts/error handling, router.js hash routing, app.js shell + login + role-based nav + connection-test page)
- [x] One-command startup: `run-web.ps1` / `run-web.bat` → http://localhost:8080 (README updated)
- [x] Integration tests: `Phase6ATest` **37/37** (startup, static, traversal, config.txt blocked, JSON parsing/malformed, login/fail/missing/CSRF, sessions incl. expiry + concurrent, logout, 404/405, sequencing); isolated temp data, no AI calls
- [x] Regression: clean compile + Phase 2 smoke + Phase 3 47/47 + Phase 4 38/38 + Phase 5.5 25/25 + Phase 5C 42/42 + Phase 5D 51/51 — **203/203 still passing**
- [x] Browser-verified: page/CSS/JS load, login/logout, role nav, all 8 connection checks pass live, config.txt 404s in browser; docs updated (ARCHITECTURE.md, API_CONTRACT.md, FRONTEND_INTEGRATION.md, README.md, TEST_PLAN.md, docs/PHASE_6A_REPORT.md, export-project.ps1)
- [x] **GO recommendation for Phase 6B** (docs/PHASE_6A_REPORT.md §16)

## Phase 6B — Student web interface (COMPLETE, 3 Dec 2026)
All student screens and their API endpoints are implemented and tested
(NOTE: Club Admin Create Event and the System Admin Panel were re-scoped
to Phase 6C — the original Phase 6B list mixed student and admin screens;
the student scope is complete).
- [x] Login polish: show/hide password toggle, validation, loading state, invalid-credential and server-unreachable messages, session restoration, logout, role-based redirect
- [x] API endpoints (13 new): `GET /api/events` (q/category/when/fee filters), `GET /api/events/{id}` (+ seats, own registration; PENDING → 404), `POST /api/registrations` (full Java rule chain; free/paid/competition fields), `DELETE /api/registrations/{eventId}` (ownership in Java), `GET /api/calendar` (+ countdowns, remindersDue), `PUT /api/calendar/reminder` (Java-validated), `GET /api/calendar/export.ics` (file download), `GET /api/me/profile`, `GET /api/me/dashboard`, `POST /api/ai/translate`, `POST /api/ai/ask` (server-side chat history, Java-selected context), `GET /api/ai/weekly-summary` (10-min cache); all documented in API_CONTRACT.md
- [x] Event Feed page: weekly AI summary (fallback badge), debounced search, category/when/fee filters, past-events view, event cards with interest highlight, empty/loading/error states
- [x] Event Details page: full info table, description, competition extras, register dialog per event type (payment ref for paid, team name/size for competition), cancel with confirm dialog, translate (English/Malay/Chinese) with loading + fallback badge
- [x] My Calendar page: month grid with event dots, prev/next/today navigation, day selection, upcoming list with countdowns, reminder editor (Java-validated), `.ics` export download
- [x] Ask CampusPulse chat page: message log, suggestions, loading indicator, fallback badge, clear conversation; chat history per session (server-side)
- [x] Dashboard (joined/upcoming counts, per-category table) + Profile (safe fields only)
- [x] Slow AI calls run on a dedicated AI executor thread — ordinary requests never block
- [x] EventNotFoundException → 404 mapping fixed; registration data never leaks payment/team fields
- [x] Tests: `Phase6BTest` **53/53** (isolated temp data; AI simulated via `FakeAIAssistant` — zero credits, zero live calls); regression: Phase 2 smoke + 47 + 38 + 25 + 42 + 51 + Phase6ATest 37 — **293/293 offline checks pass**
- [x] Browser-verified live: login, feed/search/filters, details, paid registration (validation error then success), translation (live AI), chatbot (live AI), calendar day pick, reminder change, cancellation, .ics export (2 events, valid VCALENDAR), dashboard, profile, logout, responsive 500px, keyboard focus — no unexpected console errors
- [x] **GO recommendation for Phase 6C** (docs/PHASE_6B_REPORT.md §18)

## Phase 6C — Club Admin web interface (COMPLETE, 3 Dec 2026)
- [x] Baseline verified: clean compile + **293/293** offline checks before any change
- [x] **Documented ambiguity resolved**: deleting an event now also removes its registrations (`RegistrationManager.removeByEvent`) — previously registrations.txt could reference a deleted event (load warnings). Covered by tests.
- [x] API endpoints (8 new): `GET /api/club/dashboard`, `GET /api/club/events` (status/when/q filters), `GET /api/club/events/{id}` (own club only), `POST /api/club/create-event` (club forced from profile; PENDING), `PUT /api/club/events/{id}` (edit; status reset to PENDING), `DELETE /api/club/events/{id}` (own club; regs cleaned), `GET /api/club/events/registrations?eventId=`, `POST /api/ai/extract` + `POST /api/ai/categorise` (AI thread)
- [x] Club Admin shell: Dashboard landing after login, nav items (Dashboard/Event Feed/My Events/Create Event/Registrations/Profile)
- [x] Club dashboard: total/approved/pending/rejected/upcoming/past/registrations/deadline-soon + quick actions
- [x] Create Event form: type switching (free/paid/competition fields), required-field markers, Java-validated
- [x] AI announcement extraction: fills EMPTY fields only (never overwrites typed values), extracted fields highlighted, free-text date/time/fee shown as reformat hints, fallback clearly flagged, nothing auto-created
- [x] AI categorisation: button-triggered only (no per-keystroke requests), never overwrites a chosen category, 7 valid categories only
- [x] My Events: own-club events with reg counts/seats/status, status/when/keyword filters, actions (details/registrations/edit/delete)
- [x] Edit Event: populated form, ID preserved, registrations preserved, status reset to PENDING for re-approval
- [x] Delete Event: confirm dialog explaining registration removal, orphan cleanup, file consistency
- [x] Registration management: event picker, student id+name, date, reminder, team/payment columns for own events, totals/seats, no passwords
- [x] Tests: `Phase6CTest` **51/51** (isolated temp data; AI simulated); total offline checks now **344/344**; browser-verified live (dashboard, create with live AI extraction, suggest, edit, delete, registrations, filters; student-side regression: PENDING hidden, deleted gone, FORBIDDEN)

## Phase 6D — System Admin web interface (COMPLETE, 3 Dec 2026)
- [x] Baseline verified: clean compile + **344/344** offline checks before any change
- [x] API endpoints (8 new, all with session auth + SYSTEM_ADMIN role enforced in Java): `GET /api/admin/dashboard` (platform stats), `GET /api/admin/pending` (queue + submitter), `GET /api/admin/events` (all events, status/when/category/club/q filters), `GET/PUT /api/admin/events/{id}` (review; approve/reject with PENDING-only guard + `EventManager.setStatus` permission), `GET /api/admin/users` (role filter + name search, safe fields only), `DELETE /api/admin/users/{id}` (self-delete + last-admin guards), `GET /api/admin/clubs` (derived club overview: admins, events, registrations), `GET /api/admin/stats` (category/club statistics)
- [x] System Admin shell: 7 nav items; admin lands on `/admin` after login
- [x] Admin dashboard: user/event/activity stats + quick navigation
- [x] Pending Events: queue with submitter, detail inspection dialog, Approve/Reject (reject has confirm dialog)
- [x] All Events: cross-club list with 5 filters + details + approve/reject on pending items
- [x] User Management: list with roles/clubs/interests (never passwords), role filter, name search, delete with guards (cannot delete self or the last System Admin)
- [x] Club Management: read-only overview derived from ClubAdmin/Event fields (no Club class by design — documented; create/reassign not supported by requirements)
- [x] Statistics: category bars (approved/total) + registrations-by-club ranking, pure CSS chart
- [x] Tests: `Phase6DTest` **32/32** (isolated data; includes the full 22-step cross-role lifecycle + restart persistence); total offline **376/376**; browser-verified the whole lifecycle live (create→pending→approve→visible→register→calendar→seats→club-sees→restart) plus rejection scenario, users/clubs/stats pages
- [x] User data impact: only demo data evolved (lifecycle event added + approved, AI Workshop rejected — resubmittable via Edit)

## Phase 6E — System Admin module v2 (COMPLETE, 8 Dec 2026)

Replaced the Phase 6D System Admin screens with the eight SystemAdmin-v2 reference
designs and implemented their full functionality. Moderation rules follow the v2
brief and override older docs: **official club events publish immediately and can
never be rejected; only individual student events require approval.**

### Backend (Java, plain arrays + counters only)
- [x] Event lifecycle: new `REVOKED` / `DELETED` statuses; `Event.moderationReason` / `moderatedBy` fields (events.txt fields 22-23, backwards compatible); `EventManager.approveStudentEvent` / `rejectStudentEvent` (student-event + PENDING-only + reason guards) / `revokeEvent` / `softDeleteEvent`; pending queue now `getPendingStudentEvents()` (club events excluded)
- [x] Account security: `User.suspended` / `suspensionReason` / `suspendedOn` / `mustChangePassword` flags (users.txt optional columns, old lines keep working); login refuses suspended accounts; mandatory password-change gate in `handleApi` (403 `PASSWORD_CHANGE_REQUIRED`); `UserManager.adminCreateUser` / `suspendUser` (self + last-admin guards) / `reactivateUser` / `resetPassword`
- [x] Audit log: `AuditLog` model + `AuditLogManager` (plain array, 5000 cap, atomic temp-file writes) persisted to `data/audit_logs.txt`; entries recorded in Java for every moderation/admin action; CSV export with quoting + formula-injection guard; **never** stores passwords
- [x] Admin notifications: persisted via existing NoticeArchive (`admin:{id}` owner key); unread counts, mark-read/mark-all-read; preferences control submission alerts / 48h pending reminders / new-user notices
- [x] Admin settings: `AdminPreferences` (language, theme, reduce motion, notification prefs, department, bio) persisted as extra SYS users.txt fields; `SystemAdmin` now carries preferences
- [x] New endpoints (all SYSTEM_ADMIN-gated + CSRF-protected): `PUT /api/admin/events/{id}` with reason + REVOKED/DELETED, `GET /api/admin/events/{id}/registrations`, `POST /api/admin/users/create`, `PUT /api/admin/users/{id}/suspend|reactivate|reset-password`, `POST /api/admin/clubs/create`, `GET /api/admin/audit` (search/category/pagination), `GET /api/admin/audit/export`, `GET/PUT /api/admin/account`, `GET/PUT /api/admin/notifications`, `PUT /api/admin/password`; dashboard extended with suspended/revoked/deleted counts, recent audit activity and 6-month registration chart buckets (computed in Java)

### Frontend (frontend/admin/, 8 pages + shared shell)
- [x] Shared shell `frontend/js/admin.js`: sidebar + topbar + notification panel + profile pill rendered from the real session; route guard (401/FORBIDDEN → login); light/dark theme; EN/Bahasa Malaysia i18n; toasts; XSS-safe (textContent only)
- [x] Styles `frontend/css/admin-tailwind.css` + `admin.css`: token utilities compiled from the reference palette (no CDN — offline-safe for the demo), dark mode, toggle switches, pills, badges, modals, chart
- [x] Dashboard: 4 KPI cards, pending approvals table with inline reject, 6-month registration bar chart, recent activity from the audit log
- [x] Event Approvals: pending/approved/rejected tabs with live counts, search + category/type filters, review modal, approve confirm + reject reason dialogs (blank reason blocked client- and server-side)
- [x] All Events: 8 status tabs (incl. Revoked/Deleted), creator filter, per-status action matrix, registrations modal (student, ID, reg ID, date, status, team), revoke/delete with required reasons
- [x] User Management: create-account modal (role-dependent validation), profile viewer, suspend/reactivate with guards, temporary password reset (never logged)
- [x] Club Management: clubs table with real stats, Most Active Clubs ranking, create club (first admin account), edit (rename propagates through admins/events/registrations), assign admin
- [x] Admin Profile: real record, edit modal (name/email/department/bio), change password
- [x] System Audit Log: server-side pagination + filters, inspect modal (read-only), CSV export matching current filters
- [x] Settings: language/theme pills, 3 notification toggles, reduce motion (CSS + JS), edit profile + change password links, sign-out
- [x] Routing: SYSTEM_ADMIN users are sent to `/admin/dashboard.html` after login (app.js)

### Verification
- [x] `Phase6DTest` updated to the v2 rules (student events in queue; club event never queues; rejection needs a reason): **32/32**
- [x] Full regression: Phase3 47/47, Phase4 38/38, Phase6A 37/37, Phase6B 53/53, Phase6C 51/51, Phase6D 32/32, Phase7 24/24, Phase8 26/26, 5C 42/42, 5D 51/51 (Phase5_5 has 1 pre-existing failure, identical on the baseline commit)
- [x] Live API rule checks (Java test client): club-event rejection refused (409), blank reasons refused, suspended login refused (401), last-admin/self-suspend refused, must-change-password flag set on temp login, no passwords in audit/CSV, CSV export + filter export correct
- [x] Browser-verified live: all 8 pages render with real data, reject flow end-to-end, dark mode + BM translation, settings persisted across server restart (in-file, not localStorage)
- [x] Data preserved: original data/*.txt untouched (test runs used restored files)

## Phase 7 — Polish and submission preparation (next)
- [ ] Final visual theme (deferred decision: after all functionality)
- [ ] Video recording, report template, submission package (see Phase 9 list)

## Phase 7 — Frontend: extras (Should / Nice)

### Phase 7a — Designed login page (3 Dec 2026)
- [x] Login page implemented from the `design-references/Login Page` navy/gold design: two-panel editorial layout (navy hero + auth card), Sign In / Create Account tabs, account-type segmented control, EN/BM/ZH/TA language switcher, dark-mode toggle — adapted to project rules (no Tailwind CDN, no external fonts; plain CSS on the Phase 6A tokens; [login.js](frontend/js/pages/login.js) + styles in pages.css)
- [x] Backend: `User.email` field (new 6th users.txt field, old 5-field lines still load); `UserManager.login` now accepts a UM email or ID; `UserManager.register` (self-service Student/Club Admin accounts, email format + uniqueness + password rules, generated S###/C### IDs, club derived from email); `POST /api/auth/register` (CSRF-protected, auto-login, saves users.txt)
- [x] System Admin accounts cannot be self-created (register rejects SYSTEM_ADMIN)
- [x] Tests: `Phase7LoginTest` **24/24** (email login incl. case-insensitivity + back-compat; register validation matrix; auto-login; users.txt persistence + old-format reload; login page served); full regression Phase3 47/47, Phase4 38/38, Phase5_5 25/25, Phase6A 37/37, Phase6B 53/53, Phase6C 51/51, Phase6D 32/32; browser-verified live: sign-in (S001), tab switch, create-account → auto-login → feed, language switch, logout
- [x] Docs updated: API_CONTRACT.md, CLASS_DESIGN.md, ARCHITECTURE.md, BUSINESS_RULES.md §5/§5a, TEST_PLAN.md, TASKS.md

### Phase 7 — Frontend: extras (Should / Nice)
- [x] Ask CampusPulse chat screen (Should) — completed in Phase 6B
- [x] Dashboard stats (Nice to have) — completed in Phase 6B
- [ ] GUI polish: final visual theme (deferred until all screens exist, per the Phase 6B brief)
- [ ] [Optional, bonus] Telegram live feed — **5 Dec checkpoint: drop if not end-to-end working**

## Phase 8 — End-to-end testing and fixes
- [ ] Run the full TEST_PLAN.md suite; record pass/fail
- [ ] Test the fallback path with the network off / invalid key / unsupported model
- [ ] Fix everything found; re-run
- [ ] Test data-reload-on-restart one final time

## Phase 9 — Submission package
- [ ] README.md: how to compile and run (exact commands), where to put config.txt
- [ ] Clean up: remove console driver, temp files, out/; ensure no API key anywhere in the source
- [ ] Prepare clean seed data files (a few users/events/registrations incl. one paid and one competition event)
- [ ] Record the 5–7 min video following the plan's 7-step outline (each member presents their part)
- [ ] Fill the report template (all sections, screenshots per feature incl. each exception)
- [ ] Name and zip: `G??_T2_CampusPulse.zip` (source + data .txt + README)
- [ ] Submit before 11 Dec 2026

## Team role suggestion (from the plan's ideas)
- Adam — AIAssistant + AI features (extractor is the headline feature)
- Azzam — calendar, clash check, reminders, .ics export (his extension)
- Thaddeus — dashboard/interests + testing (write TEST_PLAN.md results as he goes)
- Wan Yining — translation + Ask CampusPulse + report drafting
- Everyone — GUI screens split after Phase 5, plus own video segment.
(Adjust freely; record final roles in the report's Individual Contribution table.)

## Open questions register
| # | Question | Owner | Due |
|---|---|---|---|
| Q1 | Frontend tool — **RESOLVED 3 Dec 2026: HTML5+CSS3+Vanilla JS with Java built-in HTTP server** (web stack chosen over JavaFX; no frameworks) | ~~Team~~ | ~~before Phase 6~~ |
| Q2 | ObservableList-for-display-only permission | Leader | Phase 1 |
| Q3 | ILMUconsole key + supported models — **RESOLVED 3 Dec 2026**: key verified working; model list discovered (`ilmu-glm-5.3` selected). Remaining: other team members' keys if they test AI locally | Adam | Phase 5B |
| Q4 | Group number | Leader | Phase 9 |
| Q5 | Maven not installed (not required — javac/java is enough) | Team | decide only if lecturer requires a build tool |
| Q6 | **Pre-existing bug found 3 Dec**: T-R17 (3-day reminder for an event only 2 days away) — `rm.register(...)` accepts it; the test expects `InvalidEventDataException`. Present since Phase 3; unrelated to AI. Needs a look in `Registration.validateReminder` or the register rule chain | Adam/Azzam | before Phase 8 |
| Q7 | **Repo restructure completed 4 Dec 2026** (src→backend/src, docs/scripts/config folders, script-relative paths) — see docs/RESTRUCTURING_REPORT.md. No action needed; noted here for team awareness. | done | — |

### Phase 8 — Student UI redesign (3 Dec 2026)
- [x] Rename the student assistant to Ask EVA (5 Dec 2026).
- [x] Replace the student interface with all 10 Student Account v2 pages from `design-reference/student-v2`.
- [x] Connect event discovery, registration and cancellation, calendar, EVA, requests, inbox, profile and settings to the Java APIs.
- [x] Verify student workflows in Edge, compare all pages with the rendered reference HTML, and check legacy-file loading, persistence and role permissions.
- [x] All 5 Regular User design references implemented (event feed, dashboard, calendar, Ask CampusPulse, submit event request) + shell (navy 256px sidebar w/ icons + gold active, topbar w/ Playfair title/subtitle + theme toggle + pill user chip) in css/student.css + pages — no Tailwind/CDN, self-hosted fonts
- [x] Backend extensions: Event.endTime + submitterId (optional 14th/15th events.txt fields, back-compat), "Community / Social" category, `EventManager.submitEventRequest`/`getRequestsByStudent`, `POST/GET /api/me/requests`, feed `when=week|all`, dashboard nextEvent/requestCounts/upcomingEvents, admin pending names student submitters
- [x] Tests: `Phase8StudentTest` **26/26** (submission rules, ownership/visibility, admin approval lifecycle, end-time + submitter persistence, new filters); full regression re-run — P3 47, P4 38, P5.5 25, P6A 37, P6B 53, P6C 51, P6D 32, P7 24 — all PASS
- [x] Browser-verified live: feed (digest banner, filters, 3-col cards), dashboard KPIs/categories/Next Up, calendar day-select + jump list + agenda, Ask chat (live AI), request submission -> pending -> admin approval -> feed visible -> dashboard "1 approved"; dark mode from auth palette; Inter/Playfair confirmed via document.fonts + computed styles
- [x] Docs updated: API_CONTRACT.md (Phase 8 section), BUSINESS_RULES.md (§2 exception, §4 category + end time), TEST_PLAN.md, ARCHITECTURE.md

### Student Onboarding v2 (5 Dec 2026)

- [x] Implement the three stages, validation-error state, and completion using the five supplied references.
- [x] Gate onboarding on successful student sign-in and persist completion or dismissal in the existing user file.
- [x] Add searchable UM academic options with manual entry, reusable in My Profile, and route interests into Home recommendations.
- [x] Compare the five screens in Edge and verify login, navigation, validation, role permissions, and persistence.

### Quick Setup v3

- [x] Apply the v3 headers, skip confirmation and completion design to the existing flow.
- [x] Add the student-v3 Redo Quick Setup control to My Profile and reuse the student-only setup endpoint.

### Quick Setup v4

- [x] Apply the four Stage 1 references and connect the searchable faculty and programme controls to the existing UM catalogue and validation flow.
- [x] Verify keyboard navigation, manual entry, clear and dismissal controls, viewport fit, and persistence.

### Student Account v3 (9 Dec 2026) — see docs/STUDENT_V3_INTEGRATION_REPORT.md

- [x] Align upcoming-event dividers and spacing, the appearance switch, and dark-mode request fields with the V3 reference.
- [x] Apply saved appearance settings immediately, restore the light ambient gradient, restrict the calendar highlight to future registered events, and show EVA cards on discovery and recommendation requests.
- [x] Show the request confirmation only after successful submission, fix the EVA loading text and dark-mode input, and require an affirmative recommendation flag before rendering cards.
- [x] Give EVA the campus date and week boundaries, limit this-week event context through Sunday, and preserve line breaks in replies.
- [x] Return the full weekly event list as individual cards when asked for all events this week.

- [x] Replace the ten Student V2 pages with the eleven V3 reference layouts (explore grid + list are one page with two view modes) at the existing URLs; onboarding untouched.
- [x] Implement the shared V3 shell: floating rounded nav bar with 380 ms scroll expansion, animated ambient mist backdrop (4 drift keyframes), glassmorphism card treatment, breadcrumbs, quick-guide popovers, profile dropdown with domino animation, unread badge.
- [x] Implement every reference animation: entrance headline/card, domino, mist drift 6.5/8/9/7.5 s, cp-bar-grow + shimmer seat bars, event-date-pop with 75 ms stagger, carousel scale/opacity, explore hover dimming, typing dots; all disabled under prefers-reduced-motion.
- [x] Add the per-account Ambient Gradient / Classic Solid background preference (StudentPreferences `backgroundMode`, users.txt optional trailing column, validated in Java, backward compatible; header popover + Settings row).
- [x] Rebuild Inter/Playfair local subsets (old files lacked Basic Latin glyphs) and verify all Material Symbols ligatures locally; zero runtime CDN requests.
- [x] Wire every control to the existing APIs through js/api.js: feed filters/sort/search with stale-response guard, free/paid/competition registration dialogs on real backend rules, cancellation, calendar (month nav, agenda, reminders, ICS export, highlight button), Ask EVA (ILMU + fallback + recommendation cards), notifications actions, profile editing + interests, settings persistence, event requests; all rendering textContent-only (XSS-safe).
- [x] Tests: new Phase9V3Test 15/15 (backgroundMode JSON/validation/persistence/restart/back-compat/role isolation); full regression P3 47, P4 38, P5.5 25, 6A 37, 6B 53, 6C 51, 6D 32, P7 24, P8 26 — all PASS; live browser verification of all pages, four appearance combinations, registration + cancellation + request-approval flows, BM translation, responsive 390/1280 px, zero console errors; Club Admin + System Admin regression verified.

### Club Admin v1

- [x] Replace the Club Admin interface with the ten supplied reference pages and open Dashboard after login.
- [x] Connect immediate publishing, club-owned event and participant management, registration history, and student notices.
- [x] Connect Club Calendar, Ask EVA, analytics, notifications, profile, settings, and exports to Java.
- [x] Replace both Ask EVA screens with the shared AI-Fix layout, provider status checks and the 26 Java offline presets. See the Ask EVA entries in the verification checklist.

- [x] Compare the ten pages in Edge and verify club ownership, student visibility, moderation, and persisted data using isolated fixtures.

## Supplied design integration (9 Dec 2026)

- [x] Verify all 39 supplied HTML files against the five archives.
- [x] Integrate the centered Sign In and Create Account design states with existing Java authentication.
- [x] Reuse the Java-connected Quick Setup and Student workspace on their existing routes.
- [x] Apply the shared top navigation and persistent appearance controls to Club Admin and System Admin.
- [x] Back up the text data and test the backward-compatible preference additions.
- [x] Run the Java regression suites and the Edge route smoke checks.
- [ ] Complete visual comparison and interaction-by-interaction verification for all supplied states.


### Application-wide dark mode

- [x] Extract and inspect all 40 HTML references in `DarkMode.zip`.
- [x] Apply the reference palette to the live auth, Quick Setup and three role workspaces.
- [x] Connect the existing appearance controls and apply the account theme before rendering.
- [x] Reuse the existing per-role settings endpoints and legacy-compatible text storage.
- [x] Run Java regression suites and Edge route, persistence and light-mode baseline checks.
- [ ] Complete pixel-by-pixel comparisons for all 40 reference states.

- [x] Render and compare all 40 DarkMode.zip references at matched desktop and mobile dimensions.
- [x] Correct dark appearance, motion and responsive issues identified in the fidelity audit and rerun regression coverage.
- [ ] Resolve the remaining screen-structure and interaction differences recorded in TEST_PLAN.md before claiming exact fidelity.

### Layout alignment with repository references

- [x] Match the authentication language controls to the Sign In and Welcome references.
- [x] Use the standard Student Home references for each theme and remove the extra Home summary panel and Settings backdrop row. The reference's header palette still controls the backdrop.
- [x] Render live Club My Events records in the reference's responsive event cards.
- [x] Add the reference summary and filters to System Admin All Events and the reference hero to System Admin Profile using live data.
- [ ] Complete the remaining layout and interaction comparisons across the reference set.

### Reference-first frontend rebuild

- [x] Back up the frontend and map the checked-out light and dark reference files in TEST_PLAN.md.
- [x] Replace Sign In and Welcome with the supplied markup, local styles and canvas animation. Exercise authentication and role routing in Edge.
- [x] Install the reference Quick Setup toolbar, appearance menu, stage-specific Quick Guide and shared motion. Capture all 16 light/dark state pairs.
- [x] Share the six reference gradient layers, sheen and animation timing across the role workspaces and Quick Setup. Check the four appearance combinations for all three roles.
- [x] Replace the System Audit Log layout, connect the 30-day summaries and exercise filters, pagination, record details and export in Edge.
- [ ] Finish Quick Setup visual and interaction comparisons.
- [x] Import the System Admin Dashboard, Event Approvals, User Management and Club Management main references and exercise the primary data workflows in Edge.
- [x] Replace the Club Dashboard content with the current reference and verify the upcoming-event disclosure.
- [x] Replace Club Notifications, Profile, Settings and Analytics with reference layouts. Test moderation reasons, read state, editable club details, preferences, charts and CSV in Edge.
- [x] Import System Admin and Student Settings markup. Verify preference persistence and exercise Student Request submission through the browser.
- [x] Import Student Notification tabs and card markup. Exercise filtering, Mark as Read, Mark All and Clear against a live registration notice.
- [ ] Rebuild the remaining Student, Club Admin and System Admin screens and verify every interaction and appearance.
