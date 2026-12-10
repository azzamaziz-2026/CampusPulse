# API_CONTRACT.md — CampusPulse Web API

Phase 6A. The single contract between the HTML/CSS/JavaScript frontend
and the Java backend. Every endpoint below runs on the Java
`com.sun.net.httpserver` server (same origin as the frontend, default
`http://localhost:8080`).

Phase 7 additions (3 Dec 2026): email login and self-service account
registration for the designed login page.

## Response envelope (all endpoints)

Success (HTTP 2xx):

```json
{ "success": true, "message": "Request completed successfully", "data": null }
```

Error (4xx/5xx):

```json
{ "success": false, "errorCode": "INVALID_INPUT", "message": "A required field is missing" }
```

## HTTP status codes used

| Code | Meaning | Trigger |
|---|---|---|
| 200 | Success | successful GET/POST (login, logout, me, health) |
| 400 | Invalid input | malformed JSON, missing fields, missing CSRF header |
| 401 | Not authenticated | bad credentials, missing/expired/logged-out session |
| 403 | Forbidden | valid session but the role may not do this |
| 404 | Not found | unknown API route or unknown static file |
| 405 | Method not allowed | e.g. GET /api/auth/login |
| 409 | Business-rule conflict | custom business exceptions (full, deadline, clash...) |
| 500 | Unexpected server error | internal error (no details leaked) |
| 503 | Service unavailable | session store full |

## Authentication

- `POST /api/auth/login` sets an **HttpOnly, SameSite=Strict** cookie
  `CPSESSION` (128-bit SecureRandom token, 60-minute lifetime, server-side
  storage in a plain array + counter).
- The cookie is sent automatically by the browser; JavaScript never reads
  it, and the password is never stored or returned by the API.
- All **state-changing** endpoints require the `X-Requested-With:
  XMLHttpRequest` header (sent by our API client; cross-site forms cannot
  send it) — the CSRF defence. Endpoints without it are rejected with 400.
- Sessions are invalidated by `POST /api/auth/logout` and expire when the
  server restarts (accepted Phase 6A limitation).

---

## Implemented endpoints (Phase 6A)

### GET /api/health

| | |
|---|---|
| Purpose | Safe "is the server alive" check |
| Role required | none (public) |
| Request | no body |
| Response data | `{"userCount":6,"eventCount":9,"registrationCount":4,"activeSessions":0}` |
| Backend methods | `UserManager.getUserCount()`, `EventManager.getEventCount()`, `RegistrationManager.getRegistrationCount()`, `SessionManager.getSessionCount()` |
| Errors | 405 if method ≠ GET |

### POST /api/auth/login

| | |
|---|---|
| Purpose | Log a user in, create a session |
| Role required | none (public) |
| Request | `{"id":"S001","password":"student123"}` — the `id` may be a user ID **or** a UM email (`aiman@siswa.um.edu.my`); emails match case-insensitively; accounts without an email never match an email login |
| Response data | safe profile (see below) |
| Backend methods | `UserManager.login(idOrEmail, password)` (the ONLY authentication logic — nothing is duplicated; `findByIdOrEmail` resolves the text), `SessionManager.createSession(user)` |
| Errors | 400 `INVALID_INPUT` (missing fields / malformed JSON / missing CSRF header), 401 `INVALID_LOGIN`, 503 `SERVICE_UNAVAILABLE` |

Response data (safe profile — password NEVER included; `email` is `""` for accounts without one):

```json
{ "id": "S001", "name": "Aiman Hakim", "role": "STUDENT",
  "roleDescription": "Student - browse, search, register and ask CampusPulse",
  "menuItems": ["Event Feed", "My Calendar", "Ask EVA"],
  "email": "" }
```

### POST /api/auth/register (Phase 7)

| | |
|---|---|
| Purpose | Create an account. Students return to Sign In. Club Admin registration opens a session. |
| Role required | none (public, self-service) |
| Request | `{"name":"Aiman Hakim","email":"aiman@siswa.um.edu.my","password":"secret123","role":"STUDENT"}` — `role` is `STUDENT` or `CLUB_ADMIN` (never `SYSTEM_ADMIN`; a club admin's club name is derived from the email's local part, e.g. `pekom@um.edu.my` → `PEKOM`) |
| Response data | Safe profile with the generated account ID, role, and email |
| Backend methods | `UserManager.register(name, email, password, role)` validates fields and generates the ID, then `FileManager.saveAll` persists it. Club Admin registration calls `SessionManager.createSession` after saving. |
| Errors | 400 `INVALID_INPUT` (missing fields / malformed JSON / missing CSRF header), 405 wrong method, 409 `BUSINESS_RULE` (invalid/duplicate email, short password, bad role), 503 `SERVICE_UNAVAILABLE` |

### POST /api/auth/logout

| | |
|---|---|
| Purpose | Invalidate the current session |
| Role required | any logged-in user (also succeeds when not logged in) |
| Request | `{}` |
| Response data | `null` |
| Backend methods | `SessionManager.removeSession(token)` |
| Errors | 405 if method ≠ POST; 400 without the CSRF header |

### GET /api/auth/me

| | |
|---|---|
| Purpose | Restore/verify the session and fetch the safe profile |
| Role required | any logged-in user |
| Request | no body (session cookie required) |
| Response data | safe profile (same shape as login) |
| Backend methods | `SessionManager.getUser(token)` |
| Errors | 401 `AUTH_REQUIRED` (no cookie / unknown token / expired / logged out), 405 if method ≠ GET |

---

## Implemented endpoints (Phase 6B, 3 Dec 2026)

All student-facing endpoints below are implemented, tested (Phase6BTest,
53 checks) and documented with their real request/response shapes.

### GET /api/events

| | |
|---|---|
| Purpose | Event feed: search + filters (APPROVED only) |
| Role required | any logged-in user |
| Query params | `q` (keyword), `category`, `when=upcoming/past` (default upcoming), `fee=free/paid` |
| Response data | JSON array of event objects: id, title, club, category, date, time, venue, feeDisplay, deadline, capacity, status, highlight, type, (description omitted; teamMin/teamMax/prize for competitions, fee for paid) |
| Backend methods | `EventManager.getUpcomingEvents/getPastEvents/searchByKeyword`, `filterByCategory` (feed re-filters the status/date-filtered set), `Student.highlightEvent` |
| Errors | 401 AUTH_REQUIRED, 405 |

### GET /api/events/{id}

| | |
|---|---|
| Purpose | One approved event's details |
| Role required | any logged-in user |
| Response data | event fields + description + `seatsLeft` + `myRegistration` (the student's own registration or null; payment/team fields are NEVER included) |
| Backend methods | `EventManager.findById`, `RegistrationManager.seatsLeft`, `getByStudent` |
| Errors | 401, 404 NOT_FOUND (unknown id OR not approved - students cannot learn pending events exist), 405 |

### POST /api/registrations

| | |
|---|---|
| Purpose | Register for an event (the full Java rule chain) |
| Role required | STUDENT (403 otherwise) |
| Request | `{"eventId","reminder","paymentRef","teamName","teamSize"}` (type-specific fields optional for other types) |
| Response data | the new registration (safe fields), HTTP 201 |
| Backend methods | `RegistrationManager.register(...)` - ALL rules run in Java: approval, past, capacity, deadline, duplicate, clash, reminder, payment/team (polymorphism). Then `FileManager.saveAll` |
| Errors | 400 INVALID_INPUT (missing eventId / malformed / CSRF), 401, 403 (non-student / not approved), 409 BUSINESS_RULE (full/deadline/duplicate/clash/payment/team/reminder), 503 |

### DELETE /api/registrations/{eventId}

| | |
|---|---|
| Purpose | Cancel the logged-in student's own registration |
| Role required | STUDENT |
| Response data | null |
| Backend methods | `RegistrationManager.cancel(user, eventId)` (ownership enforced in Java), then `FileManager.saveAll` |
| Errors | 400, 401, 403, 404 (no such own registration), 405 |

### GET /api/calendar

| | |
|---|---|
| Purpose | The student's calendar + upcoming list |
| Role required | STUDENT |
| Response data | `{registrations:[...joined with event fields], upcoming:[...+countdownDays], remindersDue}` |
| Backend methods | `RegistrationManager.getByStudent`, `getUpcomingReminders` |
| Errors | 401, 403, 405 |

### PUT /api/calendar/reminder

| | |
|---|---|
| Purpose | Change a reminder on the student's own registration |
| Role required | STUDENT |
| Request | `{"eventId","reminder":"NONE/1H/1D/3D"}` |
| Backend methods | `Registration.validateReminder(event)` (Java validates; a failed change is rolled back), `FileManager.saveAll` |
| Errors | 400, 401, 403, 404 (not registered), 409 (invalid reminder) |

### GET /api/calendar/export.ics

| | |
|---|---|
| Purpose | Download the student's calendar as iCalendar |
| Role required | STUDENT |
| Response | `text/calendar` file download (NOT JSON) |
| Backend methods | `FileManager.exportICS(studentId, tempFile, em, rm)` (the existing tested implementation) |
| Errors | 401, 403, 405 |

### GET /api/me/profile

| | |
|---|---|
| Purpose | Safe profile (id, name, role, roleDescription, interests for students) |
| Role required | any logged-in user (password NEVER included) |
| Errors | 401, 405 |

### GET /api/me/dashboard

| | |
|---|---|
| Purpose | Student statistics |
| Role required | STUDENT |
| Response data | `{registeredCount, upcomingCount, myCategories{}, campusCategories{}}` |
| Backend methods | computed in Java over the arrays; `EventManager.countByCategory` |
| Errors | 401, 403, 405 |

### POST /api/ai/translate

| | |
|---|---|
| Purpose | Translate an approved event's text (English/Malay/Chinese) |
| Role required | any logged-in user |
| Request | `{"eventId","language"}` |
| Response data | `{eventId, language, text, fromFallback}` |
| Backend methods | `AIAssistant.translateWithFallback` (never throws; caches per event+language server-side) |
| Notes | runs on the dedicated AI thread; the language list comes from `AIAssistant.LANGUAGES` |
| Errors | 400, 401, 404 (unknown/unapproved event), 405 |

### GET /api/ai/ask

Student and Club Admin sessions receive `{connected}` from a real completion probe of the configured provider. The shared server result is reused for up to 30 seconds. An actual Ask EVA request updates it immediately. The probe contains no event or account data.

### POST /api/ai/ask

| | |
|---|---|
| Role required | Student or Club Admin |
| Request | `{"question":"..."}`, 1 to 500 characters |
| Response data | `{question, answer, connected, fromFallback, rejected, recommendationsRequested, events}` |
| Connected | The configured model receives scoped event data and up to 10 prior accepted turns. Students receive approved event data and Club Admins receive their own events. |
| Disconnected | Java answers the 26 preset questions from stored event and registration data. Other questions return `rejected: true` with an empty answer and card list. |
| History | GET and DELETE on `/api/me/eva-chat` (Student) or `/api/club/eva` (Club Admin). The existing Club POST uses the same handler. Rejected messages are visible in the session transcript and excluded from model history. |
| Errors | 400, 401, 403, 405 |

### GET /api/ai/weekly-summary

| | |
|---|---|
| Purpose | Weekly briefing for the Event Feed |
| Role required | any logged-in user |
| Response data | `{text, fromFallback, cached}` |
| Backend methods | `EventManager.getEventsNext7Days(today)`, `AIAssistant.weeklySummaryWithFallback`; result cached 10 minutes server-side so page re-renders do not spend API credits |
| Errors | 401, 405 |

---

---

## Implemented endpoints (Phase 6C, 3 Dec 2026) — Club Admin

All club-admin endpoints enforce: session authentication, the
CLUB_ADMIN role, and club ownership (derived from the session's user
profile — a club is never accepted from the browser).

### GET /api/club/dashboard

| | |
|---|---|
| Purpose | Club statistics |
| Role | CLUB_ADMIN (403 otherwise) |
| Response data | `{club,total,approved,pending,rejected,upcoming,past,registrations,deadlineSoon}` |
| Backend | computed in Java over `EventManager.getEvents` filtered by the admin's club + `RegistrationManager.getByEvent` |
| Errors | 401, 403, 405 |

### GET /api/club/events

| | |
|---|---|
| Purpose | The club's own events with registration counts |
| Role | CLUB_ADMIN |
| Query | `status` (PENDING/APPROVED/REJECTED), `when` (upcoming/past), `q` (title/venue) |
| Response data | array of event objects + `registrations` and `seatsLeft` |
| Backend | Java-side club filter + filters; `RegistrationManager.getByEvent` |
| Errors | 401, 403, 405 |

### POST /api/club/create-event

| | |
|---|---|
| Purpose | Publish an event immediately; the club comes from the administrator account |
| Role | CLUB_ADMIN |
| Request | `{type,title,category,date,time,venue,capacity,deadline,description}` + `fee` (PAID) or `teamMin,teamMax,prize` (COMPETITION) |
| Response data | the created event, HTTP 201 |
| Backend | `EventManager.createEvent(user, event)` (validates, sets APPROVED, forces own club), `FileManager.saveAll` |
| Errors | 400 INVALID_INPUT (missing/malformed fields, no CSRF), 401, 403, 409 BUSINESS_RULE (Java validation: capacity, deadline, category) |

### GET/PUT/DELETE /api/club/events/{id}

| | |
|---|---|
| Purpose | View / edit / delete one own-club event |
| Role | CLUB_ADMIN; ownership checked in Java (`updateEvent`/`deleteEvent` throw UnauthorizedActionException for other clubs; GET returns 404 for other clubs' events) |
| PUT request | same shape as create; the event ID is preserved |
| PUT effect | Published edits take effect immediately and preserve registrations |
| DELETE effect | event removed + its registrations removed (`RegistrationManager.removeByEvent`) so registrations.txt stays consistent |
| Errors | 401, 403, 404 (unknown/other-club), 405, 409 (invalid edit data) |

### GET /api/club/events/registrations?eventId={id}

| | |
|---|---|
| Purpose | Registration list for one of the club's own events |
| Role | CLUB_ADMIN (ownership enforced; 404 for other clubs' events) |
| Response data | `{event, registrations:[{regId,studentId,studentName,registeredOn,reminder(,teamName,teamSize | paymentRef)}], total, capacity, seatsLeft}` |
| Notes | team/payment details are shown to the OWNING admin only; passwords never included |
| Errors | 401, 403, 404, 405 |

### POST /api/ai/extract

| | |
|---|---|
| Purpose | AI announcement extraction → draft for the Create Event form (nothing is created) |
| Role | CLUB_ADMIN |
| Request | `{"announcement":"messy text"}` |
| Response data | `{title,date,time,venue,category,fee,capacity,deadline,notes,fromFallback,fallbackNote}` — unknown fields empty, never invented |
| Backend | `AIAssistant.extractAnnouncementWithFallback` (runs on the AI thread) |
| Errors | 400, 401, 403, 405 |

### POST /api/ai/categorise

| | |
|---|---|
| Purpose | AI category suggestion (always one of the 7 valid categories) |
| Role | CLUB_ADMIN |
| Request | `{"text":"title + description"}` |
| Backend | `AIAssistant.categorise` (Java-validated; keyword fallback) |
| Errors | 400, 401, 403, 405 |

---

## Implemented endpoints (Phase 6D, 3 Dec 2026) — System Admin

All admin endpoints enforce session authentication and the SYSTEM_ADMIN
role (403 otherwise). Statistics are computed in Java over the real arrays.

### GET /api/admin/dashboard

| | |
|---|---|
| Purpose | Platform-wide statistics |
| Role | SYSTEM_ADMIN |
| Response data | `{students,clubAdmins,systemAdmins,clubs,totalEvents,pendingEvents,approvedEvents,rejectedEvents,upcomingEvents,pastEvents,registrations,recentPending}` |
| Backend | counting loops over the manager arrays; `EventManager.getActiveClubs` |
| Errors | 401, 403, 405 |

### GET /api/admin/pending

| | |
|---|---|
| Purpose | The approval queue |
| Role | SYSTEM_ADMIN |
| Response data | array of PENDING events + `submittedBy` (the club''s admin, derived in Java) |
| Backend | `EventManager.getPendingEvents` |
| Errors | 401, 403, 405 |

### GET /api/admin/events

| | |
|---|---|
| Purpose | All events across all clubs with registration counts |
| Role | SYSTEM_ADMIN |
| Query | `status`, `when` (upcoming/past), `category`, `club`, `q` |
| Backend | filters in Java over `EventManager.getEvents` + `getByEvent` |
| Errors | 401, 403, 405 |

### GET/PUT /api/admin/events/{id}

| | |
|---|---|
| Purpose | GET: full event details for review. PUT: approve or reject |
| Role | SYSTEM_ADMIN |
| PUT request | `{"status":"APPROVED"}` or `{"status":"REJECTED"}` |
| Rules | Pending events can be approved or rejected. Published club events can be rejected. Permission via `EventManager.setStatus` (System Admin only); rejected events stay hidden from students; the owning club admin sees the moderation status |
| Errors | 400 INVALID_INPUT (bad status / missing CSRF), 401, 403, 404, 409 |

### GET /api/admin/users, DELETE /api/admin/users/{id}

Student entries include the stored `faculty` for the User Management and Event Approvals filters. This field uses the existing System Admin access check.

| | |
|---|---|
| Purpose | GET: user list (role filter + name search). DELETE: remove a user |
| Role | SYSTEM_ADMIN |
| Response data | `{id,name,role,roleDescription,club?|interests?}` — NEVER passwords |
| DELETE guards | cannot delete your own account (409); cannot delete the last System Admin (409); deletion via `UserManager.deleteUser` (permission inside). The user''s registrations remain in registrations.txt and are skipped with a warning on the next load (existing documented behaviour; the dialog explains this) |
| Errors | 401, 403, 404, 405, 409 |

### GET /api/admin/clubs

| | |
|---|---|
| Purpose | Club overview |
| Role | SYSTEM_ADMIN |
| Response data | array of `{club,admins,events,registrations}` |
| Design note | clubs are represented by the club field on ClubAdmin/Event — there is NO separate Club class (existing architecture kept; creating clubs / reassigning admins is not supported by the requirements) |
| Errors | 401, 403, 405 |

### GET /api/admin/stats

| | |
|---|---|
| Purpose | Platform statistics |
| Role | SYSTEM_ADMIN |
| Response data | `{eventsByCategoryApproved{},eventsByCategoryAll{},registrationsByClub:[{club,registrations}]}` (clubs sorted by activity, plain bubble sort) |
| Backend | `EventManager.countByCategory` + counting loops |
| Errors | 401, 403, 405 |

---

All required role screens (Student, Club Admin, System Admin) are now
implemented. Phase 7 covers polish, the video and the submission package.
Notes for implementation (Phase 6B+):

- AI endpoints are slow (up to ~100 s). The server must not block its
  single request thread for ordinary traffic while an AI call runs;
  Phase 6B should either run AI calls on a second dedicated executor
  thread (state is read-only during AI calls) or document queuing.
- `registration`/`event` mutations must call `FileManager.saveAll(...)`
  after success, as the console app does today.
- The ics export writes a file; the endpoint should stream it as a
  download with `Content-Type: text/calendar`.

## Error codes

`INVALID_INPUT`, `INVALID_LOGIN`, `AUTH_REQUIRED`, `FORBIDDEN`,
`NOT_FOUND`, `METHOD_NOT_ALLOWED`, `BUSINESS_RULE`, `SERVER_ERROR`,
`SERVICE_UNAVAILABLE`, plus future feature-specific codes (documented
when added).

---

## Implemented endpoints (Phase 8, 3 Dec 2026 — Student UI)

### POST /api/me/requests

| | |
|---|---|
| Purpose | Submit an independent student event request for System Admin review |
| Role required | STUDENT |
| Request | `{"title":"...","category":"Community / Social","capacity":40,"date":"2026-12-22","time":"19:30","endTime":"21:30"(optional),"venue":"...","description":"...","deadline"(optional, defaults to date)}` |
| Response data | the created event JSON (PENDING, `club=INDEPENDENT`, `submitterId=<student id>`, generated `E###`) |
| Backend methods | `EventManager.submitEventRequest` (ALL rules in Java: future date, capacity, valid category incl. the new **Community / Social**; club forced to `INDEPENDENT`; submitter recorded), then `FileManager.saveAll` |
| Errors | 400 `INVALID_INPUT`, 401, 403 (non-students), 405, 409 `BUSINESS_RULE` (validation), 503 |

### GET /api/me/requests

| | |
|---|---|
| Purpose | List the student's own independent requests (any status) |
| Role required | STUDENT |
| Response data | array of event JSONs, each with `submitterId` |
| Backend methods | `EventManager.getRequestsByStudent` |
| Errors | 401, 403, 405 |

### Phase 8 changes to existing endpoints

| Endpoint | Change |
|---|---|
| `GET /api/events` | `when` filter now accepts `week` (next 7 days) and `all` in addition to `upcoming`/`past` |
| `GET /api/me/dashboard` | response adds `nextEvent` `{id,title,date,time}|null`, `requestCounts` `{total,pending,approved,rejected}`, `upcomingEvents` (array of event JSONs) |
| `GET /api/admin/pending` | independent requests appear with `submittedBy` = student name + "(S###) - independent request" |
| all event JSONs | add `endTime` (null or "HH:mm") and `submitterId` ("" for club events) |

### events.txt format change (back-compatible)

`TYPE|ID|Title|Club|Date|Time|Venue|Category|Capacity|Deadline|Status|Extra|Description|EndTime|SubmitterId` — the last two fields are optional when loading (`-` or missing = unset); old 13-field lines still load. Valid categories now include **Community / Social**.

## Student Account v2

Student self-registration creates the account and directs the browser to Sign In.
The login and session profile include `onboardingStatus` for students. Club Admin
registration continues to create a session.

`GET /api/me/onboarding` returns the student's academic fields, interests,
onboarding status, app experience, supported event categories, and a conservative
matric suggestion. `POST /api/me/onboarding` requires the student session and the
existing XHR guard. Actions are `validate` (return field errors for `faculty`,
`major`, `matric`), `complete` (validate and save the fields, `appExperience`
of `NEW` or `RETURNING`, and a comma-separated `interests` string), or `skip`
(dismiss the entire setup). Only `NOT_STARTED` records can be changed through
that endpoint in the initial flow. The **Redo Quick Setup** action in My Profile
sends `mode: "redo"` to the same endpoint so students can revisit their own
setup. Opening the redo flow leaves the saved status and preferences intact.
Confirming a full skip saves `SKIPPED` and retains any previously saved
preferences. Later profile and interest editing also uses `/api/me/student-account`.

All `/api/me/` operations below require a student session. Mutations also use
the existing `X-Requested-With: XMLHttpRequest` guard.

| Method and path | Data |
|---|---|
| `GET /api/me/student-account` | Profile fields, interests, interface language, theme, background mode, default reminder, notification preferences and unread count |
| `PUT /api/me/student-account` | Partial update of profile and preference fields (including `backgroundMode`: `solid` or `gradient`), or password change with `currentPassword` and `newPassword` |
| `GET /api/me/student-registrations` | The student's active and cancelled records, including their own team and payment-reference fields |
| `GET /api/me/notifications` | The student's inbox with type, date, related event and read state |
| `PUT /api/me/notifications` | `action` of `read`, `dismiss`, `readAll` or `clear`. Individual actions require `id`. |
| `GET /api/me/eva-chat` | Current session conversation. Each turn includes `question`, `answer`, `recommendationsRequested` and `events`. |
| `DELETE /api/me/eva-chat` | Clears the current session conversation |

The student feed accepts optional `type`, `club`, `availability`, `sort`,
`from` and `through` filters. `when` also supports `today`, `tomorrow`, `month`
and `custom`. Event responses include `remainingSeats` and numeric
`registrationPrice`. The competition create/edit API accepts optional
`teamFee`. `POST /api/me/requests` accepts `organizer` and `contactEmail`;
those contact fields are available to System Admin reviewers only.
`GET /api/ai/weekly-summary?refresh=true` refreshes the cached summary.

## Student Account v3 (9 Dec 2026)

No new routes; one new field. `backgroundMode` (`"solid"` | `"gradient"`,
default `"gradient"` when absent) rides on `GET/PUT /api/me/student-account`
as a plain string and is stored per student in an optional trailing users.txt
column (old lines keep their positions; verified by `Phase9V3Test`). The
student pages under `/student/*.html` now render the V3 design (see
docs/STUDENT_V3_INTEGRATION_REPORT.md).

## Club Admin v1 endpoints

- GET /api/club/workspace returns the assigned club, administrators, account preferences, events, Java-computed analytics and inbox.
- PUT /api/club/workspace updates account preferences, password or permitted club profile fields.
- GET /api/club/participants?eventId=...&q=... searches student names and IDs after verifying event ownership. POST adds an existing student. DELETE takes eventId, regId and reason.
- GET/PUT /api/club/notifications reads the inbox or marks an ID (or all) as read.
- GET/POST/DELETE /api/club/eva reads, sends or clears the session conversation. Context contains authorized events and aggregate club statistics.
- GET /api/club/export accepts format=analytics, registrations or ics. Registration CSV requires the owned eventId.
- PUT /api/admin/clubs updates a club identity or assigns an existing Club Admin. Student event requests retain the System Admin approval workflow.

**Administrator appearance.** `GET/PUT /api/admin/account` returns and accepts `backgroundMode`. `GET/PUT /api/club/workspace` returns it in `profile.backgroundMode` and accepts it as a top-level PUT field. Both accept `solid` or `gradient` and default older records to `gradient`. Invalid values return 409. Writes use the existing role, session and XHR checks.

### Audit Log summary

`GET /api/admin/audit` includes a `summary` object containing the counts
`total`, `moderation`, `governance` (user and club updates), and `security`
for the preceding 30 days. The summary is independent of the active search,
category and page. The response's top-level `total` still counts filtered
results. Existing System Admin access checks and CSV export are unchanged.

### Club moderation notices

`GET /api/club/notifications` and the notification list in
`GET /api/club/workspace` include a `MODERATION` entry when System Admin
revokes or removes a club event. The entry's `message` carries the recorded
reason. Club Admins can mark it read through the existing notification endpoint.
Club ownership rules still control which notices the session receives.
