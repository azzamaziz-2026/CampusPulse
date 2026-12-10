# CampusPulse — Campus Events Hub (FOP Project, Track 2)

CampusPulse is a first-year **Fundamentals of Programming** project (Universiti Malaya,
Track 2 — Campus Life & Student Services): club admins paste messy group-chat
announcements, an AI turns them into clean event cards, and students browse, search,
register for and ask questions about events.

Java 25 backend · plain arrays + text-file storage · ILMU AI (GLM) ·
HTML5/CSS3/vanilla-JS frontend served by a built-in Java web server · Railway cloud hosting.

## Live application — Railway

**Deployment status:** Deployed on Railway (10 December 2026).

**Live demo:** `YOUR_RAILWAY_PUBLIC_URL` <!-- Replace with the public HTTPS URL from Railway. -->

Open the deployed URL in a desktop or mobile browser. No Java installation, local server, or tunnel is required for visitors. The application is hosted remotely and does not depend on a developer's computer being switched on.

> Availability depends on the Railway service being active and having sufficient hosting credits or an active plan.

## Main features

| Student | Club Admin | System Admin |
| --- | --- | --- |
| Browse, search and filter events | Create and manage club events | Moderate student event requests |
| Register and cancel registrations | Extract event details from announcements using AI | Manage users and clubs |
| Personal calendar and reminders | View event registration lists | Revoke or soft-delete events |
| Ask EVA, notifications and event requests | Publish club events directly | Audit logs, CSV export and account administration |

CampusPulse also supports account-specific appearance settings, light and dark themes, and AI fallback functionality when the AI service is unavailable.

## Technology stack

| Component | Technology |
| --- | --- |
| Backend | Java 25, built-in Java web server |
| Frontend | HTML5, CSS3, vanilla JavaScript |
| Communication | Same-origin HTTP/JSON API (`/api/...`) |
| Storage | Plain Java arrays with counters and text-file persistence |
| AI | ILMU AI (GLM), with offline keyword-based fallbacks |
| Hosting | Railway |

The browser communicates with the Java backend through relative API URLs. Java handles business rules, validation, authentication, file I/O and AI integration. The frontend and backend are served together; JavaFX is not required.

## Run locally (alternative to Railway)

### Requirements

- JDK 25, with `java` and `javac` available on your PATH.
- A modern web browser.
- Windows PowerShell or CMD for the supplied launch scripts.
- An ILMU API key is optional for local use; offline fallbacks are available.

From the project root in PowerShell:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\run-web.ps1
```

For a custom port:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\run-web.ps1 8090
```

Alternatively, in CMD use `scripts\run-web.bat` (optionally followed by `8090`).

The scripts compile the backend, start the Java web server and load existing data. Open **http://localhost:8080** (or your selected port). Press Ctrl+C in the terminal to stop the server.

### Local demo accounts

These are the fictional seed accounts documented for local testing. They may differ from the deployed accounts.

| Role | User ID | Password |
| --- | --- | --- |
| Student | S001 | student123 |
| Student | S002 | student456 |
| Student | S003 | student789 |
| Club Admin | C001 | club123 |
| Club Admin | C002 | rovers123 |
| System Admin | A001 | admin123 |

**Security:** Change default credentials on the public deployment, especially administrator accounts. Share live administrator access privately with authorised evaluators only.

The Connection Test page runs eight frontend-to-backend checks covering health, login, failed login, profile, role, logout, post-logout rejection and server-unavailable handling.

## Railway deployment and maintenance

CampusPulse is already deployed. For maintaining or redeploying it:

1. Open the CampusPulse service in the Railway dashboard.
2. Check that the connected GitHub repository and deployment branch are correct.
3. Ensure the build uses JDK 25 and the server listens on the port and network interface required by Railway (typically the injected `PORT` and `0.0.0.0`).
4. Set `ILMU_API_KEY` and, if needed, `ILMU_MODEL` in the service's **Variables** settings. Do not commit secrets to GitHub.
5. Use the service's public domain under Networking to access the app over HTTPS.
6. Review deployment logs and test sign-in, registration and AI features after updates.

If automatic deployments are enabled for the connected branch, pushing a new commit triggers a redeployment. Otherwise, deploy manually from Railway.

### Data persistence on Railway

The application stores its records in text files, not an external database. Data written on Railway is separate from the `data/` directory on your local computer and does not automatically sync to GitHub.

To retain changes across redeployments, configure a Railway persistent volume at the directory the running application actually uses for its data files. Verify that initial seed data is available and back up existing files before changing mounts. Without persistent storage, runtime data can be lost when a deployment is replaced.

The exact build configuration, volume mount and deployment branch depend on the deployed service settings.

### Optional local tunnelling

The existing `scripts/run-tunnel.ps1` still supports Cloudflare Tunnel and ngrok for temporary local testing. It is not required for the Railway deployment. See `docs/DEPLOYMENT.md` for the original local tunnel instructions.

## Manual compile (what run-web.ps1 does for you)

```powershell
javac -d out backend\src\campuspulse\Main.java backend\src\campuspulse\CampusPulseApp.java backend\src\campuspulse\Phase3Test.java backend\src\campuspulse\Phase4Test.java backend\src\campuspulse\Phase5_5Test.java backend\src\campuspulse\SeedData.java backend\src\campuspulse\ai\*.java backend\src\campuspulse\exception\*.java backend\src\campuspulse\manager\*.java backend\src\campuspulse\model\*.java backend\src\campuspulse\storage\*.java backend\src\campuspulse\server\*.java

java -cp out campuspulse.server.WebMain        # start the web server
# create demo data once (never overwrites existing files)
java -cp out campuspulse.SeedData
```

The old console driver still works for backend testing without a browser:
`java -cp out campuspulse.CampusPulseApp`

## Configuration (AI) — how to set up the API key

For Railway, use the service's **Variables** settings to configure `ILMU_API_KEY` and optionally `ILMU_MODEL`. The cloud API key may differ from the local one. Never include the real key in this README or the repository.

For local development, there are two options; environment variables win over the file:

**Option A — config.txt (per-project file):**
1. Copy `config\config.example.txt` to `config\config.txt` (inside the `config/` folder).
2. Open `config\config.txt` and replace `PUT_YOUR_ILMU_API_KEY_HERE` with your real ILMU
   API key (it starts with `sk-`).
3. Adjust `model=` / `baseUrl=` only if needed (defaults: `ilmu-glm-5.3`,
   `https://api.ilmu.ai/v1`).

**Option B — Windows environment variables (no file needed):**
```powershell
setx ILMU_API_KEY "sk-your-key-here"     # set once; new terminals see it
setx ILMU_MODEL "ilmu-glm-5.3"
```

**Security rules — important:**
- `config\config.txt` is **git-ignored** and must NEVER be committed, pushed or included
  in the submission zip. Only `config\config.example.txt` (placeholders) is shared.
- The key is never hardcoded in any `.java` file, never printed in terminal
  output, logs or test reports, and never appears in Git history.
- No key configured? The app still runs fully — every AI feature falls back to
  offline keyword mode (verified by tests).
- Submission zip (Phase 9): include source + `data/*.txt` + README +
  `config\config.example.txt` — **exclude `config\config.txt` and the `out/` folder**. If Git is
  used to package, `git archive` respects `.gitignore`-excluded files being absent;
  when zipping manually, double-check the zip contents before submitting.

## Run the tests

```powershell
java -cp out campuspulse.Main                 # Phase 2 model smoke test
java -cp out campuspulse.Phase3Test           # manager rules (47 checks)
java -cp out campuspulse.Phase4Test           # file I/O (38 checks)
java -cp out campuspulse.Phase5_5Test         # reminder/same-day/feed/stability (25)
java -cp out campuspulse.ai.Phase5CTest       # AI features, simulated (42)
java -cp out campuspulse.ai.Phase5DTest       # AI failures/fallbacks, simulated (51)
java -cp out campuspulse.server.Phase6ATest   # web foundation integration (37)
java -cp out campuspulse.server.Phase6BTest   # student web API, AI simulated (53)
java -cp out campuspulse.server.Phase6CTest   # club admin web API, AI simulated (51)
java -cp out campuspulse.server.Phase6DTest   # system admin web API + lifecycle (32)
java -cp out campuspulse.ai.Phase5CTest --live  # live AI (uses credits - run rarely)
```

The original project documentation reports 376 offline checks running with zero API credits. These commands test the local application; they do not independently verify the Railway deployment.

## Project layout

```
CampusPulse2/
├── .vscode/            VS Code settings (Java source path)
├── backend/
│   └── src/campuspulse/  model (inheritance), manager (business rules, plain
│                          arrays), storage (text files), ai (ILMU client +
│                          fallbacks), exception (13 custom classes), server
│                          (Java web server + JSON API + sessions)
├── frontend/           HTML5/CSS3/vanilla-JS app: index.html, css/, js/
│                       (app, router, API client, pages), assets/ (fonts, icons)
├── data/               users.txt, events.txt, registrations.txt,
│                       sample-data.txt (`|`-separated, reloaded on start)
├── config/             config.txt (git-ignored, real key) and
│                       config.example.txt (placeholders)
├── docs/               API_CONTRACT, ARCHITECTURE, BUSINESS_RULES, CLASS_DESIGN,
│                       FRONTEND_INTEGRATION, REQUIREMENTS, TASKS, TEST_PLAN,
│                       DEPLOYMENT, RESTRUCTURING_REPORT + phase reports
├── scripts/            run-web.ps1 / run-web.bat (compile + start, port 8080),
│                       run-tunnel.ps1 (Cloudflare Tunnel / ngrok),
│                       seed-data.bat, export-project.ps1
├── out/                compiled classes (git-ignored, auto-regenerated)
├── .tools/             git-ignored; run-tunnel.ps1 downloads cloudflared here
├── .gitignore
├── AGENTS.md           rules for AI coding assistants
└── README.md           this file
```

Key documentation (all in `docs/`): `API_CONTRACT.md` (web API endpoints),
`FRONTEND_INTEGRATION.md` (Phase 6 screen ↔ backend contract), `ARCHITECTURE.md`,
`CLASS_DESIGN.md`, `BUSINESS_RULES.md`, `REQUIREMENTS.md`, `TASKS.md`,
`TEST_PLAN.md`, `DEPLOYMENT.md` (original local run + tunnel guide), plus the historical
phase reports (PHASE_5_5 through PHASE_6E, GO/NO-GO decisions), the revised
frontend roadmap and the frontend↔backend gap analysis. See
[docs/RESTRUCTURING_REPORT.md](docs/RESTRUCTURING_REPORT.md) for how the repo
was reorganized into this layout.

## Status

Phases 0–5 complete: the whole backend (no-AI core + AI features + offline fallbacks)
works and is tested. Phase 6A complete: web foundation. Phase 6B complete: the full
student web interface. Phase 6C complete: the Club Admin interface. Phase 6D complete:
the System Admin interface. **Phase 6E complete (8 Dec 2026): System Admin module
v2** — eight redesigned pages in `frontend/admin/` (dashboard, event approvals,
all events, user management, club management, admin profile, system audit log,
settings) with the v2 moderation rules (club events publish directly and cannot
be rejected; student events require approval with a reason; revoke/soft-delete),
persistent audit log + CSV export, admin notifications, account
suspension/reactivation and admin-assisted password resets, per-admin settings
(EN/BM, light/dark, reduce motion) persisted in text files — 376+ offline checks
passing (see [docs/PHASE_6E_REPORT.md](docs/PHASE_6E_REPORT.md)).
**Student Account v3 complete (9 Dec 2026):** the eleven
`design-reference/Student Account` layouts are live at the existing
`/student/*.html` URLs — floating nav bar with scroll expansion, animated
ambient gradient / classic solid backgrounds, full glassmorphism dark and
light themes, grid+list Explore, animated seat bars, calendar date-pop,
Ask EVA, notifications, profile, settings and event requests, all on real
backend data with a new per-account background preference persisted in
users.txt (see
[docs/STUDENT_V3_INTEGRATION_REPORT.md](docs/STUDENT_V3_INTEGRATION_REPORT.md)).
**Railway deployment (10 Dec 2026):** CampusPulse is hosted online. The video and submission package are separate coursework deliverables; their completion is not recorded here.

## Using the System Admin module

For local seed-data testing, sign in as `A001 / admin123`. For Railway, use the authorised administrator credentials configured for that deployment. You land on the System Admin dashboard
(`/admin/dashboard.html`). Moderation: approve/reject pending **student**
event requests (rejection needs a reason); revoke or soft-delete published
events; inspect registration lists. Manage users (create, suspend,
reactivate, temporary password reset — the user must change the password at
next login), clubs (create/rename/assign admin) and your own profile.
The System Audit Log page shows every administrative action and exports a
CSV of the filtered entries. Settings persist per administrator across
restarts. Audit data lives in `data/audit_logs.txt`.

## Supplied designs

The five reference folders under `design-reference/` contain the 39 source HTML files from the design archives. Sign In and Create Account share the root login screen. Student Quick Setup opens after sign-in for eligible accounts and can be reopened from My Profile. The Student, Club Admin and System Admin workspaces use the same Java server and text files.

Club Admin and System Admin can choose Classic Solid or Ambient Gradient from the appearance menu. The server saves the choice to the signed-in account. Older accounts default to Ambient Gradient. Run the application with Java 25 using `powershell -ExecutionPolicy Bypass -File scripts/run-web.ps1` and open `http://localhost:8080`.


### Appearance

Use the moon button on Sign In, Create Account, or Quick Setup. In a workspace,
Appearance & Colors and Settings control the same theme. CampusPulse saves
each account's selection across devices and restarts. The sign-in screen
remembers its appearance in the browser.
