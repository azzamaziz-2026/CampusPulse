# CampusPulse — Campus Events Hub (FOP Project, Track 2)

CampusPulse is a first-year **Fundamentals of Programming** project (Universiti Malaya,
Track 2 — Campus Life & Student Services): club admins paste messy group-chat
announcements, an AI turns them into clean event cards, and students browse, search,
register for and ask questions about events.

Java 25 backend · plain arrays + text-file storage · ILMU AI (GLM) ·
HTML5/CSS3/vanilla-JS frontend served by a built-in Java web server (Phase 6A).

## Compile and run the web app (the normal way — one command)

```powershell
# from the project root (Windows PowerShell)
powershell -ExecutionPolicy Bypass -File scripts\run-web.ps1          # default port 8080
powershell -ExecutionPolicy Bypass -File scripts\run-web.ps1 8090     # custom port
```

or from CMD: `scripts\run-web.bat` (optionally `scripts\run-web.bat 8090`). Both scripts locate the project root themselves, so they also work from any other working directory.

The script compiles everything if needed, starts the Java web server,
loads the existing data and serves the frontend at:

**http://localhost:8080**

Open that URL in any browser. Stop the server with Ctrl+C in the terminal.

Demo logins (fictional): S001/student123, S002/student456, S003/student789,
C001/club123, C002/rovers123, A001/admin123.

The "Connection Test" page in the app's sidebar runs eight live
frontend↔backend checks (health, login, failed login, profile, role,
logout, post-logout rejection, server-unavailable handling).

## Show the app to someone else (free public URL)

While your server is running locally, you can expose it to the internet
through a free tunnel. The app works unchanged through the tunnel:
everything is same-origin (the frontend only uses relative URLs like
`/api/...`), assets are self-hosted, and login sessions carry the
`Secure` cookie flag automatically over HTTPS.

> **Share with care:** anyone who gets the public link can use the app,
> including the demo logins above and the Create Account tab. The link
> only works while your computer is on and the tunnel is running.

### Option 1 — Cloudflare Tunnel (recommended: no account, no signup)

In a **second** terminal (keep the first one running the web app):

```powershell
powershell -ExecutionPolicy Bypass -File scripts\run-tunnel.ps1
```

What it does:
1. Checks the app is running at http://127.0.0.1:8080 (use
   `-Port 8090` if you started it on another port).
2. Finds `cloudflared` — or offers to download the official binary
   into `.tools\cloudflared\` (no global install needed).
3. Starts a **quick tunnel** and prints a public URL like
   `https://something-random.trycloudflare.com`.

Open that URL in any browser (phone included) — it is real HTTPS.
The URL is random and **changes every run**; that is normal.

**Stopping the tunnel safely:** click the tunnel window and press
**Ctrl+C** (or close that terminal). The public link dies immediately;
your local web app in the other terminal keeps running. To stop
everything, Ctrl+C the web-server terminal too. Nothing is left
running and no data is lost (data is saved after every change).

Install `cloudflared` yourself if you prefer:
`winget install --id Cloudflare.cloudflared`

### Option 2 — ngrok

```powershell
powershell -ExecutionPolicy Bypass -File scripts\run-tunnel.ps1 -Provider ngrok
```

Requires a free ngrok account (install from https://ngrok.com, then
`ngrok config add-authtoken <your-token>`). ngrok prints a URL like
`https://xyz.ngrok.app`. On the free tier, visitors see an ngrok
warning page first — click **Visit Site** to continue. Stop with
Ctrl+C, same as above.

### Why the app is tunnel-safe

- The Java server serves **only** files inside `frontend/` (path
  traversal blocked): `config\config.txt` (your API key), `data/*.txt` and
  source files are never reachable over the tunnel.
- The browser talks HTTPS to Cloudflare/ngrok; only localhost traffic
  between the tunnel process and the Java server is plain HTTP.
- Session cookies are HttpOnly + SameSite=Strict, and get the Secure
  flag when the request came via HTTPS.
- No CDN or external font is needed — all CSS/JS/fonts/icons are
  self-hosted, so nothing breaks on the public URL.

A future migration to Vercel (static frontend) + a Java host is not
blocked by any of this: the frontend already uses only relative
`/api/...` paths, so it can be pointed at any backend origin later.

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

Two options; environment variables win over the file:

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

All offline suites total 376 checks and run with zero API credits.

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
`TEST_PLAN.md`, `DEPLOYMENT.md` (local run + tunnel guide), plus the historical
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
Phase 7 (visual theme, video, submission package) remains.

## Using the System Admin module

Sign in as `A001 / admin123`. You land on the System Admin dashboard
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
