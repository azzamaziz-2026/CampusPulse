package campuspulse.server;

import java.io.IOException;
import java.time.LocalDate;

import com.sun.net.httpserver.HttpExchange;

import campuspulse.ai.AIAssistant;
import campuspulse.exception.CampusPulseException;
import campuspulse.exception.AIServiceException;
import campuspulse.exception.AIResponseException;
import campuspulse.exception.EventNotFoundException;
import campuspulse.exception.InvalidEventDataException;
import campuspulse.exception.InvalidFileFormatException;
import campuspulse.exception.InvalidLoginException;
import campuspulse.exception.UnauthorizedActionException;
import campuspulse.exception.StorageFullException;
import campuspulse.manager.EventManager;
import campuspulse.manager.RegistrationManager;
import campuspulse.manager.UserManager;
import campuspulse.model.CompetitionEvent;
import campuspulse.model.Event;
import campuspulse.model.PaidEvent;
import campuspulse.model.Registration;
import campuspulse.model.Student;
import campuspulse.model.ClubAdmin;
import campuspulse.model.AdminPreferences;
import campuspulse.model.ClubPreferences;
import campuspulse.model.StudentPreferences;
import campuspulse.model.User;
import campuspulse.storage.FileManager;

/**
 * Routes /api/* requests to the existing Java backend managers and
 * converts their results and custom exceptions into the standard
 * JSON response envelope with correct HTTP status codes.
 *
 * Phase 6A endpoints: GET /api/health, POST /api/auth/login,
 * POST /api/auth/logout, GET /api/auth/me.
 *
 * Phase 6B student endpoints:
 *   GET    /api/events                    search/filter (APPROVED only)
 *   GET    /api/events/{id}               one approved event + seats
 *   POST   /api/registrations             register (rule chain in Java)
 *   DELETE /api/registrations/{eventId}   cancel own registration
 *   GET    /api/calendar                  my calendar + upcoming
 *   PUT    /api/calendar/reminder         change a reminder
 *   GET    /api/calendar/export.ics       iCalendar download
 *   GET    /api/me/profile                safe student profile
 *   GET    /api/me/dashboard              student statistics
 *   POST   /api/ai/translate              translate event text
 *   POST   /api/ai/ask                    Ask CampusPulse chatbot
 *   GET    /api/ai/weekly-summary         Event Feed summary
 *
 * ALL business rules live in the managers - this class only reads
 * parameters, calls one backend method, and formats the answer.
 *
 * Sessions travel in a "CPSESSION" HttpOnly cookie. State-changing
 * endpoints require the X-Requested-With header (CSRF defence).
 */
public class ApiRouter {

    public static final String COOKIE_NAME = "CPSESSION";

    /**
     * Builds the Set-Cookie header value for the session token.
     * "Secure" is added when the request arrived over HTTPS (e.g.
     * through a Cloudflare Tunnel or ngrok), so the browser never
     * sends the cookie over plain HTTP elsewhere. Plain local HTTP
     * keeps the same cookie behaviour as before.
     */
    static String sessionCookie(HttpExchange exchange, String token, int maxAgeSeconds) {
        String cookie = COOKIE_NAME + "=" + token + "; Path=/; HttpOnly"
                + "; SameSite=Strict; Max-Age=" + maxAgeSeconds;
        if (isHttps(exchange)) {
            cookie += "; Secure";
        }
        return cookie;
    }

    /**
     * True when the request reached us over HTTPS. The built-in Java
     * server itself is plain HTTP, so HTTPS arrives via the tunnel
     * proxy, which signals it with the standard X-Forwarded-Proto
     * header (sent by both Cloudflare Tunnel and ngrok).
     */
    static boolean isHttps(HttpExchange exchange) {
        String proto = exchange.getRequestHeaders().getFirst("X-Forwarded-Proto");
        return proto != null && proto.toLowerCase().contains("https");
    }

    private final CampusPulseServer server;
    private final UserManager userManager;
    private final EventManager eventManager;
    private final RegistrationManager registrationManager;
    private final FileManager fileManager;
    private final NoticeArchive noticeArchive;
    private final SessionManager sessionManager;
    private final campuspulse.manager.AuditLogManager auditLogManager;
    private final AIAssistant aiAssistant;

    public ApiRouter(CampusPulseServer server, UserManager userManager,
            EventManager eventManager, RegistrationManager registrationManager,
            FileManager fileManager, SessionManager sessionManager,
            campuspulse.manager.AuditLogManager auditLogManager,
            AIAssistant aiAssistant) {
        this.server = server;
        this.userManager = userManager;
        this.eventManager = eventManager;
        this.registrationManager = registrationManager;
        this.fileManager = fileManager;
        this.noticeArchive = new NoticeArchive(fileManager.noticeFile());
        this.sessionManager = sessionManager;
        this.auditLogManager = auditLogManager;
        this.aiAssistant = aiAssistant;
    }

    /** Entry point for every /api/ request. */
    public void handleApi(HttpExchange exchange) throws IOException {
        String path = exchange.getRequestURI().getPath();
        String method = exchange.getRequestMethod();

        try {
            // ---- System Admin module v2: mandatory password change ----
            // Accounts using an admin-assigned temporary password must
            // pick a new one before using any normal feature. Only the
            // endpoints needed to see the profile and set a new password
            // stay available.
            User pending = sessionManager.getUser(getSessionToken(exchange));
            if (pending != null && pending.mustChangePassword()
                    && !path.startsWith("/api/auth/")
                    && !path.equals("/api/me/student-account")
                    && !path.equals("/api/admin/account")
                    && !path.equals("/api/admin/password")
                    && !path.equals("/api/health")) {
                CampusPulseServer.sendJson(exchange, 403, JsonUtil.error(
                        "PASSWORD_CHANGE_REQUIRED",
                        "Please choose a new password before continuing"));
                return;
            }

            // ---- Phase 6A endpoints ----
            if (path.equals("/api/health")) {
                handleHealth(exchange, method);
            } else if (path.equals("/api/auth/login")) {
                handleLogin(exchange, method);
            } else if (path.equals("/api/auth/register")) {
                handleAccountRegister(exchange, method);
            } else if (path.equals("/api/auth/logout")) {
                handleLogout(exchange, method);
            } else if (path.equals("/api/auth/me")) {
                handleMe(exchange, method);

            // ---- Phase 6B: events ----
            } else if (path.equals("/api/events")) {
                handleEventFeed(exchange, method);
            } else if (path.startsWith("/api/events/")
                    && path.length() > "/api/events/".length()) {
                handleEventDetails(exchange, method,
                        path.substring("/api/events/".length()));

            // ---- Phase 6B: registrations ----
            } else if (path.equals("/api/registrations")) {
                handleRegister(exchange, method);
            } else if (path.startsWith("/api/registrations/")
                    && path.length() > "/api/registrations/".length()) {
                handleCancel(exchange, method,
                        path.substring("/api/registrations/".length()));

            // ---- Phase 6B: calendar ----
            } else if (path.equals("/api/calendar")) {
                handleCalendar(exchange, method);
            } else if (path.equals("/api/calendar/reminder")) {
                handleSetReminder(exchange, method);
            } else if (path.equals("/api/calendar/export.ics")) {
                handleExportIcs(exchange, method);

            // ---- Phase 6B: profile / dashboard ----
            } else if (path.equals("/api/me/onboarding")) {
                handleOnboarding(exchange, method);
            } else if (path.equals("/api/me/student-account") || path.equals("/api/me/notifications")
                    || path.equals("/api/me/student-registrations") || path.equals("/api/me/eva-chat")) {
                handleStudentAccount(exchange, method, path);
            } else if (path.equals("/api/me/profile")) {
                handleProfile(exchange, method);
            } else if (path.equals("/api/me/dashboard")) {
                handleDashboard(exchange, method);
            } else if (path.equals("/api/me/requests")) {
                if (method.equals("POST")) {
                    handleSubmitRequest(exchange, method);
                } else {
                    handleMyRequests(exchange, method);
                }

            // ---- Phase 6B: AI (slow calls: run on the AI thread) ----
            } else if (path.equals("/api/ai/translate")
                    || path.equals("/api/ai/ask")
                    || (path.equals("/api/club/eva") && method.equals("POST"))
                    || path.equals("/api/ai/weekly-summary")) {
                runOnAiThread(exchange, path, method);

            // ---- Phase 6C: club admin dashboard / events ----
            } else if (path.equals("/api/club/workspace") || path.equals("/api/club/participants")
                    || path.equals("/api/club/notifications") || path.equals("/api/club/eva")
                    || path.equals("/api/club/export")) {
                handleClubWorkspace(exchange, method, path);
            } else if (path.equals("/api/club/dashboard")) {
                handleClubDashboard(exchange, method);
            } else if (path.equals("/api/club/events")) {
                handleClubEvents(exchange, method);
            } else if (path.equals("/api/club/create-event")) {
                handleCreateEvent(exchange, method);
            } else if (path.startsWith("/api/club/events/")
                    && path.length() > "/api/club/events/".length()) {
                String sub = path.substring("/api/club/events/".length());
                if (sub.equals("registrations")) {
                    handleClubRegistrationsQuery(exchange, method);
                } else {
                    handleClubEventItem(exchange, method, sub);
                }

            // ---- Phase 6C: AI for club admins ----
            } else if (path.equals("/api/ai/extract")) {
                runOnAiThread(exchange, path, method);
            } else if (path.equals("/api/ai/categorise")) {
                runOnAiThread(exchange, path, method);

            // ---- Phase 6D / System Admin module v2 ----
            } else if (path.equals("/api/admin/dashboard")) {
                handleAdminDashboard(exchange, method);
            } else if (path.equals("/api/admin/pending")) {
                handleAdminPending(exchange, method);
            } else if (path.equals("/api/admin/events")) {
                handleAdminEvents(exchange, method);
            } else if (path.startsWith("/api/admin/events/")
                    && path.length() > "/api/admin/events/".length()) {
                String sub = path.substring("/api/admin/events/".length());
                if (sub.endsWith("/registrations")) {
                    handleAdminEventRegistrations(exchange, method,
                            sub.substring(0, sub.length() - "/registrations".length()));
                } else {
                    handleAdminEventItem(exchange, method, sub);
                }
            } else if (path.equals("/api/admin/users")) {
                handleAdminUsers(exchange, method);
            } else if (path.startsWith("/api/admin/users/")
                    && path.length() > "/api/admin/users/".length()) {
                String sub = path.substring("/api/admin/users/".length());
                if (sub.endsWith("/suspend")) {
                    handleAdminUserSuspend(exchange, method,
                            sub.substring(0, sub.length() - "/suspend".length()));
                } else if (sub.endsWith("/reactivate")) {
                    handleAdminUserReactivate(exchange, method,
                            sub.substring(0, sub.length() - "/reactivate".length()));
                } else if (sub.endsWith("/reset-password")) {
                    handleAdminUserResetPassword(exchange, method,
                            sub.substring(0, sub.length() - "/reset-password".length()));
                } else if (sub.equals("create")) {
                    handleAdminUserCreate(exchange, method);
                } else {
                    handleAdminUserDelete(exchange, method, sub);
                }
            } else if (path.equals("/api/admin/clubs")) {
                handleAdminClubs(exchange, method);
            } else if (path.equals("/api/admin/clubs/create")) {
                handleAdminClubCreate(exchange, method);
            } else if (path.equals("/api/admin/stats")) {
                handleAdminStats(exchange, method);
            } else if (path.equals("/api/admin/audit")
                    || path.equals("/api/admin/audit/export")) {
                handleAdminAudit(exchange, method, path);
            } else if (path.equals("/api/admin/account")
                    || path.equals("/api/admin/notifications")) {
                handleAdminAccount(exchange, method, path);
            } else if (path.equals("/api/admin/password")) {
                handleAdminChangePassword(exchange, method);
            } else {
                CampusPulseServer.sendJson(exchange, 404, JsonUtil.error(
                        "NOT_FOUND", "Unknown API endpoint: " + path));
            }
        } catch (InvalidFileFormatException e) {
            // malformed JSON or malformed input -> 400
            CampusPulseServer.sendJson(exchange, 400, JsonUtil.error(
                    "INVALID_INPUT", e.getMessage()));
        } catch (InvalidLoginException e) {
            CampusPulseServer.sendJson(exchange, 401, JsonUtil.error(
                    "INVALID_LOGIN", e.getMessage()));
        } catch (UnauthorizedActionException e) {
            CampusPulseServer.sendJson(exchange, 403, JsonUtil.error(
                    "FORBIDDEN", e.getMessage()));
        } catch (EventNotFoundException e) {
            // "not found" is genuinely 404 (unknown/pending events)
            CampusPulseServer.sendJson(exchange, 404, JsonUtil.error(
                    "NOT_FOUND", e.getMessage()));
        } catch (InvalidEventDataException | StorageFullException e) {
            // input rule violations and storage limits -> 409 conflict
            CampusPulseServer.sendJson(exchange, 409, JsonUtil.error(
                    "BUSINESS_RULE", e.getMessage()));
        } catch (CampusPulseException e) {
            // any other known business error (full/deadline/dup/clash) -> 409
            CampusPulseServer.sendJson(exchange, 409, JsonUtil.error(
                    "BUSINESS_RULE", e.getMessage()));
        }
        // an unexpected RuntimeException is caught by the server's
        // top-level handler and becomes a safe 500 with no details
    }

    /**
     * Runs an AI request on the dedicated AI executor so a slow AI
     * call (~100 s) never blocks the ordinary single-thread request
     * queue. The AI wrappers only READ the event arrays, so running
     * them in parallel with ordinary requests is safe.
     */
    private void runOnAiThread(HttpExchange exchange, String path, String method) {
        server.runAiTask(() -> {
            try {
                if (path.equals("/api/ai/translate")) {
                    handleTranslate(exchange, method);
                } else if (path.equals("/api/ai/ask") || path.equals("/api/club/eva")) {
                    handleAsk(exchange, method);
                } else if (path.equals("/api/ai/extract")) {
                    handleExtract(exchange, method);
                } else if (path.equals("/api/ai/categorise")) {
                    handleCategorise(exchange, method);
                } else {
                    handleWeeklySummary(exchange, method);
                }
            } catch (Exception e) {
                try {
                    CampusPulseServer.sendJson(exchange, 500, JsonUtil.error(
                            "SERVER_ERROR", "An unexpected server error occurred"));
                } catch (Exception ignored) {
                    // response already sent
                }
            }
        });
    }

    /**
     * Returns the logged-in user or sends 401 and returns null. Every
     * protected endpoint starts with this call, so authentication is
     * always enforced server-side.
     */
    private User requireUser(HttpExchange exchange) throws IOException {
        String token = getSessionToken(exchange);
        User user = token == null ? null : sessionManager.getUser(token);
        if (user == null) {
            CampusPulseServer.sendJson(exchange, 401, JsonUtil.error(
                    "AUTH_REQUIRED", "Please log in to continue"));
        }
        return user;
    }

    /**
     * Rejects non-students with 403 (FORBIDDEN). Returns the Student,
     * or null after sending the error.
     */
    private Student requireStudent(HttpExchange exchange, User user)
            throws IOException {
        if (!(user instanceof Student)) {
            CampusPulseServer.sendJson(exchange, 403, JsonUtil.error(
                    "FORBIDDEN", "This action is only available to students"));
            return null;
        }
        return (Student) user;
    }

    // =================================================================
    // GET /api/health (Phase 6A, unchanged)
    // =================================================================

    private void handleHealth(HttpExchange exchange, String method)
            throws IOException {
        if (!method.equals("GET")) {
            CampusPulseServer.sendJson(exchange, 405, JsonUtil.error(
                    "METHOD_NOT_ALLOWED", "Use GET for /api/health"));
            return;
        }
        String data = JsonUtil.object(
                new String[] { "userCount", "eventCount", "registrationCount",
                        "activeSessions" },
                new String[] {
                        String.valueOf(userManager.getUserCount()),
                        String.valueOf(eventManager.getEventCount()),
                        String.valueOf(registrationManager.getRegistrationCount()),
                        String.valueOf(sessionManager.getSessionCount()) });
        CampusPulseServer.sendJson(exchange, 200,
                JsonUtil.success("Server is running", data));
    }

    // =================================================================
    // POST /api/auth/login (Phase 6A; Phase 7: id may be an email)
    // =================================================================

    private void handleLogin(HttpExchange exchange, String method)
            throws IOException, CampusPulseException {
        if (!method.equals("POST")) {
            CampusPulseServer.sendJson(exchange, 405, JsonUtil.error(
                    "METHOD_NOT_ALLOWED", "Use POST for /api/auth/login"));
            return;
        }
        requireXhr(exchange);   // CSRF defence

        String body = CampusPulseServer.readBody(exchange);
        String[][] fields = JsonUtil.parseObject(body);
        String id = JsonUtil.getValue(fields, "id");
        String password = JsonUtil.getValue(fields, "password");
        if (id == null || password == null || id.trim().isEmpty()
                || password.isEmpty()) {
            throw new InvalidFileFormatException(
                    "Both 'id' and 'password' are required");
        }

        // existing backend logic - no duplicated authentication.
        // The 'id' value may be a user ID (S001) or a UM email.
        User user = userManager.login(id.trim(), password);
        String language = JsonUtil.getValue(fields, "language");
        String theme = JsonUtil.getValue(fields, "theme");
        validateEntryAppearance(language, theme);

        String token = sessionManager.createSession(user);
        if (token == null) {
            CampusPulseServer.sendJson(exchange, 503, JsonUtil.error(
                    "SERVICE_UNAVAILABLE",
                    "Too many sessions, please try again later"));
            return;
        }

        if (language != null || theme != null) {
            String[] before = accountAppearance(user);
            try {
                applyEntryAppearance(user, language, theme);
                fileManager.saveUsers(userManager);
            } catch (IOException | CampusPulseException error) {
                applyEntryAppearance(user, before[1], before[0]);
                sessionManager.removeSession(token);
                throw error;
            }
        }

        exchange.getResponseHeaders().add("Set-Cookie",
                sessionCookie(exchange, token,
                        SessionManager.SESSION_LIFETIME_MINUTES * 60));

        String data = safeProfile(user);
        if (user.mustChangePassword()) {
            // the account uses an admin-assigned temporary password:
            // the user must choose a new one before normal use
            data = rebuildEntryWith(data, "\"mustChangePassword\":true");
        }
        CampusPulseServer.sendJson(exchange, 200,
                JsonUtil.success("Login successful", data));
    }

    // =================================================================
    // POST /api/auth/register (Phase 7 login page, Create Account tab)
    // =================================================================

    /**
     * Self-service account creation from the web login page. All
     * validation runs in UserManager.register. Students sign in after
     * creating an account. Club admins keep their existing session flow.
     */
    private void handleAccountRegister(HttpExchange exchange, String method)
            throws IOException, CampusPulseException {
        if (!method.equals("POST")) {
            CampusPulseServer.sendJson(exchange, 405, JsonUtil.error(
                    "METHOD_NOT_ALLOWED", "Use POST for /api/auth/register"));
            return;
        }
        requireXhr(exchange);   // CSRF defence

        String body = CampusPulseServer.readBody(exchange);
        String[][] fields = JsonUtil.parseObject(body);
        String name = JsonUtil.getValue(fields, "name");
        String email = JsonUtil.getValue(fields, "email");
        String password = JsonUtil.getValue(fields, "password");
        String role = JsonUtil.getValue(fields, "role");
        if (name == null || email == null || password == null
                || name.trim().isEmpty() || email.trim().isEmpty()
                || password.isEmpty()) {
            throw new InvalidFileFormatException(
                    "'name', 'email' and 'password' are required");
        }

        // every rule (email format/uniqueness, password length,
        // allowed roles, storage limit) is checked in the backend
        String language = JsonUtil.getValue(fields, "language");
        String theme = JsonUtil.getValue(fields, "theme");
        validateEntryAppearance(language, theme);
        User user = userManager.register(name.trim(), email.trim(),
                password, role);
        applyEntryAppearance(user, language, theme);

        saveAll(exchange);
        if (user instanceof Student) {
            sessionManager.removeSession(getSessionToken(exchange));
            exchange.getResponseHeaders().add("Set-Cookie", sessionCookie(exchange, "", 0));
            CampusPulseServer.sendJson(exchange, 200,
                    JsonUtil.success("Account created. Sign in to continue.", safeProfile(user)));
            return;
        }

        String token = sessionManager.createSession(user);
        if (token == null) {
            CampusPulseServer.sendJson(exchange, 503, JsonUtil.error(
                    "SERVICE_UNAVAILABLE",
                    "Account created but the server is busy - please log in"));
            return;
        }
        exchange.getResponseHeaders().add("Set-Cookie",
                sessionCookie(exchange, token,
                        SessionManager.SESSION_LIFETIME_MINUTES * 60));

        CampusPulseServer.sendJson(exchange, 200, JsonUtil.success(
                "Account created - welcome, " + user.getName() + "!", safeProfile(user)));
    }

    // =================================================================
    // POST /api/auth/logout (Phase 6A, unchanged)
    // =================================================================

    private void handleLogout(HttpExchange exchange, String method)
            throws IOException, InvalidFileFormatException {
        if (!method.equals("POST")) {
            CampusPulseServer.sendJson(exchange, 405, JsonUtil.error(
                    "METHOD_NOT_ALLOWED", "Use POST for /api/auth/logout"));
            return;
        }
        requireXhr(exchange);   // CSRF defence

        String token = getSessionToken(exchange);
        if (token != null) {
            sessionManager.removeSession(token);
        }
        exchange.getResponseHeaders().add("Set-Cookie",
                sessionCookie(exchange, "", 0));
        CampusPulseServer.sendJson(exchange, 200,
                JsonUtil.success("Logged out", null));
    }

    // =================================================================
    // GET /api/auth/me (Phase 6A, unchanged)
    // =================================================================

    private void handleMe(HttpExchange exchange, String method)
            throws IOException {
        if (!method.equals("GET")) {
            CampusPulseServer.sendJson(exchange, 405, JsonUtil.error(
                    "METHOD_NOT_ALLOWED", "Use GET for /api/auth/me"));
            return;
        }
        User user = requireUser(exchange);
        if (user == null) {
            return;
        }
        CampusPulseServer.sendJson(exchange, 200,
                JsonUtil.success("Session valid", safeProfile(user)));
    }

    // =================================================================
    // GET /api/events  (search + filters, APPROVED only)
    // =================================================================

    /**
     * Query parameters (all optional, combinable):
     *   q         keyword (title/description/venue/category)
     *   category  one of the 7 categories
     *   when      "upcoming" (default) or "past"
     *   fee       "free" or "paid"
     *
     * Only APPROVED events can ever be returned because the manager
     * methods filter by status - the router never bypasses that.
     */
    private void handleEventFeed(HttpExchange exchange, String method)
            throws IOException, InvalidEventDataException {
        if (!method.equals("GET")) {
            CampusPulseServer.sendJson(exchange, 405, JsonUtil.error(
                    "METHOD_NOT_ALLOWED", "Use GET for /api/events"));
            return;
        }
        User user = requireUser(exchange);
        if (user == null) {
            return;
        }

        String query = exchange.getRequestURI().getRawQuery();
        String q = getQueryParam(query, "q");
        String category = getQueryParam(query, "category");
        String when = getQueryParam(query, "when");
        String fee = getQueryParam(query, "fee");

        LocalDate today = LocalDate.now();
        Event[] base;
        if ("past".equalsIgnoreCase(when)) {
            base = eventManager.getPastEvents(today);
        } else if ("week".equalsIgnoreCase(when)) {
            base = eventManager.getEventsNext7Days(today);
        } else if ("all".equalsIgnoreCase(when)) {
            base = eventManager.getApprovedEvents();
        } else if ("custom".equals(when) && user instanceof Student) {
            base = eventManager.getApprovedEvents();
        } else {
            base = eventManager.getUpcomingEvents(today);
        }

        // keyword search reuses the backend search, then intersects
        // with the status/date filter by ID comparison (plain loops)
        if (q != null && !q.trim().isEmpty()) {
            Event[] matches = eventManager.searchByKeyword(q.trim());
            base = intersect(base, matches);
        }
        if (category != null && !category.trim().isEmpty()) {
            base = filterArrayByCategory(base, category.trim());
        }
        if ("free".equalsIgnoreCase(fee)) {
            base = filterArrayByFee(base, false);
        } else if ("paid".equalsIgnoreCase(fee)) {
            base = filterArrayByFee(base, true);
        }

        // the student's interest highlight flag (from the backend rule)
        Student student = (user instanceof Student) ? (Student) user : null;

        if (student != null) base = filterStudentFeed(base, student, query, today);
        String[] items = new String[base.length];
        for (int i = 0; i < base.length; i++) {
            boolean highlight = student != null && student.highlightEvent(base[i]);
            items[i] = eventJson(base[i], highlight, false);
        }
        CampusPulseServer.sendJson(exchange, 200,
                JsonUtil.success("Events loaded", jsonArray(items)));
    }

    /** Additional student feed filters. Existing filters still accept legacy URLs. */
    private Event[] filterStudentFeed(Event[] events, Student student, String query, LocalDate today)
            throws InvalidEventDataException {
        String club = getQueryParam(query, "club");
        String type = getQueryParam(query, "type");
        String availability = getQueryParam(query, "availability");
        String when = getQueryParam(query, "when");
        String order = getQueryParam(query, "sort");
        LocalDate from = parseDate(getQueryParam(query, "from"));
        LocalDate through = parseDate(getQueryParam(query, "through"));
        if ("custom".equals(when) && (from == null || through == null || from.isAfter(through))) {
            throw new InvalidEventDataException("Choose a valid start and end date");
        }
        Event[] filtered = new Event[events.length];
        int count = 0;
        for (Event event : events) {
            if (club != null && !club.equalsIgnoreCase(event.getClub())) continue;
            if (type != null && !type.equals(eventType(event))) continue;
            LocalDate date = event.getDate();
            if ("today".equals(when) && !date.equals(today)) continue;
            if ("tomorrow".equals(when) && !date.equals(today.plusDays(1))) continue;
            if ("month".equals(when) && !java.time.YearMonth.from(date).equals(java.time.YearMonth.from(today))) continue;
            if ("custom".equals(when) && (date.isBefore(from) || date.isAfter(through))) continue;
            int seats = registrationManager.seatsLeft(eventManager, event);
            boolean closed = event.getDeadline().isBefore(today);
            if ("open".equals(availability) && (closed || seats <= 0
                    || findMyRegistration(student.getId(), event.getId()) != null)) continue;
            if ("seats".equals(availability) && seats <= 0) continue;
            if ("full".equals(availability) && seats > 0) continue;
            if ("closed".equals(availability) && !closed) continue;
            filtered[count++] = event;
        }
        if (order != null) {
            for (int i = 1; i < count; i++) {
                Event event = filtered[i];
                int j = i - 1;
                while (j >= 0 && compareStudentEvents(filtered[j], event, order) > 0) {
                    filtered[j + 1] = filtered[j--];
                }
                filtered[j + 1] = event;
            }
        }
        return java.util.Arrays.copyOf(filtered, count);
    }

    private String eventType(Event event) {
        if (event instanceof CompetitionEvent) return "COMPETITION";
        if (event instanceof PaidEvent) return "PAID";
        return "FREE";
    }

    private void applyTeamFee(Event event, String value, double fallback) throws InvalidEventDataException {
        if (!(event instanceof CompetitionEvent competition)) return;
        double fee = fallback;
        if (value != null) {
            Double entered = value.isBlank() ? Double.valueOf(0) : parseDouble(value);
            if (entered == null) throw new InvalidEventDataException("Invalid competition team fee");
            fee = entered;
        }
        competition.setTeamFee(fee);
    }

    private int compareStudentEvents(Event first, Event second, String order) {
        double firstPrice = first.getRegistrationPrice();
        double secondPrice = second.getRegistrationPrice();
        return switch (order) {
            case "latest" -> second.getDate().atTime(second.getTime()).compareTo(first.getDate().atTime(first.getTime()));
            case "deadline" -> first.getDeadline().compareTo(second.getDeadline());
            case "price-low" -> Double.compare(firstPrice, secondPrice);
            case "price-high" -> Double.compare(secondPrice, firstPrice);
            case "name" -> first.getTitle().compareToIgnoreCase(second.getTitle());
            default -> first.getDate().atTime(first.getTime()).compareTo(second.getDate().atTime(second.getTime()));
        };
    }


    // =================================================================
    // GET /api/events/{id}
    // =================================================================

    /**
     * One event's details plus seats and (for students) their own
     * registration. PENDING/REJECTED events return 404 - students
     * must not even learn they exist.
     */
    private void handleEventDetails(HttpExchange exchange, String method,
            String id) throws IOException, CampusPulseException {
        if (!method.equals("GET")) {
            CampusPulseServer.sendJson(exchange, 405, JsonUtil.error(
                    "METHOD_NOT_ALLOWED", "Use GET for /api/events/{id}"));
            return;
        }
        User user = requireUser(exchange);
        if (user == null) {
            return;
        }
        Event event = eventManager.findById(id);
        if (event == null || !event.getStatus().equals(Event.STATUS_APPROVED)) {
            // not found OR not approved: same answer either way
            throw new EventNotFoundException("No event with ID " + id);
        }

        int seats = registrationManager.seatsLeft(eventManager, event);
        String data;
        if (user instanceof Student) {
            Student student = (Student) user;
            Registration reg = findMyRegistration(student.getId(), id);
            data = rebuildObject(eventJson(event, student.highlightEvent(event),
                    true), seats, registrationJson(reg, null));
        } else {
            data = rebuildObject(eventJson(event, false, true), seats, "null");
        }
        CampusPulseServer.sendJson(exchange, 200,
                JsonUtil.success("Event loaded", data));
    }

    /** Wraps an event JSON object with seatsLeft + myRegistration fields. */
    private String rebuildObject(String eventJson, int seatsLeft, String myReg) {
        // eventJson is "{...}" - insert before the final closing brace
        return eventJson.substring(0, eventJson.length() - 1)
                + ",\"seatsLeft\":" + seatsLeft
                + ",\"myRegistration\":" + myReg + "}";
    }

    /** Wraps a user profile JSON object with extra top-level fields. */
    private String rebuildObject(String profileJson, String ignored1,
            String ignored2) {
        return profileJson;
    }

    private Registration findMyRegistration(String studentId, String eventId) {
        Registration[] mine = registrationManager.getByStudent(studentId);
        for (int i = 0; i < mine.length; i++) {
            if (mine[i].getEventId().equals(eventId)) {
                return mine[i];
            }
        }
        return null;
    }

    // =================================================================
    // POST /api/registrations
    // =================================================================

    private String registrationField(String value) throws InvalidEventDataException {
        if (value.length() > 120 || value.matches("(?s).*[;\r\n].*")) {
            throw new InvalidEventDataException("Registration details must be a single line without semicolons");
        }
        return value.replace('|', '/');
    }

    /**
     * Body: {"eventId":"E001","reminder":"1D",
     *        "paymentRef":"PAY-123","teamName":"Team X","teamSize":4}
     * Fields not needed by the event type are ignored by the backend
     * rule chain; everything is validated IN JAVA. Failed attempts
     * never store anything.
     */
    private void handleRegister(HttpExchange exchange, String method)
            throws IOException, CampusPulseException {
        if (!method.equals("POST")) {
            CampusPulseServer.sendJson(exchange, 405, JsonUtil.error(
                    "METHOD_NOT_ALLOWED", "Use POST for /api/registrations"));
            return;
        }
        User user = requireUser(exchange);
        if (user == null) {
            return;
        }
        Student student = requireStudent(exchange, user);
        if (student == null) {
            return;
        }
        requireXhr(exchange);

        String body = CampusPulseServer.readBody(exchange);
        String[][] fields = JsonUtil.parseObject(body);
        String eventId = JsonUtil.getValue(fields, "eventId");
        if (eventId == null || eventId.trim().isEmpty()) {
            throw new InvalidFileFormatException("'eventId' is required");
        }
        String reminder = orDefault(JsonUtil.getValue(fields, "reminder"), "NONE");
        String paymentRef = orDefault(JsonUtil.getValue(fields, "paymentRef"), "-");
        String teamName = orDefault(JsonUtil.getValue(fields, "teamName"), "-");
        int teamSize = 0;
        String sizeText = JsonUtil.getValue(fields, "teamSize");
        if (sizeText != null) {
            try {
                teamSize = Integer.parseInt(sizeText.trim());
            } catch (NumberFormatException e) {
                teamSize = 0;
            }
        }

        // ALL rules run inside the backend (status, seats, deadline,
        // duplicate, clash, reminder, payment/team via polymorphism)
        Event event = eventManager.findById(eventId.trim());
        String payment = event instanceof PaidEvent ? registrationField(paymentRef) : "-";
        String team = event instanceof CompetitionEvent ? registrationField(teamName) : "-";
        Registration reg = registrationManager.register(user, eventManager,
                eventId.trim(), reminder, payment, team, event instanceof CompetitionEvent ? teamSize : 0);

        saveAll(exchange);
        recordEventNotices(event);

        CampusPulseServer.sendJson(exchange, 201, JsonUtil.success(
                "Registration successful", registrationJson(reg, null)));
    }

    // =================================================================
    // DELETE /api/registrations/{eventId}
    // =================================================================

    /** Cancels the logged-in student's own registration (Java check). */
    private void handleCancel(HttpExchange exchange, String method, String eventId)
            throws IOException, CampusPulseException {
        if (!method.equals("DELETE")) {
            CampusPulseServer.sendJson(exchange, 405, JsonUtil.error(
                    "METHOD_NOT_ALLOWED",
                    "Use DELETE for /api/registrations/{eventId}"));
            return;
        }
        User user = requireUser(exchange);
        if (user == null) {
            return;
        }
        Student student = requireStudent(exchange, user);
        if (student == null) {
            return;
        }
        requireXhr(exchange);

        // the backend method only matches THIS student's registration
        registrationManager.cancelKeepingHistory(user, eventId.trim());
        saveAll(exchange);
        recordEventNotices(eventManager.findById(eventId.trim()));

        CampusPulseServer.sendJson(exchange, 200,
                JsonUtil.success("Registration cancelled", null));
    }

    // =================================================================
    // GET /api/calendar
    // =================================================================

    /**
     * The student's calendar: every own registration joined with its
     * event, plus the upcoming list with countdown days.
     */
    private void handleCalendar(HttpExchange exchange, String method)
            throws IOException {
        if (!method.equals("GET")) {
            CampusPulseServer.sendJson(exchange, 405, JsonUtil.error(
                    "METHOD_NOT_ALLOWED", "Use GET for /api/calendar"));
            return;
        }
        User user = requireUser(exchange);
        if (user == null) {
            return;
        }
        Student student = requireStudent(exchange, user);
        if (student == null) {
            return;
        }

        LocalDate today = LocalDate.now();
        Registration[] regs = registrationManager.getByStudent(student.getId());

        // one calendar entry per registration (event data joined in)
        String[] entries = new String[regs.length];
        String[] upcoming = new String[regs.length];
        int upcomingCount = 0;
        for (int i = 0; i < regs.length; i++) {
            Event e = eventManager.findById(regs[i].getEventId());
            String entry = registrationJson(regs[i], e);
            entries[i] = entry;
            if (e != null && !e.isPast(today)) {
                long days = java.time.temporal.ChronoUnit.DAYS.between(
                        today, e.getDate());
                upcoming[upcomingCount] = rebuildEntryWith(entry,
                        "\"countdownDays\":" + days + ",\"isUpcoming\":true");
                upcomingCount++;
            }
        }
        String[] upcomingTrimmed = new String[upcomingCount];
        for (int i = 0; i < upcomingCount; i++) {
            upcomingTrimmed[i] = upcoming[i];
        }

        String data = "{"
                + "\"registrations\":" + jsonArray(entries) + ","
                + "\"upcoming\":" + jsonArray(upcomingTrimmed) + ","
                + "\"remindersDue\":" + registrationManager
                        .getUpcomingReminders(student.getId(), today,
                                eventManager).length
                + "}";
        CampusPulseServer.sendJson(exchange, 200,
                JsonUtil.success("Calendar loaded", data));
    }

    /** Adds extra fields to a registration JSON object. */
    private String rebuildEntryWith(String entryJson, String extraFields) {
        return entryJson.substring(0, entryJson.length() - 1)
                + "," + extraFields + "}";
    }

    // =================================================================
    // PUT /api/calendar/reminder
    // =================================================================

    /**
     * Body: {"eventId":"E001","reminder":"1D"}
     * The new reminder must pass Registration.validateReminder(event)
     * (in Java) before it is stored.
     */
    private void handleSetReminder(HttpExchange exchange, String method)
            throws IOException, CampusPulseException {
        if (!method.equals("PUT")) {
            CampusPulseServer.sendJson(exchange, 405, JsonUtil.error(
                    "METHOD_NOT_ALLOWED", "Use PUT for /api/calendar/reminder"));
            return;
        }
        User user = requireUser(exchange);
        if (user == null) {
            return;
        }
        Student student = requireStudent(exchange, user);
        if (student == null) {
            return;
        }
        requireXhr(exchange);

        String body = CampusPulseServer.readBody(exchange);
        String[][] fields = JsonUtil.parseObject(body);
        String eventId = JsonUtil.getValue(fields, "eventId");
        String reminder = JsonUtil.getValue(fields, "reminder");
        if (eventId == null || eventId.trim().isEmpty()) {
            throw new InvalidFileFormatException("'eventId' is required");
        }
        if (reminder == null || reminder.trim().isEmpty()) {
            throw new InvalidFileFormatException("'reminder' is required");
        }

        // find the student's own registration (Java-side ownership check)
        Registration reg = findMyRegistration(student.getId(), eventId.trim());
        if (reg == null) {
            throw new EventNotFoundException("You are not registered for event "
                    + eventId);
        }
        Event event = eventManager.findById(eventId.trim());
        if (event == null) {
            throw new EventNotFoundException("No event with ID " + eventId);
        }

        String oldReminder = reg.getReminder();
        reg.setReminder(reminder.trim().toUpperCase());
        try {
            // validation happens in the model (BUSINESS_RULES Ã‚Â§6)
            reg.validateReminder(event);
        } catch (InvalidEventDataException e) {
            // failed change never persists: restore, then rethrow
            reg.setReminder(oldReminder);
            throw e;
        }
        saveAll(exchange);

        CampusPulseServer.sendJson(exchange, 200, JsonUtil.success(
                "Reminder updated", registrationJson(reg, event)));
    }

    // =================================================================
    // GET /api/calendar/export.ics
    // =================================================================

    /**
     * Streams the student's own registrations as a valid iCalendar
     * file (built by FileManager.exportICS - the existing tested
     * implementation). Not JSON: a file download.
     */
    private void handleExportIcs(HttpExchange exchange, String method)
            throws IOException, CampusPulseException {
        if (!method.equals("GET")) {
            CampusPulseServer.sendJson(exchange, 405, JsonUtil.error(
                    "METHOD_NOT_ALLOWED", "Use GET for /api/calendar/export.ics"));
            return;
        }
        User user = requireUser(exchange);
        if (user == null) {
            return;
        }
        Student student = requireStudent(exchange, user);
        if (student == null) {
            return;
        }

        // write to a temp file with the existing backend method, then
        // stream it back and delete it
        java.nio.file.Path temp = java.nio.file.Files.createTempFile(
                "campuspulse-cal-", ".ics");
        try {
            fileManager.exportICS(student.getId(), temp.toString(), eventManager,
                    registrationManager);
            byte[] bytes = java.nio.file.Files.readAllBytes(temp);
            exchange.getResponseHeaders().set("Content-Type",
                    "text/calendar; charset=utf-8");
            exchange.getResponseHeaders().set("Content-Disposition",
                    "attachment; filename=\"campuspulse-calendar.ics\"");
            exchange.sendResponseHeaders(200, bytes.length);
            try (java.io.OutputStream os = exchange.getResponseBody()) {
                os.write(bytes);
            }
        } finally {
            java.nio.file.Files.deleteIfExists(temp);
        }
    }

    private void handleOnboarding(HttpExchange exchange, String method)
            throws IOException, CampusPulseException {
        User user = requireUser(exchange);
        if (user == null) return;
        Student student = requireStudent(exchange, user);
        if (student == null) return;
        StudentPreferences preferences = student.getPreferences();
        if (method.equals("GET")) {
            String[] categories = new String[Event.CATEGORIES.length];
            for (int i = 0; i < categories.length; i++) categories[i] = JsonUtil.quoted(Event.CATEGORIES[i]);
            String data = rebuildEntryWith(studentAccountJson(student),
                    "\"categories\":" + jsonArray(categories) + ",\"suggestedMatric\":"
                            + JsonUtil.quoted(StudentPreferences.suggestedMatric(student.getEmail())));
            CampusPulseServer.sendJson(exchange, 200, JsonUtil.success("Quick Setup loaded", data));
            return;
        }
        if (!method.equals("POST")) {
            CampusPulseServer.sendJson(exchange, 405,
                    JsonUtil.error("METHOD_NOT_ALLOWED", "Use GET or POST for Quick Setup"));
            return;
        }
        requireXhr(exchange);
        String[][] fields = JsonUtil.parseObject(CampusPulseServer.readBody(exchange));
        String previousStatus = preferences.getOnboardingStatus();
        String previousExperience = preferences.getAppExperience();
        if (!StudentPreferences.NOT_STARTED.equals(previousStatus)
                && !"redo".equals(JsonUtil.getValue(fields, "mode"))) {
            throw new InvalidEventDataException("Quick Setup has already been resolved");
        }
        String action = JsonUtil.getValue(fields, "action");
        String previousInterests = student.getInterests();
        String[] previous = new String[StudentPreferences.KEYS.length];
        for (int i = 0; i < 3; i++) previous[i] = preferences.get(i);

        if ("skip".equals(action)) {
            preferences.setOnboarding(StudentPreferences.SKIPPED, previousExperience);
        } else if ("validate".equals(action) || "complete".equals(action)) {
            String faculty = JsonUtil.getValue(fields, "faculty");
            String major = JsonUtil.getValue(fields, "major");
            String matric = JsonUtil.getValue(fields, "matric");
            String[] errors = StudentPreferences.academicErrors(faculty, major, matric);
            if ("validate".equals(action)) {
                String data = JsonUtil.object(new String[] { "faculty", "major", "matric" },
                        new String[] { JsonUtil.quoted(errors[0]), JsonUtil.quoted(errors[1]), JsonUtil.quoted(errors[2]) });
                CampusPulseServer.sendJson(exchange, 200, JsonUtil.success("Academic details checked", data));
                return;
            }
            for (String error : errors) {
                if (!error.isEmpty()) throw new InvalidEventDataException(error);
            }
            String experience = JsonUtil.getValue(fields, "appExperience");
            if (!"NEW".equals(experience) && !"RETURNING".equals(experience)) {
                throw new InvalidEventDataException("Choose your CampusPulse experience");
            }
            updateStudent(student, new String[][] {
                { "major", major }, { "faculty", faculty },
                { "matric", matric.trim().toUpperCase(java.util.Locale.ROOT) },
                { "interests", orDefault(JsonUtil.getValue(fields, "interests"), "") }
            });
            preferences.setOnboarding(StudentPreferences.COMPLETED, experience);
        } else {
            throw new InvalidEventDataException("Unknown Quick Setup action");
        }
        try {
            fileManager.saveUsers(userManager);
        } catch (IOException exception) {
            preferences.update(previous);
            student.setInterests(previousInterests);
            preferences.setOnboarding(previousStatus, previousExperience);
            CampusPulseServer.sendJson(exchange, 500,
                    JsonUtil.error("PERSISTENCE_ERROR", "Quick Setup could not be saved. Please try again."));
            return;
        }
        CampusPulseServer.sendJson(exchange, 200, JsonUtil.success("Quick Setup saved", studentAccountJson(student)));
    }

    private void handleStudentAccount(HttpExchange exchange, String method, String path)
            throws IOException, CampusPulseException {
        User user = requireUser(exchange);
        if (user == null) return;
        Student student = requireStudent(exchange, user);
        if (student == null) return;

        String data;
        if (path.endsWith("/student-account") && (method.equals("GET") || method.equals("PUT"))) {
            if (method.equals("PUT")) {
                requireXhr(exchange);
                updateStudent(student, JsonUtil.parseObject(CampusPulseServer.readBody(exchange)));
                saveAll(exchange);
            }
            data = studentAccountJson(student);
        } else if (path.endsWith("/student-registrations") && method.equals("GET")) {
            Registration[] active = registrationManager.getByStudent(student.getId());
            Registration[] cancelled = registrationManager.getCancelledByStudent(student.getId());
            String[] rows = new String[active.length + cancelled.length];
            int next = 0;
            for (Registration registration : active) rows[next++] = studentRegistrationJson(registration);
            for (Registration registration : cancelled) rows[next++] = studentRegistrationJson(registration);
            data = jsonArray(rows);
        } else if (path.endsWith("/eva-chat") && (method.equals("GET") || method.equals("DELETE"))) {
            String token = getSessionToken(exchange);
            if (method.equals("DELETE")) {
                requireXhr(exchange);
                sessionManager.clearChatHistory(token);
            }
            data = jsonArray(sessionManager.getChatHistoryDisplay(token));
        } else if (path.endsWith("/notifications") && (method.equals("GET") || method.equals("PUT"))) {
            StudentNotice[] notices = studentNotices(student);
            StudentPreferences preferences = student.getPreferences();
            if (method.equals("PUT")) {
                requireXhr(exchange);
                String[][] fields = JsonUtil.parseObject(CampusPulseServer.readBody(exchange));
                String action = JsonUtil.getValue(fields, "action");
                String id = JsonUtil.getValue(fields, "id");
                boolean bulk = "readAll".equals(action) || "clear".equals(action);
                boolean dismiss = "dismiss".equals(action) || "clear".equals(action);
                if (!bulk && !dismiss && !"read".equals(action)) {
                    throw new InvalidEventDataException("Invalid notification action");
                }
                boolean found = bulk;
                for (StudentNotice notice : notices) {
                    if (bulk || notice.id().equals(id)) {
                        preferences.mark(notice.id(), dismiss);
                        found = true;
                    }
                }
                if (!found) throw new EventNotFoundException("Notification is unavailable");
                saveAll(exchange);
                notices = studentNotices(student);
            }
            String[] rows = new String[notices.length];
            for (int i = 0; i < notices.length; i++) {
                StudentNotice n = notices[i];
                rows[i] = JsonUtil.object(
                        new String[] { "id", "type", "title", "message", "date", "eventId", "read" },
                        new String[] { JsonUtil.quoted(n.id()), JsonUtil.quoted(n.type()),
                            JsonUtil.quoted(n.title()), JsonUtil.quoted(n.message()), JsonUtil.quoted(n.date()),
                            JsonUtil.quoted(n.eventId()), String.valueOf(preferences.isRead(n.id())) });
            }
            data = jsonArray(rows);
        } else {
            CampusPulseServer.sendJson(exchange, 405, JsonUtil.error("METHOD_NOT_ALLOWED", "Unsupported account operation"));
            return;
        }
        CampusPulseServer.sendJson(exchange, 200, JsonUtil.success("Student account request completed", data));
    }

    private String studentAccountJson(Student student) throws IOException {
        StudentPreferences preferences = student.getPreferences();
        int unread = 0;
        for (StudentNotice notice : studentNotices(student)) {
            if (!preferences.isRead(notice.id())) unread++;
        }
        String json = JsonUtil.object(new String[] { "name", "interests", "unreadCount" },
                new String[] { JsonUtil.quoted(student.getName()), JsonUtil.quoted(student.getInterests()),
                    String.valueOf(unread) });
        for (int i = 0; i < StudentPreferences.KEYS.length; i++) {
            String value = preferences.get(i);
            json = rebuildEntryWith(json, JsonUtil.quoted(StudentPreferences.KEYS[i]) + ":"
                    + (i == 6 || i == 7 || i == 8 ? value : JsonUtil.quoted(value)));
        }
        return rebuildEntryWith(json,
                "\"onboardingStatus\":" + JsonUtil.quoted(preferences.getOnboardingStatus())
                        + ",\"appExperience\":" + JsonUtil.quoted(preferences.getAppExperience()));
    }

    private void updateStudent(Student student, String[][] fields) throws CampusPulseException {
        String name = JsonUtil.getValue(fields, "name");
        String interests = JsonUtil.getValue(fields, "interests");
        String password = JsonUtil.getValue(fields, "newPassword");
        if (name != null && (name.isBlank() || name.length() > 120 || name.matches("(?s).*[\r\n].*"))) {
            throw new InvalidEventDataException("Enter a name of at most 120 characters");
        }
        if (interests != null && !interests.isEmpty()) {
            for (String category : interests.split(",", -1)) {
                boolean valid = false;
                for (String allowed : Event.CATEGORIES) {
                    if (allowed.equals(category)) valid = true;
                }
                if (!valid) throw new InvalidEventDataException("Invalid interest category");
            }
        }
        if (password != null) {
            if (!student.getPassword().equals(JsonUtil.getValue(fields, "currentPassword"))) {
                throw new InvalidEventDataException("The current password is incorrect");
            }
            if (password.length() < 6 || password.length() > 128 || password.matches("(?s).*[|\r\n].*")) {
                throw new InvalidEventDataException("Use 6 to 128 characters without line breaks or the pipe character");
            }
        }
        String[] changes = new String[StudentPreferences.KEYS.length];
        for (int i = 0; i < changes.length; i++) changes[i] = JsonUtil.getValue(fields, StudentPreferences.KEYS[i]);
        String matric = changes[2];
        if (matric != null && !matric.isBlank() && !matric.equals(student.getPreferences().get(2))) {
            if (!StudentPreferences.validMatric(matric)) {
                throw new InvalidEventDataException("Enter a valid Universiti Malaya matric number.");
            }
            changes[2] = matric.trim().toUpperCase(java.util.Locale.ROOT);
        }
        student.getPreferences().update(changes);
        if (name != null) student.setName(name.trim().replace('|', '/'));
        if (interests != null) student.setInterests(interests);
        if (password != null) {
            student.setPassword(password);
            student.setMustChangePassword(false);
        }
    }

    private String studentRegistrationJson(Registration registration) {
        Event event = eventManager.findById(registration.getEventId());
        return rebuildEntryWith(registrationJson(registration, event),
                "\"club\":" + JsonUtil.quoted(event == null ? "" : event.getClub())
                + ",\"type\":" + JsonUtil.quoted(event == null ? "" : eventType(event))
                + ",\"paymentRef\":" + JsonUtil.quoted(registration.getPaymentRef())
                + ",\"teamName\":" + JsonUtil.quoted(registration.getTeamName())
                + ",\"teamSize\":" + registration.getTeamSize()
                + ",\"cancelledOn\":" + JsonUtil.quoted(registration.getCancelledOn() == null
                        ? "" : registration.getCancelledOn().toString()));
    }

    private StudentNotice[] studentNotices(Student student) throws IOException {
        StudentPreferences preferences = student.getPreferences();
        Registration[] active = registrationManager.getByStudent(student.getId());
        Registration[] cancelled = registrationManager.getCancelledByStudent(student.getId());
        Event[] requests = eventManager.getRequestsByStudent(student.getId());
        StudentNotice[] notices = new StudentNotice[active.length * 4 + cancelled.length + requests.length];
        int count = 0;
        java.time.LocalDateTime now = java.time.LocalDateTime.now(java.time.ZoneId.of("Asia/Kuala_Lumpur"));
        for (Registration registration : active) {
            Event event = eventManager.findById(registration.getEventId());
            if (event == null) continue;
            String id = registration.getRegId();
            if ("true".equals(preferences.get(7)) || registration.isManuallyAdded()) {
                notices[count++] = new StudentNotice("registration-" + id, "REGISTRATION",
                        registration.isManuallyAdded() ? "Registered by a Club Admin" : "Registration successful",
                        "Your registration for " + event.getTitle() + " is confirmed.",
                        registration.getDate().toString(), event.getId());
            }
            if ("true".equals(preferences.get(8)) && !event.getRevisedOn().isEmpty()) {
                notices[count++] = new StudentNotice("update-" + id + "-" + event.getRevisedOn(), "EVENT",
                        "Event updated", event.getTitle() + " was updated. Current venue: " + event.getVenue()
                                + ". " + event.getDate() + " at " + event.getTime()
                                + ". " + event.getFeeDisplay() + ". Deadline " + event.getDeadline()
                                + ". Status: " + event.getStatus() + ".", event.getRevisedOn(), event.getId());
            }
            if (!registration.getConflict().isEmpty()) {
                notices[count++] = new StudentNotice("conflict-" + id + "-" + registration.getConflictAt(), "EVENT",
                        "Schedule conflict", registration.getConflict(), registration.getConflictAt(), event.getId());
            }
            java.time.LocalDateTime start = event.getDate().atTime(event.getTime());
            java.time.LocalDateTime due = switch (registration.getReminder()) {
                case "1H" -> start.minusHours(1);
                case "1D" -> start.minusDays(1);
                case "3D" -> start.minusDays(3);
                default -> start;
            };
            if ("true".equals(preferences.get(6)) && Event.STATUS_APPROVED.equals(event.getStatus())
                    && due.isBefore(start) && !now.isBefore(due)) {
                notices[count++] = new StudentNotice("reminder-" + id + "-" + due, "REMINDER",
                        "Upcoming event reminder", event.getTitle() + " starts at " + event.getTime()
                                + " in " + event.getVenue() + ".", due.toString(), event.getId());
            }
        }
        for (Registration registration : cancelled) {
            if ("true".equals(preferences.get(7)) || !registration.getCancellationReason().isEmpty()) {
                Event event = eventManager.findById(registration.getEventId());
                String title = event == null ? registration.getEventId() : event.getTitle();
                notices[count++] = new StudentNotice("cancelled-" + registration.getRegId(), "REGISTRATION",
                        event != null && Event.STATUS_CANCELLED.equals(event.getStatus())
                                ? "Event cancelled" : "Registration cancelled",
                        "Your registration for " + title + " was cancelled."
                                + (registration.getCancellationReason().isEmpty() ? "" : " " + registration.getCancellationReason()),
                        registration.getCancelledOn().toString(), event == null ? "" : event.getId());
            }
        }
        for (Event request : requests) {
            if (Event.STATUS_PENDING.equals(request.getStatus())) continue;
            String status = Event.STATUS_APPROVED.equals(request.getStatus()) ? "approved" : "rejected";
            notices[count++] = new StudentNotice("request-" + request.getId() + "-" + status, "REQUEST",
                    "Requested event " + status, "Your proposed event " + request.getTitle() + " was " + status + ".",
                    request.getRevisedOn(), request.getId());
        }
        StudentNotice[] stored = noticeArchive.merge("student:" + student.getId(), java.util.Arrays.copyOf(notices, count));
        int visible = 0;
        for (StudentNotice notice : stored) {
            if (!preferences.isDismissed(notice.id())) stored[visible++] = notice;
        }
        return java.util.Arrays.copyOf(stored, visible);
    }

    private void recordEventNotices(Event event) throws IOException {
        if (event == null) return;
        for (Registration registration : registrationManager.getHistoryByEvent(event.getId())) {
            if (userManager.findById(registration.getStudentId()) instanceof Student student) {
                studentNotices(student);
            }
        }
        for (int i = 0; i < userManager.getUserCount(); i++) {
            if (userManager.getUsers()[i] instanceof ClubAdmin admin && admin.getClub().equals(event.getClub())) {
                clubNotices(admin);
            }
        }
    }


    // =================================================================
    // GET /api/me/profile
    // =================================================================

    /** Safe profile: name, id, role, interests. No password. */
    private void handleProfile(HttpExchange exchange, String method)
            throws IOException {
        if (!method.equals("GET")) {
            CampusPulseServer.sendJson(exchange, 405, JsonUtil.error(
                    "METHOD_NOT_ALLOWED", "Use GET for /api/me/profile"));
            return;
        }
        User user = requireUser(exchange);
        if (user == null) {
            return;
        }
        String[] keys = { "id", "name", "role", "roleDescription" };
        String[] values = {
                JsonUtil.quoted(user.getId()),
                JsonUtil.quoted(user.getName()),
                JsonUtil.quoted(user.getRole()),
                JsonUtil.quoted(user.getRoleDescription()) };
        if (user instanceof Student) {
            String[] k2 = new String[5];
            String[] v2 = new String[5];
            for (int i = 0; i < 4; i++) {
                k2[i] = keys[i];
                v2[i] = values[i];
            }
            k2[4] = "interests";
            v2[4] = JsonUtil.quoted(((Student) user).getInterests());
            keys = k2;
            values = v2;
        }
        CampusPulseServer.sendJson(exchange, 200,
                JsonUtil.success("Profile loaded", JsonUtil.object(keys, values)));
    }

    // =================================================================
    // GET /api/me/dashboard
    // =================================================================

    /**
     * Student statistics, all computed in Java over the real arrays:
     * registered count, upcoming count, categories of joined events,
     * and APPROVED events per category (campus-wide).
     */
    private void handleDashboard(HttpExchange exchange, String method)
            throws IOException {
        if (!method.equals("GET")) {
            CampusPulseServer.sendJson(exchange, 405, JsonUtil.error(
                    "METHOD_NOT_ALLOWED", "Use GET for /api/me/dashboard"));
            return;
        }
        User user = requireUser(exchange);
        if (user == null) {
            return;
        }
        Student student = requireStudent(exchange, user);
        if (student == null) {
            return;
        }

        LocalDate today = LocalDate.now();
        Registration[] regs = registrationManager.getByStudent(student.getId());
        int upcoming = 0;
        for (int i = 0; i < regs.length; i++) {
            Event e = eventManager.findById(regs[i].getEventId());
            if (e != null && !e.isPast(today)) {
                upcoming++;
            }
        }

        // my categories (plain counting loops)
        String[] catKeys = new String[Event.CATEGORIES.length];
        String[] catVals = new String[Event.CATEGORIES.length];
        for (int c = 0; c < Event.CATEGORIES.length; c++) {
            catKeys[c] = Event.CATEGORIES[c];
            int count = 0;
            for (int i = 0; i < regs.length; i++) {
                Event e = eventManager.findById(regs[i].getEventId());
                if (e != null && e.getCategory().equalsIgnoreCase(
                        Event.CATEGORIES[c])) {
                    count++;
                }
            }
            catVals[c] = String.valueOf(count);
        }

        // campus-wide APPROVED counts per category (backend helper)
        int[] campusCounts = eventManager.countByCategory();
        String[] campusVals = new String[campusCounts.length];
        for (int i = 0; i < campusCounts.length; i++) {
            campusVals[i] = String.valueOf(campusCounts[i]);
        }

        String data = "{"
                + "\"registeredCount\":" + regs.length + ","
                + "\"upcomingCount\":" + upcoming + ","
                + "\"myCategories\":" + JsonUtil.object(catKeys, catVals) + ","
                + "\"campusCategories\":" + JsonUtil.object(
                        Event.CATEGORIES, campusVals) + ","
                + "\"nextEvent\":" + nextEventJson(student.getId(), today) + ","
                + "\"requestCounts\":" + requestCountsJson(student.getId()) + ","
                + "\"upcomingEvents\":" + upcomingEventsJson(student.getId(), today)
                + "}";
        CampusPulseServer.sendJson(exchange, 200,
                JsonUtil.success("Dashboard loaded", data));
    }

    /** The student's next upcoming registered event (or null). */
    private String nextEventJson(String studentId, LocalDate today) {
        Registration[] regs = registrationManager.getByStudent(studentId);
        Event best = null;
        for (int i = 0; i < regs.length; i++) {
            Event e = eventManager.findById(regs[i].getEventId());
            if (e == null || e.isPast(today)) {
                continue;
            }
            if (best == null || e.getDate().isBefore(best.getDate())
                    || (e.getDate().isEqual(best.getDate())
                            && e.getTime().isBefore(best.getTime()))) {
                best = e;
            }
        }
        if (best == null) {
            return "null";
        }
        return "{\"id\":" + JsonUtil.quoted(best.getId())
                + ",\"title\":" + JsonUtil.quoted(best.getTitle())
                + ",\"date\":" + JsonUtil.quoted(String.valueOf(best.getDate()))
                + ",\"time\":" + JsonUtil.quoted(String.valueOf(best.getTime())) + "}";
    }

    /** Independent-request status counts for this student. */
    private String requestCountsJson(String studentId) {
        Event[] reqs = eventManager.getRequestsByStudent(studentId);
        int pending = 0;
        int approved = 0;
        int rejected = 0;
        for (int i = 0; i < reqs.length; i++) {
            String s = reqs[i].getStatus();
            if (s.equals(Event.STATUS_PENDING)) {
                pending++;
            } else if (s.equals(Event.STATUS_APPROVED)) {
                approved++;
            } else if (s.equals(Event.STATUS_REJECTED)) {
                rejected++;
            }
        }
        return "{\"total\":" + reqs.length + ",\"pending\":" + pending
                + ",\"approved\":" + approved + ",\"rejected\":" + rejected + "}";
    }

    /** The student's upcoming registered events (for the Next Up list). */
    private String upcomingEventsJson(String studentId, LocalDate today) {
        Registration[] regs = registrationManager.getByStudent(studentId);
        int count = 0;
        for (int i = 0; i < regs.length; i++) {
            Event e = eventManager.findById(regs[i].getEventId());
            if (e != null && !e.isPast(today)) {
                count++;
            }
        }
        Event[] list = new Event[count];
        int pos = 0;
        for (int i = 0; i < regs.length; i++) {
            Event e = eventManager.findById(regs[i].getEventId());
            if (e != null && !e.isPast(today)) {
                list[pos] = e;
                pos++;
            }
        }
        // simple date+time sort (plain loops)
        for (int i = 0; i < list.length; i++) {
            for (int j = 0; j < list.length - 1 - i; j++) {
                boolean later = list[j].getDate().isAfter(list[j + 1].getDate());
                boolean sameLater = list[j].getDate().isEqual(list[j + 1].getDate())
                        && list[j].getTime().isAfter(list[j + 1].getTime());
                if (later || sameLater) {
                    Event temp = list[j];
                    list[j] = list[j + 1];
                    list[j + 1] = temp;
                }
            }
        }
        String[] items = new String[list.length];
        for (int i = 0; i < list.length; i++) {
            items[i] = eventJson(list[i], false, false);
        }
        return jsonArray(items);
    }

    // =================================================================
    // POST /api/me/requests (Phase 8: student event requests)
    // =================================================================

    /**
     * Body: {title, category, capacity, date, time, endTime?, venue,
     * description, deadline?}. Only a Student may submit; all rules
     * run in EventManager.submitEventRequest (Java).
     */
    private void handleSubmitRequest(HttpExchange exchange, String method)
            throws IOException, CampusPulseException {
        if (!method.equals("POST")) {
            CampusPulseServer.sendJson(exchange, 405, JsonUtil.error(
                    "METHOD_NOT_ALLOWED", "Use POST for /api/me/requests"));
            return;
        }
        User user = requireUser(exchange);
        if (user == null) {
            return;
        }
        Student student = requireStudent(exchange, user);
        if (student == null) {
            return;
        }
        requireXhr(exchange);   // CSRF defence

        String body = CampusPulseServer.readBody(exchange);
        String[][] fields = JsonUtil.parseObject(body);
        String title = JsonUtil.getValue(fields, "title");
        String category = JsonUtil.getValue(fields, "category");
        String venue = JsonUtil.getValue(fields, "venue");
        String description = JsonUtil.getValue(fields, "description");
        String dateText = JsonUtil.getValue(fields, "date");
        String timeText = JsonUtil.getValue(fields, "time");
        String endTimeText = JsonUtil.getValue(fields, "endTime");
        String capacityText = JsonUtil.getValue(fields, "capacity");
        String deadlineText = JsonUtil.getValue(fields, "deadline");

        if (title == null || title.trim().isEmpty()) {
            throw new InvalidFileFormatException("'title' is required");
        }
        if (category == null || category.trim().isEmpty()) {
            throw new InvalidFileFormatException("'category' is required");
        }
        if (venue == null || venue.trim().isEmpty()) {
            throw new InvalidFileFormatException("'venue' is required");
        }
        if (dateText == null || dateText.trim().isEmpty()) {
            throw new InvalidFileFormatException("'date' is required");
        }
        if (timeText == null || timeText.trim().isEmpty()) {
            throw new InvalidFileFormatException("'time' is required");
        }
        if (capacityText == null || capacityText.trim().isEmpty()) {
            throw new InvalidFileFormatException("'capacity' is required");
        }

        LocalDate date;
        java.time.LocalTime time;
        LocalDate deadline;
        int capacity;
        try {
            date = LocalDate.parse(dateText.trim());
            time = java.time.LocalTime.parse(timeText.trim());
            capacity = Integer.parseInt(capacityText.trim());
            deadline = (deadlineText == null || deadlineText.trim().isEmpty())
                    ? date : LocalDate.parse(deadlineText.trim());
        } catch (java.time.format.DateTimeParseException e) {
            throw new InvalidFileFormatException("Invalid date or time format");
        } catch (NumberFormatException e) {
            throw new InvalidFileFormatException("Invalid capacity number");
        }

        java.time.LocalTime endTime = null;
        if (endTimeText != null && !endTimeText.trim().isEmpty()) {
            try {
                endTime = java.time.LocalTime.parse(endTimeText.trim());
            } catch (java.time.format.DateTimeParseException e) {
                throw new InvalidFileFormatException("Invalid end time format");
            }
        }

        Event e = new campuspulse.model.FreeEvent(
                eventManager.generateEventId(), title.trim(),
                Event.INDEPENDENT, venue.trim(), category.trim(), date, time,
                capacity, deadline, Event.STATUS_PENDING,
                description == null ? "" : description.trim());
        if (endTime != null) {
            e.setEndTime(endTime);
        }
        // every rule (future date, capacity >= 1, valid category...)
        // is enforced inside the manager
        String organizer = orDefault(JsonUtil.getValue(fields, "organizer"), student.getName());
        String contact = orDefault(JsonUtil.getValue(fields, "contactEmail"), student.getEmail());
        boolean studentForm = JsonUtil.getValue(fields, "organizer") != null
                || JsonUtil.getValue(fields, "contactEmail") != null;
        if (studentForm && (organizer.isBlank() || contact.isBlank() || capacity < 5 || capacity > 500)) {
            throw new InvalidEventDataException("Enter an organizer, UM email and expected attendance between 5 and 500");
        }
        if (studentForm && (description == null || description.isBlank() || endTime == null
                || !endTime.isAfter(time))) {
            throw new InvalidEventDataException("Describe the event and choose an end time after the start");
        }
        if (organizer.length() > 120 || organizer.matches("(?s).*[\r\n].*")
                || contact.length() > 150 || (!contact.isEmpty()
                && !contact.matches("(?i)[^@\\s|]+@(?:[a-z0-9-]+\\.)*um\\.edu\\.my"))) {
            throw new InvalidEventDataException("Enter a valid organizer and UM contact email");
        }
        e.setRequestContact(organizer.trim(), contact.trim(), LocalDate.now().toString());
        eventManager.submitEventRequest(student, e);
        saveAll(exchange);

        CampusPulseServer.sendJson(exchange, 201, JsonUtil.success(
                "Event request submitted - a System Admin will review it",
                rebuildEntryWith(eventJson(e, false, true),
                        "\"submitterId\":" + JsonUtil.quoted(e.getSubmitterId()))));
    }

    // =================================================================
    // GET /api/me/requests (Phase 8)
    // =================================================================

    /** The student's own independent event requests. */
    private void handleMyRequests(HttpExchange exchange, String method)
            throws IOException {
        if (!method.equals("GET")) {
            CampusPulseServer.sendJson(exchange, 405, JsonUtil.error(
                    "METHOD_NOT_ALLOWED", "Use GET for /api/me/requests"));
            return;
        }
        User user = requireUser(exchange);
        if (user == null) {
            return;
        }
        Student student = requireStudent(exchange, user);
        if (student == null) {
            return;
        }

        Event[] reqs = eventManager.getRequestsByStudent(student.getId());
        String[] items = new String[reqs.length];
        for (int i = 0; i < reqs.length; i++) {
            items[i] = rebuildEntryWith(eventJson(reqs[i], false, true),
                    "\"submitterId\":" + JsonUtil.quoted(
                            reqs[i].getSubmitterId()) + ",\"submittedOn\":"
                            + JsonUtil.quoted(reqs[i].getSubmittedOn()));
        }
        CampusPulseServer.sendJson(exchange, 200, JsonUtil.success(
                "Requests loaded", jsonArray(items)));
    }

    // =================================================================
    // POST /api/ai/translate
    // =================================================================

    /**
     * Body: {"eventId":"E001","language":"Malay"}
     * Translates the APPROVED event's text with the existing
     * translateWithFallback (never throws). The AI only ever runs
     * server-side; the reply text is escaped in the JSON response.
     */
    private void handleTranslate(HttpExchange exchange, String method)
            throws IOException, CampusPulseException {
        if (!method.equals("POST")) {
            CampusPulseServer.sendJson(exchange, 405, JsonUtil.error(
                    "METHOD_NOT_ALLOWED", "Use POST for /api/ai/translate"));
            return;
        }
        User user = requireUser(exchange);
        if (user == null) {
            return;
        }
        requireXhr(exchange);

        String body = CampusPulseServer.readBody(exchange);
        String[][] fields = JsonUtil.parseObject(body);
        String eventId = JsonUtil.getValue(fields, "eventId");
        String language = JsonUtil.getValue(fields, "language");
        if (eventId == null || eventId.trim().isEmpty()) {
            throw new InvalidFileFormatException("'eventId' is required");
        }
        if (language == null || language.trim().isEmpty()) {
            throw new InvalidFileFormatException("'language' is required");
        }

        Event event = eventManager.findById(eventId.trim());
        if (event == null || !event.getStatus().equals(Event.STATUS_APPROVED)) {
            throw new EventNotFoundException("No event with ID " + eventId);
        }

        String eventText = "Title: " + event.getTitle() + "\n"
                + "Description: " + event.getDescription() + "\n"
                + "Venue: " + event.getVenue() + "\n"
                + "Date: " + event.getDate() + " " + event.getTime() + "\n"
                + "Register by: " + event.getDeadline();

        // never throws: falls back to the original text with a notice
        String translation = aiAssistant.translateWithFallback(eventText,
                language.trim());

        boolean isFallback = translation.startsWith("[Translation is temporarily");
        String data = "{"
                + "\"eventId\":" + JsonUtil.quoted(event.getId()) + ","
                + "\"language\":" + JsonUtil.quoted(language.trim()) + ","
                + "\"text\":" + JsonUtil.quoted(translation) + ","
                + "\"fromFallback\":" + isFallback + "}";
        CampusPulseServer.sendJson(exchange, 200,
                JsonUtil.success("Translation ready", data));
    }

    // =================================================================
    // POST /api/ai/ask
    // =================================================================

    /**
     * Body: {"question":"Are there free workshops this week?"}
     * The chatbot context (which events the AI may see) is selected
     * IN JAVA by EventManager.getChatbotContext - the browser never
     * chooses the data. Chat history is kept per session server-side
     * (plain arrays, capped like AIAssistant.MAX_CHAT_HISTORY).
     */
    private record EvaConnection(boolean connected, long checkedAt) { }

    private volatile EvaConnection evaConnection;

    private boolean recentEvaCheck(EvaConnection connection) {
        return connection != null && System.nanoTime() - connection.checkedAt() < 30_000_000_000L;
    }

    private synchronized boolean checkEvaConnection() {
        EvaConnection current = evaConnection;
        if (recentEvaCheck(current)) return current.connected();
        boolean available = aiAssistant.probeEva();
        // A real reply or failure during the probe takes precedence.
        if (evaConnection != current) return evaConnection.connected();
        EvaConnection result = new EvaConnection(available, System.nanoTime());
        evaConnection = result;
        return result.connected();
    }

    private void handleAsk(HttpExchange exchange, String method)
            throws IOException, CampusPulseException {
        User user = requireUser(exchange);
        if (user == null) return;
        boolean clubRoute = exchange.getRequestURI().getPath().equals("/api/club/eva");
        if (clubRoute ? !(user instanceof ClubAdmin) : !(user instanceof Student || user instanceof ClubAdmin)) {
            CampusPulseServer.sendJson(exchange, 403, JsonUtil.error("FORBIDDEN", "Ask EVA is unavailable for this role"));
            return;
        }
        if (method.equals("GET")) {
            CampusPulseServer.sendJson(exchange, 200, JsonUtil.success("EVA status",
                    "{\"connected\":" + checkEvaConnection() + "}"));
            return;
        }
        if (!method.equals("POST")) {
            CampusPulseServer.sendJson(exchange, 405, JsonUtil.error(
                    "METHOD_NOT_ALLOWED", "Use GET or POST for EVA"));
            return;
        }
        requireXhr(exchange);
        String[][] fields = JsonUtil.parseObject(CampusPulseServer.readBody(exchange));
        String question = JsonUtil.getValue(fields, "question");
        if (question == null || question.isBlank() || question.length() > 500) {
            CampusPulseServer.sendJson(exchange, 400, JsonUtil.error(
                    "INVALID_QUESTION", "Enter a question of at most 500 characters"));
            return;
        }

        question = question.trim();
        String token = getSessionToken(exchange);
        int preset = EvaPresets.indexOf(question);
        LocalDate today = LocalDate.now(java.time.ZoneId.of("Asia/Kuala_Lumpur"));
        boolean club = user instanceof ClubAdmin;
        boolean malay = "ms".equals(club ? ((ClubAdmin) user).getPreferences().getLanguage()
                : ((Student) user).getPreferences().get(3));
        Event[] allowed = club ? clubEvents((ClubAdmin) user) : eventManager.getApprovedEvents();
        EvaConnection current = evaConnection;
        boolean connected = !recentEvaCheck(current) || current.connected();
        boolean rejected = false;
        boolean requested = asksForEvaRecommendations(question) || (preset >= 0 && preset <= 20);
        String answer = "";
        String cards = "[]";
        if (connected) {
            boolean weekly = asksForEvaWeeklyList(question);
            Event[] context = club ? allowed : eventManager.getChatbotContext(weekly ? "this week" : question, today);
            StringBuilder facts = new StringBuilder();
            if (club) facts.append("The user manages this club. Own events only. ").append(clubStats(allowed));
            for (int i = 0; i < context.length && i < 20; i++) {
                Event event = context[i];
                facts.append("\n").append(event.getTitle()).append(": ")
                        .append(registrationManager.seatsLeft(eventManager, event)).append(" seats remaining");
            }
            if (malay) facts.append("\nReply in Bahasa Melayu.");
            try {
                answer = aiAssistant.askEva(question, context, sessionManager.getChatHistoryUser(token),
                        sessionManager.getChatHistoryAssistant(token), facts.toString());
                if (answer == null || answer.isBlank()) throw new AIResponseException("Empty EVA response");
                evaConnection = new EvaConnection(true, System.nanoTime());
                if (weekly && !club) {
                    cards = evaEventCards(context);
                    if (!malay) answer = evaWeeklyListAnswer(context);
                } else if (question.matches("(?i)(hi|hello|hey|hai|helo|salam|assalamualaikum)([ ,]+eva)?[.!? ]*")) {
                    answer = malay ? "Helo! Saya EVA. Bagaimana saya boleh membantu anda?"
                            : "Hello! I'm EVA. How can I help you with campus events?";
                } else if (question.matches("(?i)(who are you|what can you do|what is eva|what are you)[.!? ]*")) {
                    answer = malay ? "Saya EVA, pembantu acara CampusPulse."
                            : "I'm EVA, the CampusPulse event assistant. I can answer questions about event dates, venues, fees and registration.";
                } else if (requested) {
                    cards = evaRecommendations(context, answer);
                }
            } catch (AIServiceException | AIResponseException error) {
                connected = false;
                evaConnection = new EvaConnection(false, System.nanoTime());
            }
        }
        if (!connected) {
            rejected = preset < 0;
            if (!rejected) {
                EvaPresets.Reply reply = new EvaPresets(eventManager, registrationManager)
                        .answer(preset, user, allowed, today, malay);
                answer = reply.answer();
                cards = evaEventCards(reply.events());
            }
        }
        String data = JsonUtil.object(new String[] { "question", "answer", "connected", "fromFallback",
                    "rejected", "recommendationsRequested", "events" },
                new String[] { JsonUtil.quoted(question), JsonUtil.quoted(answer), String.valueOf(connected),
                    String.valueOf(!connected && !rejected), String.valueOf(rejected),
                    String.valueOf(!rejected && requested), cards });
        sessionManager.appendChatHistory(token, question, rejected ? null : answer, data);
        CampusPulseServer.sendJson(exchange, 200, JsonUtil.success("EVA response", data));
    }

    private boolean asksForEvaRecommendations(String question) {
        if (asksForEvaWeeklyList(question)) return true;
        String request = question.trim().toLowerCase(java.util.Locale.ROOT);
        if (request.matches("(?s).*\\b(don['’]t|do not|no) (?:give me |show me )?"
                + "(recommend\\w*|suggest\\w*)\\b.*")) return false;
        return request.matches("(?s).*\\b(recommend|recommendations?|suggest|suggestions?|cadang\\w*|syor\\w*)\\b.*")
                || request.matches("(?s).*(\\b(what|which|are there any|(?:show|find|list)(?: me)?) "
                        + "(?:(?:all|the|some|any|upcoming|campus|free|sports) )*"
                        + "(events|workshops|competitions|talks)\\b|\\bwhat should i attend\\b|\\bacara apa\\b).*");
    }

    private boolean asksForEvaWeeklyList(String question) {
        return question.trim().matches("(?i)(?:please )?(?:list|show|find)(?: me)? (?:all )?(?:the )?"
                + "(?:campus )?events (?:for |happening )?this week[.!?]*"
                + "|what events are happening this week[.!?]*");
    }

    private String evaWeeklyListAnswer(Event[] events) {
        return events.length == 0 ? "There are no upcoming campus events this week."
                : "Here are the upcoming campus events this week.";
    }

    private String evaEventCards(Event[] events) {
        String[] cards = new String[events.length];
        for (int i = 0; i < events.length; i++) {
            cards[i] = evaEventCard(events[i]);
        }
        return jsonArray(cards);
    }

    private String evaEventCard(Event event) {
        String organiser = event.getClub();
        if (event.isIndependentRequest() && !event.getRequestOrganizer().isBlank()) {
            organiser = event.getRequestOrganizer();
        }
        return JsonUtil.object(
                new String[] { "id", "title", "club", "category", "date", "time", "venue",
                    "registrationPrice", "feeDisplay", "deadline", "remainingSeats" },
                new String[] { JsonUtil.quoted(event.getId()), JsonUtil.quoted(event.getTitle()),
                    JsonUtil.quoted(organiser), JsonUtil.quoted(event.getCategory()),
                    JsonUtil.quoted(event.getDate().toString()), JsonUtil.quoted(event.getTime().toString()),
                    JsonUtil.quoted(event.getVenue()), String.valueOf(event.getRegistrationPrice()),
                    JsonUtil.quoted(event.getFeeDisplay()), JsonUtil.quoted(event.getDeadline().toString()),
                    String.valueOf(registrationManager.seatsLeft(eventManager, event)) });
    }

    private String evaRecommendations(Event[] context, String answer) {
        String[] matched = new String[Math.min(3, context.length)];
        int count = 0;
        String reply = answer.toLowerCase(java.util.Locale.ROOT);
        for (Event event : context) {
            if (count == matched.length) break;
            if (reply.contains(event.getTitle().toLowerCase(java.util.Locale.ROOT))) {
                matched[count++] = evaEventCard(event);
            }
        }
        return jsonArray(java.util.Arrays.copyOf(matched, count));
    }

    // =================================================================
    // GET /api/ai/weekly-summary
    // =================================================================

    /**
     * Weekly summary for the Event Feed. The events are selected in
     * Java (approved, next 7 days). A cached summary is returned when
     * it is younger than AI_CACHE_MINUTES, so re-rendering the feed
     * does not trigger a new AI request.
     */
    private void handleWeeklySummary(HttpExchange exchange, String method)
            throws IOException {
        if (!method.equals("GET")) {
            CampusPulseServer.sendJson(exchange, 405, JsonUtil.error(
                    "METHOD_NOT_ALLOWED", "Use GET for /api/ai/weekly-summary"));
            return;
        }
        User user = requireUser(exchange);
        if (user == null) {
            return;
        }

        // cache check (per server, shared - it is the same data for
        // everyone: approved events of the next 7 days)
        long now = System.currentTimeMillis();
        boolean force = "true".equals(getQueryParam(exchange.getRequestURI().getRawQuery(), "refresh"));
        boolean cacheValid = !force && weeklySummaryCacheText != null
                && (now - weeklySummaryCacheAt) < AI_CACHE_MINUTES * 60L * 1000L;
        if (cacheValid) {
            String data = "{"
                    + "\"text\":" + JsonUtil.quoted(weeklySummaryCacheText) + ","
                    + "\"fromFallback\":" + weeklySummaryCacheIsFallback + ","
                    + "\"cached\":true}";
            CampusPulseServer.sendJson(exchange, 200,
                    JsonUtil.success("Weekly summary (cached)", data));
            return;
        }

        Event[] next7 = eventManager.getEventsNext7Days(LocalDate.now());
        String text = aiAssistant.weeklySummaryWithFallback(next7);
        weeklySummaryCacheText = text;
        weeklySummaryCacheAt = now;
        weeklySummaryCacheIsFallback =
                text.startsWith("(AI summary unavailable");

        String data = "{"
                + "\"text\":" + JsonUtil.quoted(text) + ","
                + "\"fromFallback\":" + weeklySummaryCacheIsFallback + ","
                + "\"cached\":false}";
        CampusPulseServer.sendJson(exchange, 200,
                JsonUtil.success("Weekly summary ready", data));
    }

    /** Weekly summary cache (plain variables - no Collections). */
    private String weeklySummaryCacheText = null;
    private long weeklySummaryCacheAt = 0;
    private boolean weeklySummaryCacheIsFallback = false;
    private static final long AI_CACHE_MINUTES = 10;

    /**
     * TEST-ONLY: clears the weekly-summary cache so the next request
     * really calls the AI again (used by Phase6BTest).
     */
    public void resetWeeklySummaryCacheForTest() {
        weeklySummaryCacheText = null;
        weeklySummaryCacheAt = 0;
        weeklySummaryCacheIsFallback = false;
    }

    /**
     * Rejects non-Club-Admins with 403 (FORBIDDEN). Returns the
     * ClubAdmin, or null after sending the error.
     */
    private campuspulse.model.ClubAdmin requireClubAdmin(HttpExchange exchange,
            User user) throws IOException {
        if (!(user instanceof campuspulse.model.ClubAdmin)) {
            CampusPulseServer.sendJson(exchange, 403, JsonUtil.error(
                    "FORBIDDEN", "This action is only available to club admins"));
            return null;
        }
        return (campuspulse.model.ClubAdmin) user;
    }

    // =================================================================
    // GET /api/club/dashboard (Phase 6C)
    // =================================================================

    /**
     * Club dashboard statistics, all computed in Java over the real
     * arrays: the club's events by status/date, total registrations
     * for those events, and events with upcoming deadlines.
     */
    private Event ownedClubEvent(ClubAdmin admin, String id) throws EventNotFoundException {
        Event event = id == null ? null : eventManager.findById(id);
        if (event == null || !admin.ownsEvent(event)) {
            throw new EventNotFoundException("Event not found for your club");
        }
        return event;
    }

    private void setClubEndTime(Event event, String value, java.time.LocalTime fallback)
            throws InvalidEventDataException {
        java.time.LocalTime end = value == null ? fallback : parseTime(value);
        if (value != null && !value.isBlank() && end == null) {
            throw new InvalidEventDataException("Enter a valid end time");
        }
        if (end != null && !end.isAfter(event.getTime())) {
            throw new InvalidEventDataException("End time must be after the start");
        }
        event.setEndTime(end);
    }

    private void flagScheduleClashes(Event updated) {
        for (Registration registration : registrationManager.getByEvent(updated.getId())) {
            StringBuilder clashes = new StringBuilder();
            for (Registration other : registrationManager.getByStudent(registration.getStudentId())) {
                Event event = eventManager.findById(other.getEventId());
                if (event != null && !event.getId().equals(updated.getId()) && event.overlaps(updated)) {
                    if (clashes.length() > 0) clashes.append(", ");
                    clashes.append(event.getTitle());
                }
            }
            if (clashes.length() > 0) {
                registration.setConflict(updated.getTitle() + " was rescheduled and now overlaps with "
                        + clashes + ". Both registrations remain active.", updated.getRevisedOn());
            }
        }
    }

    private void handleClubWorkspace(HttpExchange exchange, String method, String path)
            throws IOException, CampusPulseException {
        User user = requireUser(exchange);
        if (user == null) return;
        ClubAdmin admin = requireClubAdmin(exchange, user);
        if (admin == null) return;
        if (!method.equals("GET")) requireXhr(exchange);

        String query = exchange.getRequestURI().getRawQuery();
        String data;
        if (path.endsWith("/workspace") && method.equals("GET")) {
            data = clubWorkspaceJson(admin);
        } else if (path.endsWith("/workspace") && method.equals("PUT")) {
            updateClubAccount(admin, JsonUtil.parseObject(CampusPulseServer.readBody(exchange)));
            fileManager.saveUsers(userManager);
            data = clubWorkspaceJson(admin);
        } else if (path.endsWith("/participants") && method.equals("GET")) {
            ownedClubEvent(admin, getQueryParam(query, "eventId"));
            String term = orDefault(getQueryParam(query, "q"), "").trim().toLowerCase(java.util.Locale.ROOT);
            String[] hits = new String[20];
            int count = 0;
            for (int i = 0; !term.isEmpty() && i < userManager.getUserCount() && count < hits.length; i++) {
                if (userManager.getUsers()[i] instanceof Student student
                        && (student.getName().toLowerCase(java.util.Locale.ROOT).contains(term)
                        || student.getId().toLowerCase(java.util.Locale.ROOT).contains(term))) {
                    hits[count++] = JsonUtil.object(new String[] { "id", "name", "faculty" },
                            new String[] { JsonUtil.quoted(student.getId()), JsonUtil.quoted(student.getName()),
                                JsonUtil.quoted(student.getPreferences().get(1)) });
                }
            }
            data = jsonArray(java.util.Arrays.copyOf(hits, count));
        } else if (path.endsWith("/participants") && (method.equals("POST") || method.equals("DELETE"))) {
            String[][] fields = JsonUtil.parseObject(CampusPulseServer.readBody(exchange));
            Event event = ownedClubEvent(admin, JsonUtil.getValue(fields, "eventId"));
            if (method.equals("POST")) {
                String studentId = JsonUtil.getValue(fields, "studentId");
                User student = studentId == null ? null : userManager.findById(studentId);
                if (!(student instanceof Student)) throw new InvalidEventDataException("Choose an existing student");
                Integer teamSize = parseInt(JsonUtil.getValue(fields, "teamSize"));
                Registration registration = registrationManager.register(student, eventManager, event.getId(),
                        orDefault(JsonUtil.getValue(fields, "reminder"), "NONE"),
                        registrationField(orDefault(JsonUtil.getValue(fields, "paymentRef"), "-")),
                        registrationField(orDefault(JsonUtil.getValue(fields, "teamName"), "-")),
                        teamSize == null ? 0 : teamSize);
                registration.setManuallyAdded(true);
            } else {
                String reason = cleanClubText(JsonUtil.getValue(fields, "reason"), 500);
                if (reason.isEmpty()) throw new InvalidEventDataException("Enter a cancellation reason");
                registrationManager.removeParticipant(event.getId(), JsonUtil.getValue(fields, "regId"), reason);
            }
            saveAll(exchange);
            recordEventNotices(event);
            data = clubRegistrationsJson(event);
        } else if (path.endsWith("/notifications") && (method.equals("GET") || method.equals("PUT"))) {
            StudentNotice[] notices = clubNotices(admin);
            if (method.equals("PUT")) {
                String[][] fields = JsonUtil.parseObject(CampusPulseServer.readBody(exchange));
                String id = JsonUtil.getValue(fields, "id");
                boolean found = false;
                for (StudentNotice notice : notices) {
                    if ("all".equals(id) || notice.id().equals(id)) {
                        admin.getPreferences().read(notice.id());
                        found = true;
                    }
                }
                if (!found && !"all".equals(id)) throw new EventNotFoundException("Notification not found");
                fileManager.saveUsers(userManager);
            }
            data = clubNoticeJson(admin, notices);
        } else if (path.endsWith("/eva") && (method.equals("GET") || method.equals("POST") || method.equals("DELETE"))) {
            data = clubEva(exchange, method);
        } else if (path.endsWith("/export") && method.equals("GET")) {
            String format = getQueryParam(query, "format");
            String id = getQueryParam(query, "eventId");
            data = JsonUtil.quoted(clubExport(admin, format, id));
        } else {
            CampusPulseServer.sendJson(exchange, 405, JsonUtil.error("METHOD_NOT_ALLOWED", "Unsupported club operation"));
            return;
        }
        CampusPulseServer.sendJson(exchange, 200, JsonUtil.success("Club workspace updated", data));
    }

    private String cleanClubText(String value, int max) throws InvalidEventDataException {
        if (value == null) return "";
        if (value.length() > max) throw new InvalidEventDataException("Text must be at most " + max + " characters");
        return value.trim().replace('|', '/').replace('\n', ' ').replace('\r', ' ');
    }

    private void updateClubAccount(ClubAdmin admin, String[][] fields) throws InvalidEventDataException {
        ClubPreferences preferences = admin.getPreferences();
        if (JsonUtil.getValue(fields, "club") != null || JsonUtil.getValue(fields, "faculty") != null
                || JsonUtil.getValue(fields, "administratorId") != null) {
            throw new InvalidEventDataException("Club identity and assignments are managed by System Admin");
        }
        String description = JsonUtil.getValue(fields, "description");
        String contact = JsonUtil.getValue(fields, "contact");
        String name = JsonUtil.getValue(fields, "name");
        String email = JsonUtil.getValue(fields, "email");
        String password = JsonUtil.getValue(fields, "newPassword");
        String language = orDefault(JsonUtil.getValue(fields, "language"), preferences.getLanguage());
        String theme = orDefault(JsonUtil.getValue(fields, "theme"), preferences.getTheme());
        String backgroundMode = orDefault(JsonUtil.getValue(fields, "backgroundMode"), preferences.getBackgroundMode());
        String registration = orDefault(JsonUtil.getValue(fields, "registrations"), String.valueOf(preferences.hasRegistrations()));
        String reminders = orDefault(JsonUtil.getValue(fields, "reminders"), String.valueOf(preferences.hasReminders()));
        if (!(language.equals("en") || language.equals("ms")) || !(theme.equals("light") || theme.equals("dark"))
                || !AdminPreferences.isBackgroundMode(backgroundMode)
                || !(registration.equals("true") || registration.equals("false"))
                || !(reminders.equals("true") || reminders.equals("false"))) {
            throw new InvalidEventDataException("Invalid account preference");
        }
        String safeName = cleanClubText(name, 120);
        String safeDescription = description == null ? preferences.getDescription() : cleanClubText(description, 1200);
        String safeContact = contact == null ? preferences.getContact() : cleanClubText(contact, 150);
        if (name != null && safeName.isBlank()) throw new InvalidEventDataException("Enter a name");
        if (!safeContact.isEmpty() && !safeContact.matches("[^\\s@]+@[^\\s@]+\\.[^\\s@]+")) {
            throw new InvalidEventDataException("Enter a valid club contact email");
        }
        if (email != null) {
            email = email.trim();
            if (!email.matches("(?i)[a-z0-9._%+\\-]+@(?:[a-z0-9-]+\\.)*um\\.edu\\.my")) {
                throw new InvalidEventDataException("Enter an official UM email");
            }
            for (int i = 0; i < userManager.getUserCount(); i++) {
                User other = userManager.getUsers()[i];
                if (other != admin && email.equalsIgnoreCase(other.getEmail())) {
                    throw new InvalidEventDataException("That email is already in use");
                }
            }
        }
        if (password != null && (!admin.getPassword().equals(JsonUtil.getValue(fields, "currentPassword"))
                || password.length() < 6 || password.length() > 128 || password.matches("(?s).*[|\\r\\n].*"))) {
            throw new InvalidEventDataException("Check your current password and use 6 to 128 characters for the new password");
        }
        for (int i = 0; i < userManager.getUserCount(); i++) {
            if (userManager.getUsers()[i] instanceof ClubAdmin colleague && colleague.getClub().equals(admin.getClub())) {
                if (description != null || contact != null) colleague.getPreferences().setProfile(safeDescription, safeContact);
            }
        }
        preferences.setSettings(language, theme, Boolean.parseBoolean(registration), Boolean.parseBoolean(reminders), backgroundMode);
        if (name != null) admin.setName(safeName);
        if (email != null) admin.setEmail(email);
        if (password != null) admin.setPassword(password);
    }

    private String clubRegistrationsJson(Event event) {
        Registration[] records = registrationManager.getHistoryByEvent(event.getId());
        String[] items = new String[records.length];
        for (int i = 0; i < records.length; i++) {
            Registration r = records[i];
            User user = userManager.findById(r.getStudentId());
            String faculty = user instanceof Student student ? student.getPreferences().get(1) : "";
            String extra = "\"studentName\":" + JsonUtil.quoted(user == null ? r.getStudentId() : user.getName())
                    + ",\"faculty\":" + JsonUtil.quoted(faculty) + ",\"paymentRef\":" + JsonUtil.quoted(r.getPaymentRef())
                    + ",\"teamName\":" + JsonUtil.quoted(r.getTeamName()) + ",\"teamSize\":" + r.getTeamSize()
                    + ",\"cancelledOn\":" + JsonUtil.quoted(r.getCancelledOn() == null ? "" : r.getCancelledOn().toString())
                    + ",\"reason\":" + JsonUtil.quoted(r.getCancellationReason());
            items[i] = rebuildEntryWith(registrationJson(r, event), extra);
        }
        int active = registrationManager.getByEvent(event.getId()).length;
        return "{\"event\":" + eventJson(event, false, true) + ",\"registrations\":" + jsonArray(items)
                + ",\"total\":" + active + ",\"capacity\":" + event.getCapacity()
                + ",\"seatsLeft\":" + (event.getCapacity() - active) + "}";
    }

    private String clubWorkspaceJson(ClubAdmin admin) throws IOException {
        Event[] events = clubEvents(admin);
        String[] items = new String[events.length];
        String[] colleagues = new String[userManager.getUserCount()];
        int colleagueCount = 0;
        for (int i = 0; i < userManager.getUserCount(); i++) {
            if (userManager.getUsers()[i] instanceof ClubAdmin colleague && colleague.getClub().equals(admin.getClub())) {
                colleagues[colleagueCount++] = safeProfile(colleague);
            }
        }
        for (int i = 0; i < events.length; i++) {
            Event event = events[i];
            items[i] = rebuildEntryWith(eventJson(event, false, true),
                    "\"registrations\":" + registrationManager.getByEvent(event.getId()).length
                    + ",\"registrationHistory\":" + registrationManager.getHistoryByEvent(event.getId()).length);
        }
        ClubPreferences pref = admin.getPreferences();
        String profile = JsonUtil.object(
                new String[] { "club", "description", "contact", "faculty", "language", "theme", "registrationNotices", "eventReminders", "backgroundMode" },
                new String[] { JsonUtil.quoted(admin.getClub()), JsonUtil.quoted(pref.getDescription()),
                    JsonUtil.quoted(pref.getContact()), JsonUtil.quoted(pref.getFaculty()), JsonUtil.quoted(pref.getLanguage()),
                    JsonUtil.quoted(pref.getTheme()), String.valueOf(pref.hasRegistrations()), String.valueOf(pref.hasReminders()),
                    JsonUtil.quoted(pref.getBackgroundMode()) });
        return "{\"account\":" + safeProfile(admin) + ",\"profile\":" + profile
                + ",\"administrators\":" + jsonArray(java.util.Arrays.copyOf(colleagues, colleagueCount))
                + ",\"events\":" + jsonArray(items) + ",\"stats\":" + clubStats(events)
                + ",\"notifications\":" + clubNoticeJson(admin, clubNotices(admin)) + "}";
    }

    private String clubStats(Event[] events) {
        String[] students = new String[registrationManager.getRegistrationCount()];
        int unique = 0;
        int total = 0;
        int upcoming = 0;
        int upcomingRegistrations = 0;
        int capacity = 0;
        int[] categories = new int[Event.CATEGORIES.length];
        int[] types = new int[3];
        int[] trend = new int[30];
        LocalDate today = LocalDate.now();
        for (Event event : events) {
            if (!Event.STATUS_CANCELLED.equals(event.getStatus())) capacity += event.getCapacity();
            boolean upcomingEvent = Event.STATUS_APPROVED.equals(event.getStatus()) && !event.isPast(today);
            if (upcomingEvent) upcoming++;
            for (int i = 0; i < categories.length; i++) {
                if (Event.CATEGORIES[i].equals(event.getCategory())) categories[i]++;
            }
            types[event instanceof CompetitionEvent ? 2 : event instanceof PaidEvent ? 1 : 0]++;
            for (Registration registration : registrationManager.getByEvent(event.getId())) {
                total++;
                if (upcomingEvent) upcomingRegistrations++;
                boolean known = false;
                for (int i = 0; i < unique; i++) {
                    if (students[i].equals(registration.getStudentId())) known = true;
                }
                if (!known) students[unique++] = registration.getStudentId();
            }
            for (Registration registration : registrationManager.getHistoryByEvent(event.getId())) {
                long day = java.time.temporal.ChronoUnit.DAYS.between(today.minusDays(29), registration.getDate());
                if (day >= 0 && day < trend.length) trend[(int) day]++;
            }
        }
        String[] categoryRows = new String[categories.length];
        for (int i = 0; i < categories.length; i++) {
            categoryRows[i] = JsonUtil.object(new String[] { "category", "count" },
                    new String[] { JsonUtil.quoted(Event.CATEGORIES[i]), String.valueOf(categories[i]) });
        }
        String[] trendRows = new String[trend.length];
        for (int i = 0; i < trend.length; i++) {
            trendRows[i] = JsonUtil.object(new String[] { "date", "count" },
                    new String[] { JsonUtil.quoted(today.minusDays(trend.length - 1 - i).toString()), String.valueOf(trend[i]) });
        }
        return "{\"total\":" + events.length + ",\"registrations\":" + total + ",\"upcoming\":" + upcoming
                + ",\"upcomingRegistrations\":" + upcomingRegistrations + ",\"unique\":" + unique
                + ",\"utilisation\":" + (capacity == 0 ? 0 : Math.round(total * 100.0 / capacity))
                + ",\"categories\":" + jsonArray(categoryRows) + ",\"types\":" + java.util.Arrays.toString(types)
                + ",\"trend\":" + jsonArray(trendRows) + "}";
    }

    private StudentNotice[] clubNotices(ClubAdmin admin) throws IOException {
        Event[] events = clubEvents(admin);
        StudentNotice[] notices = new StudentNotice[events.length * 4 + registrationManager.getRegistrationCount()
                + registrationManager.getCancelledRegistrations().length];
        ClubPreferences preferences = admin.getPreferences();
        int count = 0;
        LocalDate today = LocalDate.now();
        for (Event event : events) {
            if (Event.STATUS_REVOKED.equals(event.getStatus()) || Event.STATUS_DELETED.equals(event.getStatus())) {
                String revised = event.getRevisedOn();
                notices[count++] = new StudentNotice("moderation-" + event.getId() + "-" + event.getStatus(),
                        "MODERATION", "Event removed by System Admin", event.getModerationReason(),
                        revised == null || revised.isBlank() || "-".equals(revised) ? event.getDate().toString() : revised,
                        event.getId());
            }
            int active = registrationManager.getByEvent(event.getId()).length;
            if (preferences.hasRegistrations()) {
                for (Registration r : registrationManager.getHistoryByEvent(event.getId())) {
                    boolean cancelled = r.getCancelledOn() != null;
                    notices[count++] = new StudentNotice((cancelled ? "cancel-" : "register-") + r.getRegId(),
                            "REGISTRATION", cancelled ? "Registration cancelled" : "New registration",
                            event.getTitle() + " · " + r.getRegId(),
                            (cancelled ? r.getCancelledOn() : r.getDate()).toString(), event.getId());
                }
                if (Event.STATUS_APPROVED.equals(event.getStatus()) && active * 100 >= event.getCapacity() * 90
                        && !event.isPast(today)) {
                    boolean full = active >= event.getCapacity();
                    notices[count++] = new StudentNotice((full ? "full-" : "capacity-") + event.getId(),
                            "REGISTRATION", full ? "Your event is full" : "Your event is approaching maximum capacity",
                            event.getTitle() + " · " + active + " / " + event.getCapacity() + " registered",
                            event.getDate().toString(), event.getId());
                }
            }
            if (preferences.hasReminders() && Event.STATUS_APPROVED.equals(event.getStatus()) && !event.isPast(today)) {
                if (!event.getDeadline().isBefore(today) && !event.getDeadline().isAfter(today.plusDays(3))) {
                    notices[count++] = new StudentNotice("deadline-" + event.getId() + "-" + event.getDeadline(),
                            "REMINDER", "Registration deadline approaching", event.getTitle() + " closes " + event.getDeadline(),
                            event.getDeadline().toString(), event.getId());
                }
                if (!event.getDate().isAfter(today.plusDays(1))) {
                    notices[count++] = new StudentNotice("event-" + event.getId() + "-" + event.getDate() + "-" + event.getTime(),
                            "REMINDER", "Upcoming event", event.getTitle() + " starts " + event.getDate() + " at " + event.getTime(),
                            event.getDate().toString(), event.getId());
                }
            }
        }
        StudentNotice[] stored = noticeArchive.merge("club:" + admin.getClub(), java.util.Arrays.copyOf(notices, count));
        int visible = 0;
        for (StudentNotice notice : stored) {
            if (notice.type().equals("MODERATION")
                    || (notice.type().equals("REMINDER") ? preferences.hasReminders() : preferences.hasRegistrations())) {
                stored[visible++] = notice;
            }
        }
        return java.util.Arrays.copyOf(stored, visible);
    }

    private String clubNoticeJson(ClubAdmin admin, StudentNotice[] notices) {
        String[] rows = new String[notices.length];
        for (int i = 0; i < notices.length; i++) {
            StudentNotice n = notices[i];
            rows[i] = JsonUtil.object(new String[] { "id", "type", "title", "message", "date", "eventId", "read" },
                    new String[] { JsonUtil.quoted(n.id()), JsonUtil.quoted(n.type()), JsonUtil.quoted(n.title()),
                        JsonUtil.quoted(n.message()), JsonUtil.quoted(n.date()), JsonUtil.quoted(n.eventId()),
                        String.valueOf(admin.getPreferences().isRead(n.id())) });
        }
        return jsonArray(rows);
    }

    private String clubEva(HttpExchange exchange, String method) {
        String token = getSessionToken(exchange);
        if (method.equals("DELETE")) sessionManager.clearChatHistory(token);
        return jsonArray(sessionManager.getChatHistoryDisplay(token));
    }

    private String clubExport(ClubAdmin admin, String format, String id) throws CampusPulseException {
        StringBuilder text = new StringBuilder();
        if ("ics".equals(format)) {
            text.append("BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//CampusPulse//Club Calendar//EN\r\n");
            java.time.format.DateTimeFormatter stamp = java.time.format.DateTimeFormatter.ofPattern("yyyyMMdd'T'HHmmss");
            for (Event event : clubEvents(admin)) {
                if (!Event.STATUS_APPROVED.equals(event.getStatus())) continue;
                java.time.LocalDateTime start = event.getDate().atTime(event.getTime());
                text.append("BEGIN:VEVENT\r\nUID:").append(event.getId()).append("@campuspulse\r\n")
                        .append("DTSTAMP:").append(java.time.ZonedDateTime.now(java.time.ZoneOffset.UTC).format(stamp)).append("Z\r\n")
                        .append("DTSTART:").append(start.minusHours(8).format(stamp)).append("Z\r\n")
                        .append("DTEND:").append(start.plusMinutes(event.durationMinutes()).minusHours(8).format(stamp)).append("Z\r\n")
                        .append("SUMMARY:").append(clubIcsText(event.getTitle())).append("\r\nLOCATION:")
                        .append(clubIcsText(event.getVenue())).append("\r\nEND:VEVENT\r\n");
            }
            return text.append("END:VCALENDAR\r\n").toString();
        }
        if ("registrations".equals(format)) {
            Event event = ownedClubEvent(admin, id);
            text.append("Registration ID,Student ID,Student name,Registered on,Cancelled on,Reason\r\n");
            for (Registration r : registrationManager.getHistoryByEvent(event.getId())) {
                User student = userManager.findById(r.getStudentId());
                csvRow(text, r.getRegId(), r.getStudentId(), student == null ? "" : student.getName(),
                        r.getDate().toString(), r.getCancelledOn() == null ? "" : r.getCancelledOn().toString(),
                        r.getCancellationReason());
            }
        } else if ("analytics".equals(format)) {
            text.append("Event ID,Title,Category,Type,Date,Registration count,Capacity,Status\r\n");
            for (Event event : clubEvents(admin)) {
                csvRow(text, event.getId(), event.getTitle(), event.getCategory(), eventTypeOf(event),
                        event.getDate().toString(), String.valueOf(registrationManager.getByEvent(event.getId()).length),
                        String.valueOf(event.getCapacity()), event.getStatus());
            }
        } else {
            throw new InvalidEventDataException("Unknown export format");
        }
        return text.toString();
    }

    private String clubIcsText(String value) {
        return value.replace("\\", "\\\\").replace("\r", "").replace("\n", "\\n")
                .replace(",", "\\,").replace(";", "\\;");
    }

    private void csvRow(StringBuilder out, String... fields) {
        for (int i = 0; i < fields.length; i++) {
            if (i > 0) out.append(',');
            String field = fields[i];
            if (!field.isEmpty() && "=+-@\t\r\n".indexOf(field.charAt(0)) >= 0) field = "'" + field;
            out.append('"').append(field.replace("\"", "\"\"")).append('"');
        }
        out.append("\r\n");
    }


    private void handleClubDashboard(HttpExchange exchange, String method)
            throws IOException {
        if (!method.equals("GET")) {
            CampusPulseServer.sendJson(exchange, 405, JsonUtil.error(
                    "METHOD_NOT_ALLOWED", "Use GET for /api/club/dashboard"));
            return;
        }
        User user = requireUser(exchange);
        if (user == null) {
            return;
        }
        campuspulse.model.ClubAdmin admin = requireClubAdmin(exchange, user);
        if (admin == null) {
            return;
        }

        Event[] mine = clubEvents(admin);
        LocalDate today = LocalDate.now();
        int total = mine.length;
        int approved = 0;
        int pending = 0;
        int rejected = 0;
        int upcoming = 0;
        int past = 0;
        int registrations = 0;
        int deadlineSoon = 0;
        for (int i = 0; i < mine.length; i++) {
            Event e = mine[i];
            if (e.getStatus().equals(Event.STATUS_APPROVED)) {
                approved++;
            } else if (e.getStatus().equals(Event.STATUS_PENDING)) {
                pending++;
            } else if (e.getStatus().equals(Event.STATUS_REJECTED)) {
                rejected++;
            }
            if (e.isPast(today)) {
                past++;
            } else {
                upcoming++;
                if (!e.getDeadline().isBefore(today)
                        && !e.getDeadline().isAfter(today.plusDays(7))) {
                    deadlineSoon++;
                }
            }
            registrations += registrationManager.getByEvent(e.getId()).length;
        }

        String[] keys = { "club", "total", "approved", "pending", "rejected",
                "upcoming", "past", "registrations", "deadlineSoon" };
        String[] values = {
                JsonUtil.quoted(admin.getClub()),
                String.valueOf(total), String.valueOf(approved),
                String.valueOf(pending), String.valueOf(rejected),
                String.valueOf(upcoming), String.valueOf(past),
                String.valueOf(registrations), String.valueOf(deadlineSoon) };
        CampusPulseServer.sendJson(exchange, 200, JsonUtil.success(
                "Club dashboard loaded", JsonUtil.object(keys, values)));
    }

    // =================================================================
    // GET /api/club/events (Phase 6C)
    // =================================================================

    /**
     * The club's own events with per-event registration counts and
     * seats. Query params: status (PENDING/APPROVED/REJECTED),
     * when (upcoming/past), q (keyword in title/venue).
     * Ownership is decided in Java from the session - the browser
     * never supplies a club.
     */
    private void handleClubEvents(HttpExchange exchange, String method)
            throws IOException {
        if (!method.equals("GET")) {
            CampusPulseServer.sendJson(exchange, 405, JsonUtil.error(
                    "METHOD_NOT_ALLOWED", "Use GET for /api/club/events"));
            return;
        }
        User user = requireUser(exchange);
        if (user == null) {
            return;
        }
        campuspulse.model.ClubAdmin admin = requireClubAdmin(exchange, user);
        if (admin == null) {
            return;
        }

        String query = exchange.getRequestURI().getRawQuery();
        String status = getQueryParam(query, "status");
        String when = getQueryParam(query, "when");
        String q = getQueryParam(query, "q");

        LocalDate today = LocalDate.now();
        Event[] mine = clubEvents(admin);
        int count = 0;
        for (int i = 0; i < mine.length; i++) {
            if (eventMatchesFilters(mine[i], status, when, q, today)) {
                count++;
            }
        }
        Event[] filtered = new Event[count];
        int pos = 0;
        for (int i = 0; i < mine.length; i++) {
            if (eventMatchesFilters(mine[i], status, when, q, today)) {
                filtered[pos] = mine[i];
                pos++;
            }
        }

        String[] items = new String[filtered.length];
        for (int i = 0; i < filtered.length; i++) {
            Event e = filtered[i];
            int regs = registrationManager.getByEvent(e.getId()).length;
            items[i] = rebuildObject(eventJson(e, false, true),
                    e.getCapacity() - regs, "null")
                    .replaceFirst("\\}$",
                            ",\"registrations\":" + regs + "}");
        }
        CampusPulseServer.sendJson(exchange, 200, JsonUtil.success(
                "Club events loaded", jsonArray(items)));
    }

    /** All events belonging to this admin's club (Java-side filter). */
    private Event[] clubEvents(campuspulse.model.ClubAdmin admin) {
        Event[] all = eventManager.getEvents();
        int count = 0;
        for (int i = 0; i < eventManager.getEventCount(); i++) {
            if (all[i].getClub().equals(admin.getClub())) {
                count++;
            }
        }
        Event[] mine = new Event[count];
        int pos = 0;
        for (int i = 0; i < eventManager.getEventCount(); i++) {
            if (all[i].getClub().equals(admin.getClub())) {
                mine[pos] = all[i];
                pos++;
            }
        }
        return mine;
    }

    /** One event against the My Events filters (Java-side). */
    private boolean eventMatchesFilters(Event e, String status, String when,
            String q, LocalDate today) {
        if (status != null && !status.trim().isEmpty()
                && !e.getStatus().equalsIgnoreCase(status.trim())) {
            return false;
        }
        if (when != null && !when.trim().isEmpty()) {
            boolean isPast = e.isPast(today);
            if (when.equalsIgnoreCase("past") && !isPast) {
                return false;
            }
            if ((when.equalsIgnoreCase("upcoming")) && isPast) {
                return false;
            }
        }
        if (q != null && !q.trim().isEmpty()) {
            String lower = q.trim().toLowerCase();
            if (!e.getTitle().toLowerCase().contains(lower)
                    && !e.getVenue().toLowerCase().contains(lower)) {
                return false;
            }
        }
        return true;
    }

    // =================================================================
    // POST /api/club/create-event (Phase 6C)
    // =================================================================

    /**
     * Creates an event from the form data. The club is FORCED from
     * the admin's profile (an admin can never create for another
     * club); the status is always PENDING (createEvent does both in
     * Java). Type-specific fields:
     *   FREE: no extras
     *   PAID: fee (number, RM)
     *   COMPETITION: teamMin, teamMax, prize
     */
    private void handleCreateEvent(HttpExchange exchange, String method)
            throws IOException, CampusPulseException {
        if (!method.equals("POST")) {
            CampusPulseServer.sendJson(exchange, 405, JsonUtil.error(
                    "METHOD_NOT_ALLOWED", "Use POST for /api/club/create-event"));
            return;
        }
        User user = requireUser(exchange);
        if (user == null) {
            return;
        }
        campuspulse.model.ClubAdmin admin = requireClubAdmin(exchange, user);
        if (admin == null) {
            return;
        }
        requireXhr(exchange);

        String body = CampusPulseServer.readBody(exchange);
        String[][] fields = JsonUtil.parseObject(body);

        String type = orDefault(JsonUtil.getValue(fields, "type"), "FREE")
                .trim().toUpperCase();
        String title = JsonUtil.getValue(fields, "title");
        String venue = JsonUtil.getValue(fields, "venue");
        String category = JsonUtil.getValue(fields, "category");
        String description = orDefault(JsonUtil.getValue(fields, "description"), "");
        LocalDate date = parseDate(JsonUtil.getValue(fields, "date"));
        java.time.LocalTime time = parseTime(JsonUtil.getValue(fields, "time"));
        LocalDate deadline = parseDate(JsonUtil.getValue(fields, "deadline"));
        Integer capacity = parseInt(JsonUtil.getValue(fields, "capacity"));
        if (title == null || title.trim().isEmpty()) {
            throw new InvalidFileFormatException("'title' is required");
        }
        if (venue == null || venue.trim().isEmpty()) {
            throw new InvalidFileFormatException("'venue' is required");
        }
        if (date == null) {
            throw new InvalidFileFormatException(
                    "'date' is required (yyyy-mm-dd)");
        }
        if (time == null) {
            throw new InvalidFileFormatException(
                    "'time' is required (HH:MM, 24-hour)");
        }
        if (capacity == null) {
            throw new InvalidFileFormatException(
                    "'capacity' is required (a whole number)");
        }
        if (deadline == null) {
            throw new InvalidFileFormatException(
                    "'deadline' is required (yyyy-mm-dd)");
        }

        // build the right subclass (the polymorphism stays in Java)
        Event event;
        if (type.equals("PAID")) {
            Double fee = parseDouble(JsonUtil.getValue(fields, "fee"));
            if (fee == null || fee <= 0) {
                throw new InvalidFileFormatException(
                        "Paid events need a fee greater than 0 (RM)");
            }
            event = new campuspulse.model.PaidEvent(
                    eventManager.generateEventId(), title.trim(),
                    admin.getClub(), venue.trim(), category, date, time,
                    capacity, deadline, Event.STATUS_PENDING,
                    description, fee);
        } else if (type.equals("COMPETITION")) {
            Integer teamMin = parseInt(JsonUtil.getValue(fields, "teamMin"));
            Integer teamMax = parseInt(JsonUtil.getValue(fields, "teamMax"));
            String prize = orDefault(JsonUtil.getValue(fields, "prize"), "-");
            if (teamMin == null || teamMax == null || teamMin < 1
                    || teamMax < teamMin) {
                throw new InvalidFileFormatException(
                        "Competitions need a team size range (min >= 1, max >= min)");
            }
            event = new campuspulse.model.CompetitionEvent(
                    eventManager.generateEventId(), title.trim(),
                    admin.getClub(), venue.trim(), category, date, time,
                    capacity, deadline, Event.STATUS_PENDING,
                    description, teamMin, teamMax, prize);
        } else {
            event = new campuspulse.model.FreeEvent(
                    eventManager.generateEventId(), title.trim(),
                    admin.getClub(), venue.trim(), category, date, time,
                    capacity, deadline, Event.STATUS_PENDING, description);
        }

        applyTeamFee(event, JsonUtil.getValue(fields, "teamFee"), 0);
        setClubEndTime(event, JsonUtil.getValue(fields, "endTime"), null);
        event.setPaymentInstructions(cleanClubText(JsonUtil.getValue(fields, "paymentInstructions"), 300));
        // Java validates the details and publishes under the administrator's assigned club.
        eventManager.createEvent(user, event);
        saveAll(exchange);

        String data = rebuildObject(eventJson(event, false, true),
                registrationManager.seatsLeft(eventManager, event), "null");
        CampusPulseServer.sendJson(exchange, 201, JsonUtil.success(
                "Event published", data));
    }

    // =================================================================
    // GET/PUT/DELETE /api/club/events/{id} (Phase 6C)
    // =================================================================

    /**
     * One own-club event (GET), edit (PUT) or delete (DELETE).
     * Ownership is checked in the Java managers (updateEvent /
     * deleteEvent throw UnauthorizedActionException for other clubs).
     */
    private void handleClubEventItem(HttpExchange exchange, String method,
            String id) throws IOException, CampusPulseException {
        User user = requireUser(exchange);
        if (user == null) {
            return;
        }
        campuspulse.model.ClubAdmin admin = requireClubAdmin(exchange, user);
        if (admin == null) {
            return;
        }

        if (method.equals("GET")) {
            Event event = eventManager.findById(id);
            if (event == null || !event.getClub().equals(admin.getClub())) {
                // unknown OR another club's event: same answer
                throw new EventNotFoundException("No event with ID " + id
                        + " for your club");
            }
            int regs = registrationManager.getByEvent(id).length;
            String data = rebuildObject(eventJson(event, false, true),
                    event.getCapacity() - regs, "null")
                    .replaceFirst("\\}$", ",\"registrations\":" + regs + "}");
            CampusPulseServer.sendJson(exchange, 200,
                    JsonUtil.success("Event loaded", data));
            return;
        }

        if (method.equals("PUT")) {
            requireXhr(exchange);
            String body = CampusPulseServer.readBody(exchange);
            String[][] fields = JsonUtil.parseObject(body);

            Event existing = eventManager.findById(id);
            if (existing == null || !existing.getClub().equals(admin.getClub())) {
                throw new EventNotFoundException("No event with ID " + id
                        + " for your club");
            }

            String type = orDefault(JsonUtil.getValue(fields, "type"),
                    eventTypeOf(existing)).trim().toUpperCase();
            String title = JsonUtil.getValue(fields, "title");
            String venue = JsonUtil.getValue(fields, "venue");
            String category = JsonUtil.getValue(fields, "category");
            String description = orDefault(
                    JsonUtil.getValue(fields, "description"),
                    existing.getDescription());
            LocalDate date = parseDate(JsonUtil.getValue(fields, "date"));
            java.time.LocalTime time = parseTime(JsonUtil.getValue(fields, "time"));
            LocalDate deadline = parseDate(JsonUtil.getValue(fields, "deadline"));
            Integer capacity = parseInt(JsonUtil.getValue(fields, "capacity"));
            if (title == null || title.trim().isEmpty()) {
                throw new InvalidFileFormatException("'title' is required");
            }
            if (venue == null || venue.trim().isEmpty()) {
                throw new InvalidFileFormatException("'venue' is required");
            }
            if (date == null) {
                throw new InvalidFileFormatException(
                        "'date' is required (yyyy-mm-dd)");
            }
            if (time == null) {
                throw new InvalidFileFormatException(
                        "'time' is required (HH:MM, 24-hour)");
            }
            if (capacity == null) {
                throw new InvalidFileFormatException(
                        "'capacity' is required (a whole number)");
            }
            if (deadline == null) {
                throw new InvalidFileFormatException(
                        "'deadline' is required (yyyy-mm-dd)");
            }

            // rebuild with the SAME id; updateEvent re-checks ownership
            // and resets the status to PENDING for re-approval (Java rule)
            Event updated;
            if (type.equals("PAID")) {
                Double fee = parseDouble(JsonUtil.getValue(fields, "fee"));
                double oldFee = (existing instanceof campuspulse.model.PaidEvent)
                        ? ((campuspulse.model.PaidEvent) existing).getFee() : 0;
                double feeValue = (fee == null) ? oldFee : fee;
                if (feeValue <= 0) {
                    throw new InvalidFileFormatException(
                            "Paid events need a fee greater than 0 (RM)");
                }
                updated = new campuspulse.model.PaidEvent(existing.getId(),
                        title.trim(), existing.getClub(), venue.trim(),
                        category, date, time, capacity, deadline,
                        existing.getStatus(), description, feeValue);
            } else if (type.equals("COMPETITION")) {
                Integer teamMin = parseInt(JsonUtil.getValue(fields, "teamMin"));
                Integer teamMax = parseInt(JsonUtil.getValue(fields, "teamMax"));
                int oldMin = 1;
                int oldMax = 1;
                if (existing instanceof campuspulse.model.CompetitionEvent) {
                    campuspulse.model.CompetitionEvent c =
                            (campuspulse.model.CompetitionEvent) existing;
                    oldMin = c.getTeamMin();
                    oldMax = c.getTeamMax();
                }
                String prize = orDefault(JsonUtil.getValue(fields, "prize"), "-");
                int min = (teamMin == null) ? oldMin : teamMin;
                int max = (teamMax == null) ? oldMax : teamMax;
                if (min < 1 || max < min) {
                    throw new InvalidFileFormatException(
                            "Competitions need a team size range "
                            + "(min >= 1, max >= min)");
                }
                updated = new campuspulse.model.CompetitionEvent(
                        existing.getId(), title.trim(), existing.getClub(),
                        venue.trim(), category, date, time, capacity,
                        deadline, existing.getStatus(), description,
                        min, max, prize);
            } else {
                updated = new campuspulse.model.FreeEvent(existing.getId(),
                        title.trim(), existing.getClub(), venue.trim(),
                        category, date, time, capacity, deadline,
                        existing.getStatus(), description);
            }

            applyTeamFee(updated, JsonUtil.getValue(fields, "teamFee"),
                    existing instanceof CompetitionEvent ? existing.getRegistrationPrice() : 0);
            String end = JsonUtil.getValue(fields, "endTime");
            setClubEndTime(updated, end, existing.getEndTime());
            String instructions = JsonUtil.getValue(fields, "paymentInstructions");
            updated.setPaymentInstructions(instructions == null ? existing.getPaymentInstructions()
                    : cleanClubText(instructions, 300));
            boolean rescheduled = !existing.getDate().equals(updated.getDate())
                    || !existing.getTime().equals(updated.getTime())
                    || !java.util.Objects.equals(existing.getEndTime(), updated.getEndTime());
            boolean important = rescheduled || !existing.getVenue().equals(updated.getVenue())
                    || !existing.getDeadline().equals(updated.getDeadline())
                    || existing.getRegistrationPrice() != updated.getRegistrationPrice()
                    || !existing.getExtraFileField().equals(updated.getExtraFileField())
                    || !existing.getDescription().equals(updated.getDescription())
                    || !existing.getPaymentInstructions().equals(updated.getPaymentInstructions());
            updated.setRevisedOn(important ? java.time.LocalDateTime.now().toString() : existing.getRevisedOn());
            if (updated.getCapacity() < registrationManager.getByEvent(id).length) {
                throw new InvalidEventDataException("Capacity cannot be lower than active registrations");
            }
            eventManager.updateEvent(user, updated);
            if (rescheduled) flagScheduleClashes(updated);
            saveAll(exchange);
            if (important) recordEventNotices(updated);

            Event saved = eventManager.findById(id);
            int regs = registrationManager.getByEvent(id).length;
            String data = rebuildObject(eventJson(saved, false, true),
                    saved.getCapacity() - regs, "null")
                    .replaceFirst("\\}$", ",\"registrations\":" + regs + "}");
            CampusPulseServer.sendJson(exchange, 200, JsonUtil.success(
                    "Event updated",
                    data));
            return;
        }

        if (method.equals("DELETE")) {
            requireXhr(exchange);

            Event event = ownedClubEvent(admin, id);
            boolean preserve = registrationManager.getHistoryByEvent(id).length > 0;
            if (preserve) {
                event.setStatus(Event.STATUS_CANCELLED);
                event.setRevisedOn(java.time.LocalDateTime.now().toString());
                registrationManager.cancelEvent(id);
            } else {
                eventManager.deleteEvent(user, id);
            }
            saveAll(exchange);
            if (preserve) recordEventNotices(event);
            CampusPulseServer.sendJson(exchange, 200, JsonUtil.success(
                    preserve ? "Event cancelled" : "Event deleted",
                    JsonUtil.object(new String[] { "cancelled" }, new String[] { String.valueOf(preserve) })));
            return;
        }

        CampusPulseServer.sendJson(exchange, 405, JsonUtil.error(
                "METHOD_NOT_ALLOWED", "Use GET, PUT or DELETE"));
    }

    // =================================================================
    // GET /api/club/events/registrations?eventId=... (Phase 6C)
    // =================================================================

    /**
     * The registration list for one of the club's own events.
     * Ownership is enforced in Java. Student names come from
     * UserManager; passwords are never included. Payment refs and
     * team details ARE shown to the owning club admin (they manage
     * their own event), but only for their own events.
     */
    private void handleClubRegistrationsQuery(HttpExchange exchange, String method)
            throws IOException, CampusPulseException {
        if (!method.equals("GET")) {
            CampusPulseServer.sendJson(exchange, 405, JsonUtil.error(
                    "METHOD_NOT_ALLOWED", "Use GET"));
            return;
        }
        User user = requireUser(exchange);
        if (user == null) {
            return;
        }
        campuspulse.model.ClubAdmin admin = requireClubAdmin(exchange, user);
        if (admin == null) {
            return;
        }

        String query = exchange.getRequestURI().getRawQuery();
        String eventId = getQueryParam(query, "eventId");
        if (eventId == null || eventId.trim().isEmpty()) {
            throw new InvalidFileFormatException(
                    "'eventId' query parameter is required");
        }

        Event event = eventManager.findById(eventId.trim());
        if (event == null || !event.getClub().equals(admin.getClub())) {
            throw new EventNotFoundException("No event with ID " + eventId
                    + " for your club");
        }

        CampusPulseServer.sendJson(exchange, 200, JsonUtil.success(
                "Registrations loaded", clubRegistrationsJson(event)));
    }

    // =================================================================
    // POST /api/ai/extract (Phase 6C)
    // =================================================================

    /**
     * AI announcement extraction for the Create Event form. Returns
     * the DRAFT fields only - no event is created, approved or
     * published. The caller (form) reviews and edits every field.
     */
    private void handleExtract(HttpExchange exchange, String method)
            throws IOException, CampusPulseException {
        if (!method.equals("POST")) {
            CampusPulseServer.sendJson(exchange, 405, JsonUtil.error(
                    "METHOD_NOT_ALLOWED", "Use POST for /api/ai/extract"));
            return;
        }
        User user = requireUser(exchange);
        if (user == null) {
            return;
        }
        campuspulse.model.ClubAdmin admin = requireClubAdmin(exchange, user);
        if (admin == null) {
            return;
        }
        requireXhr(exchange);

        String body = CampusPulseServer.readBody(exchange);
        String[][] fields = JsonUtil.parseObject(body);
        String announcement = JsonUtil.getValue(fields, "announcement");
        if (announcement == null || announcement.trim().isEmpty()) {
            throw new InvalidFileFormatException(
                    "'announcement' is required");
        }

        // never throws: falls back to keyword extraction with a note
        campuspulse.ai.AIResult draft = aiAssistant
                .extractAnnouncementWithFallback(announcement.trim());

        String[] keys = { "title", "date", "time", "venue", "category",
                "fee", "capacity", "deadline", "notes", "fromFallback",
                "fallbackNote" };
        String[] values = {
                JsonUtil.quoted(draft.getTitle()),
                JsonUtil.quoted(draft.getDate()),
                JsonUtil.quoted(draft.getTime()),
                JsonUtil.quoted(draft.getVenue()),
                JsonUtil.quoted(draft.getCategory()),
                JsonUtil.quoted(draft.getFee()),
                JsonUtil.quoted(draft.getCapacity()),
                JsonUtil.quoted(draft.getDeadline()),
                JsonUtil.quoted(draft.getNotes()),
                String.valueOf(draft.isFromFallback()),
                JsonUtil.quoted(draft.getFallbackNote()) };
        CampusPulseServer.sendJson(exchange, 200, JsonUtil.success(
                "Draft extracted (review before creating)",
                JsonUtil.object(keys, values)));
    }

    // =================================================================
    // POST /api/ai/categorise (Phase 6C)
    // =================================================================

    /**
     * AI category suggestion for the Create Event form. The answer is
     * always one of the 7 valid categories (Java validates; keyword
     * fallback when the AI is unavailable or answers oddly).
     */
    private void handleCategorise(HttpExchange exchange, String method)
            throws IOException, CampusPulseException {
        if (!method.equals("POST")) {
            CampusPulseServer.sendJson(exchange, 405, JsonUtil.error(
                    "METHOD_NOT_ALLOWED", "Use POST for /api/ai/categorise"));
            return;
        }
        User user = requireUser(exchange);
        if (user == null) {
            return;
        }
        campuspulse.model.ClubAdmin admin = requireClubAdmin(exchange, user);
        if (admin == null) {
            return;
        }
        requireXhr(exchange);

        String body = CampusPulseServer.readBody(exchange);
        String[][] fields = JsonUtil.parseObject(body);
        String text = JsonUtil.getValue(fields, "text");
        if (text == null || text.trim().isEmpty()) {
            throw new InvalidFileFormatException("'text' is required");
        }

        // never returns an invalid category (validated + fallback in Java)
        String category = aiAssistant.categorise(text.trim());

        String data = "{"
                + "\"category\":" + JsonUtil.quoted(category) + ","
                + "\"fromFallback\":false}";
        CampusPulseServer.sendJson(exchange, 200, JsonUtil.success(
                "Category suggested", data));
    }

    // ----- small parse helpers for form input (Java-side validation) -----

    /** Parses yyyy-MM-dd; returns null when blank/invalid. */
    private LocalDate parseDate(String value) {
        if (value == null || value.trim().isEmpty()) {
            return null;
        }
        try {
            return LocalDate.parse(value.trim());
        } catch (java.time.format.DateTimeParseException e) {
            return null;
        }
    }

    /** Parses HH:MM (24-hour); returns null when blank/invalid. */
    private java.time.LocalTime parseTime(String value) {
        if (value == null || value.trim().isEmpty()) {
            return null;
        }
        try {
            return java.time.LocalTime.parse(value.trim());
        } catch (java.time.format.DateTimeParseException e) {
            return null;
        }
    }

    /** Parses a whole number; null when blank/invalid. */
    private Integer parseInt(String value) {
        if (value == null || value.trim().isEmpty()) {
            return null;
        }
        try {
            return Integer.valueOf(value.trim());
        } catch (NumberFormatException e) {
            return null;
        }
    }

    /** Parses a decimal; null when blank/invalid. */
    private Double parseDouble(String value) {
        if (value == null || value.trim().isEmpty()) {
            return null;
        }
        try {
            return Double.valueOf(value.trim());
        } catch (NumberFormatException e) {
            return null;
        }
    }

    /** "FREE"/"PAID"/"COMPETITION" for an existing event. */
    private String eventTypeOf(Event e) {
        if (e instanceof campuspulse.model.FreeEvent) {
            return "FREE";
        }
        if (e instanceof campuspulse.model.PaidEvent) {
            return "PAID";
        }
        return "COMPETITION";
    }

    /**
     * Rejects non-System-Admins with 403 (FORBIDDEN). Returns the
     * SystemAdmin, or null after sending the error.
     */
    private campuspulse.model.SystemAdmin requireSystemAdmin(
            HttpExchange exchange, User user) throws IOException {
        if (!(user instanceof campuspulse.model.SystemAdmin)) {
            CampusPulseServer.sendJson(exchange, 403, JsonUtil.error(
                    "FORBIDDEN", "This action is only available to "
                    + "system admins"));
            return null;
        }
        return (campuspulse.model.SystemAdmin) user;
    }

    // =================================================================
    // GET /api/admin/dashboard (Phase 6D)
    // =================================================================

    /**
     * Platform-wide statistics for the System Admin dashboard, all
     * computed in Java over the real arrays.
     */
    private void handleAdminDashboard(HttpExchange exchange, String method)
            throws IOException {
        if (!method.equals("GET")) {
            CampusPulseServer.sendJson(exchange, 405, JsonUtil.error(
                    "METHOD_NOT_ALLOWED", "Use GET for /api/admin/dashboard"));
            return;
        }
        User user = requireUser(exchange);
        if (user == null) {
            return;
        }
        campuspulse.model.SystemAdmin admin = requireSystemAdmin(exchange, user);
        if (admin == null) {
            return;
        }

        // user counts by role (plain counting loops)
        User[] allUsers = userManager.getUsers();
        int userCount = userManager.getUserCount();
        int students = 0;
        int clubAdmins = 0;
        int systemAdmins = 0;
        for (int i = 0; i < userCount; i++) {
            String role = allUsers[i].getRole();
            if (role.equals("STUDENT")) {
                students++;
            } else if (role.equals("CLUB_ADMIN")) {
                clubAdmins++;
            } else {
                systemAdmins++;
            }
        }

        // event counts
        Event[] allEvents = eventManager.getEvents();
        int eventCount = eventManager.getEventCount();
        int pending = 0;
        int approved = 0;
        int rejected = 0;
        int upcoming = 0;
        int past = 0;
        LocalDate today = LocalDate.now();
        for (int i = 0; i < eventCount; i++) {
            Event e = allEvents[i];
            if (e.getStatus().equals(Event.STATUS_APPROVED)) {
                approved++;
            } else if (e.getStatus().equals(Event.STATUS_PENDING)) {
                pending++;
            } else if (e.getStatus().equals(Event.STATUS_REJECTED)) {
                rejected++;
            }
            if (e.isPast(today)) {
                past++;
            } else {
                upcoming++;
            }
        }

        String[] keys = { "students", "clubAdmins", "systemAdmins", "clubs",
                "totalEvents", "pendingEvents", "approvedEvents",
                "rejectedEvents", "upcomingEvents", "pastEvents",
                "registrations", "recentPending", "revokedEvents",
                "deletedEvents", "suspendedUsers", "totalUsers" };
        int suspended = 0;
        User[] allUsersArr = userManager.getUsers();
        for (int i = 0; i < userCount; i++) {
            if (allUsersArr[i].isSuspended()) {
                suspended++;
            }
        }
        int revoked = 0;
        int deleted = 0;
        for (int i = 0; i < eventCount; i++) {
            String st = allEvents[i].getStatus();
            if (st.equals(Event.STATUS_REVOKED)) {
                revoked++;
            } else if (st.equals(Event.STATUS_DELETED)) {
                deleted++;
            }
        }
        String[] values = {
                String.valueOf(students), String.valueOf(clubAdmins),
                String.valueOf(systemAdmins),
                String.valueOf(eventManager.getActiveClubs().length),
                String.valueOf(eventCount), String.valueOf(pending),
                String.valueOf(approved), String.valueOf(rejected),
                String.valueOf(upcoming), String.valueOf(past),
                String.valueOf(registrationManager.getRegistrationCount()),
                String.valueOf(pending),
                String.valueOf(revoked), String.valueOf(deleted),
                String.valueOf(suspended), String.valueOf(userCount) };
        String data = JsonUtil.object(keys, values);
        // recent activity: newest audit entries (Java-side selection)
        campuspulse.model.AuditLog[] recent = auditLogManager
                .getLogsNewestFirst();
        int recentCount = Math.min(8, recent.length);
        String[] rows = new String[recentCount];
        for (int i = 0; i < recentCount; i++) {
            rows[i] = auditLogJson(recent[i]);
        }
        data = rebuildEntryWith(data, "\"recentActivity\":"
                + jsonArray(rows) + ",\"registrationChart\":"
                + registrationChartJson());
        CampusPulseServer.sendJson(exchange, 200, JsonUtil.success(
                "Admin dashboard loaded", data));
    }

    /**
     * Monthly registration buckets for the dashboard chart, computed
     * in Java. Counts ACTIVE registrations per month over the last 6
     * months (cancelled registrations excluded).
     */
    private String registrationChartJson() {
        LocalDate today = LocalDate.now();
        String[] labels = new String[6];
        int[] counts = new int[6];
        for (int i = 5; i >= 0; i--) {
            LocalDate month = today.minusMonths(i);
            labels[5 - i] = month.getMonthValue() + "-" + month.getYear();
        }
        Registration[] all = registrationManager.getRegistrations();
        int total = registrationManager.getRegistrationCount();
        for (int r = 0; r < total; r++) {
            LocalDate d = all[r].getDate();
            for (int i = 0; i < 6; i++) {
                String[] parts = labels[i].split("-");
                if (d.getMonthValue() == Integer.parseInt(parts[0])
                        && d.getYear() == Integer.parseInt(parts[1])) {
                    counts[i]++;
                }
            }
        }
        String[] items = new String[6];
        for (int i = 0; i < 6; i++) {
            items[i] = JsonUtil.object(
                    new String[] { "month", "label", "registrations" },
                    new String[] { JsonUtil.quoted(labels[i]),
                            JsonUtil.quoted(monthShortLabel(labels[i])),
                            String.valueOf(counts[i]) });
        }
        return jsonArray(items);
    }

    /** "12-2026" -> "Dec" (short month label for the chart axis). */
    private String monthShortLabel(String monthYear) {
        String[] names = { "Jan", "Feb", "Mar", "Apr", "May", "Jun",
                "Jul", "Aug", "Sep", "Oct", "Nov", "Dec" };
        int month = Integer.parseInt(monthYear.split("-")[0]);
        return names[month - 1];
    }

    /** Serialises one audit log entry (read-only view). */
    private String auditLogJson(campuspulse.model.AuditLog l) {
        String[] keys = { "logId", "timestamp", "actorId", "actorName",
                "actorRole", "action", "targetType", "targetId",
                "category", "outcome", "description", "reason" };
        String[] values = {
                JsonUtil.quoted(l.getLogId()), JsonUtil.quoted(l.getTimestamp()),
                JsonUtil.quoted(l.getActorId()), JsonUtil.quoted(l.getActorName()),
                JsonUtil.quoted(l.getActorRole()), JsonUtil.quoted(l.getAction()),
                JsonUtil.quoted(l.getTargetType()), JsonUtil.quoted(l.getTargetId()),
                JsonUtil.quoted(l.getCategory()), JsonUtil.quoted(l.getOutcome()),
                JsonUtil.quoted(l.getDescription()), JsonUtil.quoted(l.getReason()) };
        return JsonUtil.object(keys, values);
    }

    // =================================================================
    // GET /api/admin/pending (Phase 6D)
    // =================================================================

    /**
     * The pending-events review queue: PENDING individual student
     * requests only (official club events publish immediately and
     * never appear here - System Admin module v2 rule).
     */
    private void handleAdminPending(HttpExchange exchange, String method)
            throws IOException {
        if (!method.equals("GET")) {
            CampusPulseServer.sendJson(exchange, 405, JsonUtil.error(
                    "METHOD_NOT_ALLOWED", "Use GET for /api/admin/pending"));
            return;
        }
        User user = requireUser(exchange);
        if (user == null) {
            return;
        }
        campuspulse.model.SystemAdmin admin = requireSystemAdmin(exchange, user);
        if (admin == null) {
            return;
        }

        Event[] pending = eventManager.getPendingStudentEvents();
        String[] items = new String[pending.length];
        for (int i = 0; i < pending.length; i++) {
            String submitter;
            if (pending[i].isIndependentRequest()) {
                User u = userManager.findById(pending[i].getSubmitterId());
                submitter = (u == null ? pending[i].getSubmitterId()
                        : u.getName() + " (" + u.getId() + ")")
                        + " - independent request";
            } else {
                submitter = findClubAdminName(pending[i].getClub());
            }
            items[i] = rebuildEntryWith(eventJson(pending[i], false, true),
                    "\"submittedBy\":" + JsonUtil.quoted(submitter)
                            + ",\"requestOrganizer\":" + JsonUtil.quoted(pending[i].getRequestOrganizer())
                            + ",\"requestEmail\":" + JsonUtil.quoted(pending[i].getRequestEmail()));
        }
        CampusPulseServer.sendJson(exchange, 200, JsonUtil.success(
                "Pending events loaded", jsonArray(items)));
    }

    /** Name of the first ClubAdmin of this club, or the club itself. */
    private String findClubAdminName(String club) {
        User[] users = userManager.getUsers();
        int count = userManager.getUserCount();
        for (int i = 0; i < count; i++) {
            if (users[i] instanceof campuspulse.model.ClubAdmin
                    && ((campuspulse.model.ClubAdmin) users[i]).getClub()
                            .equals(club)) {
                return users[i].getName() + " (" + users[i].getId() + ")";
            }
        }
        return club + " (no admin found)";
    }

    // =================================================================
    // GET /api/admin/events (Phase 6D)
    // =================================================================

    /**
     * All events across the platform with registration counts.
     * Query: status, when (upcoming/past), category, club, q.
     */
    private void handleAdminEvents(HttpExchange exchange, String method)
            throws IOException {
        if (!method.equals("GET")) {
            CampusPulseServer.sendJson(exchange, 405, JsonUtil.error(
                    "METHOD_NOT_ALLOWED", "Use GET for /api/admin/events"));
            return;
        }
        User user = requireUser(exchange);
        if (user == null) {
            return;
        }
        campuspulse.model.SystemAdmin admin = requireSystemAdmin(exchange, user);
        if (admin == null) {
            return;
        }

        String query = exchange.getRequestURI().getRawQuery();
        String status = getQueryParam(query, "status");
        String when = getQueryParam(query, "when");
        String category = getQueryParam(query, "category");
        String club = getQueryParam(query, "club");
        String q = getQueryParam(query, "q");

        LocalDate today = LocalDate.now();
        Event[] all = eventManager.getEvents();
        int count = 0;
        for (int i = 0; i < eventManager.getEventCount(); i++) {
            if (adminEventMatches(all[i], status, when, category, club, q,
                    today)) {
                count++;
            }
        }
        Event[] filtered = new Event[count];
        int pos = 0;
        for (int i = 0; i < eventManager.getEventCount(); i++) {
            if (adminEventMatches(all[i], status, when, category, club, q,
                    today)) {
                filtered[pos] = all[i];
                pos++;
            }
        }

        String[] items = new String[filtered.length];
        for (int i = 0; i < filtered.length; i++) {
            int regs = registrationManager.getByEvent(filtered[i].getId())
                    .length;
            items[i] = rebuildObject(eventJson(filtered[i], false, true),
                    filtered[i].getCapacity() - regs, "null")
                    .replaceFirst("\\}$",
                            ",\"registrations\":" + regs + "}");
        }
        CampusPulseServer.sendJson(exchange, 200, JsonUtil.success(
                "Events loaded", jsonArray(items)));
    }

    /** One event against the admin filters (Java-side). */
    private boolean adminEventMatches(Event e, String status, String when,
            String category, String club, String q, LocalDate today) {
        if (status != null && !status.trim().isEmpty()
                && !e.getStatus().equalsIgnoreCase(status.trim())) {
            return false;
        }
        if (when != null && !when.trim().isEmpty()) {
            boolean isPast = e.isPast(today);
            if (when.equalsIgnoreCase("past") && !isPast) {
                return false;
            }
            if (when.equalsIgnoreCase("upcoming") && isPast) {
                return false;
            }
        }
        if (category != null && !category.trim().isEmpty()
                && !e.getCategory().equalsIgnoreCase(category.trim())) {
            return false;
        }
        if (club != null && !club.trim().isEmpty()
                && !e.getClub().equalsIgnoreCase(club.trim())) {
            return false;
        }
        if (q != null && !q.trim().isEmpty()) {
            String lower = q.trim().toLowerCase();
            if (!e.getTitle().toLowerCase().contains(lower)
                    && !e.getVenue().toLowerCase().contains(lower)
                    && !e.getClub().toLowerCase().contains(lower)) {
                return false;
            }
        }
        return true;
    }

    // =================================================================
    // GET/PUT /api/admin/events/{id} (Phase 6D) Ã¢â‚¬â€ approve / reject
    // =================================================================

    /**
     * GET: full event details for review (safe fields + moderation
     * trail + registration count).
     * PUT with {"status":"APPROVED"|"REJECTED"|"REVOKED"|"DELETED",
     * "reason": "..."}: the System Admin moderation rules in
     * EventManager (approve/reject only pending STUDENT events;
     * revoke/delete work on published events; club events can
     * never be rejected - enforced in Java, not just the UI).
     */
    private void handleAdminEventItem(HttpExchange exchange, String method,
            String id) throws IOException, CampusPulseException {
        User user = requireUser(exchange);
        if (user == null) {
            return;
        }
        campuspulse.model.SystemAdmin admin = requireSystemAdmin(exchange, user);
        if (admin == null) {
            return;
        }

        if (method.equals("GET")) {
            Event event = eventManager.findById(id);
            if (event == null) {
                throw new EventNotFoundException("No event with ID " + id);
            }
            int regs = registrationManager.getByEvent(id).length;
            String data = rebuildObject(eventJson(event, false, true),
                    event.getCapacity() - regs, "null")
                    .replaceFirst("\\}$", ",\"registrations\":" + regs + "}");
            CampusPulseServer.sendJson(exchange, 200,
                    JsonUtil.success("Event loaded", data));
            return;
        }

        if (method.equals("PUT")) {
            requireXhr(exchange);
            String body = CampusPulseServer.readBody(exchange);
            String[][] fields = JsonUtil.parseObject(body);
            String status = JsonUtil.getValue(fields, "status");
            String reason = JsonUtil.getValue(fields, "reason");
            if (status == null || status.trim().isEmpty()) {
                throw new InvalidFileFormatException(
                        "'status' is required (APPROVED, REJECTED, REVOKED or DELETED)");
            }
            String newStatus = status.trim().toUpperCase();
            if (!newStatus.equals(Event.STATUS_APPROVED)
                    && !newStatus.equals(Event.STATUS_REJECTED)
                    && !newStatus.equals(Event.STATUS_REVOKED)
                    && !newStatus.equals(Event.STATUS_DELETED)) {
                throw new InvalidFileFormatException(
                        "Status must be APPROVED, REJECTED, REVOKED or DELETED");
            }
            Event event = eventManager.findById(id);
            if (event == null) {
                throw new EventNotFoundException("No event with ID " + id);
            }

            // the authoritative moderation rules live in EventManager
            switch (newStatus) {
                case Event.STATUS_APPROVED ->
                    eventManager.approveStudentEvent(user, id);
                case Event.STATUS_REJECTED ->
                    eventManager.rejectStudentEvent(user, id, reason);
                case Event.STATUS_REVOKED ->
                    eventManager.revokeEvent(user, id, reason);
                default ->
                    eventManager.softDeleteEvent(user, id, reason);
            }
            event.setRevisedOn(java.time.LocalDateTime.now().toString());
            saveAll(exchange);
            recordEventNotices(event);
            if (event.isIndependentRequest()
                    && userManager.findById(event.getSubmitterId()) instanceof Student student) {
                studentNotices(student);
            }
            if (newStatus.equals(Event.STATUS_REVOKED)
                    || newStatus.equals(Event.STATUS_DELETED)) {
                notifyRegisteredStudentsOfModeration(event, newStatus, reason);
            }
            String auditAction = switch (newStatus) {
                case Event.STATUS_APPROVED -> "EVENT_APPROVED";
                case Event.STATUS_REJECTED -> "EVENT_REJECTED";
                case Event.STATUS_REVOKED -> "EVENT_REVOKED";
                default -> "EVENT_DELETED";
            };
            auditLogManager.record(user, auditAction, "EVENT", event.getId(),
                    "MODERATION", "SUCCESS",
                    event.getTitle() + " (" + newStatus + ")",
                    reason == null ? "" : reason);

            String message = switch (newStatus) {
                case Event.STATUS_APPROVED -> "Event approved";
                case Event.STATUS_REJECTED -> "Event rejected";
                case Event.STATUS_REVOKED -> "Event revoked";
                default -> "Event deleted";
            };
            CampusPulseServer.sendJson(exchange, 200, JsonUtil.success(
                    message, null));
            return;
        }

        CampusPulseServer.sendJson(exchange, 405, JsonUtil.error(
                "METHOD_NOT_ALLOWED", "Use GET or PUT"));
    }

    /**
     * Notifies every student registered to a revoked/deleted event
     * (System Admin module v2 moderation rule). Registrations are
     * preserved, only a notice is recorded.
     */
    private void notifyRegisteredStudentsOfModeration(Event event,
            String newStatus, String reason) throws IOException {
        Registration[] history = registrationManager
                .getHistoryByEvent(event.getId());
        for (int i = 0; i < history.length; i++) {
            if (userManager.findById(history[i].getStudentId())
                    instanceof Student student) {
                studentNotices(student);
            }
        }
    }

    // =================================================================
    // GET /api/admin/users, DELETE /api/admin/users/{id} (Phase 6D)
    // =================================================================

    /**
     * GET: all users (safe fields only - NEVER passwords). Query:
     * role, q (name search).
     * DELETE: remove a user through the existing Java rule
     * (System Admin only). Guard: the admin cannot delete themself
     * (would leave the app without a usable admin account).
     */
    private void handleAdminUsers(HttpExchange exchange, String method)
            throws IOException {
        if (!method.equals("GET")) {
            CampusPulseServer.sendJson(exchange, 405, JsonUtil.error(
                    "METHOD_NOT_ALLOWED", "Use GET for /api/admin/users"));
            return;
        }
        User user = requireUser(exchange);
        if (user == null) {
            return;
        }
        campuspulse.model.SystemAdmin admin = requireSystemAdmin(exchange, user);
        if (admin == null) {
            return;
        }

        String query = exchange.getRequestURI().getRawQuery();
        String role = getQueryParam(query, "role");
        String q = getQueryParam(query, "q");

        User[] all = userManager.getUsers();
        int count = userManager.getUserCount();
        String[] items = new String[count];
        int n = 0;
        for (int i = 0; i < count; i++) {
            User u = all[i];
            if (role != null && !role.trim().isEmpty()
                    && !u.getRole().equalsIgnoreCase(role.trim())) {
                continue;
            }
            if (q != null && !q.trim().isEmpty()
                    && !u.getName().toLowerCase().contains(
                            q.trim().toLowerCase())) {
                continue;
            }
            items[n] = userJson(u);
            n++;
        }
        String[] exact = new String[n];
        for (int i = 0; i < n; i++) {
            exact[i] = items[i];
        }
        CampusPulseServer.sendJson(exchange, 200, JsonUtil.success(
                "Users loaded", jsonArray(exact)));
    }

    /** Serialises a user (safe fields only; NEVER the password). */
    private String userJson(User u) {
        String[] keys = { "id", "name", "role", "roleDescription",
                "email", "suspended", "suspensionReason", "suspendedOn",
                "mustChangePassword" };
        String[] values = {
                JsonUtil.quoted(u.getId()),
                JsonUtil.quoted(u.getName()),
                JsonUtil.quoted(u.getRole()),
                JsonUtil.quoted(u.getRoleDescription()),
                JsonUtil.quoted(u.getEmail()),
                String.valueOf(u.isSuspended()),
                JsonUtil.quoted(u.getSuspensionReason()),
                JsonUtil.quoted(u.getSuspendedOn()),
                String.valueOf(u.mustChangePassword()) };
        String json = JsonUtil.object(keys, values);
        // Role-specific fields used by Account Management and Event Approvals.
        if (u instanceof campuspulse.model.ClubAdmin) {
            json = rebuildEntryWith(json, "\"club\":"
                    + JsonUtil.quoted(((campuspulse.model.ClubAdmin) u).getClub()));
        } else if (u instanceof Student student) {
            json = rebuildEntryWith(json, "\"interests\":"
                    + JsonUtil.quoted(student.getInterests())
                    + ",\"faculty\":" + JsonUtil.quoted(student.getPreferences().get(1)));
        }
        return json;
    }

    private void handleAdminUserDelete(HttpExchange exchange, String method,
            String id) throws IOException, CampusPulseException {
        if (!method.equals("DELETE")) {
            CampusPulseServer.sendJson(exchange, 405, JsonUtil.error(
                    "METHOD_NOT_ALLOWED", "Use DELETE"));
            return;
        }
        User user = requireUser(exchange);
        if (user == null) {
            return;
        }
        campuspulse.model.SystemAdmin admin = requireSystemAdmin(exchange, user);
        if (admin == null) {
            return;
        }
        requireXhr(exchange);

        // never allow the admin to delete their own account
        if (user.getId().equals(id.trim())) {
            throw new InvalidEventDataException(
                    "You cannot delete your own admin account");
        }
        // last-admin guard: refuse if this is the only System Admin
        User target = userManager.findById(id.trim());
        if (target != null && target instanceof campuspulse.model.SystemAdmin) {
            User[] all = userManager.getUsers();
            int count = userManager.getUserCount();
            int sysAdmins = 0;
            for (int i = 0; i < count; i++) {
                if (all[i] instanceof campuspulse.model.SystemAdmin) {
                    sysAdmins++;
                }
            }
            if (sysAdmins <= 1) {
                throw new InvalidEventDataException(
                        "Cannot delete the last System Admin account");
            }
        }

        // existing Java rule: System Admin only (permission inside)
        userManager.deleteUser(user, id.trim());
        saveAll(exchange);
        auditLogManager.record(user, "USER_DELETED", "USER", id.trim(),
                "USERS", "SUCCESS",
                "Account " + id.trim() + " deleted", "");

        CampusPulseServer.sendJson(exchange, 200, JsonUtil.success(
                "User deleted", null));
    }

    // =================================================================
    // System Admin module v2: user administration endpoints
    // =================================================================

    /** POST /api/admin/users/create - Create User Account. */
    private void handleAdminUserCreate(HttpExchange exchange, String method)
            throws IOException, CampusPulseException {
        if (!method.equals("POST")) {
            CampusPulseServer.sendJson(exchange, 405, JsonUtil.error(
                    "METHOD_NOT_ALLOWED", "Use POST"));
            return;
        }
        User user = requireUser(exchange);
        if (user == null) {
            return;
        }
        requireSystemAdmin(exchange, user);
        requireXhr(exchange);
        String[][] fields = JsonUtil.parseObject(
                CampusPulseServer.readBody(exchange));
        String name = JsonUtil.getValue(fields, "name");
        String email = JsonUtil.getValue(fields, "email");
        String password = JsonUtil.getValue(fields, "password");
        String role = JsonUtil.getValue(fields, "role");
        String club = JsonUtil.getValue(fields, "club");
        User created = userManager.adminCreateUser(user, name, email,
                password, role == null ? "" : role.trim().toUpperCase(),
                club);
        saveAll(exchange);
        auditLogManager.record(user, "USER_CREATED", "USER",
                created.getId(), "USERS", "SUCCESS",
                created.getName() + " (" + created.getRole() + ")", "");
        CampusPulseServer.sendJson(exchange, 200, JsonUtil.success(
                "Account created", userJson(created)));
    }

    /** PUT /api/admin/users/{id}/suspend - suspend an account. */
    private void handleAdminUserSuspend(HttpExchange exchange, String method,
            String id) throws IOException, CampusPulseException {
        if (!method.equals("PUT")) {
            CampusPulseServer.sendJson(exchange, 405, JsonUtil.error(
                    "METHOD_NOT_ALLOWED", "Use PUT"));
            return;
        }
        User user = requireUser(exchange);
        if (user == null) {
            return;
        }
        requireSystemAdmin(exchange, user);
        requireXhr(exchange);
        String[][] fields = JsonUtil.parseObject(
                CampusPulseServer.readBody(exchange));
        String reason = JsonUtil.getValue(fields, "reason");
        userManager.suspendUser(user, id.trim(), reason);
        saveAll(exchange);
        auditLogManager.record(user, "USER_SUSPENDED", "USER", id.trim(),
                "SECURITY", "SUCCESS",
                "Account " + id.trim() + " suspended",
                reason == null ? "" : reason);
        CampusPulseServer.sendJson(exchange, 200, JsonUtil.success(
                "Account suspended", null));
    }

    /** PUT /api/admin/users/{id}/reactivate - restore an account. */
    private void handleAdminUserReactivate(HttpExchange exchange, String method,
            String id) throws IOException, CampusPulseException {
        if (!method.equals("PUT")) {
            CampusPulseServer.sendJson(exchange, 405, JsonUtil.error(
                    "METHOD_NOT_ALLOWED", "Use PUT"));
            return;
        }
        User user = requireUser(exchange);
        if (user == null) {
            return;
        }
        requireSystemAdmin(exchange, user);
        requireXhr(exchange);
        userManager.reactivateUser(user, id.trim());
        saveAll(exchange);
        auditLogManager.record(user, "USER_REACTIVATED", "USER", id.trim(),
                "SECURITY", "SUCCESS",
                "Account " + id.trim() + " reactivated", "");
        CampusPulseServer.sendJson(exchange, 200, JsonUtil.success(
                "Account reactivated", null));
    }

    /**
     * PUT /api/admin/users/{id}/reset-password - temporary password
     * reset. The temporary password itself is NEVER logged, put in
     * notices, or echoed beyond this response.
     */
    private void handleAdminUserResetPassword(HttpExchange exchange,
            String method, String id) throws IOException, CampusPulseException {
        if (!method.equals("PUT")) {
            CampusPulseServer.sendJson(exchange, 405, JsonUtil.error(
                    "METHOD_NOT_ALLOWED", "Use PUT"));
            return;
        }
        User user = requireUser(exchange);
        if (user == null) {
            return;
        }
        requireSystemAdmin(exchange, user);
        requireXhr(exchange);
        String[][] fields = JsonUtil.parseObject(
                CampusPulseServer.readBody(exchange));
        String tempPassword = JsonUtil.getValue(fields, "password");
        String confirm = JsonUtil.getValue(fields, "confirm");
        if (tempPassword != null && confirm != null
                && !tempPassword.equals(confirm)) {
            throw new InvalidEventDataException(
                    "The temporary passwords do not match");
        }
        userManager.resetPassword(user, id.trim(), tempPassword);
        saveAll(exchange);
        auditLogManager.record(user, "PASSWORD_RESET", "USER", id.trim(),
                "SECURITY", "SUCCESS",
                "Temporary password set for " + id.trim(), "");
        CampusPulseServer.sendJson(exchange, 200, JsonUtil.success(
                "Temporary password set - the user must change it at next login",
                null));
    }

    /**
     * GET /api/admin/events/{id}/registrations - the registration
     * list for one event (System Admin view). Team and payment
     * details are included; passwords never are.
     */
    private void handleAdminEventRegistrations(HttpExchange exchange,
            String method, String id) throws IOException, CampusPulseException {
        if (!method.equals("GET")) {
            CampusPulseServer.sendJson(exchange, 405, JsonUtil.error(
                    "METHOD_NOT_ALLOWED", "Use GET"));
            return;
        }
        User user = requireUser(exchange);
        if (user == null) {
            return;
        }
        requireSystemAdmin(exchange, user);
        Event event = eventManager.findById(id.trim());
        if (event == null) {
            throw new EventNotFoundException("No event with ID " + id);
        }
        Registration[] active = registrationManager.getByEvent(id.trim());
        Registration[] history = registrationManager
                .getHistoryByEvent(id.trim());
        String[] rows = new String[active.length + history.length];
        int n = 0;
        for (int i = 0; i < active.length + history.length; i++) {
            Registration r = i < active.length ? active[i] : history[i - active.length];
            String studentName = r.getStudentId();
            String faculty = "";
            User u = userManager.findById(r.getStudentId());
            if (u instanceof Student student) {
                studentName = student.getName();
                faculty = student.getPreferences().get(1);
            }
            rows[n] = rebuildEntryWith(registrationJson(r, event),
                    "\"studentName\":" + JsonUtil.quoted(studentName)
                    + ",\"faculty\":" + JsonUtil.quoted(faculty)
                    + ",\"paymentRef\":" + JsonUtil.quoted(r.getPaymentRef())
                    + ",\"teamName\":" + JsonUtil.quoted(r.getTeamName())
                    + ",\"teamSize\":" + r.getTeamSize()
                    + ",\"cancelled\":" + String.valueOf(r.getCancelledOn() != null)
                    + ",\"cancelledOn\":" + JsonUtil.quoted(
                            r.getCancelledOn() == null ? "" : r.getCancelledOn().toString()));
            n++;
        }
        CampusPulseServer.sendJson(exchange, 200, JsonUtil.success(
                "Registrations loaded", jsonArray(rows)));
    }

    // =================================================================
    // GET /api/admin/clubs (Phase 6D)
    // =================================================================

    /**
     * Club overview derived from the existing architecture (clubs are
     * represented by the club field on ClubAdmins and Events - there
     * is no separate Club class, and Phase 6D keeps it that way):
     * every club with its admin(s), event count and registration
     * count, all computed in Java.
     */
    private void handleAdminClubs(HttpExchange exchange, String method)
            throws IOException, CampusPulseException {
        User user = requireUser(exchange);
        if (user == null || requireSystemAdmin(exchange, user) == null) return;
        if (method.equals("PUT")) {
            requireXhr(exchange);
            String[][] fields = JsonUtil.parseObject(
                    CampusPulseServer.readBody(exchange));
            updateClubAssignment(fields);
            saveAll(exchange);
            String clubName = JsonUtil.getValue(fields, "name") == null
                    ? JsonUtil.getValue(fields, "club")
                    : JsonUtil.getValue(fields, "name");
            auditLogManager.record(user, "CLUB_EDITED", "CLUB",
                    clubName == null ? "" : clubName, "CLUBS", "SUCCESS",
                    "Club " + (clubName == null ? "" : clubName) + " updated", "");
            CampusPulseServer.sendJson(exchange, 200, JsonUtil.success(
                    "Club updated", null));
            return;
        } else if (!method.equals("GET")) {
            CampusPulseServer.sendJson(exchange, 405, JsonUtil.error("METHOD_NOT_ALLOWED", "Use GET or PUT"));
            return;
        }

        // collect distinct club names (admins first, then any event clubs)
        String[] clubs = collectClubNames();
        String[] items = new String[clubs.length];
        for (int i = 0; i < clubs.length; i++) {
            String club = clubs[i];
            // admins of this club
            User[] all = userManager.getUsers();
            int count = userManager.getUserCount();
            int adminCount = 0;
            String adminList = "";
            String faculty = "";
            for (int j = 0; j < count; j++) {
                if (all[j] instanceof campuspulse.model.ClubAdmin
                        && ((campuspulse.model.ClubAdmin) all[j]).getClub()
                                .equals(club)) {
                    if (adminCount > 0) {
                        adminList = adminList + ", ";
                    }
                    adminList = adminList + all[j].getName() + " ("
                            + all[j].getId() + ")";
                    faculty = ((ClubAdmin) all[j]).getPreferences().getFaculty();
                    adminCount++;
                }
            }
            // events + registrations of this club
            Event[] allEvents = eventManager.getEvents();
            int eventCount = eventManager.getEventCount();
            int events = 0;
            int regs = 0;
            for (int j = 0; j < eventCount; j++) {
                if (allEvents[j].getClub().equals(club)) {
                    events++;
                    regs += registrationManager
                            .getByEvent(allEvents[j].getId()).length;
                }
            }
            String[] keys = { "club", "admins", "events", "registrations", "faculty" };
            String[] values = {
                    JsonUtil.quoted(club),
                    adminCount == 0 ? JsonUtil.quoted("(no admin)")
                            : JsonUtil.quoted(adminList),
                    String.valueOf(events), String.valueOf(regs), JsonUtil.quoted(faculty) };
            items[i] = JsonUtil.object(keys, values);
        }
        CampusPulseServer.sendJson(exchange, 200, JsonUtil.success(
                "Clubs loaded", jsonArray(items)));
    }

    private void updateClubAssignment(String[][] fields) throws InvalidEventDataException, IOException {
        String requestedClub = JsonUtil.getValue(fields, "club");
        String[] clubs = collectClubNames();
        String club = null;
        for (String candidate : clubs) {
            if (candidate.equalsIgnoreCase(requestedClub)) {
                club = candidate;
                break;
            }
        }
        if (club == null || Event.INDEPENDENT.equalsIgnoreCase(club)) {
            throw new InvalidEventDataException("Choose an existing club");
        }
        String rename = JsonUtil.getValue(fields, "name");
        String name = rename == null ? club : cleanClubText(rename, 100);
        if (name.isBlank() || Event.INDEPENDENT.equalsIgnoreCase(name)
                || (!name.equalsIgnoreCase(club) && clubSeen(clubs, clubs.length, name))) {
            throw new InvalidEventDataException("Enter a unique club name");
        }
        String faculty = JsonUtil.getValue(fields, "faculty");
        if (faculty != null) faculty = cleanClubText(faculty, 120);
        String assignment = JsonUtil.getValue(fields, "administratorId");
        ClubAdmin reassigned = null;
        if (assignment != null && !assignment.isBlank()) {
            User target = userManager.findById(assignment.trim());
            if (!(target instanceof ClubAdmin)) throw new InvalidEventDataException("Enter an existing Club Admin ID");
            reassigned = (ClubAdmin) target;
        }
        if (!name.equals(club)) noticeArchive.renameClub(club, name);
        ClubPreferences source = null;
        for (int i = 0; i < userManager.getUserCount(); i++) {
            if (userManager.getUsers()[i] instanceof ClubAdmin member && member.getClub().equals(club)) {
                source = member.getPreferences();
                member.setClub(name);
                if (faculty != null) source.setFaculty(faculty);
            }
        }
        for (int i = 0; i < eventManager.getEventCount(); i++) {
            Event event = eventManager.getEvents()[i];
            if (event.getClub().equals(club)) event.setClub(name);
        }
        if (reassigned != null) {
            reassigned.setClub(name);
            ClubPreferences dest = reassigned.getPreferences();
            dest.setProfile(source == null ? "" : source.getDescription(), source == null ? "" : source.getContact());
            dest.setFaculty(faculty != null ? faculty : source == null ? "" : source.getFaculty());
        }
    }

    /** Distinct club names (from admins, then from events), no Collections. */
    private String[] collectClubNames() {
        User[] all = userManager.getUsers();
        int count = userManager.getUserCount();
        Event[] allEvents = eventManager.getEvents();
        int eventCount = eventManager.getEventCount();
        String[] found = new String[count + eventCount];
        int n = 0;
        for (int i = 0; i < count; i++) {
            if (all[i] instanceof campuspulse.model.ClubAdmin) {
                String club = ((campuspulse.model.ClubAdmin) all[i]).getClub();
                if (!clubSeen(found, n, club)) {
                    found[n] = club;
                    n++;
                }
            }
        }
        for (int i = 0; i < eventCount; i++) {
            String club = allEvents[i].getClub();
            if (!clubSeen(found, n, club)) {
                found[n] = club;
                n++;
            }
        }
        String[] exact = new String[n];
        for (int i = 0; i < n; i++) {
            exact[i] = found[i];
        }
        return exact;
    }

    private boolean clubSeen(String[] list, int n, String club) {
        for (int i = 0; i < n; i++) {
            if (list[i].equalsIgnoreCase(club)) {
                return true;
            }
        }
        return false;
    }

    /**
     * POST /api/admin/clubs/create (System Admin module v2).
     * Creates a club by registering its first Club Admin account
     * (the existing architecture represents a club through the club
     * field of ClubAdmins and Events).
     */
    private void handleAdminClubCreate(HttpExchange exchange, String method)
            throws IOException, CampusPulseException {
        if (!method.equals("POST")) {
            CampusPulseServer.sendJson(exchange, 405, JsonUtil.error(
                    "METHOD_NOT_ALLOWED", "Use POST"));
            return;
        }
        User user = requireUser(exchange);
        if (user == null) {
            return;
        }
        requireSystemAdmin(exchange, user);
        requireXhr(exchange);
        String[][] fields = JsonUtil.parseObject(
                CampusPulseServer.readBody(exchange));
        String clubName = JsonUtil.getValue(fields, "club");
        if (clubName == null || clubName.trim().isEmpty()
                || clubName.trim().length() > 100
                || clubName.matches("(?s).*[|\r\n].*")) {
            throw new InvalidEventDataException("Enter a club name of 1-100 characters");
        }
        clubName = clubName.trim().replace('|', '/');
        if (Event.INDEPENDENT.equalsIgnoreCase(clubName)
                || clubSeen(collectClubNames(), collectClubNames().length, clubName)) {
            throw new InvalidEventDataException("Enter a unique club name");
        }
        String adminName = JsonUtil.getValue(fields, "adminName");
        String adminEmail = JsonUtil.getValue(fields, "adminEmail");
        String adminPassword = JsonUtil.getValue(fields, "adminPassword");
        if (adminName == null || adminName.trim().isEmpty()) {
            throw new InvalidEventDataException(
                    "Enter the name of the first club admin");
        }
        if (adminPassword == null || adminPassword.length() < 6) {
            throw new InvalidEventDataException(
                    "Enter a password of at least 6 characters for the club admin");
        }
        String faculty = JsonUtil.getValue(fields, "faculty");
        User created = userManager.adminCreateUser(user, adminName,
                adminEmail, adminPassword, "CLUB_ADMIN", clubName);
        if (faculty != null && !faculty.isBlank()
                && created instanceof ClubAdmin clubAdmin) {
            clubAdmin.getPreferences().setFaculty(
                    cleanClubText(faculty, 120));
        }
        saveAll(exchange);
        auditLogManager.record(user, "CLUB_CREATED", "CLUB", clubName,
                "CLUBS", "SUCCESS", "Club " + clubName + " created", "");
        CampusPulseServer.sendJson(exchange, 200, JsonUtil.success(
                "Club created", null));
    }

    // =================================================================
    // GET /api/admin/stats (Phase 6D)
    // =================================================================

    /**
     * Platform statistics: events by category (all + approved only),
     * events by status, registrations by club, most active clubs.
     */
    private void handleAdminStats(HttpExchange exchange, String method)
            throws IOException {
        if (!method.equals("GET")) {
            CampusPulseServer.sendJson(exchange, 405, JsonUtil.error(
                    "METHOD_NOT_ALLOWED", "Use GET for /api/admin/stats"));
            return;
        }
        User user = requireUser(exchange);
        if (user == null) {
            return;
        }
        campuspulse.model.SystemAdmin admin = requireSystemAdmin(exchange, user);
        if (admin == null) {
            return;
        }

        // events by category (approved counts use the backend helper)
        int[] approvedByCategory = eventManager.countByCategory();
        String[] catVals = new String[approvedByCategory.length];
        int[] allByCategory = new int[approvedByCategory.length];
        Event[] allEvents = eventManager.getEvents();
        int eventCount = eventManager.getEventCount();
        for (int i = 0; i < eventCount; i++) {
            for (int c = 0; c < Event.CATEGORIES.length; c++) {
                if (allEvents[i].getCategory()
                        .equalsIgnoreCase(Event.CATEGORIES[c])) {
                    allByCategory[c]++;
                }
            }
        }
        for (int i = 0; i < approvedByCategory.length; i++) {
            catVals[i] = String.valueOf(approvedByCategory[i]);
        }
        String[] allCatVals = new String[allByCategory.length];
        for (int i = 0; i < allByCategory.length; i++) {
            allCatVals[i] = String.valueOf(allByCategory[i]);
        }

        // registrations by club (+ sort by count, simple bubble sort)
        String[] clubs = collectClubNames();
        int[] clubRegs = new int[clubs.length];
        for (int i = 0; i < clubs.length; i++) {
            for (int j = 0; j < eventCount; j++) {
                if (allEvents[j].getClub().equals(clubs[i])) {
                    clubRegs[i] += registrationManager
                            .getByEvent(allEvents[j].getId()).length;
                }
            }
        }
        for (int i = 0; i < clubs.length; i++) {
            for (int j = 0; j < clubs.length - 1 - i; j++) {
                if (clubRegs[j] < clubRegs[j + 1]) {
                    int t = clubRegs[j];
                    clubRegs[j] = clubRegs[j + 1];
                    clubRegs[j + 1] = t;
                    String tc = clubs[j];
                    clubs[j] = clubs[j + 1];
                    clubs[j + 1] = tc;
                }
            }
        }

        // build the clubs JSON array (top clubs first)
        String[] clubItems = new String[clubs.length];
        for (int i = 0; i < clubs.length; i++) {
            String[] keys = { "club", "registrations" };
            String[] values = { JsonUtil.quoted(clubs[i]),
                    String.valueOf(clubRegs[i]) };
            clubItems[i] = JsonUtil.object(keys, values);
        }

        String data = "{"
                + "\"eventsByCategoryApproved\":" + JsonUtil.object(
                        Event.CATEGORIES, catVals) + ","
                + "\"eventsByCategoryAll\":" + JsonUtil.object(
                        Event.CATEGORIES, allCatVals) + ","
                + "\"registrationsByClub\":" + jsonArray(clubItems)
                + "}";
        CampusPulseServer.sendJson(exchange, 200, JsonUtil.success(
                "Statistics loaded", data));
    }

    // =================================================================
    // System Admin module v2: audit log endpoints
    // =================================================================

    /**
     * GET /api/admin/audit - the persisted audit trail (newest
     * first) with search and category filters, paginated in Java.
     * GET /api/admin/audit/export - CSV download of the entries
     * matching the CURRENT filters (same selection logic).
     */
    private void handleAdminAudit(HttpExchange exchange, String method,
            String path) throws IOException, CampusPulseException {
        if (!method.equals("GET")) {
            CampusPulseServer.sendJson(exchange, 405, JsonUtil.error(
                    "METHOD_NOT_ALLOWED", "Use GET"));
            return;
        }
        User user = requireUser(exchange);
        if (user == null) {
            return;
        }
        requireSystemAdmin(exchange, user);

        String query = exchange.getRequestURI().getRawQuery();
        String category = getQueryParam(query, "category");
        String q = getQueryParam(query, "q");
        String pageText = getQueryParam(query, "page");
        int page = 1;
        int pageSize = 20;
        if (pageText != null) {
            try {
                page = Math.max(1, Integer.parseInt(pageText.trim()));
            } catch (NumberFormatException e) {
                page = 1;
            }
        }

        // filter in Java (never trust client-side filtering)
        campuspulse.model.AuditLog[] all = auditLogManager.getLogsNewestFirst();
        String summaryStart = java.time.LocalDateTime.now().minusDays(30).toString();
        int recentTotal = 0;
        int moderation = 0;
        int governance = 0;
        int security = 0;
        int count = 0;
        for (int i = 0; i < all.length; i++) {
            if (auditLogMatches(all[i], category, q)) {
                count++;
            }
            // Audit timestamps are stored as ISO local date-time strings.
            if (all[i].getTimestamp().compareTo(summaryStart) >= 0) {
                recentTotal++;
                switch (all[i].getCategory()) {
                    case "MODERATION" -> moderation++;
                    case "USERS", "CLUBS" -> governance++;
                    case "SECURITY" -> security++;
                }
            }
        }
        campuspulse.model.AuditLog[] filtered =
                new campuspulse.model.AuditLog[count];
        int pos = 0;
        for (int i = 0; i < all.length; i++) {
            if (auditLogMatches(all[i], category, q)) {
                filtered[pos] = all[i];
                pos++;
            }
        }

        if (path.endsWith("/export")) {
            String csv = auditLogManager.exportCsv(filtered);
            exchange.getResponseHeaders().set("Content-Type",
                    "text/csv; charset=utf-8");
            exchange.getResponseHeaders().set("Content-Disposition",
                    "attachment; filename=\"campuspulse-audit-log.csv\"");
            byte[] bytes = csv.getBytes(java.nio.charset.StandardCharsets.UTF_8);
            exchange.sendResponseHeaders(200, bytes.length);
            try (java.io.OutputStream out = exchange.getResponseBody()) {
                out.write(bytes);
            }
            return;
        }

        int totalPages = Math.max(1, (filtered.length + pageSize - 1) / pageSize);
        if (page > totalPages) {
            page = totalPages;
        }
        int start = (page - 1) * pageSize;
        int end = Math.min(start + pageSize, filtered.length);
        String[] rows = new String[Math.max(0, end - start)];
        for (int i = start; i < end; i++) {
            rows[i - start] = auditLogJson(filtered[i]);
        }
        String summary = JsonUtil.object(
                new String[] { "total", "moderation", "governance", "security" },
                new String[] { String.valueOf(recentTotal), String.valueOf(moderation),
                        String.valueOf(governance), String.valueOf(security) });
        String data = JsonUtil.object(new String[] {
                "total", "page", "pageSize", "totalPages", "entries", "summary" },
                new String[] {
                        String.valueOf(filtered.length), String.valueOf(page),
                        String.valueOf(pageSize), String.valueOf(totalPages),
                        jsonArray(rows), summary });
        CampusPulseServer.sendJson(exchange, 200, JsonUtil.success(
                "Audit log loaded", data));
    }

    /** One audit entry against the search/category filters. */
    private boolean auditLogMatches(campuspulse.model.AuditLog l,
            String category, String q) {
        if (category != null && !category.trim().isEmpty()
                && !"ALL".equalsIgnoreCase(category.trim())
                && !l.getCategory().equalsIgnoreCase(category.trim())) {
            return false;
        }
        if (q != null && !q.trim().isEmpty()) {
            String lower = q.trim().toLowerCase();
            boolean found = l.getLogId().toLowerCase().contains(lower)
                    || l.getActorName().toLowerCase().contains(lower)
                    || l.getActorId().toLowerCase().contains(lower)
                    || l.getTargetId().toLowerCase().contains(lower)
                    || l.getDescription().toLowerCase().contains(lower)
                    || l.getAction().toLowerCase().contains(lower);
            if (!found) {
                return false;
            }
        }
        return true;
    }

    // =================================================================
    // System Admin module v2: admin account + notifications
    // =================================================================

    /**
     * GET/PUT /api/admin/account - the admin's own profile and
     * settings (name, email, department, bio, language, theme,
     * reduce motion, notification preferences).
     * GET/PUT /api/admin/notifications - the admin notification
     * panel with unread counts, mark-read and mark-all-read.
     */
    private void handleAdminAccount(HttpExchange exchange, String method,
            String path) throws IOException, CampusPulseException {
        User user = requireUser(exchange);
        if (user == null) {
            return;
        }
        campuspulse.model.SystemAdmin admin = requireSystemAdmin(exchange, user);
        if (admin == null) {
            return;
        }
        AdminPreferences preferences = admin.getPreferences();

        if (path.endsWith("/notifications")) {
            if (method.equals("PUT")) {
                requireXhr(exchange);
                String[][] fields = JsonUtil.parseObject(
                        CampusPulseServer.readBody(exchange));
                String action = JsonUtil.getValue(fields, "action");
                String id = JsonUtil.getValue(fields, "id");
                StudentNotice[] notices = adminNotices(admin);
                boolean bulk = "readAll".equals(action);
                if (!bulk && !"read".equals(action)) {
                    throw new InvalidEventDataException("Invalid action");
                }
                boolean found = bulk;
                for (int i = 0; i < notices.length; i++) {
                    if (bulk || notices[i].id().equals(id)) {
                        preferences.mark(notices[i].id(), false);
                        found = true;
                    }
                }
                if (!found) {
                    throw new EventNotFoundException("Notification is unavailable");
                }
                saveAll(exchange);
            }
            StudentNotice[] notices = adminNotices(admin);
            String[] rows = new String[notices.length];
            int unread = 0;
            for (int i = 0; i < notices.length; i++) {
                StudentNotice n = notices[i];
                boolean read = preferences.isRead(n.id());
                if (!read) {
                    unread++;
                }
                rows[i] = JsonUtil.object(
                        new String[] { "id", "type", "title", "message",
                                "date", "eventId", "read" },
                        new String[] { JsonUtil.quoted(n.id()),
                                JsonUtil.quoted(n.type()),
                                JsonUtil.quoted(n.title()),
                                JsonUtil.quoted(n.message()),
                                JsonUtil.quoted(n.date()),
                                JsonUtil.quoted(n.eventId()),
                                String.valueOf(read) });
            }
            CampusPulseServer.sendJson(exchange, 200, JsonUtil.success(
                    "Notifications loaded",
                    JsonUtil.object(new String[] { "unread", "notifications" },
                            new String[] { String.valueOf(unread),
                                    jsonArray(rows) })));
            return;
        }

        if (method.equals("PUT")) {
            requireXhr(exchange);
            String[][] fields = JsonUtil.parseObject(
                    CampusPulseServer.readBody(exchange));
            String name = JsonUtil.getValue(fields, "name");
            String email = JsonUtil.getValue(fields, "email");
            String department = JsonUtil.getValue(fields, "department");
            String bio = JsonUtil.getValue(fields, "bio");
            if (name != null && (name.isBlank() || name.length() > 120
                    || name.matches("(?s).*[\r\n].*"))) {
                throw new InvalidEventDataException(
                        "Enter a name of at most 120 characters");
            }
            if (email != null && !email.isBlank()
                    && !userManager.isValidUmEmail(email.trim())) {
                throw new InvalidEventDataException(
                        "Enter a valid UM email address");
            }
            String[] changes = new String[AdminPreferences.KEYS.length];
            for (int i = 0; i < changes.length; i++) {
                changes[i] = JsonUtil.getValue(fields, AdminPreferences.KEYS[i]);
            }
            preferences.update(changes);
            boolean profileChanged = false;
            if (name != null) {
                admin.setName(name.trim().replace('|', '/'));
                profileChanged = true;
            }
            if (email != null) {
                admin.setEmail(email.trim());
                profileChanged = true;
            }
            if (department != null) {
                preferences.setDepartment(
                        department.trim().replace('|', '/'));
                profileChanged = true;
            }
            if (bio != null) {
                preferences.setBio(bio.trim().replace('|', '/'));
                profileChanged = true;
            }
            saveAll(exchange);
            if (profileChanged) {
                auditLogManager.record(admin, "PROFILE_UPDATED", "USER",
                        admin.getId(), "PROFILE", "SUCCESS",
                        "Admin profile updated", "");
            }
        }
        CampusPulseServer.sendJson(exchange, 200, JsonUtil.success(
                "Admin account loaded", adminAccountJson(admin)));
    }

    /** The admin's own profile/settings JSON (no password). */
    private String adminAccountJson(campuspulse.model.SystemAdmin admin) {
        AdminPreferences preferences = admin.getPreferences();
        StudentNotice[] notices = adminNoticesQuiet(admin);
        int unread = 0;
        for (int i = 0; i < notices.length; i++) {
            if (!preferences.isRead(notices[i].id())) {
                unread++;
            }
        }
        String json = JsonUtil.object(new String[] {
                "id", "name", "email", "role", "roleDescription",
                "department", "bio", "unreadCount", "mustChangePassword" },
                new String[] {
                        JsonUtil.quoted(admin.getId()),
                        JsonUtil.quoted(admin.getName()),
                        JsonUtil.quoted(admin.getEmail()),
                        JsonUtil.quoted(admin.getRole()),
                        JsonUtil.quoted(admin.getRoleDescription()),
                        JsonUtil.quoted(preferences.getDepartment()),
                        JsonUtil.quoted(preferences.getBio()),
                        String.valueOf(unread),
                        String.valueOf(admin.mustChangePassword()) });
        for (int i = 0; i < AdminPreferences.KEYS.length; i++) {
            json = rebuildEntryWith(json, JsonUtil.quoted(
                    AdminPreferences.KEYS[i]) + ":" + JsonUtil.quoted(
                    preferences.get(i)));
        }
        return json;
    }

    /**
     * The admin's notices (System Admin module v2): pending student
     * submissions, stale pending items and new user accounts, as
     * allowed by the admin's notification preferences.
     */
    private StudentNotice[] adminNotices(
            campuspulse.model.SystemAdmin admin) throws IOException {
        StudentNotice[] notices = adminNoticesQuiet(admin);
        // deduplicated + persisted through the existing archive
        return noticeArchive.merge("admin:" + admin.getId(), notices);
    }

    private StudentNotice[] adminNoticesQuiet(
            campuspulse.model.SystemAdmin admin) {
        AdminPreferences preferences = admin.getPreferences();
        Event[] pending = eventManager.getPendingStudentEvents();
        LocalDate today = LocalDate.now();
        int capacity = pending.length * 2 + 8;
        StudentNotice[] notices = new StudentNotice[capacity];
        int count = 0;
        for (int i = 0; i < pending.length; i++) {
            Event e = pending[i];
            if (preferences.hasNotifySubmissions()) {
                notices[count++] = new StudentNotice(
                        "submission-" + e.getId(), "SUBMISSION",
                        "New event submission",
                        e.getTitle() + " by " + submitterName(e),
                        e.getSubmittedOn().isEmpty()
                                ? today.toString() : e.getSubmittedOn(),
                        e.getId());
            }
            if (preferences.hasNotifyPendingReminders()) {
                // reminder only when the request has waited > 48h
                LocalDate submitted = today;
                if (!e.getSubmittedOn().isEmpty()) {
                    try {
                        submitted = LocalDate.parse(e.getSubmittedOn()
                                .substring(0, 10));
                    } catch (Exception parseError) {
                        submitted = today;
                    }
                }
                if (submitted.isBefore(today.minusDays(2))) {
                    notices[count++] = new StudentNotice(
                            "reminder-" + e.getId(), "REMINDER",
                            "Pending approval reminder",
                            e.getTitle() + " has been waiting since "
                                    + submitted,
                            today.toString(), e.getId());
                }
            }
        }
        if (preferences.hasNotifyUsers()) {
            User[] users = userManager.getUsers();
            for (int i = 0; i < users.length; i++) {
                if (users[i].mustChangePassword()) {
                    notices[count++] = new StudentNotice(
                            "newuser-" + users[i].getId(), "USER",
                            "New user account",
                            users[i].getName() + " (" + users[i].getRole()
                            + ") awaiting first password change",
                            today.toString(), users[i].getId());
                }
            }
        }
        return java.util.Arrays.copyOf(notices, count);
    }

    /** Display name of a student event's submitter. */
    private String submitterName(Event e) {
        User u = userManager.findById(e.getSubmitterId());
        return u == null ? e.getSubmitterId() : u.getName();
    }

    /**
     * PUT /api/admin/password - the admin changes their own
     * password (current password required, backend validated).
     */
    private void handleAdminChangePassword(HttpExchange exchange,
            String method) throws IOException, CampusPulseException {
        if (!method.equals("PUT")) {
            CampusPulseServer.sendJson(exchange, 405, JsonUtil.error(
                    "METHOD_NOT_ALLOWED", "Use PUT"));
            return;
        }
        User user = requireUser(exchange);
        if (user == null) {
            return;
        }
        campuspulse.model.SystemAdmin admin = requireSystemAdmin(exchange, user);
        if (admin == null) {
            return;
        }
        requireXhr(exchange);
        String[][] fields = JsonUtil.parseObject(
                CampusPulseServer.readBody(exchange));
        String current = JsonUtil.getValue(fields, "currentPassword");
        String next = JsonUtil.getValue(fields, "newPassword");
        String confirm = JsonUtil.getValue(fields, "confirmPassword");
        if (!admin.getPassword().equals(current == null ? "" : current)) {
            throw new InvalidEventDataException(
                    "The current password is incorrect");
        }
        if (next != null && confirm != null && !next.equals(confirm)) {
            throw new InvalidEventDataException(
                    "The new passwords do not match");
        }
        if (next == null || next.length() < 6 || next.length() > 128
                || next.matches("(?s).*[|\r\n].*")) {
            throw new InvalidEventDataException(
                    "Use 6 to 128 characters without line breaks or the pipe character");
        }
        admin.setPassword(next);
        admin.setMustChangePassword(false);
        saveAll(exchange);
        auditLogManager.record(admin, "PASSWORD_CHANGED", "USER",
                admin.getId(), "SECURITY", "SUCCESS",
                "Admin changed their own password", "");
        CampusPulseServer.sendJson(exchange, 200, JsonUtil.success(
                "Password changed", null));
    }

    // =================================================================
    // shared JSON builders (all output is escaped by JsonUtil)
    // =================================================================

    /** Serialises an event for the browser (safe fields only). */
    private String eventJson(Event e, boolean highlight, boolean withDescription) {
        // count the final fields first (plain counting, no Collections)
        int n = 19 + (withDescription ? 2 : 0);
        if (e instanceof CompetitionEvent) {
            n += 4;   // type, teamMin, teamMax, prize
        } else if (e instanceof PaidEvent) {
            n += 2;   // type, fee
        } else {
            n += 1;   // type
        }
        String[] keys = new String[n];
        String[] values = new String[n];
        int i = 0;
        keys[i] = "id";           values[i] = JsonUtil.quoted(e.getId());           i++;
        keys[i] = "title";         values[i] = JsonUtil.quoted(e.getTitle());         i++;
        keys[i] = "club";          values[i] = JsonUtil.quoted(e.getClub());          i++;
        keys[i] = "category";      values[i] = JsonUtil.quoted(e.getCategory());      i++;
        keys[i] = "date";          values[i] = JsonUtil.quoted(String.valueOf(e.getDate())); i++;
        keys[i] = "time";          values[i] = JsonUtil.quoted(String.valueOf(e.getTime())); i++;
        keys[i] = "venue";         values[i] = JsonUtil.quoted(e.getVenue());         i++;
        keys[i] = "registrationPrice"; values[i] = String.valueOf(e.getRegistrationPrice()); i++;
        keys[i] = "feeDisplay";    values[i] = JsonUtil.quoted(e.getFeeDisplay());    i++;
        keys[i] = "deadline";      values[i] = JsonUtil.quoted(String.valueOf(e.getDeadline())); i++;
        keys[i] = "remainingSeats"; values[i] = String.valueOf(registrationManager.seatsLeft(eventManager, e)); i++;
        keys[i] = "capacity";      values[i] = String.valueOf(e.getCapacity());      i++;
        keys[i] = "status";        values[i] = JsonUtil.quoted(e.getStatus());        i++;
        keys[i] = "highlight";     values[i] = String.valueOf(highlight);             i++;
        keys[i] = "endTime";       values[i] = e.getEndTime() == null
                ? "null" : JsonUtil.quoted(String.valueOf(e.getEndTime()));           i++;
        keys[i] = "submitterId";   values[i] = JsonUtil.quoted(e.getSubmitterId());   i++;
        keys[i] = "submittedOn";   values[i] = JsonUtil.quoted(e.getSubmittedOn());   i++;
        keys[i] = "moderationReason"; values[i] = JsonUtil.quoted(e.getModerationReason()); i++;
        keys[i] = "moderatedBy";   values[i] = JsonUtil.quoted(e.getModeratedBy());   i++;
        if (withDescription) {
            keys[i] = "description"; values[i] = JsonUtil.quoted(e.getDescription()); i++;
            keys[i] = "paymentInstructions"; values[i] = JsonUtil.quoted(e.getPaymentInstructions()); i++;
        }
        // type-specific extras (help the register dialog)
        if (e instanceof CompetitionEvent) {
            CompetitionEvent comp = (CompetitionEvent) e;
            keys[i] = "type";    values[i] = JsonUtil.quoted("COMPETITION"); i++;
            keys[i] = "teamMin"; values[i] = String.valueOf(comp.getTeamMin()); i++;
            keys[i] = "teamMax"; values[i] = String.valueOf(comp.getTeamMax()); i++;
            keys[i] = "prize";   values[i] = JsonUtil.quoted(comp.getPrize());
        } else if (e instanceof PaidEvent) {
            PaidEvent paid = (PaidEvent) e;
            keys[i] = "type"; values[i] = JsonUtil.quoted("PAID"); i++;
            keys[i] = "fee";  values[i] = String.valueOf(paid.getFee());
        } else {
            keys[i] = "type"; values[i] = JsonUtil.quoted("FREE");
        }
        return JsonUtil.object(keys, values);
    }

    /**
     * Serialises a registration. NOTE: paymentRef, teamName and
     * teamSize are PRIVATE data - they are never sent to the browser.
     */
    private String registrationJson(Registration r, Event e) {
        if (r == null) {
            return "null";
        }
        String[] keys = { "regId", "eventId", "studentId", "reminder",
                "registeredOn" };
        String[] values = {
                JsonUtil.quoted(r.getRegId()),
                JsonUtil.quoted(r.getEventId()),
                JsonUtil.quoted(r.getStudentId()),
                JsonUtil.quoted(r.getReminder()),
                JsonUtil.quoted(String.valueOf(r.getDate())) };
        String json = JsonUtil.object(keys, values);
        if (e != null) {
            json = rebuildEntryWith(json,
                    "\"title\":" + JsonUtil.quoted(e.getTitle())
                    + ",\"category\":" + JsonUtil.quoted(e.getCategory())
                    + ",\"eventDate\":" + JsonUtil.quoted(String.valueOf(e.getDate()))
                    + ",\"eventTime\":" + JsonUtil.quoted(String.valueOf(e.getTime()))
                    + ",\"venue\":" + JsonUtil.quoted(e.getVenue())
                    + ",\"registrationPrice\":" + e.getRegistrationPrice()
                    + ",\"feeDisplay\":" + JsonUtil.quoted(e.getFeeDisplay()));
        }
        return json;
    }

    /** JSON array from an array of ready-made JSON strings. */
    private String jsonArray(String[] items) {
        StringBuilder sb = new StringBuilder();
        sb.append('[');
        for (int i = 0; i < items.length; i++) {
            if (i > 0) {
                sb.append(',');
            }
            sb.append(items[i]);
        }
        sb.append(']');
        return sb.toString();
    }

    // ----- array helpers (plain loops, no Collections) -----

    /** Events present in BOTH arrays (same ID). */
    private Event[] intersect(Event[] a, Event[] b) {
        int count = 0;
        for (int i = 0; i < a.length; i++) {
            for (int j = 0; j < b.length; j++) {
                if (a[i].getId().equals(b[j].getId())) {
                    count++;
                    break;
                }
            }
        }
        Event[] result = new Event[count];
        int pos = 0;
        for (int i = 0; i < a.length; i++) {
            for (int j = 0; j < b.length; j++) {
                if (a[i].getId().equals(b[j].getId())) {
                    result[pos] = a[i];
                    pos++;
                    break;
                }
            }
        }
        return result;
    }

    /** Keeps only events of one category (case-insensitive). */
    private Event[] filterArrayByCategory(Event[] list, String category) {
        int count = 0;
        for (int i = 0; i < list.length; i++) {
            if (list[i].getCategory().equalsIgnoreCase(category)) {
                count++;
            }
        }
        Event[] result = new Event[count];
        int pos = 0;
        for (int i = 0; i < list.length; i++) {
            if (list[i].getCategory().equalsIgnoreCase(category)) {
                result[pos] = list[i];
                pos++;
            }
        }
        return result;
    }

    /** Keeps free (or paid) events by event type. */
    private Event[] filterArrayByFee(Event[] list, boolean paid) {
        int count = 0;
        for (int i = 0; i < list.length; i++) {
            if ((list[i].getRegistrationPrice() > 0) == paid) {
                count++;
            }
        }
        Event[] result = new Event[count];
        int pos = 0;
        for (int i = 0; i < list.length; i++) {
            if ((list[i].getRegistrationPrice() > 0) == paid) {
                result[pos] = list[i];
                pos++;
            }
        }
        return result;
    }

    // ----- query-string helper (URL-decoded, first match wins) -----

    private String getQueryParam(String rawQuery, String name) {
        if (rawQuery == null || rawQuery.isEmpty()) {
            return null;
        }
        String[] pairs = rawQuery.split("&");
        for (int i = 0; i < pairs.length; i++) {
            String[] kv = pairs[i].split("=", 2);
            String key = urlDecode(kv[0]);
            if (key.equals(name)) {
                if (kv.length < 2) {
                    return "";
                }
                return urlDecode(kv[1]);
            }
        }
        return null;
    }

    private String urlDecode(String s) {
        if (s == null) {
            return null;
        }
        try {
            return java.net.URLDecoder.decode(s, java.nio.charset.StandardCharsets.UTF_8.name());
        } catch (java.io.UnsupportedEncodingException | IllegalArgumentException e) {
            return s;   // undecodable: use the raw value
        }
    }

    private String orDefault(String value, String fallback) {
        return (value == null || value.trim().isEmpty()) ? fallback : value;
    }

    // =================================================================
    // Phase 6A helpers (unchanged)
    // =================================================================

    /** Builds the SAFE public profile. NEVER includes the password. */
    private String safeProfile(User user) {
        String[] keys = { "id", "name", "role", "roleDescription", "menuItems",
                "email" };
        String[] values = new String[6];
        values[0] = JsonUtil.quoted(user.getId());
        values[1] = JsonUtil.quoted(user.getName());
        values[2] = JsonUtil.quoted(user.getRole());
        values[3] = JsonUtil.quoted(user.getRoleDescription());
        String[] items = user.getMenuItems();
        StringBuilder menu = new StringBuilder("[");
        for (int i = 0; i < items.length; i++) {
            if (i > 0) {
                menu.append(',');
            }
            menu.append(JsonUtil.quoted(items[i]));
        }
        menu.append(']');
        values[4] = menu.toString();
        values[5] = JsonUtil.quoted(user.getEmail());
        String json = JsonUtil.object(keys, values);
        if (user.mustChangePassword()) {
            json = rebuildEntryWith(json, "\"mustChangePassword\":true");
        }
        if (user instanceof Student student) {
            return rebuildEntryWith(json, "\"onboardingStatus\":"
                    + JsonUtil.quoted(student.getPreferences().getOnboardingStatus()));
        }
        return json;
    }

    /** Reads the saved appearance using the same session as the account APIs. */
    String[] getPageAppearance(HttpExchange exchange) {
        String token = getSessionToken(exchange);
        User user = token == null ? null : sessionManager.getUser(token);
        return accountAppearance(user);
    }

    private String[] accountAppearance(User user) {
        String[] appearance = switch (user) {
            case Student student -> new String[] { student.getPreferences().getTheme(),
                    student.getPreferences().get(3), student.getPreferences().get(9) };
            case ClubAdmin club -> new String[] { club.getPreferences().getTheme(),
                    club.getPreferences().getLanguage(), club.getPreferences().getBackgroundMode() };
            case campuspulse.model.SystemAdmin admin -> new String[] { admin.getPreferences().getTheme(),
                    admin.getPreferences().getLanguage(), admin.getPreferences().get(6) };
            case null, default -> new String[0];
        };
        if (appearance.length > 0) {
            appearance[0] = "dark".equals(appearance[0]) ? "dark" : "light";
            appearance[1] = "ms".equals(appearance[1]) ? "ms" : "en";
            appearance[2] = "solid".equals(appearance[2]) ? "solid" : "gradient";
        }
        return appearance;
    }

    private void validateEntryAppearance(String language, String theme)
            throws InvalidFileFormatException {
        if (language != null && !"ms".equals(language) && !"en".equals(language)) {
            throw new InvalidFileFormatException("Language must be en or ms");
        }
        if (theme != null && !"dark".equals(theme) && !"light".equals(theme)) {
            throw new InvalidFileFormatException("Theme must be light or dark");
        }
    }

    private void applyEntryAppearance(User user, String language, String theme)
            throws InvalidEventDataException {
        if (language == null && theme == null) return;
        if (user instanceof Student student) {
            student.getPreferences().update(new String[] { null, null, null, language, theme });
        } else if (user instanceof ClubAdmin club) {
            ClubPreferences preferences = club.getPreferences();
            preferences.setSettings(orDefault(language, preferences.getLanguage()),
                    orDefault(theme, preferences.getTheme()), preferences.hasRegistrations(),
                    preferences.hasReminders(), preferences.getBackgroundMode());
        } else if (user instanceof campuspulse.model.SystemAdmin admin) {
            admin.getPreferences().update(new String[] { language, theme });
        }
    }

    private String getSessionToken(HttpExchange exchange) {
        String cookieHeader = exchange.getRequestHeaders().getFirst("Cookie");
        if (cookieHeader == null) {
            return null;
        }
        String[] parts = cookieHeader.split(";");
        for (int i = 0; i < parts.length; i++) {
            String part = parts[i].trim();
            if (part.startsWith(COOKIE_NAME + "=")) {
                return part.substring(COOKIE_NAME.length() + 1);
            }
        }
        return null;
    }

    private void requireXhr(HttpExchange exchange)
            throws InvalidFileFormatException {
        String value = exchange.getRequestHeaders().getFirst("X-Requested-With");
        if (value == null || !value.equals("XMLHttpRequest")) {
            throw new InvalidFileFormatException(
                    "Missing X-Requested-With header (possible cross-site request)");
        }
    }

    /** Saves all data after a successful mutation (console app pattern). */
    private void saveAll(HttpExchange exchange) throws IOException {
        try {
            fileManager.saveAll(userManager, eventManager, registrationManager);
        } catch (IOException e) {
            CampusPulseServer.sendJson(exchange, 500, JsonUtil.error(
                    "PERSISTENCE_ERROR",
                    "The change was made but could not be saved to disk"));
            throw e;
        }
    }
}
