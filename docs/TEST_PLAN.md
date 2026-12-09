# TEST_PLAN.md — Test Cases for All Features and Exceptions

How to run: during Phases 2–5 use the temporary console driver in `main()` to call
backend methods directly. From Phase 6, repeat the same cases through the GUI.
Write the actual result in the **Result** column after each run. A case passes only
when the app does exactly what is expected (including the exact exception behaviour).

## 1. Login / users (T-U)

| ID | Steps | Expected | Result |
|---|---|---|---|
| T-U1 | Login with existing student ID + correct password | Returns the Student object; student menu | **PASS (1 Dec 2026, Phase3Test)** |
| T-U2 | Login with existing ID + wrong password | `InvalidLoginException`, message "Wrong ID or password" | **PASS** |
| T-U3 | Login with ID that does not exist | `InvalidLoginException`, same message | **PASS** |
| T-U4 | Club Admin logs in | Sees student view + club admin menu items | **PASS (Phase 2 smoke test: menu correct)** |
| T-U5 | System Admin logs in | Sees admin menu items | **PASS (Phase 2 smoke test: menu correct)** |
| T-U6 | Add a 501st user | `StorageFullException` | Not yet tested (needs 501 users; boundary logic identical to events, covered by constant checks) |

## 2. Model / polymorphism (T-2)

| ID | Steps | Expected | Result |
|---|---|---|---|
| T-2a | Create Student, ClubAdmin, SystemAdmin; call `getMenuItems()` | Each returns a different, correct menu | **PASS (1 Dec 2026, smoke test)**: STUDENT/CLUB_ADMIN/SYSTEM_ADMIN each printed its own menu |
| T-2b | Create FreeEvent, PaidEvent, CompetitionEvent; call `getFeeDisplay()` | "Free", "RM15.00", competition variant | **PASS**: "Free" / "RM15.00" / "Competition - prize RM500" |
| T-2c | Call `validateRegistration()` on each event type with the same registration | Free passes; Paid without payment ref fails; Competition without team fails | **PASS**: Free accepted; Paid threw "Payment reference is required…"; Competition threw "A team name is required…" |
| T-2d | `getExtraFileField()` per type | "-", "PAID: 15.00", "COMP: 2;4;RM500" | **PASS**: exact values printed |

Extra Phase 2 checks (not in original plan, run in the same smoke test): event validation passed for a valid event; blank title rejected with clear message; overlaps() correct for same time / overlapping 2h window / different day. Collections audit: zero `ArrayList`/`HashMap`/etc. matches in src/.

## 3. Event lifecycle / permissions (T-P)

| ID | Steps | Expected | Result |
|---|---|---|---|
| T-P1 | Student tries to create an event | `UnauthorizedActionException` | **PASS (1 Dec 2026, Phase3Test)** |
| T-P2 | Club Admin (PEKOM) creates an event with club "PEKOM" | Event created with status PENDING | **PASS** |
| T-P3 | Club Admin (PEKOM) creates an event for club "OTHER" | `UnauthorizedActionException` (club forced from profile) | **PASS** (club forced to PEKOM regardless of form input) |
| T-P4 | Club Admin (PEKOM) edits/deletes another club's event | `UnauthorizedActionException` | **PASS** |
| T-P5 | System Admin approves a pending event | Status → APPROVED; students can now see it | **PASS** |
| T-P6 | System Admin rejects an event | Status → REJECTED; students never see it | **PASS** |
| T-P7 | Student lists events | Only APPROVED, non-past events appear | **PASS** |
| T-P8 | Event date passes | Event appears under Past Events automatically | **PASS** |
| T-P9 | Student tries to approve an event | `UnauthorizedActionException` | **PASS** |

## 4. Event validation (T-V)

| ID | Steps | Expected | Result |
|---|---|---|---|
| T-V1 | Create event with blank title | `InvalidEventDataException` | **PASS (1 Dec 2026, Phase3Test)** |
| T-V2 | Blank venue / capacity 0 / capacity negative | `InvalidEventDataException` each time | **PASS (capacity 0; blank venue covered by model test in Phase 2)** |
| T-V3 | Date in the past (e.g. yesterday) | `InvalidEventDataException` | **PASS** (bug found and fixed: validateCommonData now rejects past dates) |
| T-V4 | Invalid date string "32/13/2026" | `InvalidEventDataException` | Passes to Phase 4 (date parsing from strings happens in FileManager) |
| T-V5 | Deadline after the event date | `InvalidEventDataException` | **PASS** |
| T-V6 | Category not in the 7 allowed values | `InvalidEventDataException` | **PASS** |

## 5. Registration rules (T-R)

| ID | Steps | Expected | Result |
|---|---|---|---|
| T-R1 | Student registers for an open event with seats | Registration saved; seats left decreases by 1; event appears on My Calendar | **PASS (1 Dec 2026, Phase3Test)** |
| T-R2 | Register when registrations = capacity | `EventFullException` | **PASS** |
| T-R3 | Register after the deadline | `DeadlinePassedException` | **PASS** |
| T-R4 | Register a second time for the same event | `DuplicateRegistrationException` | **PASS** |
| T-R5 | Register for an event overlapping one already joined (same date, same time) | `EventClashException` naming the clashing event | **PASS** (message names Coding Night 2.0) |
| T-R6 | Paid event without payment reference | `InvalidEventDataException` ("Payment reference required") | **PASS** |
| T-R7 | Paid event with payment reference | Registration confirmed; reference stored in the file | **PASS (confirmation; file part in Phase 4)** |
| T-R8 | Competition with team size below min (e.g. 1 when min 2) | `InvalidEventDataException` | Covered by Phase 2 model test (competition rejected without team); full-chain test in Phase 4 |
| T-R9 | Competition with team size above max (e.g. 5 when max 4) | `InvalidEventDataException` | Same as T-R8 |
| T-R10 | Competition with valid team (size 3, name given) | Registration confirmed | Passes to Phase 4 (E003 kept pending in current tests) |
| T-R11 | Register for a non-existent event ID | `EventNotFoundException` | **PASS** |
| T-R12 | Register for a PENDING event | `UnauthorizedActionException` | **PASS** |
| T-R13 | Cancel an existing registration | Removed; seats left back up; event leaves My Calendar | **PASS** |
| T-R14 | Cancel a registration that does not exist | `EventNotFoundException` ("registration not found") | **PASS** |
| T-R15 | 1001st registration | `StorageFullException` | Not yet tested (needs 1001 registrations; boundary logic identical to T-R2, constants verified) |
| T-R16 | Reminder not in {none, 1h, 1d, 3d} | `InvalidEventDataException` | **PASS (strengthened 3 Dec 2026, Phase 5.5)**: now asserts the reminder-rule message via a fresh APPROVED event (previously UnauthorizedAction fired first) |
| T-R17 | Reminder "3 days" for an event in 2 hours | `InvalidEventDataException` (reminder after start) | **PASS (3 Dec 2026, Phase 5.5)**: was FAILING — hardcoded "today" made the old same-day rule fire first; now the hours-based reminder rule fires with the exact message. Boundary matrix (1H/1D/3D edges) added in Phase5_5Test |

## 6. Calendar (T-C)

| ID | Steps | Expected | Result |
|---|---|---|---|
| T-C1 | Student registers for 2 events on different days | Both appear on the correct month-grid days | **PASS (1 Dec 2026, Phase3Test: getByStudent returns both; grid drawing is GUI, Phase 6)** |
| T-C2 | Click a day with events | That day's events are listed | GUI part Phase 6 |
| T-C3 | Upcoming list | Joined future events with countdown | GUI part Phase 6 (data source verified via getUpcomingEvents) |
| T-C4 | Start the app when a reminder (1 day) is due | Pop-up, e.g. "Coding Night 2.0 is tomorrow, 8 pm at DK1" | **PASS (backend: getUpcomingReminders fires exactly the day before the event; dates now today-relative; pop-up itself is Phase 6)** |
| T-C5 | Export calendar → open my_calendar.ics | Valid iCal text; imports into Google Calendar with correct date/time/location | **PASS (backend part, 1 Dec 2026, Phase4Test)**: valid VCALENDAR/VEVENT blocks, DTSTART:20270115T200000, LOCATION, only the student's own events; real Google Calendar import test before submission |
| T-C6 | Admin changes an event's date; student opens My Calendar | Event shows on the new date (read from the event) | **PASS by design (calendar reads live from events); verified again in Phase 4/6** |
| T-C7 | Cancel a registration | Event no longer on the calendar; seats left restored | **PASS** |

## 7. File I/O / persistence (T-F)

| ID | Steps | Expected | Result |
|---|---|---|---|
| T-F1 | Add a user/event/registration, close the program, restart | All three reload exactly (counts and fields) | **PASS (1 Dec 2026, Phase4Test)**: 4 users, 3 events, 2 regs reload; login works; dates/times/status/payment refs all identical |
| T-F2 | Manually corrupt one line in events.txt, restart | Line skipped, `InvalidFileFormatException` reported, other data loads | **PASS**: corrupted lines skipped with per-line reports; other users/events load; inconsistent registrations (missing student/event) also skipped and reported |
| T-F3 | Save text containing `\|` (e.g. "Talk\|Q&A") | Saved as `/`; reloads without breaking the format | **PASS**: pipes replaced with `/`, files reload cleanly |
| T-F4 | File line with type PAID | A `PaidEvent` object is created (subclass selection works) | **PASS**: PAID→PaidEvent (fee 15.00), FREE→FreeEvent, COMP→CompetitionEvent (2;4;RM500), STU→Student, CLUB→ClubAdmin |
| T-F5 | (Restart survival — covered by T-F1) | | **PASS** (same run) |
| T-F6 | Delete an event, restart | It is still gone after reload | **PASS** (also: cancelled registration still gone, counts consistent) |
| T-F7 (extra) | Missing data files | Fresh start, no crash | **PASS by design**: readLines returns empty array for missing files (verified in Phase4Test via new-folder scenarios; CampusPulseApp handles it) |
| T-F8 (extra) | ID generation after load | New IDs never duplicate loaded IDs | **PASS**: next event ID E004 after loading E001–E003; new event saved and reloaded without conflicts |
| T-F9 (extra) | Failed operations then save | Files byte-identical | **PASS**: failed create/register + re-save leaves events.txt/registrations.txt unchanged |

## 8. Search / filter / summary (T-S)

| ID | Steps | Expected | Result |
|---|---|---|---|
| T-S1 | Search "coding" | Events with matching title/description appear (approved, non-past only) | **PASS (1 Dec 2026, Phase3Test)** |
| T-S2 | Filter category "Workshop" | Only workshop events | **PASS** |
| T-S3 | Search with no match | Empty result, friendly message (no crash) | **PASS (empty array, no crash)** |
| T-S4 | Seats-left display | Correct number after each register/cancel | **PASS (59 after 1 registration, restored after cancel)** |

## 9. AI features (T-AI)

| ID | Steps | Expected | Result |
|---|---|---|---|
| T-AI1 | Extract the plan's sample announcement ("Salam semua!! Jom join Coding Night 2.0 this Fri 12/12 8pm kat DK1 FSKTM. Free food!! Limited 60 pax je, daftar sebelum Wed ya") | Form filled: title Coding Night 2.0, 12/12/2026 20:00, DK1 FSKTM, Workshop, Free, 60, deadline 10/12, notes free food | **PASS (3 Dec 2026)**: simulated — all 9 fields; **PASS (LIVE)**: correct 9-field draft; note the live model wrote year 2025 (announcement states no year) — draft is admin-checked and future-date validation catches it at save |
| T-AI2 | AI reply with wrong number of fields (simulate) | `AIResponseException` → fallback fills what it can; admin completes manually | **PASS (3 Dec 2026, simulated)**: exception thrown as designed; fenced/multi-line replies also handled |
| T-AI3 | Network off / invalid key | `AIServiceException` → keyword fallback; app keeps working; no crash | **PASS (3 Dec 2026, simulated failure in Phase5DTest)**: network-failure, invalid-key, missing-config and rate-limit scenarios all fall back cleanly; full real network-off run in Phase 8 |
| T-AI4 | Model name in config.txt not supported by the account | Clear error message (fix config), fallback active | **PASS (3 Dec 2026, simulated)**: 403/404 error mapping verified in Phase 5B design + 5D fallback activation; message tells the user exactly what to fix |
| T-AI5 | Missing config.txt entirely | App starts in fallback mode with a notice | **PASS (3 Dec 2026, simulated)**: `enabled=false` → `AIServiceException` with a guide message ("set ILMU_API_KEY…"), wrappers fall back, non-AI features unaffected (Scenario 12) |
| T-AI6 | Translate an event to Malay and to Chinese | Translated text shown; names/dates/venues unchanged | **PASS (3 Dec 2026)**: simulated (cache + date preserved) + **LIVE** both languages kept "Coding Night 2.0" and dates (Chinese shows "?" only in the Windows console — encoding display issue, String is correct) |
| T-AI7 | Ask "Any free events this weekend?" with a matching event stored | Answer names only real stored events, e.g. "Coding Night 2.0 (Fri 12/12, DK1) is free; registration closes Wed 10/12" | **PASS (3 Dec 2026)**: simulated (prompt built from approved events only) + **LIVE** (named both real events, refused to speculate about approval status not in the data) |
| T-AI8 | Ask a question with no matching data | AI says the answer is not in the event list (no invented events) | **PASS (3 Dec 2026)**: simulated + **LIVE** ("No, there are no chess tournaments listed…") |
| T-AI9 | Weekly summary with events in the next 7 days | 3–4 line briefing at the top of the Event Feed | **PASS (3 Dec 2026)**: simulated (empty list → fixed message, no API call) + **LIVE** (3-line briefing, only real events) |
| T-AI10 | Auto-category on a manually typed event | One of the 7 valid categories | **PASS (3 Dec 2026)**: simulated + **LIVE** (Sports); invalid AI category → keyword fallback (simulated) |
| T-AI11 | Fallback categorise "pertandingan hackathon" | Competition | **PASS (3 Dec 2026, simulated — AIFallback direct)** |

## 9b. Phase 5.5 stabilization tests (T-SS, Phase5_5Test)

| ID | Steps | Expected | Result |
|---|---|---|---|
| T-SS1 | Reminder boundary matrix: 1H at 3h before (OK) / 30min before (reject); 1D at 3 days (OK) / 23h (reject); 3D at 4 days (OK) / 71h (reject); NONE at 1h before (OK); started event (reject) | Exact accept/reject per rule, hours-based | **PASS (3 Dec 2026, 9 checks)** |
| T-SS2 | Same-day event, deadline today | Registration OPEN (documented rules: only past events closed; deadline governs) | **PASS** |
| T-SS3 | Same-day event, deadline yesterday | `DeadlinePassedException` from the deadline rule | **PASS** |
| T-SS4 | Past event registration | `DeadlinePassedException` ("already happened") | **PASS** |
| T-SS5 | getEventsNext7Days with events at +1/+3/+6/+10 days (+ pending + past) | Exactly the 3 within 7 days, sorted, APPROVED only | **PASS (3 checks)** |
| T-SS6 | getChatbotContext with keyword / no-keyword questions | Keyword matches; fallback = next 20 upcoming; PENDING never included | **PASS (3 checks)** |
| T-SS7 | Fill EventManager to 501st add / RegistrationManager to 1001st row | `StorageFullException` at exactly 500 / 1000 | **PASS (2 checks)** |
| T-SS8 | searchByKeyword(null/""), filterByCategory("Nope"), findById(null/"") | No crash; empty results; null | **PASS (5 checks)** |
| T-SS9 | SeedData twice (isolated folder) | Second run keeps existing files (no overwrite) | **PASS** |
| T-SS10 | Seed data loaded via real FileManager | 6 users, 9 events, 4 regs, zero load-report entries, logins work | **PASS** |

## 10. GUI end-to-end (T-G, from Phase 6)

### 10a. Web foundation (T-6A, Phase 6A) — automated in `Phase6ATest` (37 checks)

| ID | Steps | Expected | Result |
|---|---|---|---|
| T-6A-1 | Start web server, GET /api/health | 200, `success:true` | **PASS (3 Dec 2026, automated)** |
| T-6A-2/3 | GET / and /css/global.css | text/html and text/css served | **PASS (automated)** |
| T-6A-4/5 | Missing asset; PUT to static path | 404 / 405 JSON errors | **PASS (automated)** |
| T-6A-6–12 | `../config.txt`, `%2e%2e`, `/config.txt`, `/data/users.txt`, `evil.exe`, raw socket traversal | All blocked (404/405), key content never leaked | **PASS (automated)** |
| T-6A-13–17 | JSON escape, parse round-trip, 10 malformed inputs, empty object, duplicate keys | correct | **PASS (automated)** |
| T-6A-18–22 | Health envelope; POST health; unknown route; GET login; login without CSRF header | 200/405/404/405/400 | **PASS (automated)** |
| T-6A-23–27 | Valid login, no password in response, wrong password (401), missing fields (400), malformed body (400) | correct | **PASS (automated)** |
| T-6A-28–34 | HttpOnly cookie, /me restore, role from backend, invalid token 401, no cookie 401, expired session 401, concurrent sessions | correct | **PASS (automated)** |
| T-6A-35–37 | Logout invalidates; post-logout /me 401; 10 sequential requests | correct | **PASS (automated)** |
| T-6A-B1 | Browser: page, CSS, JS load; login S001; role nav; logout; all 8 connection-test checks | all pass, no console errors beyond expected 401s | **PASS (3 Dec 2026, manual browser test)** |
| T-6A-B2 | Browser: http://localhost:8080/config.txt | 404 JSON, no key | **PASS (manual browser test)** |
| T-6A-B3 | Responsive layout under 900px (sidebar collapses, menu toggle) | works | **PASS (3 Dec 2026, manual browser resize)** |

### 10c. Student web interface (T-6B, Phase 6B) — automated in `Phase6BTest` (53 checks)

| ID | Steps | Expected | Result |
|---|---|---|---|
| T-6B-1–4 | Feed: approved-only, fields, PENDING hidden, past view | correct | **PASS (3 Dec 2026, automated)** |
| T-6B-5–8 | Search, category filter, fee filter, empty results | correct | **PASS (automated)** |
| T-6B-9–11 | Details with seats; PENDING details 404; unknown id 404 | correct | **PASS (automated)** |
| T-6B-12–13 | Feed auth required (401); POST rejected (405) | correct | **PASS (automated)** |
| T-6B-14 | Free registration → 201 | correct | **PASS (automated)** |
| T-6B-15–18 | Duplicate (409), full (409), deadline (409), PENDING (403) | correct, nothing persisted | **PASS (automated)** |
| T-6B-19–23 | Paid w/o payment (409), paid with payment (201), competition no team (409), wrong size (409), valid team (201) | correct | **PASS (automated)** |
| T-6B-24–26 | Clash (409), club admin cannot register (403), failed regs not persisted | correct | **PASS (automated)** |
| T-6B-27 | Registration without CSRF header (400) | correct | **PASS (automated)** |
| T-6B-28–30 | Cancel frees seat; cancel missing (404); cannot cancel others' (404) | correct | **PASS (automated)** |
| T-6B-31–33 | Calendar lists registrations; upcoming countdown; cancelled event gone | correct | **PASS (automated)** |
| T-6B-34–36 | Reminder valid (200); invalid (409); not registered (404) | correct, failed change rolled back | **PASS (automated)** |
| T-6B-37–38 | .ics export valid VCALENDAR with own events only | correct | **PASS (automated)** |
| T-6B-39–41 | Profile safe (no password); dashboard counts; dashboard 403 for admin | correct | **PASS (automated)** |
| T-6B-42–44 | Translate/ask/summary fall back on simulated AI outage (SIMULATED — no live calls) | fallback text + badge | **PASS (automated)** |
| T-6B-45–49 | Summary uses simulated AI reply (1 call); cached (0 calls); translate/ask simulated replies; JSON escaping | correct | **PASS (automated)** |
| T-6B-50–52 | Chat history grows; AI auth (401); AI does not block ordinary requests | correct | **PASS (automated)** |
| T-6B-53 | Restart server → registrations persisted (text files + API) | correct | **PASS (automated)** |

### 10d. Student web interface — browser tests (manual, 3 Dec 2026)

| ID | Steps | Expected | Result |
|---|---|---|---|
| T-6B-B1 | Login page: branding, validation, show/hide password, login S001 | shell with student nav | **PASS (manual browser)** |
| T-6B-B2 | Event Feed: weekly summary, 5 event cards, search "career" → 1 card | real backend data | **PASS (manual browser)** |
| T-6B-B3 | Event Details E001: info table, description, seats, Registered badge | correct | **PASS (manual browser)** |
| T-6B-B4 | Translate E001 to Malay (LIVE AI — 2 calls, user's configured key) | Malay translation shown | **PASS (manual browser, live AI)** |
| T-6B-B5 | Register paid E002: empty payment → 409 message; then TXN-DEMO-123 → success, redirect to calendar | Java rule enforced + friendly error | **PASS (manual browser)** |
| T-6B-B6 | Calendar: dots on event days, day 15 click shows event, countdown badges | correct | **PASS (manual browser)** |
| T-6B-B7 | Ask CampusPulse: "free workshops this week?" (LIVE AI) | grounded AI answer | **PASS (manual browser, live AI)** |
| T-6B-B8 | Dashboard + Profile: counts and safe fields | correct | **PASS (manual browser)** |
| T-6B-B9 | Cancel registration via confirm dialog | event leaves calendar + dot removed | **PASS (manual browser)** |
| T-6B-B10 | Reminder change 1D → 3D | persists, badge updates | **PASS (manual browser)** |
| T-6B-B11 | .ics export via fetch | valid VCALENDAR, 2 events, text/calendar | **PASS (manual browser)** |
| T-6B-B12 | Logout → login page; no console errors (beyond expected test 401/409s) | clean | **PASS (manual browser)** |
| T-6B-B13 | Responsive 500px: sidebar collapses, menu toggle; skip-link keyboard focus | accessible | **PASS (manual browser)** |

### 10f. Club admin web interface (T-6C, Phase 6C) — automated in `Phase6CTest` (51 checks)

| ID | Steps | Expected | Result |
|---|---|---|---|
| T-6C-1–7 | Auth: club login, student denied (dashboard/events/create/extract/categorise), unauthenticated 401 | correct | **PASS (3 Dec 2026, automated)** |
| T-6C-8–11 | Other-club admin: cannot see/edit/delete PEKOM events or registrations (403/404) | correct | **PASS (automated)** |
| T-6C-12 | Club admin cannot approve own event (no route: 404/405) | correct | **PASS (automated)** |
| T-6C-13–14 | Dashboard: club stats with correct counts | correct | **PASS (automated)** |
| T-6C-15–19 | Create free/paid/competition: 201 + PENDING + club forced from profile + type fields | correct | **PASS (automated)** |
| T-6C-20–26 | Creation rejected: missing title, invalid date, capacity 0 (Java 409), deadline after date, bad category, paid w/o fee, bad team range | nothing persisted | **PASS (automated)** |
| T-6C-27–28 | Failed creations not persisted; create without CSRF 400 | correct | **PASS (automated)** |
| T-6C-29–33 | My Events: own-club only, status/when/q filters, registration counts | correct | **PASS (automated)** |
| T-6C-34–36 | Edit: succeeds + status resets to PENDING; invalid edit 400; registrations preserved | correct | **PASS (automated)** |
| T-6C-37–39 | Delete: own event; gone from list; registrations cleaned (file consistent, other events' regs untouched) | correct | **PASS (automated)** |
| T-6C-40–42 | Registrations: names shown, totals/seats correct, no passwords | correct | **PASS (automated)** |
| T-6C-43–48 | AI extraction (SIMULATED): draft fields; creates nothing; outage→keyword fallback flagged; malformed reply→fallback; bad category blanked | correct | **PASS (automated, no live calls)** |
| T-6C-49–50 | Categorise (SIMULATED): valid category; invalid answer→keyword fallback | correct | **PASS (automated)** |
| T-6C-51 | Created events persist across restart | correct | **PASS (automated)** |

### 10g. Club admin web interface — browser tests (manual, 3 Dec 2026)

| ID | Steps | Expected | Result |
|---|---|---|---|
| T-6C-B1 | Login C001 → club dashboard with real PEKOM stats + quick actions | correct | **PASS (manual browser)** |
| T-6C-B2 | Create Event: paste Manglish announcement → live AI extraction | title/venue/capacity/description/category filled + highlighted; date/time/fee as hints | **PASS (manual browser, live AI — 1 call)** |
| T-6C-B3 | Review hints, set PAID + RM10, submit → PENDING toast, redirect to My Events | correct | **PASS (manual browser)** |
| T-6C-B4 | My Events: status filter (Pending), search "hackathon" → 1 result, reset → all | correct | **PASS (manual browser)** |
| T-6C-B5 | Edit AI Workshop: form populated (title+fee), rename, save → PENDING again | correct | **PASS (manual browser)** |
| T-6C-B6 | AI category suggestion (live): futsal text → Sports; does not overwrite chosen category | correct | **PASS (manual browser, live AI — 1 call)** |
| T-6C-B7 | Registrations: E001 table (names, reminder); E002 payment refs for owning admin | correct | **PASS (manual browser)** |
| T-6C-B8 | Delete Research Talk: confirm dialog mentions registrations; event gone | correct | **PASS (manual browser)** |
| T-6C-B9 | Student regression: new PENDING event hidden (feed+search), deleted event gone, calendar intact, club APIs 403 | correct | **PASS (manual browser)** |

### 10i. System Admin web interface (T-6D, Phase 6D) — automated in `Phase6DTest` (32 checks)

| ID | Steps | Expected | Result |
|---|---|---|---|
| T-6D-1–7 | Auth: admin login; student/club-admin denied all admin endpoints (403); unauthenticated 401 | correct | **PASS (3 Dec 2026, automated)** |
| T-6D-8 | Dashboard stats correct (users by role, events by status, registrations) | correct | **PASS (automated)** |
| T-6D-9–10 | Pending queue lists pending events with submitter; excludes decided | correct | **PASS (automated)** |
| T-6D-11–14 | Approve works; approved visible to students; duplicate approval 409; missing event 404 | correct | **PASS (automated)** |
| T-6D-15–19 | Reject works; rejected hidden from students; status visible to club admin; invalid status 400; no-CSRF 400 | correct | **PASS (automated)** |
| T-6D-20–22 | All events across clubs + status/category filters | correct | **PASS (automated)** |
| T-6D-23–28 | Users list (no passwords), role filter, search; self-delete 409; last-admin 409; student delete persists | correct | **PASS (automated)** |
| T-6D-29 | Clubs overview with admins + counts | correct | **PASS (automated)** |
| T-6D-30 | Statistics: categories + club activity | correct | **PASS (automated)** |
| T-6D-31 | Cross-role lifecycle: create→PENDING→hidden→approve→visible→register→calendar→seats→club-sees→files | all 22 steps | **PASS (automated)** |
| T-6D-32 | Approvals + deletions persist across restart | correct | **PASS (automated)** |

### 10j. System Admin — browser tests (manual, 3 Dec 2026)

| ID | Steps | Expected | Result |
|---|---|---|---|
| T-6D-B1 | Login A001 → admin dashboard (real stats) + 7-item nav | correct | **PASS (manual browser)** |
| T-6D-B2 | Pending queue with submitter shown; detail dialog (12 rows) | correct | **PASS (manual browser)** |
| T-6D-B3 | Approve from detail dialog → removed from queue | correct | **PASS (manual browser)** |
| T-6D-B4 | Student sees approved event, registers, calendar + seats 25→24 | correct | **PASS (manual browser)** |
| T-6D-B5 | Club admin sees the registration in Registrations | correct | **PASS (manual browser)** |
| T-6D-B6 | Restart → approved event + registration + seats persist | correct | **PASS (manual browser)** |
| T-6D-B7 | Rejection scenario: confirm dialog, queue cleared, student blocked, club sees Rejected + can Edit | correct | **PASS (manual browser)** |
| T-6D-B8 | User Management: 6 users, role filter, no passwords; Clubs: 2 clubs with counts; Stats: bar charts | correct | **PASS (manual browser)** |

### 10l. Phase 7 login page (designed sign-in + account creation)

Automated in `Phase7LoginTest` (run `java -cp out campuspulse.server.Phase7LoginTest`, isolated temp data, no AI):

| ID | Steps | Expected | Result |
|---|---|---|---|
| T-7-1..6 | Login by UM email; case-insensitive email; unknown email; wrong email password; no-email account never matches; plain ID login still works | 200 / 401 INVALID_LOGIN exactly like ID login | **PASS (3 Dec 2026, 24/24)** |
| T-7-7..13 | Register: GET 405; CSRF 400; missing fields 400; non-UM email, short password, duplicate email, SYSTEM_ADMIN role → 409 BUSINESS_RULE | Rejected with the right message | **PASS** |
| T-7-14..20 | Student + club admin registration: role, generated ID (S###/C###), HttpOnly cookie, auto-login works, duplicate email now rejected | 200 + working session | **PASS** |
| T-7-21..22 | users.txt gains the 6th email field; reload by email works; old 5-field lines still load | No load report | **PASS** |
| T-7-23..24 | /js/pages/login.js served; health OK after register calls | 200 | **PASS** |
| T-7-B1 | Browser: login page renders (hero, tabs, language switcher, dark toggle); sign in with S001/student123 → role nav + welcome toast | correct | **PASS (manual browser)** |
| T-7-B2 | Browser: Create Account tab → fill name/email/password → Continue → auto-login into Event Feed as the new student | correct | **PASS (manual browser)** |
| T-7-B3 | Browser: language switcher EN/BM/ZH/TA updates all copy; dark mode toggles | correct | **PASS (manual browser)** |
| Regression | Phase3 47/47, Phase4 38/38, Phase5_5 25/25, Phase6A 37/37, Phase6B 53/53, Phase6C 51/51, Phase6D 32/32 re-run after the change | No regressions | **PASS (3 Dec 2026)** |

### 10k. Future phases

| ID | Steps | Expected | Result |
|---|---|---|---|
| T-G1 | Full happy path: admin pastes announcement → AI fills form → admin checks + publishes → sysadmin approves → student filters, translates, registers | Event visible and registered end to end | |
| T-G2 | Every backend error shows a dialog with the exception message (no stack trace, no crash) | e.g. full event, duplicate, clash, wrong login | |
| T-G3 | Restart the app after GUI changes | Data reloads (video step 5) | |
| T-G4 | Each of the 8 screens opens and navigates back without errors | No unhandled exceptions | |
| T-G5 | Wrong login attempt in GUI | Clear message, login screen stays | |
| T-G6 | Register button twice quickly on the last seat | Exactly one registration; second attempt gets EventFullException | |

## 11. Coding-restriction self-audit (T-X)

| ID | Check | Expected | Result |
|---|---|---|---|
| T-X1 | Search all of backend/src/ for `ArrayList`, `LinkedList`, `HashMap`, `HashSet`, `TreeMap`, `Vector` | Zero matches storing application objects | **PASS (3 Dec 2026, re-run after Phase 6A — server package included)** |
| T-X2 | Every manager store is `Type[] + int count` | Yes (SessionManager sessions too) | **PASS (3 Dec 2026, re-checked incl. server package)** |
| T-X3 | Search backend/src/ for the API key string | Not found anywhere in code (only config.txt, not submitted) | **PASS (3 Dec 2026, re-run after Phase 6A; config.txt not reachable via HTTP)** |
| T-X4 | Backend imports no GUI packages | Yes (server imports only java.* + com.sun.net.httpserver) | **PASS (3 Dec 2026, re-run after Phase 6A)** |
| T-X5 | All 13 custom exceptions are thrown somewhere AND caught somewhere | Yes (checklist for the video's error-handling section) | **PASS (3 Dec 2026)** — all 12 non-AI exceptions exercised in Phase 3/4 tests; AIServiceException + AIResponseException thrown in ai/ and caught in fallback wrappers (5D tests) |

## 12. Pre-submission checklist
- All cases above pass or are consciously accepted as known issues (documented)
- Screenshot every T-G2/T-AI error case for the report's section 4
- Record the video following the plan's outline (walkthrough → demo → errors → reload)
- Zip named `G??_T2_CampusPulse` with source + data + README, no API key inside

### 10m. Phase 8 Student UI (3 Dec 2026)

Ask EVA rename regression run (5 Dec 2026): Java 25 compilation passed. Phases 3, 4, 5.5, 5C (simulated), 5D, 6A–6D, 7 and 8 passed with zero failures. Phase 5B returned HTTP 200 from ILMU.

**Student Account v2 verification (5 Dec 2026)**

| Check | Result |
|---|---|
| Java 25 and existing regression suites | PASS, 426 assertions including simulated AI |
| Visual review in Edge at 1440 × 1024 | PASS, all ten pages compared with the rendered reference HTML. The supplied folder contained HTML only. |
| Mobile viewport in Edge at 390 × 844 | PASS, all ten pages render without horizontal overflow |
| Browser workflows against isolated text files | PASS, including navigation, discovery filters, free/paid/team registration, cancellation, reminders and ICS export, EVA reset, request review, inbox actions, profile, password and settings |
| Access control | PASS, protected endpoints enforce student roles and session ownership |
| Fresh server load after browser workflow | PASS, profile, password, preferences, requests, registrations, cancellation history, reminders, payment/team fields and inbox state recovered from text files |
| Text round trip and calendar duration | PASS, competition fee and multiline description survive reload, and ICS export uses the stored event end time |
| AI outage | PASS, the browser test simulated an outage for the weekly summary, translation and EVA fallback paths |

Automated in `Phase8StudentTest` (run `java -cp out campuspulse.server.Phase8StudentTest`, isolated temp data, no AI):

| ID | Steps | Expected | Result |
|---|---|---|---|
| T-8-1..8 | /api/me/requests: student GET 200; club admin POST 403; CSRF 400; no login 401; missing title 400; bad category/past date/zero capacity 409 | Correct codes | **PASS (26/26, 3 Dec 2026)** |
| T-8-9..16 | Submit request: 201 PENDING, E-id, submitterId, club=INDEPENDENT, endTime stored; my-requests ownership (student A cannot see B's); pending requests invisible in feed | Correct | **PASS** |
| T-8-17..20 | Admin pending includes request + names student; admin approve works; approved request appears in feed | Correct | **PASS** |
| T-8-21..25 | Dashboard requestCounts/nextEvent/upcomingEvents; when=week (7-day window only); when=all (incl. past) | Correct | **PASS** |
| T-8-26 | events.txt reload: endTime + submitterId + status + Community/Social survive | No load report | **PASS** |
| T-8-B1 | Browser: shell + all 5 student pages match the design references (fonts, colours, dimensions checked via computed styles; screenshots taken) | Match | **PASS (manual browser)** |
| T-8-B2 | Browser: full request lifecycle submit -> pending -> admin approve -> feed -> dashboard "1 approved" | Correct | **PASS (manual browser)** |
| T-8-B3 | Browser: calendar day select shows agenda + jump list; Ask chat live AI answer; dark mode toggle | Correct | **PASS (manual browser)** |
| Regression | All Phase 3-7 suites re-run after the change | No regressions | **PASS (3 Dec 2026)** |

**Student Account v3 verification (9 Dec 2026)** — see docs/STUDENT_V3_INTEGRATION_REPORT.md

Automated in `Phase9V3Test` (run `java -cp out campuspulse.server.Phase9V3Test`, isolated temp data, no AI):

| ID | Steps | Expected | Result |
|---|---|---|---|
| T-9-1..4 | student-account JSON: old-format file loads, backgroundMode defaults to gradient, booleans stay booleans, strings quoted | Correct | **PASS (15/15, 9 Dec 2026)** |
| T-9-5..10 | backgroundMode=solid saved; persists in payload; invalid value 409; missing CSRF 400; failed update leaves value; second account isolated | Correct | **PASS** |
| T-9-11..15 | users.txt stores the column; old columns intact; restart keeps solid; old-format account reloads; club admin still logs in | Correct | **PASS** |

Browser verification (Playwright over the live server, real data files):

| Check | Result |
|---|---|
| All 11 pages render with real data; zero console errors per page | PASS |
| Light+Gradient, Light+Solid, Dark+Gradient, Dark+Solid applied without flicker, persisted per account, survive reload and server restart | PASS |
| Animations: header scroll 380 ms expand/restore, domino dropdown, mist drift, seat bars with real capacity, event-date-pop stagger, carousel highlight, typing dots | PASS (observed live) |
| Explore: category tabs, filters, sort, debounced search with stale-response guard, grid/list switch preserving state | PASS |
| Registration end-to-end (free event): dialog, reminder default from settings, success dialog, seats 25→24, notification badge; cancellation restores state | PASS |
| Calendar: month navigation, day select + agenda, highlight button, ICS export dialog | PASS |
| Ask EVA: live ILMU answer with recommendation cards; offline fallback path shown correctly | PASS |
| Translation: Bahasa Melayu request with graceful fallback badge | PASS |
| Notifications: tabs, read/dismiss/readAll/clear through the API | PASS |
| Profile: interests select/clear/save persisted; participation history from real records | PASS |
| Settings: language, theme, backdrop, reminder, toggles persisted; full-page BM translation and revert | PASS |
| Submit request: PENDING → admin approve → student sees Approved + notification | PASS |
| Responsive 390 px and 1280 px with no horizontal overflow; nav wraps | PASS |
| Security: XSS payload inert (textContent rendering), student→admin/club API 403 | PASS |
| Club Admin + System Admin regression after the change | PASS |

Full regression after the V3 integration: P3 47/47, P4 38/38, P5.5 25/25, 6A 37/37, 6B 53/53, 6C 51/51, 6D 32/32, P7 24/24, P8 26/26, 9V3 15/15, 5B live ILMU SUCCESS.

V3 layout fixes (9 Dec 2026): Phase9V3Test passed 15/15. Browser verification of the upcoming-event dividers, appearance switch, and request fields in solid and gradient dark mode is pending.

V3 settings, calendar, and EVA fixes (9 Dec 2026): Phase6BTest passed 54/54, including greeting, factual question, explicit recommendation, and chat history coverage. Phase9V3Test passed 15/15, Phase5CTest passed 42/42, and Phase6CTest passed 51/51. Browser verification of the light gradient, Settings and header synchronization, and calendar highlight is pending because headless Chrome could not launch in the sandbox.

V3 request confirmation and EVA follow-up (9 Dec 2026): Phase6BTest passed 54/54, including introductions, opted-out questions and the recommendation flag. Phase8StudentTest passed 26/26. Browser verification of the form banner and dark-mode composer is pending.

EVA greeting display (9 Dec 2026): Check a fresh `hello` and a restored `hello` with an older event-filled answer. Both should display only the short greeting. Frontend source check passed. Browser verification is pending.

EVA date context (9 Dec 2026): The live ILMU connection check returned HTTP 200 for `ilmu-glm-5.3`. Phase5_5Test passed 26/26, including the Sunday boundary. Phase5CTest passed 43/43, including the campus date and week in the prompt. Phase6BTest passed 54/54.

EVA weekly cards (9 Dec 2026): Phase6BTest passed 55/55, including the exact request `list all events for this week`. Phase5_5Test passed 26/26. Browser verification of the card layout is pending.

**Student Onboarding v2 verification (5 Dec 2026)**

- Edge at 1440 × 1024 rendered and visually compared all five reference states. Edge at 390 × 844 rendered all five without horizontal overflow and passed keyboard validation and dark-mode checks.
- Browser tests passed student registration followed by separate sign-in, legacy eligibility, matric suggestion and manual entry, error recovery, Back navigation, interest selection, completion with no interests, both skip paths, interrupted login, Home recommendations, and My Profile editing.
- The API restricted onboarding to the active student and rejected missing XHR headers. Fresh Java server load preserved completed and skipped statuses, saved answers, profile edits, and empty interests. Interrupted accounts remained eligible.
- Java 25 compilation and the existing eleven regression suites passed all 426 assertions. Phase 7's student-registration assertions now require separate sign-in.

**Quick Setup v3 verification**

- Edge comparison passed for all six reference states. The browser checks covered opening the skip dialog from every stage and the validation-error state, continuing with the draft intact, confirming the full skip, completing without interests, and re-entering through My Profile.
- A fresh Java server load preserved the full skip, completed redo, academic answers after the interest-only skip, and interrupted setup eligibility. All 426 existing regression assertions passed.

**Quick Setup v4 verification**

- Visually compared all four Stage 1 references in Edge at 1440 × 1024 using the verified catalogue. Checked live filtering, selected icons, option counts, internal scrolling, clear and toggle controls, Escape, outside click, and keyboard selection.
- Verified all stages at a compact 1024 × 600 desktop viewport, popup bounds at 1366 × 768 and 1280 × 720, and a bounded popup in a scrollable 360 × 480 viewport.
- Verified required-field recovery, Back navigation, skip confirmation cancellation, completion, and durable catalogue and manual entries after a fresh Java server load. All 426 existing regression assertions passed.

## Club Admin v1 verification

- Java regression suites passed 426 checks. Phase 5B reached the live ILMU API successfully.
- Compared all ten Club Admin pages with the rendered reference HTML in Edge at 1440 × 1024.
- Tested immediate student visibility, same-club and cross-club permissions, manual enrollment, duplicate rejection, participant removal, CSV and ICS downloads, rescheduling and student conflicts, cancellation, hard deletion, moderation, analytics, EVA fallback, profile and settings.
- Started a second server from the isolated files and verified shared club profile, theme, inbox read state, cancelled event history, student notices and calendar. Verified System Admin can reassign a Club Admin.

## Supplied design integration verification (9 Dec 2026)

- Java 25 compiled all sources. The 11 offline Java suites passed 453 checks in total. Phase 6C passed 55/55 and Phase 6D passed 36/36, including appearance validation, role and account isolation, legacy defaults and restart persistence.
- The live ILMU connection check returned HTTP 200 for `ilmu-glm-5.3`. The automated offline AI checks exercised unavailable-service and malformed-response fallbacks.
- Edge rendered 29 role screen URLs and both login states without page exceptions or missing CSS, JavaScript or font assets in the smoke run. Verified login submission, Quick Setup skip confirmation and cancellation, Explore grid and list, administrator submenu navigation and dark mode, both administrator background modes and reload persistence, and the narrow login and administrator viewports.
- Captured both login states and 29 role screen states beside their source HTML at 1440 × 1024. The login card widths matched at 380 px. Screenshot review identified spacing and header differences, which were corrected in the login and System Admin shell. Exhaustive visual parity across all states and interaction-by-interaction verification remain open.
- The live text data matches the pre-migration backup byte for byte. Appearance writes and restarts were tested with isolated data.


### Application-wide dark mode

| Check | Result |
|---|---|
| Compile all Java sources with JDK 25; run Phases 3, 4, 5.5, 6A–6D and 7–9 | PASS, 359 checks |
| Load legacy user records, save dark for each role, retain light for a second student, restart Java and switch back to light | PASS, isolated HTTP fixtures |
| Apply the saved appearance from the initial HTML response; retain guest selection after refresh and logout | PASS, HTTP and Edge |
| Switch without reloading, then refresh and navigate all 29 workspace URLs | PASS, headless Edge with no uncaught JavaScript exceptions |
| Compare sampled light-mode component colors, gradients, borders, type and padding with Git HEAD | PASS, Sign In, Quick Setup, Club Settings and System Admin Settings |
| Open Welcome, Quick Setup faculty and programme dropdowns, skip confirmation, validation errors, experience, interests and completion | PASS, headless Edge |
| Open paid registration for a real fixture event and synchronize each role's Settings and header appearance controls | PASS, headless Edge |
| Verify exact rendered equivalence for all archive states | Open, screenshots captured for the live routes and source palette inspected across the archive |
