# Phase 6E Report — System Admin Module v2 (8 Dec 2026)

Complete reimplementation of the System Admin interfaces from the eight
`SystemAdmin-v2` reference designs, with full backend business rules, audit
logging, notifications, settings persistence, EN/BM i18n and light/dark themes.

The v2 moderation rules below **override** the older Phase 6D rules documented
in BUSINESS_RULES.md §2:

1. Official **club events publish immediately** and never enter the approval
   queue; System Admins may view, revoke and delete them, but **never reject**
   them (enforced in Java, not just hidden in the UI).
2. Individual **student events require System Admin approval** (PENDING →
   APPROVED/REJECTED). Rejection requires a meaningful reason.
3. REVOKED = published event withdrawn (registrations preserved, no new
   registrations). DELETED = soft delete (history preserved).
4. Account suspension blocks login; admin-assisted password resets force a
   mandatory password change at next login.

## A. Implementation summary

The existing Java backend (managers + plain arrays + text-file persistence)
was extended, not replaced. New domain storage follows the FOP plain-array
rule everywhere (`AuditLogManager`, `AdminPreferences`, suspension flags).
The frontend pages live in `frontend/admin/` as static HTML + vanilla JS,
matching the project's existing no-framework stack; they call the same
`CampusPulseApi` client and the backend re-checks auth/role on every request.

## B. Page completion table

| Page | File | Implementation status | Backend connected | Testing status |
|---|---|---|---|---|
| System Admin Dashboard | `frontend/admin/dashboard.html` + `js/admin-dashboard.js` | Complete | `/api/admin/dashboard`, `/api/admin/pending` | Browser-verified live |
| Event Approvals | `frontend/admin/event-approvals.html` + `js/admin-approvals.js` | Complete | `/api/admin/pending`, `/api/admin/events`, `PUT /api/admin/events/{id}` | Browser-verified live (reject flow end-to-end) |
| All Events | `frontend/admin/all-events.html` + `js/admin-all-events.js` | Complete | `/api/admin/events`, `.../{id}`, `.../{id}/registrations` | Browser-verified live |
| User Management | `frontend/admin/user-management.html` + `js/admin-users.js` | Complete | `/api/admin/users`, `/create`, `/suspend`, `/reactivate`, `/reset-password` | Browser-verified live; guards API-tested |
| Club Management | `frontend/admin/club-management.html` + `js/admin-clubs.js` | Complete | `/api/admin/clubs`, `/api/admin/clubs/create` | Browser-verified live |
| Admin Profile | `frontend/admin/profile.html` + `js/admin-profile.js` | Complete | `/api/admin/account`, `/api/admin/password` | Browser-verified live |
| System Audit Log | `frontend/admin/view-log.html` + `js/admin-logs.js` | Complete | `/api/admin/audit`, `/api/admin/audit/export` | Browser-verified live; CSV content-checked |
| Settings | `frontend/admin/settings.html` + `js/admin-settings.js` | Complete | `/api/admin/account`, `/api/admin/password` | Browser-verified live; restart-persistence checked |

## C. Backend changes

**Extended classes**
- `Event` — `STATUS_REVOKED`, `STATUS_DELETED`, `moderationReason`, `moderatedBy`.
- `EventManager` — `approveStudentEvent`, `rejectStudentEvent`, `revokeEvent`,
  `softDeleteEvent` (all with System-Admin/ownership/status/reason guards),
  `getPendingStudentEvents` (student requests only).
- `User` — `suspended`/`suspensionReason`/`suspendedOn`/`mustChangePassword`.
- `UserManager` — suspended-login refusal; `adminCreateUser`, `suspendUser`
  (self + last-admin guards), `reactivateUser`, `resetPassword`,
  `countActiveSystemAdmins`, `nextSystemAdminId`.
- `SystemAdmin` — carries `AdminPreferences`.
- `FileManager` — loads/saves events.txt fields 22-23 and the SYS
  AdminPreferences block + account security flags (old lines keep working:
  non-destructive, repeatable migration with safe defaults).
- `ApiRouter` — v2 endpoints, moderation rules, mandatory password-change
  gate, dashboard extensions (suspended/revoked/deleted counts, audit
  activity, 6-month registration buckets), audit recording on every admin
  action, admin notices.
- `CampusPulseServer` — owns `AuditLogManager`, loads `audit_logs.txt` on
  start, logs unexpected request failures to stderr for debugging.

**New classes**
- `AuditLog` (model) — immutable audit record + file-line format.
- `AuditLogManager` — plain array + counter (5000 cap), atomic temp-file
  persistence, newest-first view, CSV export with quoting and
  formula-injection guard.
- `AdminPreferences` (model) — per-admin language/theme/reduce-motion/
  notification prefs + department/bio + notification read state.

**Custom exceptions** — reuse of the existing set
(`UnauthorizedActionException` for role violations, `InvalidEventDataException`
for business rules such as blank reasons or self-suspension,
`EventNotFoundException` for missing records). No new exception classes were
needed; every error reaches the frontend as a coded JSON envelope.

## D. Frontend changes

- Routes: `/admin/*.html` static pages; login flow sends SYSTEM_ADMIN users
  to `/admin/dashboard.html` ([app.js](frontend/js/app.js) `openAdminPage`).
- Shared shell: [admin.js](frontend/js/admin.js) renders sidebar/topbar/
  notifications/profile from the session; route guard; theme; i18n; toasts;
  modal/confirm/reason dialogs; XSS-safe textContent rendering.
- Styles: [admin-tailwind.css](frontend/css/admin-tailwind.css) (compiled
  token utilities, offline) + [admin.css](frontend/css/admin.css)
  (components, dark mode, reduce motion).
- Notification integration: bell panel + unread dot from
  `/api/admin/notifications`; mark read / mark all read; read state persisted.
- Old Phase 6D admin routes in the SPA remain registered for compatibility
  but SYSTEM_ADMIN users no longer land there.

## E. Data persistence

- New file: `data/audit_logs.txt` (12 `|`-separated fields, append-only,
  malformed lines skipped, atomic writes).
- Modified formats (all backwards compatible with optional trailing fields):
  - `events.txt`: fields 22 `moderationReason`, 23 `moderatedBy`.
  - `users.txt`: SYS lines carry AdminPreferences; all roles may carry
    trailing account-security flags (`suspended|reason|date|mustChange`).
- Migration: none required — loaders default missing fields; verified by
  restarting the server on the original data files (counts unchanged).
- Restart verification: audit entries, admin settings (language/theme/
  notifications), suspension and must-change flags all reload correctly
  (verified live: settings written → server restart → settings read back).

## F. Test results

Commands actually executed (JDK 25, Windows):

```
javac -d out backend\src\campuspulse\... (full tree)      # compiles clean
java -cp out campuspulse.Phase3Test        # 47/47 PASS
java -cp out campuspulse.Phase4Test        # 38/38 PASS
java -cp out campuspulse.Phase5_5Test      # 22 passed, 1 failed (pre-existing
                                           # same-day reminder test; fails
                                           # identically on the baseline
                                           # commit a0e94bd — not a regression)
java -cp out campuspulse.server.Phase6ATest   # 37/37 PASS
java -cp out campuspulse.server.Phase6BTest   # 53/53 PASS
java -cp out campuspulse.server.Phase6CTest   # 51/51 PASS
java -cp out campuspulse.server.Phase6DTest   # 32/32 PASS (updated to v2 rules)
java -cp out campuspulse.server.Phase7LoginTest  # 24/24 PASS
java -cp out campuspulse.server.Phase8StudentTest # 26/26 PASS
java -cp out campuspulse.ai.Phase5CTest     # 42/42 PASS
java -cp out campuspulse.ai.Phase5DTest     # 51/51 PASS
```

Additional live rule checks (temporary Java HTTP client, real server):
- Admin rejecting a published CLUB event → **409 "Official club events
  cannot be rejected"** (backend guard verified with an admin session).
- Blank rejection/revocation/deletion reasons → 409.
- Repeated moderation of an already-decided event → 409.
- Revoked event hidden from the student feed; registration refused.
- Suspended user login → 401; reactivation restores access.
- Suspend-self and last-admin suspension → 409.
- Temporary password reset sets `mustChangePassword`; normal endpoints
  return 403 `PASSWORD_CHANGE_REQUIRED` until changed.
- Audit log + CSV contain no passwords or temporary passwords.
- CSV export contains exactly the stored entries.

Errors discovered and fixed during verification:
1. Dashboard 500 — `registrationChartJson` iterated past the active count
   into null array slots; fixed to use `getRegistrationCount()`.
2. Stale compiled classes after partial `javac` invocations caused phantom
   404s and unsaved preferences; resolved with a clean full recompile
   (documented as a build practice note, not a code bug).
3. `Phase6DTest` seeded PENDING **club** events, contradicting the v2 rules;
   test data and assertions updated to student requests (E003-E005 now
   INDEPENDENT, submitter IDs seeded; rejection carries a reason).

Remaining unverified: multi-admin concurrent editing (single-threaded server
serialises requests, so no race is possible in practice); Telegram bonus
(out of scope).

## G. Academic compliance (FOP/WIX1002)

- **Plain arrays + counters**: all new domain storage is plain arrays
  (`AuditLog[] logs + logCount`, `String[] values` in AdminPreferences,
  suspension flags as primitives). No java.util Collections introduced.
- **Inheritance/polymorphism**: `User → Student/ClubAdmin/SystemAdmin` and
  `Event → FreeEvent/PaidEvent/CompetitionEvent` hierarchies untouched;
  `getRole()`, `canApproveEvents()`, `validateRegistration()` overrides
  still drive all role/type behaviour.
- **Custom exceptions**: thrown by the backend, converted to coded JSON at
  the router boundary, mapped to friendly frontend messages; no stack traces
  reach users.
- **File I/O**: `|`-separated text files with sanitisation (user `|` → `/`),
  atomic temp-file writes for users/audit, full reload on restart.
- **Backend/frontend separation**: no GUI classes in the backend; the
  frontend only calls public API endpoints; every admin operation
  re-validates session + role + record state in Java.
- **First-year style**: small guarded methods, plain loops, clear names,
  no streams/lambdas beyond the existing codebase's switch expressions.

## H. Known limitations

- Sessions do not survive server restarts (pre-existing design, documented
  in PHASE_6A_REPORT.md); admin *settings* do survive (file-persisted).
- Audit history is capped at 5000 entries (documented in AuditLogManager).
- The i18n dictionary covers the admin module chrome (nav, buttons, tabs,
  statuses, empty states); user-generated content (event titles, names,
  audit descriptions) intentionally stays untranslated, per the brief.
- `Phase5_5Test` same-day reminder failure is pre-existing on the baseline.
- Club "create" creates the club together with its first Club Admin account,
  because the existing data model represents clubs through ClubAdmin/Event
  fields (no separate Club class) — design decision carried over from 6D.
- Audit log "failure" outcomes are only recorded for successful operations;
  rejected attempts appear only as 4xx responses (no negative audit trail).

## I. How to run

```
powershell -ExecutionPolicy Bypass -File scripts\run-web.ps1
# then open http://localhost:8080 and sign in as A001 / admin123
# (or S001/student123, C001/club123)
```

The server compiles if needed, loads `data/*.txt` (including
`audit_logs.txt` when present) and serves the frontend at `/`.

## J. Files changed (significant)

Created:
- `backend/src/campuspulse/model/AuditLog.java`, `AdminPreferences.java`
- `backend/src/campuspulse/manager/AuditLogManager.java`
- `frontend/admin/*.html` (8 pages)
- `frontend/js/admin.js`, `admin-dashboard.js`, `admin-approvals.js`,
  `admin-all-events.js`, `admin-users.js`, `admin-clubs.js`,
  `admin-profile.js`, `admin-logs.js`, `admin-settings.js`
- `frontend/css/admin-tailwind.css`, `frontend/css/admin.css`
- `docs/PHASE_6E_REPORT.md`

Modified:
- `backend/.../model/Event.java`, `User.java`, `SystemAdmin.java`
- `backend/.../manager/EventManager.java`, `UserManager.java`
- `backend/.../storage/FileManager.java`
- `backend/.../server/ApiRouter.java`, `CampusPulseServer.java`, `Phase6DTest.java`
- `frontend/js/app.js` (admin routing)
- `docs/TASKS.md`
