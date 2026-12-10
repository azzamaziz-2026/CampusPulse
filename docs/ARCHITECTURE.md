# ARCHITECTURE.md — System Architecture and Folder Structure

## 1. Big picture

CampusPulse is a **browser-based web application** with two clearly
separated layers (frontend decision finalised in Phase 6A, 3 Dec 2026:
HTML5 + CSS3 + Vanilla JavaScript):

```
+-----------------------------------------------------------+
|  FRONTEND (HTML5 / CSS3 / vanilla JavaScript)             |
|  Screens: Login, Event Feed, Event Details, My Calendar,  |
|  Create Event, Admin Panel, Ask EVA, Dashboard    |
+-----------------------------+-----------------------------+
                              |  fetch() HTTP + JSON
                              v
+-----------------------------------------------------------+
|  JAVA WEB SERVER (com.sun.net.httpserver, package          |
|  campuspulse.server): CampusPulseServer, ApiRouter,        |
|  SessionManager, JsonUtil, WebMain                         |
|  - serves the static frontend from frontend/               |
|  - routes /api/* to the managers                           |
|  - server-side sessions (HttpOnly cookie)                  |
+-----------------------------+-----------------------------+
                              |  plain method calls
                              v
+-----------------------------------------------------------+
|  BACKEND (Java 25)  -- no GUI imports, fully testable     |
|                                                             |
|  UserManager / EventManager / RegistrationManager          |
|     |            |                |                        |
|     v            v                v                        |
|  User[]       Event[]        Registration[]   (arrays +   |
|  userCount    eventCount     regCount          counters)   |
|     |            |                |                        |
|     +------------+----------------+---------+              |
|                                      |                     |
|  FileManager (save/load .txt)  <-----+                     |
|                                                             |
|  AIAssistant (HttpClient -> ILMUconsole) + keyword         |
|  fallback                                                  |
+-----------------------------------------------------------+
        |                                    |
        v                                    v
   data/*.txt files                   ILMUconsole API
   users.txt events.txt               (model from config.txt,
   registrations.txt                  key from config.txt)
```

Key rules:

- The **backend holds every rule** (validation, registration logic, permissions).
  The frontend only collects input, calls the API, and displays the result
  or the error message. JavaScript never contains business logic.
- The backend and the web server **never import** GUI classes. The console
  driver (`CampusPulseApp`) still works for testing without a browser.
- The **AIAssistant is the only class that talks to the internet** (the web
  server itself only listens on 127.0.0.1). AIAssistant always returns a
  result or throws `AIServiceException`/`AIResponseException`; callers fall
  back to keyword logic.
- The web server loads all data **once at startup** into one shared
  application state. All requests are processed on **one background thread**
  (single-thread executor) so concurrent requests can never corrupt the
  plain arrays or the text files (documented, accepted Phase 6A simplicity).

## 2. Package / folder structure

Created in phases (see TASKS.md): the folders appear when the first class of that
phase is written, not all at once.

```
CampusPulse2/
├── AGENTS.md, REQUIREMENTS.md, ARCHITECTURE.md, BUSINESS_RULES.md,
│   CLASS_DESIGN.md, TASKS.md, TEST_PLAN.md        (this planning set)
├── README.md            (how to compile & run)
├── FRONTEND_INTEGRATION.md  (Phase 6 screen ↔ backend contract)
├── docs/                (historical phase reports PHASE_5_5..6D, GO/NO-GO
│                         decisions, revised frontend roadmap, gap analysis)
├── API_CONTRACT.md      (web API endpoints: implemented + proposed) [Phase 6A]
├── config.example.txt   (template: apiKey=, model=, baseUrl=)  [Phase 1]
├── config.txt           (real key — NEVER committed/submitted) [user creates]
├── run-web.ps1 / run-web.bat  (one-command web app startup)   [Phase 6A]
├── run-tunnel.ps1       (expose the local app via Cloudflare Tunnel / ngrok)
├── export-project.ps1   (safe submission ZIP builder)         [Phase 5.5]
├── frontend/                                   [Phase 6A]
│   ├── index.html       (app shell)
│   ├── css/             (global.css tokens, fonts.css, layout.css, components.css, pages.css,
│   │                     student.css - the Phase 8 student design system)
│   ├── js/              (api.js API client, router.js, ui.js helpers, app.js shell)
│   ├── js/pages/        (login: the designed navy/gold Sign In + Create Account
│   │                     page with EN/BM/ZH/TA switcher and dark mode [Phase 7];
│   │                     student: dashboard, events, calendar, ask, submit-request, profile [Phase 8 redesign];
│   │                     club admin: club-dashboard, event-form, my-events, registrations [6C];
│   │                     system admin: admin-dashboard, pending-events, all-events, user-management,
│   │                     club-management, admin-stats [6D])
│   ├── assets/icons/    (self-contained favicon.svg; no CDNs)
│   └── assets/fonts/    (self-hosted Playfair Display + Inter + Material
│                         Symbols Outlined, latin subsets, OFL/Apache-2.0
│                         licensed; served by the backend - no CDNs)
├── data/                                       [Phase 2]
│   ├── users.txt
│   ├── events.txt
│   └── registrations.txt
├── src/
│   └── campuspulse/
│       ├── CampusPulseApp.java      (main entry; wires managers, loads files) [Phase 2]
│   ├── SeedData.java            (generates today-relative demo data; never overwrites) [Phase 5.5]
│   ├── Phase5_5Test.java        (stabilization tests) [Phase 5.5]
│       ├── model/                   (data + inheritance)              [Phase 2]
│       │   ├── User.java            (abstract)
│       │   ├── Student.java
│       │   ├── ClubAdmin.java
│       │   ├── SystemAdmin.java
│       │   ├── Event.java           (abstract)
│       │   ├── FreeEvent.java
│       │   ├── PaidEvent.java
│       │   ├── CompetitionEvent.java
│       │   └── Registration.java
│       ├── manager/                 (business logic, arrays + counters) [Phase 3]
│       │   ├── UserManager.java
│       │   ├── EventManager.java
│       │   └── RegistrationManager.java
│       ├── storage/                                                [Phase 4]
│       │   └── FileManager.java
│       ├── ai/                                                     [Phase 5]
│       │   ├── AIAssistant.java
│       │   ├── AIResult.java        (simple holder for parsed fields)
│       │   └── AIFallback.java      (keyword category/date guessing)
│       ├── exception/               (created alongside their users)   [Phase 2/3]
│       │   ├── CampusPulseException.java   (parent of all)
│       │   ├── InvalidLoginException.java
│       │   ├── UnauthorizedActionException.java
│       │   ├── InvalidEventDataException.java
│       │   ├── EventFullException.java
│       │   ├── DeadlinePassedException.java
│       │   ├── DuplicateRegistrationException.java
│       │   ├── EventNotFoundException.java
│       │   ├── EventClashException.java
│       │   ├── StorageFullException.java
│       │   ├── InvalidFileFormatException.java
│       │   ├── AIServiceException.java
│       │   └── AIResponseException.java
│       ├── server/                  (Java web server)               [Phase 6A]
│           ├── CampusPulseServer.java  (HTTP server + static files)
│           ├── ApiRouter.java          (JSON API endpoints)
│           ├── SessionManager.java     (sessions: plain array + counter)
│           ├── JsonUtil.java           (JSON writer + real parser)
│           ├── WebMain.java            (web app entry point)
│           ├── Phase6ATest.java        (foundation integration tests, 37 checks)
│           ├── Phase6BTest.java        (student API integration tests, 53 checks)
│           ├── Phase6CTest.java        (club admin API integration tests, 51 checks)
│           └── Phase6DTest.java        (system admin API + lifecycle tests, 32 checks)
└── out/                            (compiled .class output — never submitted)
```

Note: the old `ui/` placeholder package is no longer used — the web
frontend lives in `frontend/` and is served by `campuspulse.server`.

## 3. Runtime flow

Start-up (web app — the normal way to run CampusPulse now):
1. `WebMain.main()` creates `CampusPulseServer("data", "frontend")` and
   starts it on 127.0.0.1:8080 (port configurable as the first argument).
2. `FileManager` loads users, events, registrations ONCE into the managers'
   arrays; broken lines are skipped with a report.
3. The browser loads `http://localhost:8080`; JavaScript calls
   `GET /api/auth/me` to restore a session (or shows the login page).
4. Login: `POST /api/auth/login` → `UserManager.login(idOrEmail, password)`
   (ID or UM email) → `SessionManager.createSession(user)` → HttpOnly cookie
   back to the browser. The login page also offers Create Account:
   `POST /api/auth/register` → `UserManager.register(...)` (all rules in
   Java) → new user saved + logged in immediately.
5. The role navigation is built from the role in the /api/auth/me answer
   (which comes from `User.getMenuItems()` — polymorphism). Real access
   control is always re-checked server-side on every request.

Normal operation (example — Register, from Phase 6B):
- Frontend → `POST /api/registrations` → ApiRouter →
  `RegistrationManager.register(...)` → checks capacity, deadline,
  duplicates, clash (each via the event's own `validateRegistration(...)`,
  polymorphism) → throws the right custom exception (mapped to a 409
  `BUSINESS_RULE` JSON error), or adds to the `Registration[]` array and
  saves via `FileManager`.
- The frontend catches the API error and shows `message` in a toast/dialog.

Shutdown / every mutation:
- `FileManager.save(...)` rewrites the three .txt files (simple and safe
  for this scale).

## 4. AI integration design (ILMUconsole)

- One class, `AIAssistant`, with one private helper `askAI(String prompt) -> String`:
  builds the JSON request body, POSTs with `java.net.http.HttpClient`, reads the reply
  text, returns it. All five AI features call `askAI` with different prompts and then
  parse with `String.split()`.
- Provider confirmed (Phase 5A, 3 Dec 2026): the ILMU API at
  `https://api.ilmu.ai/v1` is OpenAI-compatible (chat completions at
  `baseUrl + "/chat/completions"`). The account supports `ilmu-glm-5.3` (selected)
  and `ilmu-glm-5.3-flash`; verified live with one tiny request.
- Configuration (never hardcoded):
  - `config/config.txt` keys: `apiKey=`, `model=`, `baseUrl=` (legacy location: `config.txt` in the project root, still accepted).
  - Environment variables as an alternative/override: `ILMU_API_KEY`, `ILMU_MODEL`
    (both set on the team Windows machines). Precedence for Phase 5B:
    env variable if set, else config.txt value; AI is enabled only if a key is found.
  - If no key is found, AI features are disabled gracefully (fallback mode) and
    the app still runs.
- Every call is guarded: network/HTTP error → `AIServiceException`; reply not in the
  expected format → `AIResponseException`. Both trigger the keyword fallback.
- Fallback layer (Phase 5D, 3 Dec 2026): every feature has a never-throwing wrapper —
  `extractAnnouncementWithFallback()` (keyword/pattern extraction, draft flagged
  `fromFallback` with a `fallbackNote`), `translateWithFallback()` (original text +
  "temporarily unavailable" notice, not cached so retries work), `askCampusPulseWithFallback()`
  (plain keyword search over the authorised events with a notice),
  `weeklySummaryWithFallback()` (plain-Java count + event list). `categorise()`
  falls back to keywords on any AI failure. The throwing versions remain for callers
  that want to handle failures themselves.

## 5. How the frontend calls AI (Phase 6B+ guidance — not implemented yet)

AI calls take up to ~100 seconds (request timeout). The browser fetch()
can simply wait (its timeout is configurable), but the web server must not
block ordinary traffic meanwhile. Recommended approach for Phase 6B:

1. Serve AI endpoints with the **WithFallback wrapper methods** (they never throw).
2. Run AI calls on a small dedicated executor (separate from the single-thread
   request executor), because AI calls only READ the event arrays — they cannot
   corrupt state. Ordinary non-AI requests keep the single-thread queue.
3. The frontend shows a "AI working…" loading state while the fetch is pending;
   the wrapper's result text (or its fallback notice) replaces it when done.
4. No AI request is ever made from JavaScript directly to ILMU — the browser
   talks to Java, Java talks to ILMU. The API key stays server-side forever.

## 6. Web server design decisions (Phase 6A)

- **com.sun.net.httpserver.HttpServer** (Java built-in) — no Spring Boot,
  no Node.js, no external framework, per the fixed project decisions.
- **Single-threaded request executor**: the backend uses plain arrays with
  counters, which are not thread-safe. Requests queue and run one at a
  time, so arrays and .txt files can never be corrupted concurrently.
  Simple, documented, sufficient for a class project. AI calls will need
  a separate thread later (see §5).
- **One shared application state**: data is loaded once at startup and kept
  in memory for all requests (never re-loaded per request).
- **Static files**: only `frontend/` is served. The requested path is
  resolved and must stay inside `frontendRoot` (traversal blocked), and
  only whitelisted extensions (html/css/js/images/fonts/txt) are served.
  config.txt, data/ and src/ are unreachable through HTTP.
- **Sessions**: HttpOnly + SameSite=Strict cookie with a 128-bit
  SecureRandom token; storage is a plain array + counter (FOP rule).
  State-changing endpoints require the X-Requested-With header (CSRF
  defence). Sessions expire after 60 minutes and do not survive restarts.
- **JSON**: hand-written minimal writer/real parser in `JsonUtil` (no
  external library) — the project only needs flat request objects, and
  the FOP brief forbids heavyweight dependencies.

## 7. What is deliberately NOT in the architecture

- No Collections storage, no database, no build framework beyond
  `javac`/VS Code — kept first-year-simple. The only threads are the web
  server's single request thread and HttpClient's internals.
- No Telegram bot in the core; if the bonus is attempted, it would be an
  extra class in `ai/` or a small `telegram/` package that only creates
  drafts, decided after the 5 Dec checkpoint.

## Student Account v3 (current, 9 Dec 2026)

Student sign-in and existing student bookmarks route to the static pages in
`frontend/student/`. They use the CampusPulse session cookie and the same
Java API as the original web frontend. The eleven Student-account-layout-v3
reference designs are reproduced by three JavaScript modules —
`frontend/js/student-v3.js` (shared floating nav shell, animated ambient
backdrop, appearance popovers, per-account theme + background preferences
applied server-authoritatively before render), `student-v3-pages.js`
(Home / Explore grid+list / Event Details + registration dialogs) and
`student-v3-account.js` (registrations, calendar, Ask EVA, notifications,
profile, settings, event requests, plus the carried-over BM interface
translation and password dialog). Styles are hand-compiled utilities from
the reference Tailwind token config (`frontend/css/student-v3-tailwind.css`)
plus the shared component layer (`student-v3.css`) — no CDN, offline-safe;
all page content is built with textContent (XSS-safe). Explore grid and
list are two view modes of one page. Onboarding keeps the Quick Setup v4
pages. See docs/STUDENT_V3_INTEGRATION_REPORT.md.

Optional trailing text-file fields store preferences, request metadata,
competition team fees, and cancellation dates. Legacy rows still load.
Cancellation history uses an array separate from active registrations.
Students have one extra optional preference column, `backgroundMode`
(`solid`/`gradient`, default `gradient`), appended after the app-experience
field; the loader keeps all legacy positions and detects the column by
value so old lines (with or without security flags) keep working.

## System Admin Module v2 (Phase 6E)

System Admin sign-in routes to the eight static pages in `frontend/admin/`,
built from the SystemAdmin-v2 reference designs. A shared shell
(`frontend/js/admin.js`) renders the top navigation, notification panel and
profile pill from the authenticated session, enforces the client-side route
guard (backend re-checks every request), applies light/dark themes and
English/Bahasa Malaysia translations, and persists all preferences
per-administrator through `PUT /api/admin/account` (text-file backed, not
localStorage). Styles are locally compiled token utilities
(`frontend/css/admin-tailwind.css` + `admin.css`) � no CDN, offline-safe.

Moderation rules (v2, override older docs): official club events publish
immediately, never appear in the approval queue, and can never be rejected
(the Java backend refuses, not just the UI); individual student events
require approval with a mandatory rejection reason; REVOKED withdraws a
published event while preserving registrations; DELETED is a soft delete
that keeps history.

New backend pieces: `AuditLog` + `AuditLogManager` (plain array + counter,
atomic writes to `data/audit_logs.txt`, CSV export with formula-injection
guard), `AdminPreferences` on SystemAdmin (persisted in users.txt),
account-security flags on `User` (suspension, mandatory password change)
enforced at login and in the API router, and a new `/api/admin/*` endpoint
family � every endpoint validates session, SYSTEM_ADMIN role, record state
and input, and records an audit entry for each administrative action.

## Design integration

`frontend/index.html` hosts the Sign In and Welcome reference templates. They share `frontend/css/auth.css`, the proximity canvas in `frontend/js/auth-grid.js` and the live authentication controller in `frontend/js/pages/login.js`. Java restores the session, assigns the role and enforces API access. The Student onboarding screen uses `/api/me/onboarding`; the student workspace uses the event, registration, calendar, inbox, profile and EVA endpoints.

The Club Admin and System Admin shells share `frontend/css/workspace-shell.css`. Club pages use `/api/club/workspace` and the related event and registration endpoints. System Admin pages use `/api/admin/account` and the role-scoped moderation, user, club and audit endpoints. The server persists each administrator's appearance through the existing accounts and reloads the setting with the legacy format defaults.

The three workspace roles share `frontend/js/shared-header.js` for the
wordmark, appearance panel, guide, notification badge, profile menu, and
popover behavior. The role controllers supply navigation links, live account
data, and their existing save and logout handlers. Student keeps its existing
layout and styles. `frontend/css/shared-header.css` scopes the matching
utilities to the administrative headers. Quick Setup uses its separate layout.


### Shared appearance

Use `design-reference/` as the sole source for frontend layouts. The
`Login/`, `Quick Setup/`, `Student Account/`, `Club Admin/` and
`System Admin/` subfolders supply the light-mode references. Match each
screen or state by folder name to its dark-mode counterpart in `DarkMode/`.
Student Home uses `Student Account/student_home/code.html` for light
mode and `DarkMode/student_home/code.html` for dark mode. The alternate
Student Home files are supplemental. Use the live frontend to verify behavior.

Every page loads `frontend/js/theme.js` in its head and uses the shared dark
palette in `frontend/css/theme.css`. The stylesheet maps the existing utility
and component styles to the supplied black, charcoal, navy and gold palette.
Light styles and spacing continue to come from the existing page stylesheets.

For signed-in requests, `CampusPulseServer` tags the HTML with the current
session's saved theme before sending it. These responses use private, no-store
caching. The controller applies the theme before rendering and updates both
the page and its controls immediately on selection. The existing student,
club and system-admin account APIs save their preferences in `users.txt`.
Theme writes are queued per page, and a failed save restores the last saved
selection. Browser storage holds the guest appearance used by the auth page.
