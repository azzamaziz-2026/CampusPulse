# CampusPulse system audit

Audit date in the workspace context is 10 December 2026.

## Executive summary

**Submission readiness is conditional.** The Java 25 application starts, all 31 primary screen states loaded through Playwright, the Java regression suites ran, both EVA modes returned responses, and the club publication–registration–cancellation workflow completed. Account switching can overwrite preferences, passwords are stored in plaintext, a password accepted at signup can fail after restart, and live AI filled in a year absent from an announcement. The requested official-club approval workflow also conflicts with the implemented publication rules.

| Measure | Count |
| --- | ---: |
| Application HTML pages | 30 |
| Screen states audited for navigation | 31 |
| Static route patterns found in the API dispatch | 48 |
| Visible control instances catalogued at first render | 756 |
| Design reference HTML files rendered | 83 |
| Test inventory entries | 778 |
| Executed | 745 |
| PASS | 738 |
| FAIL | 7 |
| BLOCKED | 1 |
| UNTESTED | 32 |
| Unique defects and requirement gaps | 6 (3 High, 2 Medium, 1 Low) |

One execution can verify several assertions. The counts include individual Java assertions, browser assertions, API assertions, and source-backed disk and visual observations. The 756-instance first-render count includes recurring shared controls, sortable/filterable options and calendar date cells. Dynamic controls and scenario gaps appear below. The user data and the production sources were left intact. Tests used fictional accounts, relative-date events, headless Edge, a scratch deployment and runtime-supplied ILMU credentials for live calls. Live test output is distinct from the fake-AI regression and the second server without an ILMU key.

## Audit checklist

| Area | Coverage |
| --- | --- |
| Auth and onboarding | Two guest states, invalid and valid sign-in for each role, Student signup, Quick Setup skip, cancel, validation and completion in light and dark, appearance override, logout and account switch. |
| Student | All 11 routes opened. Seeded events, registration, calendar, export and offline/connected EVA verified to the extent detailed in the test rows. |
| Club Admin | All 10 routes opened. Publication, participant visibility, cancellation status, downloads, appearance and both EVA modes exercised. One simultaneous last-seat test returned one success and one capacity rejection. |
| System Admin | All eight routes opened. Independent Student requests went through real approve and reject flows. Existing tests exercised role checks, suspension, audit and password flows. Browser download and appearance tested. |
| Security and data | Reviewed account preference handling and password serialization, exercised existing defensive access/persistence assertions, and verified registration, approval, audit and onboarding records against a fresh JVM using the isolated files. |
| Design | Captured app page baselines at 1440×900 and 390×844, plus desktop dark mode by role. Rendered all references at 1440×900 and made paired contact sheets for all 83 reference files, using the nearest available app state. First-render screenshots and fixture-dependent content cannot establish pixel parity. |
| AI | Direct live connection, live regression, role-specific live custom prompts and suggested-question clicks in both modes with View Event navigation. The preset-response matrix verifies response availability. It does not validate every answer value. |
| FOP | Assessed Java compilation, arrays and counters, inheritance, custom exceptions, text persistence, browser integration, HttpClient and project run instructions. |

## Screen and control inventory

The first-render inventory recorded visible buttons, links, inputs, selects, and ARIA controls per route, together with navigation and network observations. The table groups recurring features and captures additional controls revealed in specific states. Individual interaction coverage is recorded in the test inventory.

| Role and screen | Route or state | Controls and features discovered |
| --- | --- | --- |
| Guest Sign In and Create Account | / and /#/welcome | Two tabs, language, theme, account type, UM email, name, password, submit and feedback |
| Quick Setup | /student/onboarding.html | Faculty and programme pickers, matric, validation, experience, interests, progress, back/next/finish, completion, skip/cancel, guide and appearance |
| Student Home | /student/home.html | Recommendations/carousel, upcoming events, deadlines, event details and EVA prompts |
| Student Explore Events | /student/explore-events.html | Category chips, search, type/date/availability and price filters, sort, grid/list, reset and event cards |
| Student Event Details | /student/event-details.html?id=E001 | Back, language, event facts, original announcement, register/view registration and type-specific fields |
| Student Registrations | /student/my-registrations.html | Tabs, search, category, sort, detail, calendar and cancel |
| Student Calendar | /student/my-calendar.html | Month, selected day, schedule/list, reminders and export modal |
| Student Notifications | /student/notifications.html | Filters, read/unread, clear/mark-all, detail links |
| Student Profile | /student/my-profile.html | Edit profile, interest selection, redo setup, activity and password |
| Student Settings | /student/settings.html | Language, appearance, reminder default and notification toggles |
| Student Submit Request | /student/submit-event-request.html | Event/organiser form, validation, guidelines and request history |
| Student Ask EVA | /student/ask-eva.html | Online/offline status, presets and categories, custom input, new chat, messages and recommendations |
| Club Dashboard | /club/dashboard.html | Recent activity, summary stats, event, registration and calendar links |
| Club My Events | /club/my-events.html | Tabs, search, filters, sorts, details, edit and removal |
| Club Create/Edit Event | /club/create-event.html and ?id=… | Announcement, clear/extract, preview loading/error, manual form, preview and publish/update |
| Club Registrations | /club/registrations.html | Event/participant filters, add participant, per-event data and CSV |
| Club Analytics | /club/analytics.html | Event and registration totals, charts, rankings and CSV |
| Club Calendar | /club/club-calendar.html | Dates, months, categories, upcoming events and iCalendar export |
| Club Notifications | /club/notifications.html | Categories, unread state, mark-all and action links |
| Club Profile | /club/club-profile.html | Club information, edit, event tabs and administrator list |
| Club Settings | /club/settings.html | Profile edit, password, language, theme, notices and logout |
| Club Ask EVA | /club/ask-eva.html | Online/offline mode, prompts, categories, chat, recommendations and New Chat |
| System Dashboard | /admin/dashboard.html | Metrics, pending items, registration chart, recent activity and log |
| System Approvals | /admin/event-approvals.html | Pending/approved/rejected, search, faculty/category filters and moderation |
| System All Events | /admin/all-events.html | Status tabs, search/filter, review, registrations and moderation |
| System Users | /admin/user-management.html | Role/faculty/status filters, add, search, suspend/reactivate/delete/reset |
| System Clubs | /admin/club-management.html | Search, faculty filter, sort, add, edit and administrator assignment |
| System Log | /admin/view-log.html | Categories, date/search, pagination and CSV |
| System Profile | /admin/profile.html | Edit and role statistics |
| System Settings | /admin/settings.html | Language, theme, notification settings, password and account status |

Shared workspace controls include home branding, role menus, appearance, quick guide, notifications, profile and logout. Root hash aliases are mapped in `frontend/js/pages/login.js`. Dynamic endpoint suffixes and HTTP methods remain visible in [ApiRouter.java](backend/src/campuspulse/server/ApiRouter.java#L143) and the [API contract](docs/API_CONTRACT.md).

### Discovered API dispatch patterns

`/api/admin/account`, `/api/admin/audit`, `/api/admin/audit/export`, `/api/admin/clubs`, `/api/admin/clubs/create`, `/api/admin/dashboard`, `/api/admin/events`, `/api/admin/events/*`, `/api/admin/notifications`, `/api/admin/password`, `/api/admin/pending`, `/api/admin/stats`, `/api/admin/users`, `/api/admin/users/*`, `/api/ai/ask`, `/api/ai/categorise`, `/api/ai/extract`, `/api/ai/translate`, `/api/ai/weekly-summary`, `/api/auth/login`, `/api/auth/logout`, `/api/auth/me`, `/api/auth/register`, `/api/calendar`, `/api/calendar/export.ics`, `/api/calendar/reminder`, `/api/club/create-event`, `/api/club/dashboard`, `/api/club/eva`, `/api/club/events`, `/api/club/events/*`, `/api/club/export`, `/api/club/notifications`, `/api/club/participants`, `/api/club/workspace`, `/api/events`, `/api/events/*`, `/api/health`, `/api/me/dashboard`, `/api/me/eva-chat`, `/api/me/notifications`, `/api/me/onboarding`, `/api/me/profile`, `/api/me/requests`, `/api/me/student-account`, `/api/me/student-registrations`, `/api/registrations`, `/api/registrations/*`

### Regression execution

| Suite | PASS | FAIL |
| --- | ---: | ---: |

| Phase3Test | 47 | 0 |
| Phase4Test | 38 | 0 |
| Phase5_5Test | 26 | 0 |
| Phase5BTest | 1 | 0 |
| Phase5CLive | 7 | 0 |
| Phase5CTest | 43 | 0 |
| Phase5DTest | 51 | 0 |
| Phase6ATest | 37 | 0 |
| Phase6BTest | 58 | 0 |
| Phase6CTest | 55 | 0 |
| Phase6DTest | 36 | 0 |
| Phase7LoginTest | 24 | 0 |
| Phase8StudentTest | 26 | 0 |
| Phase9V3Test | 15 | 0 |

The first Phase 7 execution lacked its expected frontend fixture path in the per-suite directory. A rerun from the isolated project root passed. Browser harness errors from hash navigation, onboarding gating and selector choice were corrected or identified. Final outcomes use the validated runs and exclude confirmed harness mistakes.

## Defect report

| ID | Severity | Role/page | Reproduction and expected behaviour | Observed behaviour, source and fix |
| --- | --- | --- | --- | --- |
| CP-01 | High | All roles, logout/sign-in | Set account A to Malay/dark. Log out using the profile menu. Sign into account B, previously English/light, in the same tab without touching appearance. B should keep its saved preferences. | B changed from English/light to Malay/dark. Logout copies display values into the object used for explicit login overrides. Update `retainEntry` and `entryAppearance` to preserve the guest display while submitting only choices actively made on the sign-in page. Verify all role transitions and reload. [theme.js](frontend/js/theme.js#L53), [api.js](frontend/js/api.js#L122), [login.js](frontend/js/pages/login.js#L135) |
| CP-02 | High | All roles, persisted credentials | Create a fictional account, save an account change and inspect the isolated user record. The credential field should contain a salted one-way password verifier. | FileManager reads and writes the password directly. The seed password remained readable in the persisted fixture. Use salted password hashing in Java, migrate legacy records on successful login, and cover create, change and temporary reset. No production credentials were read for this check. [FileManager.java](backend/src/campuspulse/storage/FileManager.java#L454), [User.java](backend/src/campuspulse/model/User.java#L16) |
| CP-03 | Medium | Club Admin, AI announcement draft | Use the live Phase 5C sample with “this Fri 12/12” and no year. An ambiguous date should remain unresolved or require confirmation. | ILMU supplied `12/12/2025`. Java accepted the syntactically valid date into the draft. The connectivity regression asserts a title only. Validate consistency and flag missing year or past dates for review before accepting a proposed date. [AIAssistant.java](backend/src/campuspulse/ai/AIAssistant.java#L182), [Phase5CTest.java](backend/src/campuspulse/ai/Phase5CTest.java#L325) |
| CP-04 | Medium | Club Admin, System Admin, Student, official event publication | Create an official club event, open Student Explore and attempt System Admin approval. The audit brief expects a pending event hidden until approval. | Create returned 201 “Event published”, the Student immediately found it, and System Admin got 409 “Official club events do not require approval”. This is an intentional rule in code. Student requests use a separate approval route. Confirm with the project owner which rule should be demonstrated, then align implementation and documents with that decision. [ApiRouter.java](backend/src/campuspulse/server/ApiRouter.java#L2623), [EventManager.java](backend/src/campuspulse/manager/EventManager.java#L200) |
| CP-05 | Low | Club Admin, Create Event | Open Create Event and click Preview AI Error. The submission build should present real operational status and recovery feedback. | Preview AI Loading/Error are visible controls. Clicking the error control changes the preview state without sending an extraction request. Hide the simulation controls in the submission build while retaining the real status feedback. [create-event.html](frontend/club/create-event.html#L93), [club-events.js](frontend/js/club-events.js#L276) |
| CP-06 | High | Student signup, persistence and sign-in | Sign up for a fictional Student account with a password containing the pipe delimiter. Sign in with the chosen password, cold-start Java on the same fixture files, then sign in again. The accepted password should survive the restart. | Signup returned 200 and immediate login succeeded. A fresh JVM returned 401 for the same password. Public signup only validates minimum length, and FileManager rewrites the delimiter when saving. Use one password validation policy across signup and change/reset now, then preserve password semantics with the salted verifier in CP-02. [UserManager.java](backend/src/campuspulse/manager/UserManager.java#L104), [FileManager.java](backend/src/campuspulse/storage/FileManager.java#L542) |

## Design and reliability evidence

- The two light auth screens closely follow the centered reference layout. Student Explore preserved the filter and desktop grid structure. Club and System Admin retained the common header and the major dashboard, calendar, settings and table regions. Fixture-backed empty tables, counts and names differ from the populated design examples. List-view captures were taken after clicking the actual List view control in both themes. The dark Sign In field settled to the same computed color as its reference, `rgb(28, 28, 28)`.
- Club analytics and calendars, Student registration details and overview, and Admin operational tables show the expected broad structure. Content density, selected controls, placeholders, small typography and readiness states require matched data and a component-level review. Some captures were made while asynchronous regions were still loading.
- The checkout has AI-Fix-LightMode and AI-Fix-DarkMode but no directory named Fixes. Source rendering was captured for every reference. The dark AI-Fix connected reference includes light treatment in the rendered source. Confirm the intended dark asset before using that reference for pass/fail.
- Temporary audit captures, pairing data, and raw logs were removed during project cleanup. The test inventory and findings below retain the recorded outcomes. Browser captures use fictional data and default interaction states unless a filename identifies a specific setup or EVA state.
- The 31 first-render checks reported no uncaught page exceptions or HTTP 5xx. Guest `/api/auth/me` produced expected 401 responses. Three asset loads aborted while navigating or capturing. This check does not prove an absence of broken links or console/network errors in unexercised interactions.
- CSV and calendar exports were tested with browser downloads. Their header and filename were checked. No full content-by-content external import validation was performed.

## FOP and remaining risks

| Requirement | Evidence and limitation |
| --- | --- |
| Java backend and frontend separation | Java 25 compiled and the HTML/CSS/JavaScript client opened real HTTP responses. Business rules exercised by the Java test suites. Some UI filtering and formatting runs in JavaScript. |
| Plain arrays with counters | UserManager, EventManager and RegistrationManager use arrays and counters. No Java Collection class was found storing application objects in the source scan. |
| Inheritance and polymorphism | Student, ClubAdmin and SystemAdmin derive from User. FreeEvent, PaidEvent and CompetitionEvent derive from Event and supply specialised behaviour. Existing backend checks exercised the event types. |
| Custom errors | Custom exception hierarchy and error-envelope routing are present. Regression cases exercised expected negative responses. Error paths remain in the inventory. |
| Text persistence | Files are pipe-delimited and existing persistence tests cover loading and malformed fixtures. Credential storage defect CP-02 remains. Multi-file interrupted-write handling and maximum-capacity/concurrency matrices need further execution. |
| Connected GUI and AI | All role shells opened through the Java server. Real ILMU connectivity and per-role custom questions passed. Simulated extraction, translation, parser and fallback checks ran independently. Live extraction semantics remain a risk. |
| Documentation / run instructions | Java 25 entry point and Java launcher commands align with the demonstrated app. Clarify the club moderation requirement and list the exact demo workflow before submission. |

Playwright checked each page opening and a subset of controls. Full per-control interaction coverage, exact screenshot parity, session timeout, restart across every role, notification propagation, concurrent stress, all language strings and automatic upstream reconnection remain unverified. The UNTESTED entries identify the outstanding scenario groups. This report provides partial verification of the requested exhaustive audit.

## Prioritised fix plan

1. Fix CP-01, CP-02 and CP-06 first. Re-run account switching, password creation/change/reset, data migration, and restart checks with isolated accounts.
2. Resolve CP-04 before recording the submission demo. Test the agreed publication and moderation flow with Student discovery and participant updates.
3. Fix CP-03. Add semantic tests for missing year, conflicting weekday/date, past date and missing deadline plus a live sample check.
4. Remove the production simulation controls from CP-05 and capture matched desktop/mobile evidence for the final build.
5. Close the outstanding verification groups starting with cross-role notices, concurrency, persistence and outage recovery.

## Complete test inventory

PASS means the stated assertion executed successfully. Render checks establish availability, exception and width assertions only. FAIL includes the specification discrepancy represented by CP-04. The inventory includes Java regression assertions and explicitly enumerates untested groups.

| Test ID | Account type | Page or component | Expected scenario or assertion | Actual result | Status |
| --- | --- | --- | --- | --- | --- |

| AUD-001 | All | Java 25 compile and WebMain startup | Compile and serve seeded application | All Java sources compiled. Health returned 200 on isolated port 18881. | PASS |
| AUD-002 | All | Credential persistence | Persist a one-way password verifier | Confirmed fictional seeded password remains readable in a persisted user row | FAIL |
| AUD-003 | Guest | auth-sign-in | HTTP 200 and stays on intended screen | 200 / | PASS |
| AUD-004 | Guest | auth-sign-in | No uncaught JavaScript exception | [] | PASS |
| AUD-005 | Guest | auth-sign-in | No document overflow at 390 px | 390 px | PASS |
| AUD-006 | Guest | auth-create | HTTP 200 and stays on intended screen | 200 /#/welcome | PASS |
| AUD-007 | Guest | auth-create | No uncaught JavaScript exception | [] | PASS |
| AUD-008 | Guest | auth-create | No document overflow at 390 px | 390 px | PASS |
| AUD-009 | Guest | Create account | Club role toggle selected | true | PASS |
| AUD-010 | Guest | Create account | Student account created with Malay confirmation | Akaun telah dicipta. Log masuk untuk meneruskan. | PASS |
| AUD-011 | Student | Sign In | Wrong password shows error and remains at sign-in | Wrong ID or password | PASS |
| AUD-012 | Student | Sign In | Valid user reaches role workspace | http://127.0.0.1:18881/student/onboarding.html | PASS |
| AUD-013 | Student | student-onboarding | HTTP 200 and stays on intended screen | 200 /student/onboarding.html | PASS |
| AUD-014 | Student | student-onboarding | No uncaught JavaScript exception | [] | PASS |
| AUD-015 | Student | student-onboarding | No document overflow at 390 px | 390 px | PASS |
| AUD-016 | Student | Quick Setup | Cancel skip closes dialog | False | PASS |
| AUD-017 | Student | Quick Setup | Confirm skip opens Student home | http://127.0.0.1:18881/student/home.html | PASS |
| AUD-018 | Student | student-ask-eva | HTTP 200 and stays on intended screen | 200 /student/ask-eva.html | PASS |
| AUD-019 | Student | student-ask-eva | No uncaught JavaScript exception | [] | PASS |
| AUD-020 | Student | student-ask-eva | No document overflow at 390 px | 390 px | PASS |
| AUD-021 | Student | student-event-details | HTTP 200 and stays on intended screen | 200 /student/event-details.html?id=E001 | PASS |
| AUD-022 | Student | student-event-details | No uncaught JavaScript exception | [] | PASS |
| AUD-023 | Student | student-event-details | No document overflow at 390 px | 390 px | PASS |
| AUD-024 | Student | student-explore-events | HTTP 200 and stays on intended screen | 200 /student/explore-events.html | PASS |
| AUD-025 | Student | student-explore-events | No uncaught JavaScript exception | [] | PASS |
| AUD-026 | Student | student-explore-events | No document overflow at 390 px | 390 px | PASS |
| AUD-027 | Student | student-home | HTTP 200 and stays on intended screen | 200 /student/home.html | PASS |
| AUD-028 | Student | student-home | No uncaught JavaScript exception | [] | PASS |
| AUD-029 | Student | student-home | No document overflow at 390 px | 390 px | PASS |
| AUD-030 | Student | student-my-calendar | HTTP 200 and stays on intended screen | 200 /student/my-calendar.html | PASS |
| AUD-031 | Student | student-my-calendar | No uncaught JavaScript exception | [] | PASS |
| AUD-032 | Student | student-my-calendar | No document overflow at 390 px | 390 px | PASS |
| AUD-033 | Student | student-my-profile | HTTP 200 and stays on intended screen | 200 /student/my-profile.html | PASS |
| AUD-034 | Student | student-my-profile | No uncaught JavaScript exception | [] | PASS |
| AUD-035 | Student | student-my-profile | No document overflow at 390 px | 390 px | PASS |
| AUD-036 | Student | student-my-registrations | HTTP 200 and stays on intended screen | 200 /student/my-registrations.html | PASS |
| AUD-037 | Student | student-my-registrations | No uncaught JavaScript exception | [] | PASS |
| AUD-038 | Student | student-my-registrations | No document overflow at 390 px | 390 px | PASS |
| AUD-039 | Student | student-notifications | HTTP 200 and stays on intended screen | 200 /student/notifications.html | PASS |
| AUD-040 | Student | student-notifications | No uncaught JavaScript exception | [] | PASS |
| AUD-041 | Student | student-notifications | No document overflow at 390 px | 390 px | PASS |
| AUD-042 | Student | student-settings | HTTP 200 and stays on intended screen | 200 /student/settings.html | PASS |
| AUD-043 | Student | student-settings | No uncaught JavaScript exception | [] | PASS |
| AUD-044 | Student | student-settings | No document overflow at 390 px | 390 px | PASS |
| AUD-045 | Student | student-submit-event-request | HTTP 200 and stays on intended screen | 200 /student/submit-event-request.html | PASS |
| AUD-046 | Student | student-submit-event-request | No uncaught JavaScript exception | [] | PASS |
| AUD-047 | Student | student-submit-event-request | No document overflow at 390 px | 390 px | PASS |
| AUD-048 | Club Admin | Sign In | Wrong password shows error and remains at sign-in | Wrong ID or password | PASS |
| AUD-049 | Club Admin | Sign In | Valid user reaches role workspace | http://127.0.0.1:18881/club/dashboard.html | PASS |
| AUD-050 | Club Admin | club-analytics | HTTP 200 and stays on intended screen | 200 /club/analytics.html | PASS |
| AUD-051 | Club Admin | club-analytics | No uncaught JavaScript exception | [] | PASS |
| AUD-052 | Club Admin | club-analytics | No document overflow at 390 px | 390 px | PASS |
| AUD-053 | Club Admin | club-ask-eva | HTTP 200 and stays on intended screen | 200 /club/ask-eva.html | PASS |
| AUD-054 | Club Admin | club-ask-eva | No uncaught JavaScript exception | [] | PASS |
| AUD-055 | Club Admin | club-ask-eva | No document overflow at 390 px | 390 px | PASS |
| AUD-056 | Club Admin | club-club-calendar | HTTP 200 and stays on intended screen | 200 /club/club-calendar.html | PASS |
| AUD-057 | Club Admin | club-club-calendar | No uncaught JavaScript exception | [] | PASS |
| AUD-058 | Club Admin | club-club-calendar | No document overflow at 390 px | 390 px | PASS |
| AUD-059 | Club Admin | club-club-profile | HTTP 200 and stays on intended screen | 200 /club/club-profile.html | PASS |
| AUD-060 | Club Admin | club-club-profile | No uncaught JavaScript exception | [] | PASS |
| AUD-061 | Club Admin | club-club-profile | No document overflow at 390 px | 390 px | PASS |
| AUD-062 | Club Admin | club-create-event | HTTP 200 and stays on intended screen | 200 /club/create-event.html | PASS |
| AUD-063 | Club Admin | club-create-event | No uncaught JavaScript exception | [] | PASS |
| AUD-064 | Club Admin | club-create-event | No document overflow at 390 px | 390 px | PASS |
| AUD-065 | Club Admin | club-dashboard | HTTP 200 and stays on intended screen | 200 /club/dashboard.html | PASS |
| AUD-066 | Club Admin | club-dashboard | No uncaught JavaScript exception | [] | PASS |
| AUD-067 | Club Admin | club-dashboard | No document overflow at 390 px | 390 px | PASS |
| AUD-068 | Club Admin | club-my-events | HTTP 200 and stays on intended screen | 200 /club/my-events.html | PASS |
| AUD-069 | Club Admin | club-my-events | No uncaught JavaScript exception | [] | PASS |
| AUD-070 | Club Admin | club-my-events | No document overflow at 390 px | 390 px | PASS |
| AUD-071 | Club Admin | club-notifications | HTTP 200 and stays on intended screen | 200 /club/notifications.html | PASS |
| AUD-072 | Club Admin | club-notifications | No uncaught JavaScript exception | [] | PASS |
| AUD-073 | Club Admin | club-notifications | No document overflow at 390 px | 390 px | PASS |
| AUD-074 | Club Admin | club-registrations | HTTP 200 and stays on intended screen | 200 /club/registrations.html | PASS |
| AUD-075 | Club Admin | club-registrations | No uncaught JavaScript exception | [] | PASS |
| AUD-076 | Club Admin | club-registrations | No document overflow at 390 px | 390 px | PASS |
| AUD-077 | Club Admin | club-settings | HTTP 200 and stays on intended screen | 200 /club/settings.html | PASS |
| AUD-078 | Club Admin | club-settings | No uncaught JavaScript exception | [] | PASS |
| AUD-079 | Club Admin | club-settings | No document overflow at 390 px | 390 px | PASS |
| AUD-080 | System Admin | Sign In | Wrong password shows error and remains at sign-in | Wrong ID or password | PASS |
| AUD-081 | System Admin | Sign In | Valid user reaches role workspace | http://127.0.0.1:18881/admin/dashboard.html | PASS |
| AUD-082 | System Admin | admin-all-events | HTTP 200 and stays on intended screen | 200 /admin/all-events.html | PASS |
| AUD-083 | System Admin | admin-all-events | No uncaught JavaScript exception | [] | PASS |
| AUD-084 | System Admin | admin-all-events | No document overflow at 390 px | 390 px | PASS |
| AUD-085 | System Admin | admin-club-management | HTTP 200 and stays on intended screen | 200 /admin/club-management.html | PASS |
| AUD-086 | System Admin | admin-club-management | No uncaught JavaScript exception | [] | PASS |
| AUD-087 | System Admin | admin-club-management | No document overflow at 390 px | 390 px | PASS |
| AUD-088 | System Admin | admin-dashboard | HTTP 200 and stays on intended screen | 200 /admin/dashboard.html | PASS |
| AUD-089 | System Admin | admin-dashboard | No uncaught JavaScript exception | [] | PASS |
| AUD-090 | System Admin | admin-dashboard | No document overflow at 390 px | 390 px | PASS |
| AUD-091 | System Admin | admin-event-approvals | HTTP 200 and stays on intended screen | 200 /admin/event-approvals.html | PASS |
| AUD-092 | System Admin | admin-event-approvals | No uncaught JavaScript exception | [] | PASS |
| AUD-093 | System Admin | admin-event-approvals | No document overflow at 390 px | 390 px | PASS |
| AUD-094 | System Admin | admin-profile | HTTP 200 and stays on intended screen | 200 /admin/profile.html | PASS |
| AUD-095 | System Admin | admin-profile | No uncaught JavaScript exception | [] | PASS |
| AUD-096 | System Admin | admin-profile | No document overflow at 390 px | 390 px | PASS |
| AUD-097 | System Admin | admin-settings | HTTP 200 and stays on intended screen | 200 /admin/settings.html | PASS |
| AUD-098 | System Admin | admin-settings | No uncaught JavaScript exception | [] | PASS |
| AUD-099 | System Admin | admin-settings | No document overflow at 390 px | 390 px | PASS |
| AUD-100 | System Admin | admin-user-management | HTTP 200 and stays on intended screen | 200 /admin/user-management.html | PASS |
| AUD-101 | System Admin | admin-user-management | No uncaught JavaScript exception | [] | PASS |
| AUD-102 | System Admin | admin-user-management | No document overflow at 390 px | 390 px | PASS |
| AUD-103 | System Admin | admin-view-log | HTTP 200 and stays on intended screen | 200 /admin/view-log.html | PASS |
| AUD-104 | System Admin | admin-view-log | No uncaught JavaScript exception | [] | PASS |
| AUD-105 | System Admin | admin-view-log | No document overflow at 390 px | 390 px | PASS |
| AUD-106 | Student | Offline EVA category 1 | Click opens category | true | PASS |
| AUD-107 | Student | Offline EVA category 2 | Click opens category | true | PASS |
| AUD-108 | Student | Offline EVA category 3 | Click opens category | true | PASS |
| AUD-109 | Student | Offline EVA category 4 | Click opens category | true | PASS |
| AUD-110 | Student | Offline EVA preset click | Backend fallback reply is displayed | Matching events: 1. | PASS |
| AUD-111 | Student | Offline EVA question | Custom question visibly rejected | True | PASS |
| AUD-112 | Student | Offline EVA New Chat | Previous question cleared | True | PASS |
| AUD-113 | Club Admin | Offline EVA category 1 | Click opens category | true | PASS |
| AUD-114 | Club Admin | Offline EVA category 2 | Click opens category | true | PASS |
| AUD-115 | Club Admin | Offline EVA category 3 | Click opens category | true | PASS |
| AUD-116 | Club Admin | Offline EVA category 4 | Click opens category | true | PASS |
| AUD-117 | Club Admin | Offline EVA preset click | Backend fallback reply is displayed | Matching events: 1. | PASS |
| AUD-118 | Club Admin | Offline EVA question | Custom question visibly rejected | True | PASS |
| AUD-119 | Club Admin | Offline EVA New Chat | Previous question cleared | True | PASS |
| AUD-120 | Student | Explicit sign-in preference | Malay and dark override prior settings | ['ms', True] | PASS |
| AUD-121 | Student | Reload preference | Malay and dark remain after refresh | ['ms', True] | PASS |
| AUD-122 | Student | Logout preference | Sign-in retains recent visual appearance | ['ms', True] | PASS |
| AUD-123 | Student → Club Admin | Account switch | Second account retains its previously saved appearance without an explicit login selection | before=['en', False]; after=['ms', True] | FAIL |
| AUD-124 | Student | ask-eva | Dark appearance applied | True | PASS |
| AUD-125 | Student | event-details | Dark appearance applied | True | PASS |
| AUD-126 | Student | explore-events | Dark appearance applied | True | PASS |
| AUD-127 | Student | home | Dark appearance applied | True | PASS |
| AUD-128 | Student | my-calendar | Dark appearance applied | True | PASS |
| AUD-129 | Student | my-profile | Dark appearance applied | True | PASS |
| AUD-130 | Student | my-registrations | Dark appearance applied | True | PASS |
| AUD-131 | Student | notifications | Dark appearance applied | True | PASS |
| AUD-132 | Student | settings | Dark appearance applied | True | PASS |
| AUD-133 | Student | submit-event-request | Dark appearance applied | True | PASS |
| AUD-134 | Club Admin | analytics | Dark appearance applied | True | PASS |
| AUD-135 | Club Admin | ask-eva | Dark appearance applied | True | PASS |
| AUD-136 | Club Admin | club-calendar | Dark appearance applied | True | PASS |
| AUD-137 | Club Admin | club-profile | Dark appearance applied | True | PASS |
| AUD-138 | Club Admin | create-event | Dark appearance applied | True | PASS |
| AUD-139 | Club Admin | dashboard | Dark appearance applied | True | PASS |
| AUD-140 | Club Admin | my-events | Dark appearance applied | True | PASS |
| AUD-141 | Club Admin | notifications | Dark appearance applied | True | PASS |
| AUD-142 | Club Admin | registrations | Dark appearance applied | True | PASS |
| AUD-143 | Club Admin | settings | Dark appearance applied | True | PASS |
| AUD-144 | System Admin | all-events | Dark appearance applied | True | PASS |
| AUD-145 | System Admin | club-management | Dark appearance applied | True | PASS |
| AUD-146 | System Admin | dashboard | Dark appearance applied | True | PASS |
| AUD-147 | System Admin | event-approvals | Dark appearance applied | True | PASS |
| AUD-148 | System Admin | profile | Dark appearance applied | True | PASS |
| AUD-149 | System Admin | settings | Dark appearance applied | True | PASS |
| AUD-150 | System Admin | user-management | Dark appearance applied | True | PASS |
| AUD-151 | System Admin | view-log | Dark appearance applied | True | PASS |
| AUD-152 | Student | Quick Setup invalid matric | Shows validation panel on invalid matric | True | PASS |
| AUD-153 | Student | Quick Setup completion | Persisted completion shows matric and selected interest | You're all set!  Your CampusPulse experience is ready. Start discovering events and making the most of campus life.  palette help  Wei Jie · U2694572 · Academy of Islamic Studies · Bachelor of Muamalat Management  YOUR SELECTED INTERESTS school Academic Talk Let's Explore CampusPulse! arrow_forward | PASS |
| AUD-154 | Student | Quick Setup invalid matric | Shows validation panel on invalid matric | True | PASS |
| AUD-155 | Student | Quick Setup completion | Persisted completion shows matric and selected interest | You're all set!  Your CampusPulse experience is ready. Start discovering events and making the most of campus life.  palette help  Audit Synthetic Student · U2694573 · Academy of Islamic Studies · Bachelor of Muamalat Management  YOUR SELECTED INTERESTS school Academic Talk Let's Explore CampusPulse! arrow_forward | PASS |
| AUD-156 | Guest | Direct navigation /student/home.html | Redirect away from protected role route | /#/login | PASS |
| AUD-157 | Guest | Direct navigation /club/dashboard.html | Redirect away from protected role route | /#/login | PASS |
| AUD-158 | Guest | Direct navigation /admin/dashboard.html | Redirect away from protected role route | /index.html#/login | PASS |
| AUD-159 | Student | Direct navigation /club/dashboard.html | Redirect away from protected role route | /student/home.html | PASS |
| AUD-160 | Student | Direct navigation /admin/dashboard.html | Redirect away from protected role route | /index.html#/login | PASS |
| AUD-161 | Student | Explore Events layout | List button is selected and list renders | true | PASS |
| AUD-162 | Club Admin | Direct navigation /student/home.html | Redirect away from protected role route | /club/dashboard.html | PASS |
| AUD-163 | Club Admin | Direct navigation /admin/dashboard.html | Redirect away from protected role route | /club/dashboard.html | PASS |
| AUD-164 | System Admin | Direct navigation /student/home.html | Redirect away from protected role route | /admin/dashboard.html | PASS |
| AUD-165 | System Admin | Direct navigation /club/dashboard.html | Redirect away from protected role route | /admin/dashboard.html | PASS |
| AUD-166 | Student | Dark Ask EVA connected | Selected preset renders a reply in the selected mode | connected=True; cards=1; answer: Here are the upcoming campus events this week. | PASS |
| AUD-167 | Student | EVA View Event connected | Recommendation link opens its routed event | http://127.0.0.1:18881/student/event-details.html?id=E007 | PASS |
| AUD-168 | Student | Dark Ask EVA offline | Selected preset renders a reply in the selected mode | connected=False; cards=1; answer: Matching events: 1. | PASS |
| AUD-169 | Student | EVA View Event offline | Recommendation link opens its routed event | http://127.0.0.1:18882/student/event-details.html?id=E007 | PASS |
| AUD-170 | Club Admin | Dark Ask EVA connected | Selected preset renders a reply in the selected mode | connected=True; cards=1; answer: This week (7–13 December 2026) there is one event:  - Today's Meetup \| PEKOM \| 2026-12-10 18:00 \| DK5 \| Club Activity \| Free \| capacity: 25 \| register by: 2026-12-10 \| Same-day demo event  No other events fall within this week's dates. | PASS |
| AUD-171 | Club Admin | EVA View Event connected | Recommendation link opens its routed event | http://127.0.0.1:18881/club/create-event.html?id=E007&preview=1 | PASS |
| AUD-172 | Club Admin | Dark Ask EVA offline | Selected preset renders a reply in the selected mode | connected=False; cards=1; answer: Matching events: 1. | PASS |
| AUD-173 | Club Admin | EVA View Event offline | Recommendation link opens its routed event | http://127.0.0.1:18882/club/create-event.html?id=E007&preview=1 | PASS |
| AUD-174 | Student | Signup with a password containing a pipe | Observe server handling of a fictional password containing the storage delimiter | HTTP 200 — Account created. Sign in to continue. | PASS |
| AUD-175 | Student | Sign in immediately after signup | Accepted credential works before cold start | HTTP 200 — Login successful | PASS |
| AUD-176 | Student | Sign in after cold start | Exact previously accepted password still signs in | HTTP 401 — Wrong ID or password | FAIL |
| AUD-177 | Club Admin | analytics export | Download contains valid .csv header | club-analytics.csv (700 characters) | PASS |
| AUD-178 | Club Admin | club-calendar export | Download contains valid .ics header | club-calendar.ics (1027 characters) | PASS |
| AUD-179 | Club Admin | Shared appearance | Solid persists on refresh and gradient restores backdrop | solid=True; refresh=True; gradient=True | PASS |
| AUD-180 | Club Admin | Create Event preview error | Submission workspace omits demo-only AI failure controls | Visible simulation, no AI requests=True; text: [] | FAIL |
| AUD-181 | System Admin | view-log export | Download contains valid .csv header | campuspulse-audit-log.csv (113 characters) | PASS |
| AUD-182 | System Admin | Shared appearance | Solid persists on refresh and gradient restores backdrop | solid=True; refresh=True; gradient=True | PASS |
| AUD-183 | Student | my-calendar export | Download contains valid .ics header | campuspulse-calendar.ics (234 characters) | PASS |
| AUD-184 | Student | Shared appearance | Solid persists on refresh and gradient restores backdrop | solid=True; refresh=True; gradient=True | PASS |
| AUD-185 | C001 | Login | Isolated fixture session issued | HTTP 200 — Login successful | PASS |
| AUD-186 | S003 | Login | Isolated fixture session issued | HTTP 200 — Login successful | PASS |
| AUD-187 | A001 | Login | Isolated fixture session issued | HTTP 200 — Login successful | PASS |
| AUD-188 | Club Admin | /api/club/create-event | Create pending free event | HTTP 201 — Event published | PASS |
| AUD-189 | Student | /api/events | Pending event omitted | HTTP 200 — Events loaded | FAIL |
| AUD-190 | System Admin | /api/admin/events/E010 | Approve pending event | HTTP 409 — Official club events do not require approval | FAIL |
| AUD-191 | Student | /api/events | Approved event present | HTTP 200 — Events loaded | PASS |
| AUD-192 | Student | /api/registrations | Free registration accepted | HTTP 201 — Registration successful | PASS |
| AUD-193 | Student | /api/calendar | Calendar reflects registration | HTTP 200 — Calendar loaded | PASS |
| AUD-194 | Club Admin | /api/club/events/registrations?eventId=E010 | Club sees Student participant | HTTP 200 — Registrations loaded | PASS |
| AUD-195 | Student | /api/registrations/E010 | Cancel registration | HTTP 200 — Registration cancelled | PASS |
| AUD-196 | Student | /api/calendar | Cancelled event absent from calendar | HTTP 200 — Calendar loaded | PASS |
| AUD-197 | Club Admin | /api/club/events/registrations?eventId=E010 | Club sees cancelled status | HTTP 200 — Registrations loaded | PASS |
| AUD-198 | Student | /api/ai/ask | Offline mode reports disconnected | HTTP 200 — EVA status | PASS |
| AUD-199 | Student | Offline EVA preset 1 What events are happening this week? | Returns an offline reply for preset | HTTP 200 — EVA response | PASS |
| AUD-200 | Student | Offline EVA preset 2 What events are happening tomorrow? | Returns an offline reply for preset | HTTP 200 — EVA response | PASS |
| AUD-201 | Student | Offline EVA preset 3 Which events are closing registration soon? | Returns an offline reply for preset | HTTP 200 — EVA response | PASS |
| AUD-202 | Student | Offline EVA preset 4 Are there any weekend events? | Returns an offline reply for preset | HTTP 200 — EVA response | PASS |
| AUD-203 | Student | Offline EVA preset 5 Are there any evening or night events? | Returns an offline reply for preset | HTTP 200 — EVA response | PASS |
| AUD-204 | Student | Offline EVA preset 6 What events are scheduled for next month? | Returns an offline reply for preset | HTTP 200 — EVA response | PASS |
| AUD-205 | Student | Offline EVA preset 7 Are there any free workshops? | Returns an offline reply for preset | HTTP 200 — EVA response | PASS |
| AUD-206 | Student | Offline EVA preset 8 What competitions are available? | Returns an offline reply for preset | HTTP 200 — EVA response | PASS |
| AUD-207 | Student | Offline EVA preset 9 Which tech hackathons are open for sign-up? | Returns an offline reply for preset | HTTP 200 — EVA response | PASS |
| AUD-208 | Student | Offline EVA preset 10 Are there any sports events? | Returns an offline reply for preset | HTTP 200 — EVA response | PASS |
| AUD-209 | Student | Offline EVA preset 11 What events match my selected interests? | Returns an offline reply for preset | HTTP 200 — EVA response | PASS |
| AUD-210 | Student | Offline EVA preset 12 Are there any volunteering opportunities? | Returns an offline reply for preset | HTTP 200 — EVA response | PASS |
| AUD-211 | Student | Offline EVA preset 13 What career talks are coming up? | Returns an offline reply for preset | HTTP 200 — EVA response | PASS |
| AUD-212 | Student | Offline EVA preset 14 Are there any cultural or arts festivals? | Returns an offline reply for preset | HTTP 200 — EVA response | PASS |
| AUD-213 | Student | Offline EVA preset 15 Which events still have available seats? | Returns an offline reply for preset | HTTP 200 — EVA response | PASS |
| AUD-214 | Student | Offline EVA preset 16 Which events have a registration fee? | Returns an offline reply for preset | HTTP 200 — EVA response | PASS |
| AUD-215 | Student | Offline EVA preset 17 Which campus venues are hosting events this week? | Returns an offline reply for preset | HTTP 200 — EVA response | PASS |
| AUD-216 | Student | Offline EVA preset 18 Are there any online or hybrid events? | Returns an offline reply for preset | HTTP 200 — EVA response | PASS |
| AUD-217 | Student | Offline EVA preset 19 Which events include free food or refreshments? | Returns an offline reply for preset | HTTP 200 — EVA response | PASS |
| AUD-218 | Student | Offline EVA preset 20 Which events offer merit points or e-certificates? | Returns an offline reply for preset | HTTP 200 — EVA response | PASS |
| AUD-219 | Student | Offline EVA preset 21 Which student clubs are hosting events soon? | Returns an offline reply for preset | HTTP 200 — EVA response | PASS |
| AUD-220 | Student | Offline EVA preset 22 How do I cancel an event registration? | Returns an offline reply for preset | HTTP 200 — EVA response | PASS |
| AUD-221 | Student | Offline EVA preset 23 How do I check my registered events? | Returns an offline reply for preset | HTTP 200 — EVA response | PASS |
| AUD-222 | Student | Offline EVA preset 24 Can I register for two overlapping events? | Returns an offline reply for preset | HTTP 200 — EVA response | PASS |
| AUD-223 | Student | Offline EVA preset 25 How do I join a student club on CampusPulse? | Returns an offline reply for preset | HTTP 200 — EVA response | PASS |
| AUD-224 | Student | Offline EVA preset 26 Who do I contact if an event is postponed? | Returns an offline reply for preset | HTTP 200 — EVA response | PASS |
| AUD-225 | Student | Offline EVA custom question | Custom input rejected or gives clear offline message | HTTP 200; rejected=True; connected=False; events=0 | PASS |
| AUD-226 | Club Admin | /api/ai/ask | Offline mode reports disconnected | HTTP 200 — EVA status | PASS |
| AUD-227 | Club Admin | Offline EVA preset 1 What events are happening this week? | Returns an offline reply for preset | HTTP 200 — EVA response | PASS |
| AUD-228 | Club Admin | Offline EVA preset 2 What events are happening tomorrow? | Returns an offline reply for preset | HTTP 200 — EVA response | PASS |
| AUD-229 | Club Admin | Offline EVA preset 3 Which events are closing registration soon? | Returns an offline reply for preset | HTTP 200 — EVA response | PASS |
| AUD-230 | Club Admin | Offline EVA preset 4 Are there any weekend events? | Returns an offline reply for preset | HTTP 200 — EVA response | PASS |
| AUD-231 | Club Admin | Offline EVA preset 5 Are there any evening or night events? | Returns an offline reply for preset | HTTP 200 — EVA response | PASS |
| AUD-232 | Club Admin | Offline EVA preset 6 What events are scheduled for next month? | Returns an offline reply for preset | HTTP 200 — EVA response | PASS |
| AUD-233 | Club Admin | Offline EVA preset 7 Are there any free workshops? | Returns an offline reply for preset | HTTP 200 — EVA response | PASS |
| AUD-234 | Club Admin | Offline EVA preset 8 What competitions are available? | Returns an offline reply for preset | HTTP 200 — EVA response | PASS |
| AUD-235 | Club Admin | Offline EVA preset 9 Which tech hackathons are open for sign-up? | Returns an offline reply for preset | HTTP 200 — EVA response | PASS |
| AUD-236 | Club Admin | Offline EVA preset 10 Are there any sports events? | Returns an offline reply for preset | HTTP 200 — EVA response | PASS |
| AUD-237 | Club Admin | Offline EVA preset 11 What events match my selected interests? | Returns an offline reply for preset | HTTP 200 — EVA response | PASS |
| AUD-238 | Club Admin | Offline EVA preset 12 Are there any volunteering opportunities? | Returns an offline reply for preset | HTTP 200 — EVA response | PASS |
| AUD-239 | Club Admin | Offline EVA preset 13 What career talks are coming up? | Returns an offline reply for preset | HTTP 200 — EVA response | PASS |
| AUD-240 | Club Admin | Offline EVA preset 14 Are there any cultural or arts festivals? | Returns an offline reply for preset | HTTP 200 — EVA response | PASS |
| AUD-241 | Club Admin | Offline EVA preset 15 Which events still have available seats? | Returns an offline reply for preset | HTTP 200 — EVA response | PASS |
| AUD-242 | Club Admin | Offline EVA preset 16 Which events have a registration fee? | Returns an offline reply for preset | HTTP 200 — EVA response | PASS |
| AUD-243 | Club Admin | Offline EVA preset 17 Which campus venues are hosting events this week? | Returns an offline reply for preset | HTTP 200 — EVA response | PASS |
| AUD-244 | Club Admin | Offline EVA preset 18 Are there any online or hybrid events? | Returns an offline reply for preset | HTTP 200 — EVA response | PASS |
| AUD-245 | Club Admin | Offline EVA preset 19 Which events include free food or refreshments? | Returns an offline reply for preset | HTTP 200 — EVA response | PASS |
| AUD-246 | Club Admin | Offline EVA preset 20 Which events offer merit points or e-certificates? | Returns an offline reply for preset | HTTP 200 — EVA response | PASS |
| AUD-247 | Club Admin | Offline EVA preset 21 Which student clubs are hosting events soon? | Returns an offline reply for preset | HTTP 200 — EVA response | PASS |
| AUD-248 | Club Admin | Offline EVA preset 22 How do I cancel an event registration? | Returns an offline reply for preset | HTTP 200 — EVA response | PASS |
| AUD-249 | Club Admin | Offline EVA preset 23 How do I check my registered events? | Returns an offline reply for preset | HTTP 200 — EVA response | PASS |
| AUD-250 | Club Admin | Offline EVA preset 24 Can I register for two overlapping events? | Returns an offline reply for preset | HTTP 200 — EVA response | PASS |
| AUD-251 | Club Admin | Offline EVA preset 25 How do I join a student club on CampusPulse? | Returns an offline reply for preset | HTTP 200 — EVA response | PASS |
| AUD-252 | Club Admin | Offline EVA preset 26 Who do I contact if an event is postponed? | Returns an offline reply for preset | HTTP 200 — EVA response | PASS |
| AUD-253 | Club Admin | Offline EVA custom question | Custom input rejected or gives clear offline message | HTTP 200; rejected=True; connected=False; events=0 | PASS |
| AUD-254 | Student | /api/ai/ask | Live connection status reports connected | HTTP 200 — EVA status | PASS |
| AUD-255 | Student | Connected EVA custom question | Live answer includes Coding Night venue and organiser | HTTP 200 — EVA response | PASS |
| AUD-256 | Club Admin | /api/ai/ask | Live connection status reports connected | HTTP 200 — EVA status | PASS |
| AUD-257 | Club Admin | Connected EVA custom question | Live answer includes Coding Night venue and organiser | HTTP 200 — EVA response | PASS |
| AUD-258 | Student | /api/me/requests | Submit independent request for moderation | HTTP 201 — Event request submitted - a System Admin will review it | PASS |
| AUD-259 | Student | /api/events | Pending independent event omitted | HTTP 200 — Events loaded | PASS |
| AUD-260 | System Admin | /api/admin/pending | Independent event appears in queue | HTTP 200 — Pending events loaded | PASS |
| AUD-261 | System Admin | /api/admin/events/E011 | Decide independent request as APPROVED | HTTP 200 — Event approved | PASS |
| AUD-262 | Student | /api/events | Independent event visibility reflects APPROVED | HTTP 200 — Events loaded | PASS |
| AUD-263 | Student | /api/me/requests | Requester sees APPROVED status | HTTP 200 — Requests loaded | PASS |
| AUD-264 | Student | /api/me/requests | Submit independent request for moderation | HTTP 201 — Event request submitted - a System Admin will review it | PASS |
| AUD-265 | Student | /api/events | Pending independent event omitted | HTTP 200 — Events loaded | PASS |
| AUD-266 | System Admin | /api/admin/pending | Independent event appears in queue | HTTP 200 — Pending events loaded | PASS |
| AUD-267 | System Admin | /api/admin/events/E012 | Decide independent request as REJECTED | HTTP 200 — Event rejected | PASS |
| AUD-268 | Student | /api/events | Independent event visibility reflects REJECTED | HTTP 200 — Events loaded | PASS |
| AUD-269 | Student | /api/me/requests | Requester sees REJECTED status | HTTP 200 — Requests loaded | PASS |
| AUD-270 | Club Admin | /api/club/create-event | Publish one-seat fixture | HTTP 201 — Event published | PASS |
| AUD-271 | Student | Concurrent last-seat requests | One registration succeeds and the other receives capacity rejection | [(201, 'Registration successful'), (409, 'Event Audit 1 seat concurrent is full (capacity 1)')] | PASS |
| AUD-272 | Club Admin | /api/club/events/registrations?eventId=E013 | Participant list contains exactly one of the two Students | HTTP 200 — Registrations loaded | PASS |
| AUD-273 | Student | /api/me/student-account | Cold start loads completed Quick Setup and synthetic matric | HTTP 200 — Student account request completed | PASS |
| AUD-274 | Student | /api/events | Cold start retains approved independent event, hides rejected event | HTTP 200 — Events loaded | PASS |
| AUD-275 | Club Admin | /api/club/events/registrations?eventId=E013 | Cold start retains exactly one participant | HTTP 200 — Registrations loaded | PASS |
| AUD-276 | System Admin | /api/admin/audit | Cold start returns persisted approve and reject audit entries | HTTP 200 — Audit log loaded | PASS |
| AUD-277 | Club Admin | Live extraction semantic assertion | Keep the year unfilled or request clarification for incomplete source date | ILMU returned 12/12/2025 from “this Fri 12/12”; date shown in live log. Suite only asserts nonempty title. | FAIL |
| AUD-278 | Guest | Dark Sign In compared with DarkMode reference | Match the settled reference input background color | {'app': 'rgb(28, 28, 28)', 'reference': 'rgb(28, 28, 28)'} | PASS |
| AUD-279 | All | Light Sign In and Create Account visual structure | Same opening card/brand/ambient treatment at 1440×900 | Screens matched the central card, upper-left brand, upper-right controls and light ambient background in visual inspection. | PASS |
| AUD-280 | Student | Explore Events desktop grid visual structure | Category chips, filter toolbar and three-column card grid match reference structure | Observed structure matches at 1440×900 with seed data. | PASS |
| AUD-281 | All | Reference capture | Render all reference HTML files at 1440×900 | 83 of 83 captured | PASS |
| AUD-282 | Suite fixture | Phase3Test (existing Java regression) | T-U1 correct student login | PASS emitted by suite | PASS |
| AUD-283 | Suite fixture | Phase3Test (existing Java regression) | T-U2 wrong password rejected | PASS emitted by suite | PASS |
| AUD-284 | Suite fixture | Phase3Test (existing Java regression) | T-U3 unknown ID rejected | PASS emitted by suite | PASS |
| AUD-285 | Suite fixture | Phase3Test (existing Java regression) | T-U duplicate user ID rejected | PASS emitted by suite | PASS |
| AUD-286 | Suite fixture | Phase3Test (existing Java regression) | T-U searchByName finds 'adam' | PASS emitted by suite | PASS |
| AUD-287 | Suite fixture | Phase3Test (existing Java regression) | T-P1 student cannot create events | PASS emitted by suite | PASS |
| AUD-288 | Suite fixture | Phase3Test (existing Java regression) | T-P2/T-P3 club forced from profile | PASS emitted by suite | PASS |
| AUD-289 | Suite fixture | Phase3Test (existing Java regression) | T-P4 cannot delete other club's event | PASS emitted by suite | PASS |
| AUD-290 | Suite fixture | Phase3Test (existing Java regression) | T-P4 own club delete works | PASS emitted by suite | PASS |
| AUD-291 | Suite fixture | Phase3Test (existing Java regression) | T-P5 approve works | PASS emitted by suite | PASS |
| AUD-292 | Suite fixture | Phase3Test (existing Java regression) | T-P6 reject works | PASS emitted by suite | PASS |
| AUD-293 | Suite fixture | Phase3Test (existing Java regression) | T-P7 students see only APPROVED events | PASS emitted by suite | PASS |
| AUD-294 | Suite fixture | Phase3Test (existing Java regression) | T-P9 student cannot approve | PASS emitted by suite | PASS |
| AUD-295 | Suite fixture | Phase3Test (existing Java regression) | T-P8 past events listed automatically | PASS emitted by suite | PASS |
| AUD-296 | Suite fixture | Phase3Test (existing Java regression) | T-P edit preserves publication | PASS emitted by suite | PASS |
| AUD-297 | Suite fixture | Phase3Test (existing Java regression) | T-V1 blank title rejected | PASS emitted by suite | PASS |
| AUD-298 | Suite fixture | Phase3Test (existing Java regression) | T-V2 capacity 0 rejected | PASS emitted by suite | PASS |
| AUD-299 | Suite fixture | Phase3Test (existing Java regression) | T-V3 past date rejected | PASS emitted by suite | PASS |
| AUD-300 | Suite fixture | Phase3Test (existing Java regression) | T-V5 deadline after event date rejected | PASS emitted by suite | PASS |
| AUD-301 | Suite fixture | Phase3Test (existing Java regression) | T-V6 invalid category rejected | PASS emitted by suite | PASS |
| AUD-302 | Suite fixture | Phase3Test (existing Java regression) | T-V failed creates change nothing | PASS emitted by suite | PASS |
| AUD-303 | Suite fixture | Phase3Test (existing Java regression) | T-S1 search 'coding' finds Coding Night | PASS emitted by suite | PASS |
| AUD-304 | Suite fixture | Phase3Test (existing Java regression) | T-S2 filter Workshop finds 1 event | PASS emitted by suite | PASS |
| AUD-305 | Suite fixture | Phase3Test (existing Java regression) | T-S3 no match gives empty array | PASS emitted by suite | PASS |
| AUD-306 | Suite fixture | Phase3Test (existing Java regression) | T-S upcoming events sorted by date | PASS emitted by suite | PASS |
| AUD-307 | Suite fixture | Phase3Test (existing Java regression) | T-R1 registration saved | PASS emitted by suite | PASS |
| AUD-308 | Suite fixture | Phase3Test (existing Java regression) | T-R4 duplicate rejected | PASS emitted by suite | PASS |
| AUD-309 | Suite fixture | Phase3Test (existing Java regression) | T-R5 clash rejected | PASS emitted by suite | PASS |
| AUD-310 | Suite fixture | Phase3Test (existing Java regression) | T-R2 full event rejected | PASS emitted by suite | PASS |
| AUD-311 | Suite fixture | Phase3Test (existing Java regression) | T-R12 pending event rejected | PASS emitted by suite | PASS |
| AUD-312 | Suite fixture | Phase3Test (existing Java regression) | T-R11 unknown event rejected | PASS emitted by suite | PASS |
| AUD-313 | Suite fixture | Phase3Test (existing Java regression) | T-R3 past deadline rejected | PASS emitted by suite | PASS |
| AUD-314 | Suite fixture | Phase3Test (existing Java regression) | T-R6 paid without payment rejected | PASS emitted by suite | PASS |
| AUD-315 | Suite fixture | Phase3Test (existing Java regression) | T-R7 paid with payment accepted | PASS emitted by suite | PASS |
| AUD-316 | Suite fixture | Phase3Test (existing Java regression) | T-R16 invalid reminder rejected | PASS emitted by suite | PASS |
| AUD-317 | Suite fixture | Phase3Test (existing Java regression) | T-R failed registers change nothing | PASS emitted by suite | PASS |
| AUD-318 | Suite fixture | Phase3Test (existing Java regression) | T-C1 calendar holds 2 joined events | PASS emitted by suite | PASS |
| AUD-319 | Suite fixture | Phase3Test (existing Java regression) | T-C seats left = 59 on Coding Night | PASS emitted by suite | PASS |
| AUD-320 | Suite fixture | Phase3Test (existing Java regression) | T-C4 1-day reminder fires on the day before the event | PASS emitted by suite | PASS |
| AUD-321 | Suite fixture | Phase3Test (existing Java regression) | T-C4 not due 2 days before the event | PASS emitted by suite | PASS |
| AUD-322 | Suite fixture | Phase3Test (existing Java regression) | T-R17 3-day reminder too late rejected | PASS emitted by suite | PASS |
| AUD-323 | Suite fixture | Phase3Test (existing Java regression) | T-R13 cancel restores seat | PASS emitted by suite | PASS |
| AUD-324 | Suite fixture | Phase3Test (existing Java regression) | T-R14 cancel non-existent rejected | PASS emitted by suite | PASS |
| AUD-325 | Suite fixture | Phase3Test (existing Java regression) | T-R13 re-register after cancel works | PASS emitted by suite | PASS |
| AUD-326 | Suite fixture | Phase3Test (existing Java regression) | T-R next registration ID is R002 | PASS emitted by suite | PASS |
| AUD-327 | Suite fixture | Phase3Test (existing Java regression) | T-R MAX_REGISTRATIONS constant is 1000 | PASS emitted by suite | PASS |
| AUD-328 | Suite fixture | Phase3Test (existing Java regression) | T-X MAX arrays are plain arrays + counters | PASS emitted by suite | PASS |
| AUD-329 | Suite fixture | Phase4Test (existing Java regression) | T-F1 user count restored | PASS emitted by suite | PASS |
| AUD-330 | Suite fixture | Phase4Test (existing Java regression) | T-F1 event count restored | PASS emitted by suite | PASS |
| AUD-331 | Suite fixture | Phase4Test (existing Java regression) | T-F1 registration count restored | PASS emitted by suite | PASS |
| AUD-332 | Suite fixture | Phase4Test (existing Java regression) | T-F4 FREE line becomes FreeEvent | PASS emitted by suite | PASS |
| AUD-333 | Suite fixture | Phase4Test (existing Java regression) | T-F4 PAID line becomes PaidEvent with fee 15.0 | PASS emitted by suite | PASS |
| AUD-334 | Suite fixture | Phase4Test (existing Java regression) | T-F4 COMP line becomes CompetitionEvent (2,4,RM500) | PASS emitted by suite | PASS |
| AUD-335 | Suite fixture | Phase4Test (existing Java regression) | T-F4 STU line becomes Student with interests | PASS emitted by suite | PASS |
| AUD-336 | Suite fixture | Phase4Test (existing Java regression) | T-F4 CLUB line becomes ClubAdmin with club PEKOM | PASS emitted by suite | PASS |
| AUD-337 | Suite fixture | Phase4Test (existing Java regression) | T-F1 login works after reload | PASS emitted by suite | PASS |
| AUD-338 | Suite fixture | Phase4Test (existing Java regression) | T-F1 PENDING status preserved | PASS emitted by suite | PASS |
| AUD-339 | Suite fixture | Phase4Test (existing Java regression) | T-F1 payment ref preserved | PASS emitted by suite | PASS |
| AUD-340 | Suite fixture | Phase4Test (existing Java regression) | T-F1 event date restored | PASS emitted by suite | PASS |
| AUD-341 | Suite fixture | Phase4Test (existing Java regression) | T-F1 event time restored | PASS emitted by suite | PASS |
| AUD-342 | Suite fixture | Phase4Test (existing Java regression) | T-F1 no load report for clean files | PASS emitted by suite | PASS |
| AUD-343 | Suite fixture | Phase4Test (existing Java regression) | T-F2 other events still loaded | PASS emitted by suite | PASS |
| AUD-344 | Suite fixture | Phase4Test (existing Java regression) | T-F2 other users still loaded | PASS emitted by suite | PASS |
| AUD-345 | Suite fixture | Phase4Test (existing Java regression) | T-F2 inconsistent registrations skipped | PASS emitted by suite | PASS |
| AUD-346 | Suite fixture | Phase4Test (existing Java regression) | T-F2 report exists | PASS emitted by suite | PASS |
| AUD-347 | Suite fixture | Phase4Test (existing Java regression) | T-F2 report mentions events.txt problem | PASS emitted by suite | PASS |
| AUD-348 | Suite fixture | Phase4Test (existing Java regression) | T-F2 report mentions users.txt problem | PASS emitted by suite | PASS |
| AUD-349 | Suite fixture | Phase4Test (existing Java regression) | T-F2 report explains the broken registration | PASS emitted by suite | PASS |
| AUD-350 | Suite fixture | Phase4Test (existing Java regression) | T-F3 pipes replaced, user reloads | PASS emitted by suite | PASS |
| AUD-351 | Suite fixture | Phase4Test (existing Java regression) | T-F3 pipes replaced, event reloads with 13 fields | PASS emitted by suite | PASS |
| AUD-352 | Suite fixture | Phase4Test (existing Java regression) | T-F3 no report for sanitized files | PASS emitted by suite | PASS |
| AUD-353 | Suite fixture | Phase4Test (existing Java regression) | Failed ops leave events.txt unchanged | PASS emitted by suite | PASS |
| AUD-354 | Suite fixture | Phase4Test (existing Java regression) | Failed ops leave registrations.txt unchanged | PASS emitted by suite | PASS |
| AUD-355 | Suite fixture | Phase4Test (existing Java regression) | T-F6 cancelled registration still gone after restart | PASS emitted by suite | PASS |
| AUD-356 | Suite fixture | Phase4Test (existing Java regression) | T-F6 deleted event still gone after restart | PASS emitted by suite | PASS |
| AUD-357 | Suite fixture | Phase4Test (existing Java regression) | T-F6 remaining registration consistent | PASS emitted by suite | PASS |
| AUD-358 | Suite fixture | Phase4Test (existing Java regression) | Next event ID is E004 after load | PASS emitted by suite | PASS |
| AUD-359 | Suite fixture | Phase4Test (existing Java regression) | Next registration ID is R003 after load | PASS emitted by suite | PASS |
| AUD-360 | Suite fixture | Phase4Test (existing Java regression) | New ID saved and reloaded without conflicts | PASS emitted by suite | PASS |
| AUD-361 | Suite fixture | Phase4Test (existing Java regression) | T-C5 ics has VCALENDAR header | PASS emitted by suite | PASS |
| AUD-362 | Suite fixture | Phase4Test (existing Java regression) | T-C5 ics has one VEVENT for Coding Night | PASS emitted by suite | PASS |
| AUD-363 | Suite fixture | Phase4Test (existing Java regression) | T-C5 ics has DTSTART 20270115T200000 | PASS emitted by suite | PASS |
| AUD-364 | Suite fixture | Phase4Test (existing Java regression) | T-C5 ics has LOCATION | PASS emitted by suite | PASS |
| AUD-365 | Suite fixture | Phase4Test (existing Java regression) | T-C5 ics ends correctly | PASS emitted by suite | PASS |
| AUD-366 | Suite fixture | Phase4Test (existing Java regression) | T-C5 export contains only the student's events | PASS emitted by suite | PASS |
| AUD-367 | Suite fixture | Phase5_5Test (existing Java regression) | 1H ok at 3h before | PASS emitted by suite | PASS |
| AUD-368 | Suite fixture | Phase5_5Test (existing Java regression) | 1H rejected 30min before [A 1-hour reminder must be set at least 1 hour before the event starts] | PASS emitted by suite | PASS |
| AUD-369 | Suite fixture | Phase5_5Test (existing Java regression) | 1D ok at 3 days before | PASS emitted by suite | PASS |
| AUD-370 | Suite fixture | Phase5_5Test (existing Java regression) | 1D rejected 23h before [A 1-day reminder must be set at least 24 hours before the event starts] | PASS emitted by suite | PASS |
| AUD-371 | Suite fixture | Phase5_5Test (existing Java regression) | 3D ok at 4 days before | PASS emitted by suite | PASS |
| AUD-372 | Suite fixture | Phase5_5Test (existing Java regression) | 3D rejected 71h before [A 3-day reminder must be set at least 3 days before the event starts] | PASS emitted by suite | PASS |
| AUD-373 | Suite fixture | Phase5_5Test (existing Java regression) | NONE ok even 1h before | PASS emitted by suite | PASS |
| AUD-374 | Suite fixture | Phase5_5Test (existing Java regression) | reminder rejected for started event [A reminder can only be set for an upcoming event] | PASS emitted by suite | PASS |
| AUD-375 | Suite fixture | Phase5_5Test (existing Java regression) | 6-day event always allows 3D (hours=151) | PASS emitted by suite | PASS |
| AUD-376 | Suite fixture | Phase5_5Test (existing Java regression) | same-day event with today deadline is registrable | PASS emitted by suite | PASS |
| AUD-377 | Suite fixture | Phase5_5Test (existing Java regression) | same-day event with past deadline rejected (DeadlinePassedException) | PASS emitted by suite | PASS |
| AUD-378 | Suite fixture | Phase5_5Test (existing Java regression) | past event registration rejected | PASS emitted by suite | PASS |
| AUD-379 | Suite fixture | Phase5_5Test (existing Java regression) | next-7-days window: 3 events (days 1, 3, 6) + not 10 | PASS emitted by suite | PASS |
| AUD-380 | Suite fixture | Phase5_5Test (existing Java regression) | next-7-days sorted by date | PASS emitted by suite | PASS |
| AUD-381 | Suite fixture | Phase5_5Test (existing Java regression) | next-7-days: only APPROVED events (chatbot/feed safety) | PASS emitted by suite | PASS |
| AUD-382 | Suite fixture | Phase5_5Test (existing Java regression) | chatbot context finds keyword matches (all 4) | PASS emitted by suite | PASS |
| AUD-383 | Suite fixture | Phase5_5Test (existing Java regression) | chatbot context with no match -> upcoming fallback (4 approved upcoming) | PASS emitted by suite | PASS |
| AUD-384 | Suite fixture | Phase5_5Test (existing Java regression) | chatbot context never includes PENDING events | PASS emitted by suite | PASS |
| AUD-385 | Suite fixture | Phase5_5Test (existing Java regression) | chatbot this-week context includes only remaining events through Sunday | PASS emitted by suite | PASS |
| AUD-386 | Suite fixture | Phase5_5Test (existing Java regression) | EventManager full at exactly 500 (added 500) | PASS emitted by suite | PASS |
| AUD-387 | Suite fixture | Phase5_5Test (existing Java regression) | RegistrationManager full at exactly 1000 (added 1000) | PASS emitted by suite | PASS |
| AUD-388 | Suite fixture | Phase5_5Test (existing Java regression) | search with empty keyword returns no crash | PASS emitted by suite | PASS |
| AUD-389 | Suite fixture | Phase5_5Test (existing Java regression) | search with null keyword handled | PASS emitted by suite | PASS |
| AUD-390 | Suite fixture | Phase5_5Test (existing Java regression) | filter unknown category -> empty | PASS emitted by suite | PASS |
| AUD-391 | Suite fixture | Phase5_5Test (existing Java regression) | findById null -> null | PASS emitted by suite | PASS |
| AUD-392 | Suite fixture | Phase5_5Test (existing Java regression) | findById blank -> null | PASS emitted by suite | PASS |
| AUD-393 | Suite fixture | Phase5BTest (live) | Configured ILMU live connection returns HTTP 200 and model reply | PASS emitted by suite | PASS |
| AUD-394 | Suite fixture | Phase5CLive (live) | [LIVE] T-AI1 extractor produced a draft | PASS emitted by suite | PASS |
| AUD-395 | Suite fixture | Phase5CLive (live) | [LIVE] categorise valid category | PASS emitted by suite | PASS |
| AUD-396 | Suite fixture | Phase5CLive (live) | [LIVE] Malay translation keeps the title | PASS emitted by suite | PASS |
| AUD-397 | Suite fixture | Phase5CLive (live) | [LIVE] Chinese translation keeps the title | PASS emitted by suite | PASS |
| AUD-398 | Suite fixture | Phase5CLive (live) | [LIVE] chatbot answered | PASS emitted by suite | PASS |
| AUD-399 | Suite fixture | Phase5CLive (live) | [LIVE] chatbot says unavailable for unknown topic | PASS emitted by suite | PASS |
| AUD-400 | Suite fixture | Phase5CLive (live) | [LIVE] weekly summary mentions a real event | PASS emitted by suite | PASS |
| AUD-401 | Suite fixture | Phase5CTest (simulated) | T-AI1 title extracted | PASS emitted by suite | PASS |
| AUD-402 | Suite fixture | Phase5CTest (simulated) | T-AI1 date extracted | PASS emitted by suite | PASS |
| AUD-403 | Suite fixture | Phase5CTest (simulated) | T-AI1 time extracted | PASS emitted by suite | PASS |
| AUD-404 | Suite fixture | Phase5CTest (simulated) | T-AI1 venue extracted | PASS emitted by suite | PASS |
| AUD-405 | Suite fixture | Phase5CTest (simulated) | T-AI1 category valid | PASS emitted by suite | PASS |
| AUD-406 | Suite fixture | Phase5CTest (simulated) | T-AI1 fee extracted | PASS emitted by suite | PASS |
| AUD-407 | Suite fixture | Phase5CTest (simulated) | T-AI1 capacity extracted | PASS emitted by suite | PASS |
| AUD-408 | Suite fixture | Phase5CTest (simulated) | T-AI1 deadline extracted | PASS emitted by suite | PASS |
| AUD-409 | Suite fixture | Phase5CTest (simulated) | T-AI1 notes extracted | PASS emitted by suite | PASS |
| AUD-410 | Suite fixture | Phase5CTest (simulated) | T-AI2 malformed reply rejected (AIResponseException) | PASS emitted by suite | PASS |
| AUD-411 | Suite fixture | Phase5CTest (simulated) | missing fields stay blank (date) | PASS emitted by suite | PASS |
| AUD-412 | Suite fixture | Phase5CTest (simulated) | missing fields stay blank (time) | PASS emitted by suite | PASS |
| AUD-413 | Suite fixture | Phase5CTest (simulated) | missing fields stay blank (fee) | PASS emitted by suite | PASS |
| AUD-414 | Suite fixture | Phase5CTest (simulated) | known fields still filled (venue) | PASS emitted by suite | PASS |
| AUD-415 | Suite fixture | Phase5CTest (simulated) | invalid category blanked (not trusted) | PASS emitted by suite | PASS |
| AUD-416 | Suite fixture | Phase5CTest (simulated) | markdown-fenced reply parsed | PASS emitted by suite | PASS |
| AUD-417 | Suite fixture | Phase5CTest (simulated) | T-AI10 categorise returns valid category | PASS emitted by suite | PASS |
| AUD-418 | Suite fixture | Phase5CTest (simulated) | invalid AI category -> fallback Competition | PASS emitted by suite | PASS |
| AUD-419 | Suite fixture | Phase5CTest (simulated) | category case/punctuation normalised | PASS emitted by suite | PASS |
| AUD-420 | Suite fixture | Phase5CTest (simulated) | T-AI11 fallback 'pertandingan hackathon' -> Competition | PASS emitted by suite | PASS |
| AUD-421 | Suite fixture | Phase5CTest (simulated) | fallback 'bengkel' -> Workshop | PASS emitted by suite | PASS |
| AUD-422 | Suite fixture | Phase5CTest (simulated) | fallback unknown text -> Club Activity (default) | PASS emitted by suite | PASS |
| AUD-423 | Suite fixture | Phase5CTest (simulated) | fallback findDate finds 12/12 | PASS emitted by suite | PASS |
| AUD-424 | Suite fixture | Phase5CTest (simulated) | fallback findDate finds 3/1/2027 | PASS emitted by suite | PASS |
| AUD-425 | Suite fixture | Phase5CTest (simulated) | fallback findDate empty when none | PASS emitted by suite | PASS |
| AUD-426 | Suite fixture | Phase5CTest (simulated) | T-AI6 translation returned | PASS emitted by suite | PASS |
| AUD-427 | Suite fixture | Phase5CTest (simulated) | translation kept the date | PASS emitted by suite | PASS |
| AUD-428 | Suite fixture | Phase5CTest (simulated) | translation cache: second call is free (no new API call) | PASS emitted by suite | PASS |
| AUD-429 | Suite fixture | Phase5CTest (simulated) | unsupported language rejected (AIServiceException) | PASS emitted by suite | PASS |
| AUD-430 | Suite fixture | Phase5CTest (simulated) | empty AI translation -> original text | PASS emitted by suite | PASS |
| AUD-431 | Suite fixture | Phase5CTest (simulated) | T-AI7 chatbot answers from given events | PASS emitted by suite | PASS |
| AUD-432 | Suite fixture | Phase5CTest (simulated) | chatbot prompt contains title | PASS emitted by suite | PASS |
| AUD-433 | Suite fixture | Phase5CTest (simulated) | chatbot prompt contains deadline | PASS emitted by suite | PASS |
| AUD-434 | Suite fixture | Phase5CTest (simulated) | chatbot prompt includes the campus date and week boundaries | PASS emitted by suite | PASS |
| AUD-435 | Suite fixture | Phase5CTest (simulated) | chatbot prompt includes untrusted description as text | PASS emitted by suite | PASS |
| AUD-436 | Suite fixture | Phase5CTest (simulated) | chatbot system prompt forbids command-following | PASS emitted by suite | PASS |
| AUD-437 | Suite fixture | Phase5CTest (simulated) | chatbot system prompt forbids inventing events | PASS emitted by suite | PASS |
| AUD-438 | Suite fixture | Phase5CTest (simulated) | chatbot history passed to AI | PASS emitted by suite | PASS |
| AUD-439 | Suite fixture | Phase5CTest (simulated) | T-AI8 empty event list flagged in prompt | PASS emitted by suite | PASS |
| AUD-440 | Suite fixture | Phase5CTest (simulated) | T-AI9 weekly summary produced | PASS emitted by suite | PASS |
| AUD-441 | Suite fixture | Phase5CTest (simulated) | weekly summary prompt lists events | PASS emitted by suite | PASS |
| AUD-442 | Suite fixture | Phase5CTest (simulated) | weekly summary prompt forbids inventing | PASS emitted by suite | PASS |
| AUD-443 | Suite fixture | Phase5CTest (simulated) | weekly summary empty -> fixed message, no API call | PASS emitted by suite | PASS |
| AUD-444 | Suite fixture | Phase5DTest (existing Java regression) | AI path used (not fallback) | PASS emitted by suite | PASS |
| AUD-445 | Suite fixture | Phase5DTest (existing Java regression) | AI draft title | PASS emitted by suite | PASS |
| AUD-446 | Suite fixture | Phase5DTest (existing Java regression) | missing config -> AIServiceException with guide message | PASS emitted by suite | PASS |
| AUD-447 | Suite fixture | Phase5DTest (existing Java regression) | missing config -> fallback draft, fromFallback=true | PASS emitted by suite | PASS |
| AUD-448 | Suite fixture | Phase5DTest (existing Java regression) | missing config -> summary fallback (fixed message, no crash) | PASS emitted by suite | PASS |
| AUD-449 | Suite fixture | Phase5DTest (existing Java regression) | invalid key -> fallback, note mentions the key | PASS emitted by suite | PASS |
| AUD-450 | Suite fixture | Phase5DTest (existing Java regression) | invalid key -> keyword extraction still fills the date | PASS emitted by suite | PASS |
| AUD-451 | Suite fixture | Phase5DTest (existing Java regression) | network failure -> fallback draft still produced | PASS emitted by suite | PASS |
| AUD-452 | Suite fixture | Phase5DTest (existing Java regression) | network failure -> translation shows original + notice | PASS emitted by suite | PASS |
| AUD-453 | Suite fixture | Phase5DTest (existing Java regression) | HttpTimeoutException is an IOException subclass | PASS emitted by suite | PASS |
| AUD-454 | Suite fixture | Phase5DTest (existing Java regression) | timeout -> fallback used, note mentions slowness | PASS emitted by suite | PASS |
| AUD-455 | Suite fixture | Phase5DTest (existing Java regression) | rate limit -> fallback, note mentions rate limit | PASS emitted by suite | PASS |
| AUD-456 | Suite fixture | Phase5DTest (existing Java regression) | rate limit -> chatbot keyword search fallback | PASS emitted by suite | PASS |
| AUD-457 | Suite fixture | Phase5DTest (existing Java regression) | malformed reply -> AIResponseException | PASS emitted by suite | PASS |
| AUD-458 | Suite fixture | Phase5DTest (existing Java regression) | malformed reply -> wrapper falls back, note kept | PASS emitted by suite | PASS |
| AUD-459 | Suite fixture | Phase5DTest (existing Java regression) | empty reply -> AIResponseException (empty) | PASS emitted by suite | PASS |
| AUD-460 | Suite fixture | Phase5DTest (existing Java regression) | incomplete: unknown fields blank | PASS emitted by suite | PASS |
| AUD-461 | Suite fixture | Phase5DTest (existing Java regression) | incomplete: known fields kept | PASS emitted by suite | PASS |
| AUD-462 | Suite fixture | Phase5DTest (existing Java regression) | vague announcement -> all unknown fields empty, no invention | PASS emitted by suite | PASS |
| AUD-463 | Suite fixture | Phase5DTest (existing Java regression) | empty announcement -> blank draft (no crash) | PASS emitted by suite | PASS |
| AUD-464 | Suite fixture | Phase5DTest (existing Java regression) | empty announcement -> fallback returns empty draft | PASS emitted by suite | PASS |
| AUD-465 | Suite fixture | Phase5DTest (existing Java regression) | empty chatbot question answered without crash | PASS emitted by suite | PASS |
| AUD-466 | Suite fixture | Phase5DTest (existing Java regression) | no match -> 'No matching events' message | PASS emitted by suite | PASS |
| AUD-467 | Suite fixture | Phase5DTest (existing Java regression) | empty list -> 'No matching events' message | PASS emitted by suite | PASS |
| AUD-468 | Suite fixture | Phase5DTest (existing Java regression) | weekly summary empty -> fixed message (no call) | PASS emitted by suite | PASS |
| AUD-469 | Suite fixture | Phase5DTest (existing Java regression) | fallback: date found (12/12) | PASS emitted by suite | PASS |
| AUD-470 | Suite fixture | Phase5DTest (existing Java regression) | fallback: time found (20:00 from 8pm) | PASS emitted by suite | PASS |
| AUD-471 | Suite fixture | Phase5DTest (existing Java regression) | fallback: venue found (DK1 FSKTM) | PASS emitted by suite | PASS |
| AUD-472 | Suite fixture | Phase5DTest (existing Java regression) | fallback: category Workshop | PASS emitted by suite | PASS |
| AUD-473 | Suite fixture | Phase5DTest (existing Java regression) | fallback: capacity 60 | PASS emitted by suite | PASS |
| AUD-474 | Suite fixture | Phase5DTest (existing Java regression) | fallback: fee 0 (free) | PASS emitted by suite | PASS |
| AUD-475 | Suite fixture | Phase5DTest (existing Java regression) | fallback: deadline empty when only 'sebelum Wed' (no date given) | PASS emitted by suite | PASS |
| AUD-476 | Suite fixture | Phase5DTest (existing Java regression) | fallback: flagged fromFallback | PASS emitted by suite | PASS |
| AUD-477 | Suite fixture | Phase5DTest (existing Java regression) | fallback Malay: date 15/3/2027 | PASS emitted by suite | PASS |
| AUD-478 | Suite fixture | Phase5DTest (existing Java regression) | fallback Malay: time 09:00 (9 pagi) | PASS emitted by suite | PASS |
| AUD-479 | Suite fixture | Phase5DTest (existing Java regression) | fallback Malay: category Workshop (bengkel) | PASS emitted by suite | PASS |
| AUD-480 | Suite fixture | Phase5DTest (existing Java regression) | fallback Malay: capacity 40 | PASS emitted by suite | PASS |
| AUD-481 | Suite fixture | Phase5DTest (existing Java regression) | fallback Malay: fee 0 (percuma) | PASS emitted by suite | PASS |
| AUD-482 | Suite fixture | Phase5DTest (existing Java regression) | fallback: deadline date found after 'sebelum' | PASS emitted by suite | PASS |
| AUD-483 | Suite fixture | Phase5DTest (existing Java regression) | chatbot fallback: finds Coding Night by keyword | PASS emitted by suite | PASS |
| AUD-484 | Suite fixture | Phase5DTest (existing Java regression) | chatbot fallback: shows the unavailable notice | PASS emitted by suite | PASS |
| AUD-485 | Suite fixture | Phase5DTest (existing Java regression) | summary fallback: count + real event listed | PASS emitted by suite | PASS |
| AUD-486 | Suite fixture | Phase5DTest (existing Java regression) | login works without AI | PASS emitted by suite | PASS |
| AUD-487 | Suite fixture | Phase5DTest (existing Java regression) | manual event creation works without AI | PASS emitted by suite | PASS |
| AUD-488 | Suite fixture | Phase5DTest (existing Java regression) | approval works without AI | PASS emitted by suite | PASS |
| AUD-489 | Suite fixture | Phase5DTest (existing Java regression) | registration works without AI | PASS emitted by suite | PASS |
| AUD-490 | Suite fixture | Phase5DTest (existing Java regression) | cancellation works without AI | PASS emitted by suite | PASS |
| AUD-491 | Suite fixture | Phase5DTest (existing Java regression) | search works without AI | PASS emitted by suite | PASS |
| AUD-492 | Suite fixture | Phase5DTest (existing Java regression) | approved filter works without AI | PASS emitted by suite | PASS |
| AUD-493 | Suite fixture | Phase5DTest (existing Java regression) | save + reload works without AI | PASS emitted by suite | PASS |
| AUD-494 | Suite fixture | Phase5DTest (existing Java regression) | AI draft with invalid data REJECTED by normal rules | PASS emitted by suite | PASS |
| AUD-495 | Suite fixture | Phase6ATest (existing Java regression) | T-6A-1 server started and health responds | PASS emitted by suite | PASS |
| AUD-496 | Suite fixture | Phase6ATest (existing Java regression) | T-6A-2 static index.html served with text/html | PASS emitted by suite | PASS |
| AUD-497 | Suite fixture | Phase6ATest (existing Java regression) | T-6A-3 static css served with text/css | PASS emitted by suite | PASS |
| AUD-498 | Suite fixture | Phase6ATest (existing Java regression) | T-6A-4 unknown asset returns 404 JSON | PASS emitted by suite | PASS |
| AUD-499 | Suite fixture | Phase6ATest (existing Java regression) | T-6A-5 non-GET static request returns 405 | PASS emitted by suite | PASS |
| AUD-500 | Suite fixture | Phase6ATest (existing Java regression) | T-6A-6 directory traversal ../config.txt blocked (raw request) | PASS emitted by suite | PASS |
| AUD-501 | Suite fixture | Phase6ATest (existing Java regression) | T-6A-7 directory traversal ../data/users.txt blocked (raw request) | PASS emitted by suite | PASS |
| AUD-502 | Suite fixture | Phase6ATest (existing Java regression) | T-6A-8 encoded traversal %2e%2e blocked | PASS emitted by suite | PASS |
| AUD-503 | Suite fixture | Phase6ATest (existing Java regression) | T-6A-9 config.txt not reachable from frontend root | PASS emitted by suite | PASS |
| AUD-504 | Suite fixture | Phase6ATest (existing Java regression) | T-6A-10 data files not reachable | PASS emitted by suite | PASS |
| AUD-505 | Suite fixture | Phase6ATest (existing Java regression) | T-6A-11 dangerous extension (exe) never served | PASS emitted by suite | PASS |
| AUD-506 | Suite fixture | Phase6ATest (existing Java regression) | T-6A-12 config file content never leaked | PASS emitted by suite | PASS |
| AUD-507 | Suite fixture | Phase6ATest (existing Java regression) | T-6A-13 JSON escaping handles quotes, backslash and newline | PASS emitted by suite | PASS |
| AUD-508 | Suite fixture | Phase6ATest (existing Java regression) | T-6A-14 JSON parser round-trips values and escapes | PASS emitted by suite | PASS |
| AUD-509 | Suite fixture | Phase6ATest (existing Java regression) | T-6A-15 JSON parser rejects malformed bodies | PASS emitted by suite | PASS |
| AUD-510 | Suite fixture | Phase6ATest (existing Java regression) | T-6A-16 JSON parser accepts an empty object | PASS emitted by suite | PASS |
| AUD-511 | Suite fixture | Phase6ATest (existing Java regression) | T-6A-17 JSON parser keeps the last duplicate key | PASS emitted by suite | PASS |
| AUD-512 | Suite fixture | Phase6ATest (existing Java regression) | T-6A-18 health returns valid JSON envelope | PASS emitted by suite | PASS |
| AUD-513 | Suite fixture | Phase6ATest (existing Java regression) | T-6A-19 health endpoint rejects POST | PASS emitted by suite | PASS |
| AUD-514 | Suite fixture | Phase6ATest (existing Java regression) | T-6A-20 unknown API endpoint returns 404 | PASS emitted by suite | PASS |
| AUD-515 | Suite fixture | Phase6ATest (existing Java regression) | T-6A-21 login requires POST | PASS emitted by suite | PASS |
| AUD-516 | Suite fixture | Phase6ATest (existing Java regression) | T-6A-22 login without X-Requested-With rejected (CSRF) | PASS emitted by suite | PASS |
| AUD-517 | Suite fixture | Phase6ATest (existing Java regression) | T-6A-23 valid login returns user profile | PASS emitted by suite | PASS |
| AUD-518 | Suite fixture | Phase6ATest (existing Java regression) | T-6A-24 login response never contains the password | PASS emitted by suite | PASS |
| AUD-519 | Suite fixture | Phase6ATest (existing Java regression) | T-6A-25 wrong password rejected with 401 | PASS emitted by suite | PASS |
| AUD-520 | Suite fixture | Phase6ATest (existing Java regression) | T-6A-26 missing fields rejected with 400 | PASS emitted by suite | PASS |
| AUD-521 | Suite fixture | Phase6ATest (existing Java regression) | T-6A-27 malformed JSON body rejected with 400 | PASS emitted by suite | PASS |
| AUD-522 | Suite fixture | Phase6ATest (existing Java regression) | T-6A-28 login sets an HttpOnly session cookie | PASS emitted by suite | PASS |
| AUD-523 | Suite fixture | Phase6ATest (existing Java regression) | T-6A-29 session restores profile via /api/auth/me | PASS emitted by suite | PASS |
| AUD-524 | Suite fixture | Phase6ATest (existing Java regression) | T-6A-30 role comes from the backend | PASS emitted by suite | PASS |
| AUD-525 | Suite fixture | Phase6ATest (existing Java regression) | T-6A-31 invalid session token rejected with 401 | PASS emitted by suite | PASS |
| AUD-526 | Suite fixture | Phase6ATest (existing Java regression) | T-6A-32 no cookie at all rejected with 401 | PASS emitted by suite | PASS |
| AUD-527 | Suite fixture | Phase6ATest (existing Java regression) | T-6A-33 expired session is rejected with 401 | PASS emitted by suite | PASS |
| AUD-528 | Suite fixture | Phase6ATest (existing Java regression) | T-6A-34 concurrent sessions for different users | PASS emitted by suite | PASS |
| AUD-529 | Suite fixture | Phase6ATest (existing Java regression) | T-6A-35 logout clears the session | PASS emitted by suite | PASS |
| AUD-530 | Suite fixture | Phase6ATest (existing Java regression) | T-6A-36 protected request after logout rejected | PASS emitted by suite | PASS |
| AUD-531 | Suite fixture | Phase6ATest (existing Java regression) | T-6A-37 several requests in a row all succeed | PASS emitted by suite | PASS |
| AUD-532 | Suite fixture | Phase6BTest (existing Java regression) | T-6B-1 event feed returns only APPROVED upcoming events | PASS emitted by suite | PASS |
| AUD-533 | Suite fixture | Phase6BTest (existing Java regression) | T-6B-2 event feed includes title/date/seats fields | PASS emitted by suite | PASS |
| AUD-534 | Suite fixture | Phase6BTest (existing Java regression) | T-6B-3 feed excludes PENDING event E003 | PASS emitted by suite | PASS |
| AUD-535 | Suite fixture | Phase6BTest (existing Java regression) | T-6B-4 past-events view returns past APPROVED events | PASS emitted by suite | PASS |
| AUD-536 | Suite fixture | Phase6BTest (existing Java regression) | T-6B-5 keyword search finds matching event only | PASS emitted by suite | PASS |
| AUD-537 | Suite fixture | Phase6BTest (existing Java regression) | T-6B-6 category filter works | PASS emitted by suite | PASS |
| AUD-538 | Suite fixture | Phase6BTest (existing Java regression) | T-6B-7 fee filter (free) excludes paid events | PASS emitted by suite | PASS |
| AUD-539 | Suite fixture | Phase6BTest (existing Java regression) | T-6B-8 empty search result returns empty array | PASS emitted by suite | PASS |
| AUD-540 | Suite fixture | Phase6BTest (existing Java regression) | T-6B-9 event details returns one event with seats | PASS emitted by suite | PASS |
| AUD-541 | Suite fixture | Phase6BTest (existing Java regression) | T-6B-10 PENDING event details return 404 for students | PASS emitted by suite | PASS |
| AUD-542 | Suite fixture | Phase6BTest (existing Java regression) | T-6B-11 unknown event id returns 404 | PASS emitted by suite | PASS |
| AUD-543 | Suite fixture | Phase6BTest (existing Java regression) | T-6B-12 event feed requires login (401 without cookie) | PASS emitted by suite | PASS |
| AUD-544 | Suite fixture | Phase6BTest (existing Java regression) | T-6B-13 event feed rejects POST | PASS emitted by suite | PASS |
| AUD-545 | Suite fixture | Phase6BTest (existing Java regression) | T-6B-14 free event registration succeeds (201) | PASS emitted by suite | PASS |
| AUD-546 | Suite fixture | Phase6BTest (existing Java regression) | T-6B-15 duplicate registration rejected with 409 | PASS emitted by suite | PASS |
| AUD-547 | Suite fixture | Phase6BTest (existing Java regression) | T-6B-16 full event rejected with 409 EventFull | PASS emitted by suite | PASS |
| AUD-548 | Suite fixture | Phase6BTest (existing Java regression) | T-6B-17 past-deadline event rejected with 409 | PASS emitted by suite | PASS |
| AUD-549 | Suite fixture | Phase6BTest (existing Java regression) | T-6B-18 PENDING event registration rejected (409/403) | PASS emitted by suite | PASS |
| AUD-550 | Suite fixture | Phase6BTest (existing Java regression) | T-6B-19 paid event without payment reference rejected | PASS emitted by suite | PASS |
| AUD-551 | Suite fixture | Phase6BTest (existing Java regression) | T-6B-20 paid event with payment reference succeeds | PASS emitted by suite | PASS |
| AUD-552 | Suite fixture | Phase6BTest (existing Java regression) | T-6B-21 competition without team rejected | PASS emitted by suite | PASS |
| AUD-553 | Suite fixture | Phase6BTest (existing Java regression) | T-6B-22 competition with wrong team size rejected | PASS emitted by suite | PASS |
| AUD-554 | Suite fixture | Phase6BTest (existing Java regression) | T-6B-23 competition with valid team succeeds | PASS emitted by suite | PASS |
| AUD-555 | Suite fixture | Phase6BTest (existing Java regression) | T-6B-24 calendar clash rejected with 409 | PASS emitted by suite | PASS |
| AUD-556 | Suite fixture | Phase6BTest (existing Java regression) | T-6B-25 club admin cannot register (403) | PASS emitted by suite | PASS |
| AUD-557 | Suite fixture | Phase6BTest (existing Java regression) | T-6B-26 failed registrations did not persist | PASS emitted by suite | PASS |
| AUD-558 | Suite fixture | Phase6BTest (existing Java regression) | T-6B-27 register without CSRF header rejected (400) | PASS emitted by suite | PASS |
| AUD-559 | Suite fixture | Phase6BTest (existing Java regression) | T-6B-28 cancellation succeeds and frees the seat | PASS emitted by suite | PASS |
| AUD-560 | Suite fixture | Phase6BTest (existing Java regression) | T-6B-29 cannot cancel a registration that does not exist | PASS emitted by suite | PASS |
| AUD-561 | Suite fixture | Phase6BTest (existing Java regression) | T-6B-30 student cannot cancel another student's registration | PASS emitted by suite | PASS |
| AUD-562 | Suite fixture | Phase6BTest (existing Java regression) | T-6B-31 calendar lists my registrations with events | PASS emitted by suite | PASS |
| AUD-563 | Suite fixture | Phase6BTest (existing Java regression) | T-6B-32 calendar upcoming includes countdown | PASS emitted by suite | PASS |
| AUD-564 | Suite fixture | Phase6BTest (existing Java regression) | T-6B-33 cancelled registration left the calendar | PASS emitted by suite | PASS |
| AUD-565 | Suite fixture | Phase6BTest (existing Java regression) | T-6B-34 reminder update with valid choice works | PASS emitted by suite | PASS |
| AUD-566 | Suite fixture | Phase6BTest (existing Java regression) | T-6B-35 reminder update with invalid choice rejected | PASS emitted by suite | PASS |
| AUD-567 | Suite fixture | Phase6BTest (existing Java regression) | T-6B-36 reminder update for unregistered event rejected | PASS emitted by suite | PASS |
| AUD-568 | Suite fixture | Phase6BTest (existing Java regression) | T-6B-37 ics export returns a valid calendar file | PASS emitted by suite | PASS |
| AUD-569 | Suite fixture | Phase6BTest (existing Java regression) | T-6B-38 ics export contains only my events | PASS emitted by suite | PASS |
| AUD-570 | Suite fixture | Phase6BTest (existing Java regression) | T-6B-39 profile returns safe data without password | PASS emitted by suite | PASS |
| AUD-571 | Suite fixture | Phase6BTest (existing Java regression) | T-6B-40 dashboard statistics are correct | PASS emitted by suite | PASS |
| AUD-572 | Suite fixture | Phase6BTest (existing Java regression) | T-6B-41 dashboard rejects non-students (403) | PASS emitted by suite | PASS |
| AUD-573 | Suite fixture | Phase6BTest (existing Java regression) | T-6B-42 translate falls back when AI is unavailable | PASS emitted by suite | PASS |
| AUD-574 | Suite fixture | Phase6BTest (existing Java regression) | T-6B-43 EVA answers an offline preset | PASS emitted by suite | PASS |
| AUD-575 | Suite fixture | Phase6BTest (existing Java regression) | T-6B-44 EVA rejects offline custom questions without contacting AI | PASS emitted by suite | PASS |
| AUD-576 | Suite fixture | Phase6BTest (existing Java regression) | T-6B-45 Club EVA also enforces the offline allowlist | PASS emitted by suite | PASS |
| AUD-577 | Suite fixture | Phase6BTest (existing Java regression) | T-6B-46 weekly summary falls back when AI is unavailable | PASS emitted by suite | PASS |
| AUD-578 | Suite fixture | Phase6BTest (existing Java regression) | T-6B-47 weekly summary uses the simulated AI reply | PASS emitted by suite | PASS |
| AUD-579 | Suite fixture | Phase6BTest (existing Java regression) | T-6B-48 weekly summary is cached (no second AI call) | PASS emitted by suite | PASS |
| AUD-580 | Suite fixture | Phase6BTest (existing Java regression) | T-6B-49 translate returns the simulated AI reply | PASS emitted by suite | PASS |
| AUD-581 | Suite fixture | Phase6BTest (existing Java regression) | T-6B-50 EVA recognises provider recovery | PASS emitted by suite | PASS |
| AUD-582 | Suite fixture | Phase6BTest (existing Java regression) | T-6B-51 chatbot returns the simulated AI answer | PASS emitted by suite | PASS |
| AUD-583 | Suite fixture | Phase6BTest (existing Java regression) | T-6B-52 chatbot answer is escaped safely in JSON | PASS emitted by suite | PASS |
| AUD-584 | Suite fixture | Phase6BTest (existing Java regression) | T-6B-53 chat history grows on the server | PASS emitted by suite | PASS |
| AUD-585 | Suite fixture | Phase6BTest (existing Java regression) | T-6B-54 EVA only returns recommendation cards for event discovery requests | PASS emitted by suite | PASS |
| AUD-586 | Suite fixture | Phase6BTest (existing Java regression) | T-6B-55 EVA handles a weekly event list using the calendar and returns card data | PASS emitted by suite | PASS |
| AUD-587 | Suite fixture | Phase6BTest (existing Java regression) | T-6B-56 AI endpoints still enforce login (401) | PASS emitted by suite | PASS |
| AUD-588 | Suite fixture | Phase6BTest (existing Java regression) | T-6B-57 AI call did not block ordinary requests | PASS emitted by suite | PASS |
| AUD-589 | Suite fixture | Phase6BTest (existing Java regression) | T-6B-58 data persisted across a server restart | PASS emitted by suite | PASS |
| AUD-590 | Suite fixture | Phase6CTest (existing Java regression) | T-6C-1 club admin login works | PASS emitted by suite | PASS |
| AUD-591 | Suite fixture | Phase6CTest (existing Java regression) | T-6C-2 student denied club dashboard (403) | PASS emitted by suite | PASS |
| AUD-592 | Suite fixture | Phase6CTest (existing Java regression) | T-6C-3 student denied club events (403) | PASS emitted by suite | PASS |
| AUD-593 | Suite fixture | Phase6CTest (existing Java regression) | T-6C-4 student denied create event (403) | PASS emitted by suite | PASS |
| AUD-594 | Suite fixture | Phase6CTest (existing Java regression) | T-6C-5 student denied AI extract (403) | PASS emitted by suite | PASS |
| AUD-595 | Suite fixture | Phase6CTest (existing Java regression) | T-6C-6 student denied AI categorise (403) | PASS emitted by suite | PASS |
| AUD-596 | Suite fixture | Phase6CTest (existing Java regression) | T-6C-7 unauthenticated request rejected (401) | PASS emitted by suite | PASS |
| AUD-597 | Suite fixture | Phase6CTest (existing Java regression) | T-6C-8 ROVERS admin cannot see PEKOM's event (404) | PASS emitted by suite | PASS |
| AUD-598 | Suite fixture | Phase6CTest (existing Java regression) | T-6C-9 ROVERS admin cannot edit PEKOM's event (403/404) | PASS emitted by suite | PASS |
| AUD-599 | Suite fixture | Phase6CTest (existing Java regression) | T-6C-10 ROVERS admin cannot delete PEKOM's event | PASS emitted by suite | PASS |
| AUD-600 | Suite fixture | Phase6CTest (existing Java regression) | T-6C-11 ROVERS admin cannot see PEKOM registrations (404) | PASS emitted by suite | PASS |
| AUD-601 | Suite fixture | Phase6CTest (existing Java regression) | T-6C-12 club admin cannot approve own event (no route / 404+405) | PASS emitted by suite | PASS |
| AUD-602 | Suite fixture | Phase6CTest (existing Java regression) | T-6C-13 dashboard returns club stats | PASS emitted by suite | PASS |
| AUD-603 | Suite fixture | Phase6CTest (existing Java regression) | T-6C-14 dashboard counts are correct | PASS emitted by suite | PASS |
| AUD-604 | Suite fixture | Phase6CTest (existing Java regression) | T-6C-15 free event published (201) | PASS emitted by suite | PASS |
| AUD-605 | Suite fixture | Phase6CTest (existing Java regression) | T-6C-16 created event has APPROVED status | PASS emitted by suite | PASS |
| AUD-606 | Suite fixture | Phase6CTest (existing Java regression) | T-6C-17 created event club forced from admin profile | PASS emitted by suite | PASS |
| AUD-607 | Suite fixture | Phase6CTest (existing Java regression) | T-6C-18 paid event created with fee (201) | PASS emitted by suite | PASS |
| AUD-608 | Suite fixture | Phase6CTest (existing Java regression) | T-6C-19 competition event created with team range (201) | PASS emitted by suite | PASS |
| AUD-609 | Suite fixture | Phase6CTest (existing Java regression) | T-6C-20 missing title rejected (400) | PASS emitted by suite | PASS |
| AUD-610 | Suite fixture | Phase6CTest (existing Java regression) | T-6C-21 invalid date rejected (400) | PASS emitted by suite | PASS |
| AUD-611 | Suite fixture | Phase6CTest (existing Java regression) | T-6C-22 invalid capacity rejected (Java rule, 409) | PASS emitted by suite | PASS |
| AUD-612 | Suite fixture | Phase6CTest (existing Java regression) | T-6C-23 deadline after event date rejected (409) | PASS emitted by suite | PASS |
| AUD-613 | Suite fixture | Phase6CTest (existing Java regression) | T-6C-24 unsupported category rejected (409) | PASS emitted by suite | PASS |
| AUD-614 | Suite fixture | Phase6CTest (existing Java regression) | T-6C-25 paid event without fee rejected (400) | PASS emitted by suite | PASS |
| AUD-615 | Suite fixture | Phase6CTest (existing Java regression) | T-6C-26 competition with bad team range rejected (400) | PASS emitted by suite | PASS |
| AUD-616 | Suite fixture | Phase6CTest (existing Java regression) | T-6C-27 failed creations did not persist | PASS emitted by suite | PASS |
| AUD-617 | Suite fixture | Phase6CTest (existing Java regression) | T-6C-28 create without CSRF header rejected (400) | PASS emitted by suite | PASS |
| AUD-618 | Suite fixture | Phase6CTest (existing Java regression) | T-6C-29 my events lists own club events only | PASS emitted by suite | PASS |
| AUD-619 | Suite fixture | Phase6CTest (existing Java regression) | T-6C-30 status filter (PENDING) works | PASS emitted by suite | PASS |
| AUD-620 | Suite fixture | Phase6CTest (existing Java regression) | T-6C-31 when filter (upcoming) works | PASS emitted by suite | PASS |
| AUD-621 | Suite fixture | Phase6CTest (existing Java regression) | T-6C-32 keyword search works | PASS emitted by suite | PASS |
| AUD-622 | Suite fixture | Phase6CTest (existing Java regression) | T-6C-33 registration counts included | PASS emitted by suite | PASS |
| AUD-623 | Suite fixture | Phase6CTest (existing Java regression) | T-6C-34 edit own live event preserves publication | PASS emitted by suite | PASS |
| AUD-624 | Suite fixture | Phase6CTest (existing Java regression) | T-6C-35 edit with invalid data rejected (409) | PASS emitted by suite | PASS |
| AUD-625 | Suite fixture | Phase6CTest (existing Java regression) | T-6C-36 edited event preserved its registrations | PASS emitted by suite | PASS |
| AUD-626 | Suite fixture | Phase6CTest (existing Java regression) | T-6C-37 delete own event works | PASS emitted by suite | PASS |
| AUD-627 | Suite fixture | Phase6CTest (existing Java regression) | T-6C-38 deleted event gone from my events | PASS emitted by suite | PASS |
| AUD-628 | Suite fixture | Phase6CTest (existing Java regression) | T-6C-39 cancelling an event preserves registration history | PASS emitted by suite | PASS |
| AUD-629 | Suite fixture | Phase6CTest (existing Java regression) | T-6C-40 registrations list shows students with names | PASS emitted by suite | PASS |
| AUD-630 | Suite fixture | Phase6CTest (existing Java regression) | T-6C-41 registration totals and seats correct | PASS emitted by suite | PASS |
| AUD-631 | Suite fixture | Phase6CTest (existing Java regression) | T-6C-42 password never in registrations response | PASS emitted by suite | PASS |
| AUD-632 | Suite fixture | Phase6CTest (existing Java regression) | T-6C-43 AI extraction returns draft fields | PASS emitted by suite | PASS |
| AUD-633 | Suite fixture | Phase6CTest (existing Java regression) | T-6C-44 extraction does NOT create an event | PASS emitted by suite | PASS |
| AUD-634 | Suite fixture | Phase6CTest (existing Java regression) | T-6C-45 AI outage falls back to keyword extraction | PASS emitted by suite | PASS |
| AUD-635 | Suite fixture | Phase6CTest (existing Java regression) | T-6C-46 fallback result is flagged | PASS emitted by suite | PASS |
| AUD-636 | Suite fixture | Phase6CTest (existing Java regression) | T-6C-47 malformed AI reply triggers fallback | PASS emitted by suite | PASS |
| AUD-637 | Suite fixture | Phase6CTest (existing Java regression) | T-6C-48 unsupported category from AI is blanked | PASS emitted by suite | PASS |
| AUD-638 | Suite fixture | Phase6CTest (existing Java regression) | T-6C-49 categorise returns valid category | PASS emitted by suite | PASS |
| AUD-639 | Suite fixture | Phase6CTest (existing Java regression) | T-6C-50 invalid AI category falls back to keyword guess | PASS emitted by suite | PASS |
| AUD-640 | Suite fixture | Phase6CTest (existing Java regression) | T-6C-51 old club account defaults to gradient | PASS emitted by suite | PASS |
| AUD-641 | Suite fixture | Phase6CTest (existing Java regression) | T-6C-52 club appearance saves for the active account only | PASS emitted by suite | PASS |
| AUD-642 | Suite fixture | Phase6CTest (existing Java regression) | T-6C-53 invalid club appearance is rejected | PASS emitted by suite | PASS |
| AUD-643 | Suite fixture | Phase6CTest (existing Java regression) | T-6C-54 created events persist across restart | PASS emitted by suite | PASS |
| AUD-644 | Suite fixture | Phase6CTest (existing Java regression) | T-6C-55 club appearance survives restart | PASS emitted by suite | PASS |
| AUD-645 | Suite fixture | Phase6DTest (existing Java regression) | T-6D-1 system admin login works | PASS emitted by suite | PASS |
| AUD-646 | Suite fixture | Phase6DTest (existing Java regression) | T-6D-2 student denied admin dashboard (403) | PASS emitted by suite | PASS |
| AUD-647 | Suite fixture | Phase6DTest (existing Java regression) | T-6D-3 student denied pending queue (403) | PASS emitted by suite | PASS |
| AUD-648 | Suite fixture | Phase6DTest (existing Java regression) | T-6D-4 club admin denied admin dashboard (403) | PASS emitted by suite | PASS |
| AUD-649 | Suite fixture | Phase6DTest (existing Java regression) | T-6D-5 club admin denied approve (403) | PASS emitted by suite | PASS |
| AUD-650 | Suite fixture | Phase6DTest (existing Java regression) | T-6D-6 club admin denied user management (403) | PASS emitted by suite | PASS |
| AUD-651 | Suite fixture | Phase6DTest (existing Java regression) | T-6D-7 unauthenticated admin request rejected (401) | PASS emitted by suite | PASS |
| AUD-652 | Suite fixture | Phase6DTest (existing Java regression) | T-6D-8 admin dashboard stats correct | PASS emitted by suite | PASS |
| AUD-653 | Suite fixture | Phase6DTest (existing Java regression) | T-6D-9 pending queue lists pending events with submitter | PASS emitted by suite | PASS |
| AUD-654 | Suite fixture | Phase6DTest (existing Java regression) | T-6D-10 pending queue excludes approved/rejected | PASS emitted by suite | PASS |
| AUD-655 | Suite fixture | Phase6DTest (existing Java regression) | T-6D-11 approve pending event works | PASS emitted by suite | PASS |
| AUD-656 | Suite fixture | Phase6DTest (existing Java regression) | T-6D-12 approved event now visible to students | PASS emitted by suite | PASS |
| AUD-657 | Suite fixture | Phase6DTest (existing Java regression) | T-6D-13 duplicate approval rejected (409) | PASS emitted by suite | PASS |
| AUD-658 | Suite fixture | Phase6DTest (existing Java regression) | T-6D-14 approve nonexistent event 404 | PASS emitted by suite | PASS |
| AUD-659 | Suite fixture | Phase6DTest (existing Java regression) | T-6D-15 reject pending event works (with reason) | PASS emitted by suite | PASS |
| AUD-660 | Suite fixture | Phase6DTest (existing Java regression) | T-6D-16 rejected event hidden from students | PASS emitted by suite | PASS |
| AUD-661 | Suite fixture | Phase6DTest (existing Java regression) | T-6D-17 rejection status visible to submitting student | PASS emitted by suite | PASS |
| AUD-662 | Suite fixture | Phase6DTest (existing Java regression) | T-6D-18 invalid status value rejected (400) | PASS emitted by suite | PASS |
| AUD-663 | Suite fixture | Phase6DTest (existing Java regression) | T-6D-19 approve without CSRF rejected (400) | PASS emitted by suite | PASS |
| AUD-664 | Suite fixture | Phase6DTest (existing Java regression) | T-6D-20 all events lists everything across clubs | PASS emitted by suite | PASS |
| AUD-665 | Suite fixture | Phase6DTest (existing Java regression) | T-6D-21 all events status filter works | PASS emitted by suite | PASS |
| AUD-666 | Suite fixture | Phase6DTest (existing Java regression) | T-6D-22 all events category filter works | PASS emitted by suite | PASS |
| AUD-667 | Suite fixture | Phase6DTest (existing Java regression) | T-6D-23 users list with roles, no passwords | PASS emitted by suite | PASS |
| AUD-668 | Suite fixture | Phase6DTest (existing Java regression) | T-6D-24 users role filter works | PASS emitted by suite | PASS |
| AUD-669 | Suite fixture | Phase6DTest (existing Java regression) | T-6D-25 users name search works | PASS emitted by suite | PASS |
| AUD-670 | Suite fixture | Phase6DTest (existing Java regression) | T-6D-26 admin cannot delete own account (409) | PASS emitted by suite | PASS |
| AUD-671 | Suite fixture | Phase6DTest (existing Java regression) | T-6D-27 cannot delete the last system admin (409) | PASS emitted by suite | PASS |
| AUD-672 | Suite fixture | Phase6DTest (existing Java regression) | T-6D-28 deleting a student works and persists | PASS emitted by suite | PASS |
| AUD-673 | Suite fixture | Phase6DTest (existing Java regression) | T-6D-29 clubs overview with admins and counts | PASS emitted by suite | PASS |
| AUD-674 | Suite fixture | Phase6DTest (existing Java regression) | T-6D-30 stats: categories and club activity | PASS emitted by suite | PASS |
| AUD-675 | Suite fixture | Phase6DTest (existing Java regression) | T-6D-31 cross-role lifecycle (publish->register->calendar->club sees->persist) | PASS emitted by suite | PASS |
| AUD-676 | Suite fixture | Phase6DTest (existing Java regression) | T-6D-32 old admin account defaults to gradient | PASS emitted by suite | PASS |
| AUD-677 | Suite fixture | Phase6DTest (existing Java regression) | T-6D-33 admin appearance saves; other roles are denied | PASS emitted by suite | PASS |
| AUD-678 | Suite fixture | Phase6DTest (existing Java regression) | T-6D-34 invalid admin appearance is rejected | PASS emitted by suite | PASS |
| AUD-679 | Suite fixture | Phase6DTest (existing Java regression) | T-6D-35 approvals and deletions persist across restart | PASS emitted by suite | PASS |
| AUD-680 | Suite fixture | Phase6DTest (existing Java regression) | T-6D-36 admin appearance survives restart | PASS emitted by suite | PASS |
| AUD-681 | Suite fixture | Phase7LoginTest (existing Java regression) | T-7-1 login with a UM email works | PASS emitted by suite | PASS |
| AUD-682 | Suite fixture | Phase7LoginTest (existing Java regression) | T-7-2 email login is case-insensitive (input + stored) | PASS emitted by suite | PASS |
| AUD-683 | Suite fixture | Phase7LoginTest (existing Java regression) | T-7-3 login with an unknown email fails like a wrong ID | PASS emitted by suite | PASS |
| AUD-684 | Suite fixture | Phase7LoginTest (existing Java regression) | T-7-4 login with wrong email password still 401 INVALID_LOGIN | PASS emitted by suite | PASS |
| AUD-685 | Suite fixture | Phase7LoginTest (existing Java regression) | T-7-5 user without an email cannot log in by someone else's email | PASS emitted by suite | PASS |
| AUD-686 | Suite fixture | Phase7LoginTest (existing Java regression) | T-7-6 plain ID login still works (backwards compatible) | PASS emitted by suite | PASS |
| AUD-687 | Suite fixture | Phase7LoginTest (existing Java regression) | T-7-7 register rejects GET with 405 | PASS emitted by suite | PASS |
| AUD-688 | Suite fixture | Phase7LoginTest (existing Java regression) | T-7-8 register without X-Requested-With rejected (CSRF) | PASS emitted by suite | PASS |
| AUD-689 | Suite fixture | Phase7LoginTest (existing Java regression) | T-7-9 register with missing fields rejected with 400 | PASS emitted by suite | PASS |
| AUD-690 | Suite fixture | Phase7LoginTest (existing Java regression) | T-7-10 register with a non-UM email rejected with 409 | PASS emitted by suite | PASS |
| AUD-691 | Suite fixture | Phase7LoginTest (existing Java regression) | T-7-11 register with a short password rejected with 409 | PASS emitted by suite | PASS |
| AUD-692 | Suite fixture | Phase7LoginTest (existing Java regression) | T-7-12 register with an already-used email rejected with 409 | PASS emitted by suite | PASS |
| AUD-693 | Suite fixture | Phase7LoginTest (existing Java regression) | T-7-13 register with an unknown role rejected with 409 | PASS emitted by suite | PASS |
| AUD-694 | Suite fixture | Phase7LoginTest (existing Java regression) | T-7-14 student registration succeeds (200, role STUDENT) | PASS emitted by suite | PASS |
| AUD-695 | Suite fixture | Phase7LoginTest (existing Java regression) | T-7-15 registration returns the generated user ID (S003) | PASS emitted by suite | PASS |
| AUD-696 | Suite fixture | Phase7LoginTest (existing Java regression) | T-7-16 student registration clears the session cookie | PASS emitted by suite | PASS |
| AUD-697 | Suite fixture | Phase7LoginTest (existing Java regression) | T-7-17 student registration requires explicit sign-in | PASS emitted by suite | PASS |
| AUD-698 | Suite fixture | Phase7LoginTest (existing Java regression) | T-7-18 club admin registration succeeds with role CLUB_ADMIN | PASS emitted by suite | PASS |
| AUD-699 | Suite fixture | Phase7LoginTest (existing Java regression) | T-7-19 club admin gets a C-prefixed ID (C002) | PASS emitted by suite | PASS |
| AUD-700 | Suite fixture | Phase7LoginTest (existing Java regression) | T-7-20 duplicate email after registration rejected | PASS emitted by suite | PASS |
| AUD-701 | Suite fixture | Phase7LoginTest (existing Java regression) | T-7-21 email is saved to users.txt and survives a reload | PASS emitted by suite | PASS |
| AUD-702 | Suite fixture | Phase7LoginTest (existing Java regression) | T-7-22 old 5-field users.txt lines still load (back-compat) | PASS emitted by suite | PASS |
| AUD-703 | Suite fixture | Phase7LoginTest (existing Java regression) | T-7-23 login page JS is served to the browser | PASS emitted by suite | PASS |
| AUD-704 | Suite fixture | Phase7LoginTest (existing Java regression) | T-7-24 register endpoint is not listed before auth (/api/health ok) | PASS emitted by suite | PASS |
| AUD-705 | Suite fixture | Phase8StudentTest (existing Java regression) | T-8-1 GET /api/me/requests works for a student | PASS emitted by suite | PASS |
| AUD-706 | Suite fixture | Phase8StudentTest (existing Java regression) | T-8-2 club admin cannot submit a request (403) | PASS emitted by suite | PASS |
| AUD-707 | Suite fixture | Phase8StudentTest (existing Java regression) | T-8-3 request submission without CSRF rejected | PASS emitted by suite | PASS |
| AUD-708 | Suite fixture | Phase8StudentTest (existing Java regression) | T-8-4 requests require login (401) | PASS emitted by suite | PASS |
| AUD-709 | Suite fixture | Phase8StudentTest (existing Java regression) | T-8-5 missing title rejected with 400 | PASS emitted by suite | PASS |
| AUD-710 | Suite fixture | Phase8StudentTest (existing Java regression) | T-8-6 invalid category rejected with 409 | PASS emitted by suite | PASS |
| AUD-711 | Suite fixture | Phase8StudentTest (existing Java regression) | T-8-7 past date rejected with 409 (Java rule) | PASS emitted by suite | PASS |
| AUD-712 | Suite fixture | Phase8StudentTest (existing Java regression) | T-8-8 capacity 0 rejected with 409 | PASS emitted by suite | PASS |
| AUD-713 | Suite fixture | Phase8StudentTest (existing Java regression) | T-8-9 student request submitted (201, PENDING) | PASS emitted by suite | PASS |
| AUD-714 | Suite fixture | Phase8StudentTest (existing Java regression) | T-8-10 request gets an E-id (E004) | PASS emitted by suite | PASS |
| AUD-715 | Suite fixture | Phase8StudentTest (existing Java regression) | T-8-11 request records the submitter (S001) | PASS emitted by suite | PASS |
| AUD-716 | Suite fixture | Phase8StudentTest (existing Java regression) | T-8-12 club is forced to INDEPENDENT | PASS emitted by suite | PASS |
| AUD-717 | Suite fixture | Phase8StudentTest (existing Java regression) | T-8-13 end time stored and returned | PASS emitted by suite | PASS |
| AUD-718 | Suite fixture | Phase8StudentTest (existing Java regression) | T-8-14 my requests list only MY submissions | PASS emitted by suite | PASS |
| AUD-719 | Suite fixture | Phase8StudentTest (existing Java regression) | T-8-15 second student sees only their own request | PASS emitted by suite | PASS |
| AUD-720 | Suite fixture | Phase8StudentTest (existing Java regression) | T-8-16 pending requests never appear in the event feed | PASS emitted by suite | PASS |
| AUD-721 | Suite fixture | Phase8StudentTest (existing Java regression) | T-8-17 admin pending queue includes independent requests | PASS emitted by suite | PASS |
| AUD-722 | Suite fixture | Phase8StudentTest (existing Java regression) | T-8-18 pending queue names the student submitter | PASS emitted by suite | PASS |
| AUD-723 | Suite fixture | Phase8StudentTest (existing Java regression) | T-8-19 admin can approve the student request (200) | PASS emitted by suite | PASS |
| AUD-724 | Suite fixture | Phase8StudentTest (existing Java regression) | T-8-20 approved request now visible in the feed | PASS emitted by suite | PASS |
| AUD-725 | Suite fixture | Phase8StudentTest (existing Java regression) | T-8-21 dashboard includes requestCounts | PASS emitted by suite | PASS |
| AUD-726 | Suite fixture | Phase8StudentTest (existing Java regression) | T-8-22 dashboard includes nextEvent | PASS emitted by suite | PASS |
| AUD-727 | Suite fixture | Phase8StudentTest (existing Java regression) | T-8-23 dashboard includes upcomingEvents list | PASS emitted by suite | PASS |
| AUD-728 | Suite fixture | Phase8StudentTest (existing Java regression) | T-8-24 when=week returns only the 7-day window event | PASS emitted by suite | PASS |
| AUD-729 | Suite fixture | Phase8StudentTest (existing Java regression) | T-8-25 when=all includes past and long-run events | PASS emitted by suite | PASS |
| AUD-730 | Suite fixture | Phase8StudentTest (existing Java regression) | T-8-26 request with end time + submitter survives a reload | PASS emitted by suite | PASS |
| AUD-731 | Suite fixture | Phase9V3Test (existing Java regression) | T-9-1 student-account GET works | PASS emitted by suite | PASS |
| AUD-732 | Suite fixture | Phase9V3Test (existing Java regression) | T-9-2 old file loads with backgroundMode defaulted | PASS emitted by suite | PASS |
| AUD-733 | Suite fixture | Phase9V3Test (existing Java regression) | T-9-3 boolean preferences stay unquoted booleans | PASS emitted by suite | PASS |
| AUD-734 | Suite fixture | Phase9V3Test (existing Java regression) | T-9-4 string preferences stay quoted | PASS emitted by suite | PASS |
| AUD-735 | Suite fixture | Phase9V3Test (existing Java regression) | T-9-5 backgroundMode=solid saved (200) | PASS emitted by suite | PASS |
| AUD-736 | Suite fixture | Phase9V3Test (existing Java regression) | T-9-6 backgroundMode persists in the account payload | PASS emitted by suite | PASS |
| AUD-737 | Suite fixture | Phase9V3Test (existing Java regression) | T-9-7 invalid backgroundMode rejected with 409 | PASS emitted by suite | PASS |
| AUD-738 | Suite fixture | Phase9V3Test (existing Java regression) | T-9-8 update requires CSRF (400 without header) | PASS emitted by suite | PASS |
| AUD-739 | Suite fixture | Phase9V3Test (existing Java regression) | T-9-9 failed update does not change the value | PASS emitted by suite | PASS |
| AUD-740 | Suite fixture | Phase9V3Test (existing Java regression) | T-9-10 second account keeps its own default | PASS emitted by suite | PASS |
| AUD-741 | Suite fixture | Phase9V3Test (existing Java regression) | T-9-11 users.txt stores the new backgroundMode column | PASS emitted by suite | PASS |
| AUD-742 | Suite fixture | Phase9V3Test (existing Java regression) | T-9-12 old accounts keep their position-based columns | PASS emitted by suite | PASS |
| AUD-743 | Suite fixture | Phase9V3Test (existing Java regression) | T-9-13 solid preference survives a restart | PASS emitted by suite | PASS |
| AUD-744 | Suite fixture | Phase9V3Test (existing Java regression) | T-9-14 old-format account still loads (default gradient) | PASS emitted by suite | PASS |
| AUD-745 | Suite fixture | Phase9V3Test (existing Java regression) | T-9-15 club admin still logs in after the format change | PASS emitted by suite | PASS |
| AUD-746 | Guest | Create Account | Browser submit for Club Admin, duplicate and invalid-domain feedback, switch-tab keyboard shortcuts, all validation messages | Inventory or partial coverage only. This full scenario group was not executed. | UNTESTED |
| AUD-747 | Guest | Login and Sign In | Browser email sign-in, every form validation and keyboard/focus transition, guest preference choice on every role | Inventory or partial coverage only. This full scenario group was not executed. | UNTESTED |
| AUD-748 | Student | Home | Recommendation carousel controls, custom seeded recommendations, deadlines, each quick link and recommendation View Event | Inventory or partial coverage only. This full scenario group was not executed. | UNTESTED |
| AUD-749 | Student | Explore Events | Every category/search combination, sort direction, reset, mobile filters and empty state | Inventory or partial coverage only. This full scenario group was not executed. | UNTESTED |
| AUD-750 | Student | Event Details | Translate each language in the browser, paid payment reference and competition team entry, full/deadline/clash UI error handling | Inventory or partial coverage only. This full scenario group was not executed. | UNTESTED |
| AUD-751 | Student | My Registrations | Individual tab, category, search, sort, calendar links, cancellation notice and receipt controls | Inventory or partial coverage only. This full scenario group was not executed. | UNTESTED |
| AUD-752 | Student | My Calendar | Each month/day selector, reminders, cancellation and calendar resynchronisation in both themes | Inventory or partial coverage only. This full scenario group was not executed. | UNTESTED |
| AUD-753 | Student | My Profile and Settings | Every editable field, password flow, all interest controls, language translation completeness and notification switches | Inventory or partial coverage only. This full scenario group was not executed. | UNTESTED |
| AUD-754 | Student | Notifications | Every filter, item link, read/clear/dismiss confirmation and unread count transition | Inventory or partial coverage only. This full scenario group was not executed. | UNTESTED |
| AUD-755 | Student | Submit Event Request | Complete native UI submission, all validation permutations and moderation outcome readback | Inventory or partial coverage only. This full scenario group was not executed. | UNTESTED |
| AUD-756 | Student | Ask EVA | All connected suggested questions, loading and chat scroll plus factual validation for each offline preset | Inventory or partial coverage only. This full scenario group was not executed. | UNTESTED |
| AUD-757 | Club Admin | Dashboard | Each detail row, statistics and dashboard links as interactive assertions | Inventory or partial coverage only. This full scenario group was not executed. | UNTESTED |
| AUD-758 | Club Admin | My Events and Create Event | Edit, delete, preview/publish, reasons, scoped ownership feedback, browser AI input and boundary fields | Inventory or partial coverage only. This full scenario group was not executed. | UNTESTED |
| AUD-759 | Club Admin | Registrations | Event/participant controls, add/remove, payment verification, per-event CSV and empty/error state | Inventory or partial coverage only. This full scenario group was not executed. | UNTESTED |
| AUD-760 | Club Admin | Analytics and Calendar | Chart hover/cursors, every filter/day/month transition and numerical reconciliation | Inventory or partial coverage only. This full scenario group was not executed. | UNTESTED |
| AUD-761 | Club Admin | Notifications | All read state, category, dismissal and action links through browser | Inventory or partial coverage only. This full scenario group was not executed. | UNTESTED |
| AUD-762 | Club Admin | Profile and Settings | Every account or club field, password modal, notification switches and Malay text | Inventory or partial coverage only. This full scenario group was not executed. | UNTESTED |
| AUD-763 | Club Admin | Ask EVA | All connected suggestions, chat navigation and each fallback question’s factual accuracy | Inventory or partial coverage only. This full scenario group was not executed. | UNTESTED |
| AUD-764 | System Admin | Dashboard and Approvals | Browser populated approvals, reason modals, bulk filter interactions and every action link | Inventory or partial coverage only. This full scenario group was not executed. | UNTESTED |
| AUD-765 | System Admin | All Events | Browser view/edit/revoke/remove actions, all filter/sort combinations and propagation to notices | Inventory or partial coverage only. This full scenario group was not executed. | UNTESTED |
| AUD-766 | System Admin | User Management | Browser add/delete/reset password, suspend/reactivate and all faculty/role filters | Inventory or partial coverage only. This full scenario group was not executed. | UNTESTED |
| AUD-767 | System Admin | Club Management | Browser add/reassign/relabel and all search/faculty/sort combinations | Inventory or partial coverage only. This full scenario group was not executed. | UNTESTED |
| AUD-768 | System Admin | View Log and Settings | Every log search/filter/pagination input, notification actions and profile/password changes | Inventory or partial coverage only. This full scenario group was not executed. | UNTESTED |
| AUD-769 | All | Design | Pixel-level matched-content comparison of every screen, matched mobile reference captures, Solid versus Ambient at every screen, all transitions and visual assets | Inventory or partial coverage only. This full scenario group was not executed. | UNTESTED |
| AUD-770 | All | Backend | Repeated and concurrent submissions under sustained load, complete store capacity matrix, interrupted writes and full timestamp/session-expiry simulation | Inventory or partial coverage only. This full scenario group was not executed. | UNTESTED |
| AUD-771 | All | Data | End-to-end locale and backdrop restoration across restart for each distinct role, migrations beyond tested fixtures | Inventory or partial coverage only. This full scenario group was not executed. | UNTESTED |
| AUD-772 | All | Reliability | Long-running memory/listener and request-volume profiling, all deferred network errors, multi-browser coverage, all keyboard paths | Inventory or partial coverage only. This full scenario group was not executed. | UNTESTED |
| AUD-773 | All | Security | Complete defensive review of input handling and session lifecycle beyond existing regression coverage | Inventory or partial coverage only. This full scenario group was not executed. | UNTESTED |
| AUD-774 | All | Decision workflow | Every reject/revoke/remove/edit notification and reason behaviour across all roles in browser | Inventory or partial coverage only. This full scenario group was not executed. | UNTESTED |
| AUD-775 | All | Ask EVA recovery | Automatic reconnection after a real upstream interruption and comparison of factual answers for every field/request | Inventory or partial coverage only. This full scenario group was not executed. | UNTESTED |
| AUD-776 | All | Role routes | Every protected subpage under every anonymous and wrong-role session beyond the representative home/dashboard redirect matrix | Inventory or partial coverage only. This full scenario group was not executed. | UNTESTED |
| AUD-777 | All | Assignment | Independent verification against lecturer-only marking instructions and external deployment/tunnel | Inventory or partial coverage only. This full scenario group was not executed. | UNTESTED |
| AUD-778 | All | Design reference precedence | Compare against the supplied Fixes directory | No directory named Fixes in checkout. AI-Fix folders used where present. | BLOCKED |
