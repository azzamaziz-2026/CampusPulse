# AGENTS.md — Instructions for AI Coding Assistants

This file gives rules to any AI coding assistant (Copilot, Claude, etc.) working on **CampusPulse**.
Read this file before writing any code.

## Project summary

CampusPulse is a first-year university Fundamentals of Programming (FOP) project.
It is a campus events hub: club admins paste messy group-chat announcements, an AI
turns them into clean event cards, and students browse, search, register for and ask
questions about events. Track 2 (Campus Life & Student Services), Universiti Malaya.

## Fixed technical decisions

| Decision | Value |
|---|---|
| Language | Java 25 (backend only) |
| IDE | Visual Studio Code |
| Frontend | **HTML5 + CSS3 + vanilla JavaScript** served by the Java web server (decided 3 Dec 2026; no frameworks). The backend stays frontend-independent. |
| AI provider | ILMU (HTTP API, https://api.ilmu.ai/v1, OpenAI-compatible) |
| Data storage | Plain Java arrays with counters + text files (.txt) |
| Telegram integration | Optional bonus only — never blocks the core project |
| Submission deadline | 11 Dec 2026 (core must work by 4 Dec 2026) |

## Mandatory coding restrictions (from the FOP brief — breaking these loses marks)

1. **No Java Collections Framework.** Do NOT use `ArrayList`, `LinkedList`, `HashMap`,
   `HashSet`, `TreeMap` or any `java.util` Collection class to **store application objects**.
   Every store of users, events or registrations must be a plain array plus an `int` counter,
   for example:
   ```java
   private Event[] events = new Event[500];
   private int eventCount = 0;
   ```
   Adding, deleting, searching, filtering and sorting are done with `for` loops.
2. **Plain arrays only for storage.** If the frontend needs a list-type display structure
   (e.g. JavaFX `ObservableList`), it may be used **only to display** items on screen,
   never as the storage. Data always lives in the plain arrays.
3. **Inheritance and polymorphism.** Keep the `User` and `Event` hierarchies. Subclasses
   override parent methods (e.g. `getRoleDescription()`, `validateRegistration()`).
4. **Custom exceptions.** All error situations use the project's custom exception classes
   (see CLASS_DESIGN.md). Throw them in the backend, catch them near the user action.
   Never print a raw stack trace to the user.
5. **File I/O.** All data is saved as text files (users.txt, events.txt, registrations.txt)
   and fully reloaded on restart. Fields are separated by `|`.
6. **Backend/frontend separation.** The backend never imports GUI classes. The frontend
   (whatever is chosen) calls public backend methods only. All rules live in the backend.
7. **AI via HttpClient only.** All AI calls go through the `AIAssistant` class using
   `java.net.http.HttpClient`.
8. **Never hardcode API keys.** The API key is read at runtime from the `config/config.txt` file
   (or the `ILMU_API_KEY` environment variable), never written in source code, never
   committed, never printed or logged.
9. **Do not assume which ILMU model the account supports.** The model name is a setting in
   `config/config.txt` (currently `ilmu-glm-5.3`, verified 3 Dec 2026; the account also supports
   `ilmu-glm-5.3-flash`) or the `ILMU_MODEL` environment variable; it can be changed
   without editing code. If the API rejects the model, report a clear error.
10. **AI is optional at runtime.** If the AI service fails (`AIServiceException`) or the
    reply is badly formatted (`AIResponseException`), the app falls back to the
    rule-based/keyword fallback and keeps working. The app must never crash because of AI.
11. **First-year style.** Prefer clear, simple, well-commented code over clever code.
    Avoid advanced constructs the class has not covered (lambdas only where the chosen
    frontend forces them, streams, reflection, threads where avoidable).

## File conventions

- Source layout: see docs/ARCHITECTURE.md (and the "Project layout" section of README.md). Java sources live in backend/src/campuspulse/; do not invent new top-level folders.
- One class per `.java` file, named exactly after the class.
- Documentation lives in docs/ (API_CONTRACT.md, ARCHITECTURE.md, BUSINESS_RULES.md, CLASS_DESIGN.md, FRONTEND_INTEGRATION.md, REQUIREMENTS.md, TASKS.md, TEST_PLAN.md, phase reports). Run/helper scripts live in scripts/ (run-web.ps1/.bat, run-tunnel.ps1, seed-data.bat, export-project.ps1) and must use script-relative paths ($PSScriptRoot / %~dp0), not the caller's working directory.
- Data files live in `data/` (users.txt, events.txt, registrations.txt). Configuration
  lives in `config/`: config.txt (real key, git-ignored) and config.example.txt
  (placeholders). Never submit config.txt with a real key — submit
  `config.example.txt` instead. Env vars `ILMU_API_KEY` / `ILMU_MODEL` are the
  alternative source.
- Text-file fields are `|`-separated; any `|` typed by a user is replaced with `/`
  before saving.

## Workflow rules for AI assistants

- Follow docs/TASKS.md phases in order; do not jump ahead to later phases.
- Do not start a phase until the previous phase's checklist is complete.
- Update docs/TASKS.md checkboxes and docs/TEST_PLAN.md results as work completes.
- When a decision is still open (frontend tool, lecturer answers), do not silently
  decide it — flag it in the response and record it in TASKS.md "Open questions".
- Keep every class, method and file name consistent with docs/CLASS_DESIGN.md; if a change
  is needed, update CLASS_DESIGN.md in the same change.
- Run the relevant test cases from docs/TEST_PLAN.md after each backend change when tests exist.
