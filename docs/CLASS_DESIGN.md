# CLASS_DESIGN.md — Java Classes, Attributes, Methods and Inheritance

Every class below is **one `.java` file**, named exactly as shown, in the package
`campuspulse.<sub>` (see ARCHITECTURE.md). Fields are private where possible with
simple getters/setters (not all listed — obvious accessors are implied).
Types are simple: `String`, `int`, `double`, `LocalDate`/`LocalTime` (java.time, not a
Collection, and taught-friendly). "When created" refers to the phases in TASKS.md.

## 1. Inheritance hierarchies (two)

```
User (abstract)                     Event (abstract)
 ├── Student                        ├── FreeEvent
 ├── ClubAdmin                      ├── PaidEvent
 └── SystemAdmin                    └── CompetitionEvent

CampusPulseException (extends Exception)
 └── InvalidLoginException, UnauthorizedActionException,
     InvalidEventDataException, EventFullException,
     DeadlinePassedException, DuplicateRegistrationException,
     EventNotFoundException, EventClashException,
     StorageFullException, InvalidFileFormatException,
     AIServiceException, AIResponseException
```

Polymorphism demonstrations required by the brief:
- `EventManager.registerStudent()` calls `event.validateRegistration(...)`
  without knowing the subclass; each subclass runs its own rules.
- The UI builds the menu via `user.getMenuItems()`; each role returns its own items.
- `FileManager` creates the right subclass from the first field of each file line
  (`STU`→Student, `CLUB`→ClubAdmin, `SYS`→SystemAdmin, `FREE`/`PAID`/`COMP`→event types).

## 2. Exception classes (Phase 2, package `campuspulse.exception`)

All extend `CampusPulseException` (which extends `Exception` — checked, so callers must
handle them) and only define two constructors:

```java
public EventFullException(String message) { super(message); }          // typical
public EventFullException()              { this("Event is full"); }    // default msg
```

| Class | Default message example |
|---|---|
| `CampusPulseException` | parent only |
| `InvalidLoginException` | "Wrong ID or password" |
| `UnauthorizedActionException` | "You are not allowed to do this action" |
| `InvalidEventDataException` | "Event data is invalid" |
| `EventFullException` | "Event is full" |
| `DeadlinePassedException` | "Registration deadline has passed" |
| `DuplicateRegistrationException` | "You are already registered for this event" |
| `EventNotFoundException` | "Event not found" |
| `EventClashException` | "This event clashes with another event on your calendar" |
| `StorageFullException` | "Storage is full" |
| `InvalidFileFormatException` | "A line in the data file is broken" |
| `AIServiceException` | "AI service is unavailable" |
| `AIResponseException` | "AI reply was not in the expected format" |

## 3. Model classes (Phase 2, package `campuspulse.model`)

### User (abstract)
| Member | Type / signature | Notes |
|---|---|---|
| id | `String` | e.g. S001 / C001 / A001 |
| name | `String` | |
| password | `String` | plain text per plan (noted in REQUIREMENTS Q6) |
| email | `String` | UM email, `""` when unset (Phase 7 login page; stored lowercase, matched case-insensitively) |
| `User(String id, String name, String password)` | constructor | email stays `""` (console/tests) |
| `User(String id, String name, String password, String email)` | constructor | Phase 7 web registration |
| `getEmail()`, `setEmail(String)`, `matchesEmail(String)` | accessors | `matchesEmail` is the login-by-email rule (BR-11.4) |
| `getRole()` | abstract `String` | "STUDENT" / "CLUB_ADMIN" / "SYSTEM_ADMIN" |
| `getRoleDescription()` | abstract `String` | for menus/reports |
| `getMenuItems()` | abstract `String[]` | each role returns its own menu |
| `canCreateEvents()`, `canApproveEvents()`, `canManageUsers()` | concrete `boolean` | default `false`; overridden where true — used for permission checks |

### Student extends User
- Extra field: `interests` (`String`, e.g. "coding,sports" — used to highlight matching
  events in the feed; from Thaddeus's idea, kept light).
- Overrides all abstract methods; `canCreateEvents()` stays `false`.
- `highlightEvent(Event e)` → `boolean`: true if the event category/title matches an interest (simple `String.contains`).

### ClubAdmin extends User
- Extra field: `club` (`String`, e.g. "PEKOM").
- `canCreateEvents()` → `true`.
- `ownsEvent(Event e)` → `boolean`: `e.getClub().equals(this.club)`.

### SystemAdmin extends User
- `canApproveEvents()` → `true`, `canManageUsers()` → `true`.

### Event (abstract)
| Member | Type | Notes |
|---|---|---|
| id, title, club, venue, category | `String` | |
| date | `LocalDate` | saved as yyyy-MM-dd |
| time | `LocalTime` | saved as HH:mm |
| capacity | `int` | seats |
| deadline | `LocalLocalDate` → `LocalDate` | registration deadline |
| status | `String` | PENDING / APPROVED / REJECTED |
| description | `String` | |
| `getFeeDisplay()` | abstract `String` | "Free" / "RM15.00" / "RM15.00 + team" |
| `validateRegistration(Registration r)` | abstract `void` throws `InvalidEventDataException` | the polymorphic rule check |
| `getExtraFileField()` | abstract `String` | `-` / `PAID: 15.00` / `COMP: 2;4;RM500` — file I/O link |
| `isPast(LocalDate today)` | `boolean` | used by the auto Past-Events rule |
| `overlaps(Event other)` | `boolean` | same date and time ranges intersect (events assumed 2 hours long if no end time — **[gap-fill]**, plan has no end-time field) |

### FreeEvent extends Event
- `getFeeDisplay()` → "Free"; `validateRegistration` checks only shared rules.
- Extra file field: `-`.

### PaidEvent extends Event
- Extra field: `fee` (`double`, e.g. 15.00).
- `validateRegistration` also requires `r.getPaymentRef()` not blank → else
  `InvalidEventDataException("Payment reference required for paid event")`.
- Extra file field: `PAID: 15.00`.

### CompetitionEvent extends Event
- Extra fields: `teamMin`, `teamMax` (`int`), `prize` (`String`, e.g. "RM500").
- `validateRegistration` also requires a team name (not blank) and
  `teamMin ≤ team size ≤ teamMax` → else `InvalidEventDataException`.
- Extra file field: `COMP: 2;4;RM500`.

### Registration (no inheritance)
| Member | Type | Notes |
|---|---|---|
| regId, studentId, eventId | `String` | e.g. R001 |
| date | `LocalDate` | when registered |
| reminder | `String` | NONE / 1H / 1D / 3D |
| paymentRef | `String` | for paid events, else "-" |
| teamName, teamSize | `String` / `int` | for competitions, else "-" / 0 |
| `validateReminder(Event)` | `void` throws `InvalidEventDataException` | Phase 5.5 fix: `LocalDateTime` + `ChronoUnit.HOURS` against the event START (date + time); 1H needs ≥ 1 h, 1D ≥ 24 h, 3D ≥ 72 h until start; started events reject all reminders |
| `getFileLine()` | `String` | `RegID\|StudentID\|EventID\|Date\|Extra` (Extra packs reminder+payment+team) |

## 4. Manager classes (Phase 3, package `campuspulse.manager`)

All storage is **plain arrays + counters**; all loops are plain `for`.

### UserManager
- `User[500] users; int userCount;`
- `login(String idOrEmail, String password)` → `User`, throws `InvalidLoginException` (Phase 7: the login text may be a user ID **or** a UM email — resolved by `findByIdOrEmail`)
- `findByIdOrEmail(String loginText)` → `User` or `null` (emails match case-insensitively; `@` in the text selects email matching)
- `register(String name, String email, String password, String role)` → `User` (Phase 7 self-service signup; validates UM email format/uniqueness, password ≥ 6, role ∈ {STUDENT, CLUB_ADMIN}; generates the next `S###`/`C###` ID; a club admin's club is derived from the email local part)
- `nextUserId(String role)` → `String`, e.g. "S007" when S001–S006 exist
- `isValidUmEmail(String)`, `findByEmail(String)` → helpers used by `register`
- `addUser(User u)` throws `StorageFullException`
- `deleteUser(String id)` throws `EventNotFoundException` (message: "user not found")
- `findById(String id)` → `User` or `null`
- `getUsers()`, `getUserCount()` → for display/FileManager (returns the array + count)

### EventManager
- `Event[500] events; int eventCount;`
- `addEvent(Event e)` throws `StorageFullException` (the plan's example code)
- `deleteEvent(String id)` throws `EventNotFoundException` (the plan's shift-left example)
- `findById(String id)` → `Event` or `null`
- `updateEvent(Event e)` — replace by ID
- `setStatus(String id, String status)` — approve/reject
- `searchByKeyword(String keyword)` → `Event[]` + count (new small array of matches; storage untouched; null/blank keyword returns an empty array — Phase 5.5 fix)
- `getEventsNext7Days(LocalDate today)` → `Event[]` — APPROVED events in the next 7 days, sorted (weekly summary / This Week; Phase 5.5)
- `getChatbotContext(String question, LocalDate today)` → `Event[]` — keyword-matching APPROVED upcoming events, else up to 20 upcoming events. A request for this week limits both paths to events through Sunday.
- `countByCategory()` → `int[7]` aligned to `Event.CATEGORIES`; `getActiveClubs()` → `String[]` (dashboard stats; Phase 5.5)
- `filterByCategory(String category)` → `Event[]` + count
- `getApprovedEvents()`, `getPendingEvents()`, `getPastEvents(LocalDate today)` → `Event[]` + count
- `generateEventId()` → `"E" + (highest number + 1)` padded to 3 digits

### RegistrationManager
- `Registration[1000] registrations; int registrationCount;`
- `register(User user, String eventId, Registration details)` → runs the rule chain:
  exists → approved → not past (`DeadlinePassedException` for past events only —
  same-day events stay open; the deadline rule is the cutoff, Phase 5.5) → not full
  (`EventFullException`) → before deadline (`DeadlinePassedException`) → not duplicate
  (`DuplicateRegistrationException`) → no clash (`EventClashException`, checked by
  scanning the student's registrations and calling `event.overlaps(...)`) →
  reminder validity (`validateReminder`, hours-based) → `event.validateRegistration(details)`
  (polymorphism) → then `seatsLeft` recount, add to array, save.
- `cancel(String studentId, String eventId)` — removes (shift-left), re-saves
- `getByStudent(String studentId)` → `Registration[]` + count (My Calendar source)
- `getByEvent(String eventId)` → `Registration[]` + count (club admin view)
- `seatsLeft(Event e)` → `capacity - registrations for this event`
- `getUpcomingReminders(String studentId, LocalDate today, EventManager em)` → `Registration[]` + count (start-up pop-up; takes the EventManager to read each event's date)
- `generateRegId()` → `"R" + next number`

## 5. Storage (Phase 4, package `campuspulse.storage`)

### FileManager
- `loadUsers(String path, UserManager um)` — reads lines, splits on `|`, first field
  picks the subclass (`STU`/`CLUB`/`SYS`); line format is
  `TYPE|ID|Name|Password|Extra|Email` where the 6th `Email` field is optional
  (old 5-field lines load with email `""` — Phase 7 backwards compatibility);
  broken line → `InvalidFileFormatException` caught internally: skip + collect a
  report line.
- `loadEvents(String path, EventManager em)` — `FREE`/`PAID`/`COMP` picks the subclass.
- `loadRegistrations(String path, RegistrationManager rm)`
- `saveAll(UserManager um, EventManager em, RegistrationManager rm)` — rewrites the
  three files; `|` in user text replaced with `/` before writing.
- `exportICS(String studentId, EventManager em, RegistrationManager rm, String path)`
  — writes `my_calendar.ics`: `BEGIN:VEVENT … END:VEVENT` per joined event
  (`SUMMARY`, `DTSTART` like `20261212T200000`, `LOCATION`).
- Helper: `sanitize(String s)` → replace `|` with `/`.

## 6. AI (Phase 5, package `campuspulse.ai`)

### AIAssistant
- Constructor reads `config.txt` → `apiKey`, `model`, `baseUrl`; environment variables
  `ILMU_API_KEY` / `ILMU_MODEL` override the file values. The chat endpoint is
  `baseUrl + "/chat/completions"` (baseUrl is the base `https://api.ilmu.ai/v1`).
  If no key is found anywhere, `enabled = false` (app runs in fallback mode).
  The key is never printed, logged or written anywhere.
- Implemented in Phase 5B: the constructor, config lookup (env var → config.txt →
  defaults; key never stored in any file), the private `askAI(String prompt)` helper
  (builds the OpenAI-style JSON request with `java.net.http.HttpClient`, POST,
  `Authorization: Bearer` header, 10s connect + 100s request timeout, non-streaming,
  `reasoning_effort:"low"` because the GLM models always reason), the `Message` parser
  (no external JSON library - simple `String.indexOf` / `String.split` extraction), and
  clear error handling per the ILMU docs: 401 invalid key, 402 insufficient quota,
  403/404 model unavailable/not found, 429 rate limit, 5xx service down, network
  failure, malformed reply → `AIServiceException` / `AIResponseException` as documented
  in CLASS_DESIGN.md. Verified live 3 Dec 2026: one request, status 200, real GLM
  greeting returned. The five feature methods (extractAnnouncement, categorise,
  translate, askCampusPulse, weeklySummary) are Phase 5C - not implemented yet.
- `private String askAI(String prompt)` throws `AIServiceException`, `AIResponseException`
  — builds the request with `java.net.http.HttpClient` (POST, JSON body with `model`
  and `prompt`/messages), sends, reads the reply text. HTTP/network errors →
  `AIServiceException`.
- Public features (each: build prompt → `askAI` → `String.split("\\|")` → fill result):
  - `extractAnnouncement(String messyText)` → `AIResult` — prompt asks for the fixed
    format `TITLE|DATE|TIME|VENUE|CATEGORY|FEE|CAPACITY|DEADLINE|NOTES`; wrong number of
    fields → `AIResponseException` → caller uses fallback.
  - `categorise(String titleAndDescription)` → `String` category.
  - `translate(String eventText, String language)` → `String`.
  - `askCampusPulse(String question, Event[] contextEvents)` → `String` — the caller
    (frontend/backend search) already selected matching or next-20-upcoming events;
    prompt: "Answer using only these events. If the answer is not there, say so."
  - `weeklySummary(Event[] next7Days)` → `String` (3–4 lines).

### AIResult (Phase 5)
- Plain holder: `title, date, time, venue, category, fee, capacity, deadline, notes`
  (all `String`; parsing to real types happens in the Create Event flow).

### AIFallback (Phase 5)
- `guessCategory(String text)` — keyword lists, e.g. "hackathon"/"pertandingan" →
  Competition; "workshop" → Workshop ( Malay/English/Manglish keywords).
- `findDate(String text)` — regex-like scan for dd/mm or dd/mm/yyyy patterns
  (implemented with simple loops/`String.indexOf`, first-year friendly).
- Used whenever `AIServiceException`/`AIResponseException` occurs; the Create Event
  form is partially filled and the admin completes it manually.

## 7. Entry point (Phase 2 stub, wired up later)

### CampusPulseApp (package `campuspulse`) — created in Phase 4
- `main(String[] args)`:
  1. read config → build `AIAssistant` (Phase 5)
  2. build managers → `FileManager.load...`
  3. (from Phase 6) start the chosen frontend with the managers
  4. (currently) a temporary console login + role menu drives the backend for
     testing and saves after every change; the GUI replaces it in Phase 6
     (a console-only program is not accepted — the GUI replaces it).

## 8. Frontend classes (Phase 6+, package `campuspulse.ui`)

**Not designed yet** — the frontend tool is undecided (Q1). When decided, each of the
eight screens (Login, Event Feed, Event Details, My Calendar, Create Event, Admin
Panel, Ask EVA, Dashboard) becomes one class/file that ONLY:
- collects input,
- calls one backend manager method,
- shows the result or `catch (CampusPulseException e) { show e.getMessage(); }`.

No business rules live in the UI.

## 9. Creation order summary

| Phase | Classes created |
|---|---|
| 2 | All 13 exception classes; User, Student, ClubAdmin, SystemAdmin, Event, FreeEvent, PaidEvent, CompetitionEvent, Registration (with getFileLine for saving) |
| 3 | UserManager, EventManager, RegistrationManager (`register` takes the caller's User + event ID + registration details; `getUpcomingReminders` takes the EventManager; `addLoaded*` helpers for file loading) |
| 4 | FileManager, CampusPulseApp (console entry point, temporary until the GUI exists) |
| 4 | FileManager |
| 5 | AIAssistant, AIResult, AIFallback |
| 6–8 | The eight UI screen classes (frontend tool decided by then) |
| 9 | No new classes: README, video, report |

## Student Account v2 additions

`Student` stores interests in a plain `String[]` with a counter and joins them for
the existing file and API formats. `StudentPreferences` owns the onboarding
status and app-experience answer, academic validation and the optional matric
suggestion. `ApiRouter.handleOnboarding()` validates or saves the current
student's setup. `FileManager.saveUsers()` replaces `users.txt` atomically.
Optional trailing student fields store the status and experience answer.
Older rows default to `NOT_STARTED`.

| Class | Responsibilities |
|---|---|
| `StudentPreferences` | Validates optional profile and preference fields and stores notification read/dismiss state in array-backed records. `load`, `update`, `mark` and `fileFields` support the web API and text persistence. |
| `StudentNotice` | One derived inbox entry with an ID, category, title, message, date and related event ID. |
| `Student` | Owns `StudentPreferences`, exposed through `getPreferences()`. |
| `Event` | Stores independent request organizer, contact and submission date, plus an event revision timestamp. `getRegistrationPrice()` is overridden by paid and competition events. |
| `CompetitionEvent` | Validates an optional per-team fee through `setTeamFee()`; team-name and team-size validation still applies. |

**Student Account v3 addition (9 Dec 2026).** `StudentPreferences` gained a
tenth validated key, `backgroundMode` (`solid`/`gradient`, default
`gradient`), stored as an optional trailing users.txt column after the
app-experience field. The nine legacy values keep their historical file
positions; `load()` reads the new column by value so lines with or without
it (and with or without the security-flag group) all parse. Verified by
`Phase9V3Test` (15/15).
| `Registration` and `RegistrationManager` | Store cancellation dates and keep a separate archive array. The web cancellation flow calls `cancelKeepingHistory()`, and the student history endpoint uses `getCancelledByStudent()`. |
| `SessionManager` | `clearChatHistory()` resets the bounded EVA conversation for the active session. |
| `ApiRouter` | Validates student account writes, filters the approved feed, derives each student's inbox, and returns their account, registration and EVA data. |

## Club Admin v1 additions

ClubPreferences stores the administrator's settings, club profile fields and inbox
read state. NoticeArchive persists deduplicated notices in notices.txt and stores
entries in plain arrays with a counter. Registration stores optional cancellation
reasons, the manual-add flag and a rescheduling-conflict notice. Event stores
optional external payment instructions and supports CANCELLED. FileManager loads
older records with defaults for the appended text fields.

`ClubPreferences.getBackgroundMode()` and `AdminPreferences.isBackgroundMode(String)` support the administrator appearance menus. `ClubPreferences.setSettings(..., String backgroundMode)` stores the validated club preference. The administrator preference formats add `backgroundMode` immediately before the optional security flags (zero-based field 14 for CLUB and 15 for SYS). `FileManager` detects the new field by its enum value and loads legacy flag positions when it is absent.


### Appearance bootstrap

`StudentPreferences.getTheme()` exposes the persisted student theme, matching
the accessor on `ClubPreferences` and `AdminPreferences`.
`ApiRouter.getPageAppearance(HttpExchange)` reads the preference for the current
session. `CampusPulseServer` uses that value when serving HTML.


### Ask EVA connectivity and presets

`ApiRouter.handleAsk` serves both roles and scopes model context before calling `AIAssistant.askEva`.
`AIAssistant.probeEva` checks the configured completion endpoint using a short probe.
`EvaPresets` maps the reference's 26 questions to deterministic rules over authorised event and registration arrays.
`SessionManager` keeps display replies and model history in bounded arrays aligned to each session.
