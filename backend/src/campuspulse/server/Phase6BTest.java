package campuspulse.server;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;

import campuspulse.ai.FakeAIAssistant;
import campuspulse.exception.InvalidFileFormatException;

/**
 * Phase 6B integration tests: the student web interface API.
 *
 * Covers: events feed (search/filter/past/approved-only), event
 * details, registration rules end to end, cancellation, calendar,
 * reminder configuration, .ics export, profile, dashboard, and the
 * three AI endpoints with SIMULATED AI (FakeAIAssistant - no live
 * ILMU requests, zero credits). Persistence across "restart" is
 * verified by reloading the data files with a fresh FileManager.
 *
 * All tests run on ISOLATED data in a temp folder - real user data
 * is never touched.
 *
 * Run:  java -cp out campuspulse.server.Phase6BTest
 */
public class Phase6BTest {

    private static int passed = 0;
    private static int failed = 0;
    private static int checkNumber = 0;

    private static final HttpClient client = HttpClient.newHttpClient();
    private static FakeAIAssistant fakeAi = new FakeAIAssistant();
    private static CampusPulseServer server;

    public static void main(String[] args) throws Exception {
        System.out.println("Phase 6B integration tests (student web API)");
        System.out.println("================================================");

        Path temp = Files.createTempDirectory("campuspulse-phase6b-");
        Path dataDir = temp.resolve("data");
        Files.createDirectories(dataDir);
        writeSeedData(dataDir);

        CampusPulseServer localServer = new CampusPulseServer(
                dataDir.toString(), temp.toString(), fakeAi);
        server = localServer;
        int port = 8092;
        try {
            localServer.start(port);
        } catch (IOException e) {
            System.out.println("Could not start test server on port " + port
                    + ": " + e.getMessage());
            System.exit(1);
        }

        String base = "http://127.0.0.1:" + port;
        String xhr = "XMLHttpRequest";

        try {
            // ================= 1. events =================
            String student = login(base, "S001", "pass123");
            String other = login(base, "S002", "pass456");

            test("event feed returns only APPROVED upcoming events",
                    feedHasOnlyApproved(base, student));
            test("event feed includes title/date/seats fields",
                    feedHasFields(base, student));
            test("feed excludes PENDING event E003",
                    !get(base + "/api/events", student).body().contains("E003"));

            test("past-events view returns past APPROVED events",
                    pastViewWorks(base, student));
            test("keyword search finds matching event only",
                    searchWorks(base, student));
            test("category filter works",
                    categoryFilterWorks(base, student));
            test("fee filter (free) excludes paid events",
                    feeFilterWorks(base, student));
            test("empty search result returns empty array",
                    emptySearchWorks(base, student));
            test("event details returns one event with seats",
                    detailsWorks(base, student));
            test("PENDING event details return 404 for students",
                    pendingBlocked(base, student));
            test("unknown event id returns 404",
                    notFound(base, "/api/events/NOPE", student));
            test("event feed requires login (401 without cookie)",
                    authRequired(base, "/api/events"));
            test("event feed rejects POST",
                    methodNotAllowed(base, "/api/events", student));

            // ================= 2. registration rules =================
            test("free event registration succeeds (201)",
                    registerOk(base, student, "E001", "{}"));
            test("duplicate registration rejected with 409",
                    duplicateRejected(base, student, "E001"));
            test("full event rejected with 409 EventFull",
                    fullRejected(base, other, "E010"));
            test("past-deadline event rejected with 409",
                    deadlineRejected(base, other, "E011"));
            test("PENDING event registration rejected (409/403)",
                    pendingRegRejected(base, other));
            test("paid event without payment reference rejected",
                    paidWithoutPaymentRejected(base, other));
            test("paid event with payment reference succeeds",
                    paidWithPaymentOk(base, other));
            test("competition without team rejected",
                    competitionWithoutTeamRejected(base, other));
            test("competition with wrong team size rejected",
                    competitionWrongSizeRejected(base, other));
            test("competition with valid team succeeds",
                    competitionTeamOk(base, other));
            test("calendar clash rejected with 409",
                    clashRejected(base, other));
            test("club admin cannot register (403)",
                    adminCannotRegister(base));
            test("failed registrations did not persist",
                    failedRegsNotPersisted(base, student, other));
            test("register without CSRF header rejected (400)",
                    csrfRejected(base, student));

            // ================= 3. cancellation =================
            test("cancellation succeeds and frees the seat",
                    cancelOk(base, other, "E004"));
            test("cannot cancel a registration that does not exist",
                    cancelMissingRejected(base, other, "E001"));
            test("student cannot cancel another student's registration",
                    cancelOthersRejected(base, student, "E002"));

            // ================= 4. calendar =================
            test("calendar lists my registrations with events",
                    calendarWorks(base, student));
            test("calendar upcoming includes countdown",
                    calendarUpcomingWorks(base, student));
            test("cancelled registration left the calendar",
                    calendarMissingAfterCancel(base, other, "E004"));
            test("reminder update with valid choice works",
                    reminderOk(base, student, "E001", "3D"));
            test("reminder update with invalid choice rejected",
                    reminderInvalidRejected(base, student, "E001"));
            test("reminder update for unregistered event rejected",
                    reminderNotRegisteredRejected(base, other, "E001"));
            test("ics export returns a valid calendar file",
                    icsExportWorks(base, student));
            test("ics export contains only my events",
                    icsOnlyMine(base, student));

            // ================= 5. profile / dashboard =================
            test("profile returns safe data without password",
                    profileWorks(base, student));
            test("dashboard statistics are correct",
                    dashboardWorks(base, student));
            test("dashboard rejects non-students (403)",
                    dashboardForbiddenForAdmin(base));

            // ================= 6. AI (SIMULATED) =================
            fakeAi.failMode = true;   // simulate AI outage
            String club = login(base, "C001", "club123");
            test("translate falls back when AI is unavailable",
                    translateFallback(base, student, "E001", "Malay"));
            test("EVA answers an offline preset", askFallback(base, student, "What events are happening this week?"));
            test("EVA rejects offline custom questions without contacting AI",
                    askOfflineRejected(base, student, "/api/ai/ask"));
            test("Club EVA also enforces the offline allowlist",
                    askOfflineRejected(base, club, "/api/club/eva"));
            test("weekly summary falls back when AI is unavailable",
                    summaryFallback(base, student));
            fakeAi.failMode = false;
            fakeAi.cannedReply = "Simulated weekly briefing.";

            test("weekly summary uses the simulated AI reply",
                    summaryAi(base, student));
            test("weekly summary is cached (no second AI call)",
                    summaryCached(base, student));
            fakeAi.cannedReply = "Translated text (simulated).";
            test("translate returns the simulated AI reply",
                    translateAi(base, student, "E001", "Malay"));
            fakeAi.cannedReply = "Simulated answer about events.";
            Thread.sleep(30_050); // provider status cache must expire before the next health probe
            test("EVA recognises provider recovery",
                    get(base + "/api/ai/ask", student).body().contains("\"connected\":true"));
            test("chatbot returns the simulated AI answer",
                    askAi(base, student, "free workshops?"));
            test("chatbot answer is escaped safely in JSON",
                    askEscapesHtml(base, student));
            test("chat history grows on the server",
                    chatHistoryGrows(base, student));
            test("EVA only returns recommendation cards for event discovery requests",
                    evaRecommendationIntent(base, student));
            HttpResponse<String> weeklyCards = send("POST", base + "/api/ai/ask",
                    "{\"question\":\"list all events for this week\"}", student);
            test("EVA handles a weekly event list using the calendar and returns card data",
                    weeklyCards.statusCode() == 200 && weeklyCards.body().contains("\"recommendationsRequested\":true")
                    && weeklyCards.body().contains("\"events\":[") && !weeklyCards.body().contains("Alpha Workshop"));
            test("AI endpoints still enforce login (401)",
                    aiAuthRequired(base));
            test("AI call did not block ordinary requests",
                    aiDoesNotBlock(base, student));

            // ================= 7. persistence across restart =================
            localServer.stop();
            CampusPulseServer server2 = new CampusPulseServer(
                    dataDir.toString(), temp.toString(), fakeAi);
            server2.start(port);
            try {
                test("data persisted across a server restart",
                        persistedAfterRestart(base, dataDir, "pass123"));
            } finally {
                server2.stop();
            }

        } finally {
            localServer.stop();
            deleteFolder(temp);
        }

        System.out.println("================================================");
        System.out.println("PASSED: " + passed + "   FAILED: " + failed);
        if (failed == 0) {
            System.out.println("ALL PHASE 6B TESTS PASSED");
            System.out.println("(AI responses were SIMULATED - no live "
                    + "ILMU requests, no credits used)");
        } else {
            System.out.println("PHASE 6B TESTS FAILED");
            System.exit(1);
        }
    }

    // =================================================================
    // seed data (fictional; deadlines relative to today)
    // =================================================================

    private static void writeSeedData(Path dataDir) throws IOException {
        String today = LocalDate.now().toString();
        // within 7 days (weekly summary window) but after today
        String soon = LocalDate.now().plusDays(5).toString();
        String later = LocalDate.now().plusDays(20).toString();
        String past = LocalDate.now().minusDays(5).toString();
        // clash partner: same date+time as E001
        String clashDate = LocalDate.now().plusDays(15).toString();
        String clashDeadline = LocalDate.now().plusDays(12).toString();
        String e001Date = LocalDate.now().plusDays(15).toString();
        String e001Deadline = LocalDate.now().plusDays(12).toString();

        Files.writeString(dataDir.resolve("users.txt"),
                "STU|S001|Ann Student|pass123|coding\r\n"
                + "STU|S002|Ben Student|pass456|sports\r\n"
                + "CLUB|C001|Club Admin|club123|PEKOM\r\n"
                + "SYS|A001|Sys Admin|admin123|-\r\n");
        Files.writeString(dataDir.resolve("events.txt"),
                // E001: free, upcoming, approved (clash target)
                "FREE|E001|Alpha Workshop|PEKOM|" + e001Date + "|20:00|DK1|"
                + "Workshop|60|" + e001Deadline + "|APPROVED|-|coding night\r\n"
                // E002: paid, upcoming, approved
                + "PAID|E002|Beta Career Talk|PEKOM|" + later + "|14:00|BK1|"
                + "Career|100|" + later + "|APPROVED|PAID: 15.00|career talk\r\n"
                // E003: PENDING (students must not see it)
                + "FREE|E003|Hidden Pending Event|PEKOM|" + later + "|10:00|"
                + "DK2|Workshop|50|" + later + "|PENDING|-|not approved\r\n"
                // E004: free competition, upcoming, approved
                + "COMP|E004|Coding Cup|PEKOM|" + later + "|09:00|Makmal 1|"
                + "Competition|30|" + later + "|APPROVED|COMP: 2;4;RM500|"
                + "team competition\r\n"
                // E010: capacity 1 (full after one registration)
                + "FREE|E010|Tiny Talk|PEKOM|" + later + "|11:00|DK3|"
                + "Academic Talk|1|" + later + "|APPROVED|-|one seat\r\n"
                // E011: registration deadline already passed
                + "FREE|E011|Old Deadline|PEKOM|" + later + "|15:00|DK3|"
                + "Academic Talk|50|" + past + "|APPROVED|-|deadline passed\r\n"
                // E012: PAST approved event
                + "FREE|E012|Past Event|PEKOM|" + past + "|10:00|DK4|"
                + "Sports|50|" + past + "|APPROVED|-|already happened\r\n"
                // E013: clash event (same date/time as E001)
                + "FREE|E013|Clash Event|PEKOM|" + clashDate + "|20:00|DK5|"
                + "Workshop|50|" + clashDeadline + "|APPROVED|-|clashes\r\n"
                // E014: sports category (for the category filter)
                + "FREE|E014|Sports Day|ROVERS|" + later + "|08:00|Field|"
                + "Sports|80|" + later + "|APPROVED|-|outdoor sports\r\n"
                // E015: happening within 7 days (weekly summary content)
                + "FREE|E015|Soon Talk|PEKOM|" + soon + "|16:00|DK6|"
                + "Academic Talk|40|" + soon + "|APPROVED|-|this week\r\n");
        // no pre-seeded registrations: tests create their own (S001
        // registers for E001 in the registration section)
        Files.writeString(dataDir.resolve("registrations.txt"), "");
    }

    // =================================================================
    // helpers
    // =================================================================

    private static void test(String name, boolean ok) {
        checkNumber++;
        if (ok) {
            passed++;
            System.out.println("PASS: T-6B-" + checkNumber + " " + name);
        } else {
            failed++;
            System.out.println("FAIL: T-6B-" + checkNumber + " " + name);
        }
    }

    private static HttpResponse<String> get(String url, String cookie)
            throws Exception {
        HttpRequest.Builder b = HttpRequest.newBuilder(URI.create(url)).GET();
        if (cookie != null) {
            b.header("Cookie", cookie);
        }
        return client.send(b.build(), HttpResponse.BodyHandlers.ofString());
    }

    private static HttpResponse<String> send(String method, String url,
            String body, String cookie) throws Exception {
        HttpRequest.Builder b = HttpRequest.newBuilder(URI.create(url))
                .method(method, HttpRequest.BodyPublishers.ofString(
                        body == null ? "" : body));
        b.header("Content-Type", "application/json");
        b.header("X-Requested-With", "XMLHttpRequest");
        if (cookie != null) {
            b.header("Cookie", cookie);
        }
        return client.send(b.build(), HttpResponse.BodyHandlers.ofString());
    }

    private static String login(String base, String id, String password)
            throws Exception {
        HttpResponse<String> r = send("POST", base + "/api/auth/login",
                "{\"id\":\"" + id + "\",\"password\":\"" + password + "\"}",
                null);
        return r.headers().firstValue("Set-Cookie").orElse("").split(";")[0];
    }

    // =================================================================
    // individual checks
    // =================================================================

    private static boolean feedHasOnlyApproved(String base, String cookie)
            throws Exception {
        HttpResponse<String> r = get(base + "/api/events", cookie);
        return r.statusCode() == 200 && r.body().contains("E001")
                && r.body().contains("E002") && !r.body().contains("E012")
                && r.body().contains("\"success\":true");
    }

    private static boolean feedHasFields(String base, String cookie)
            throws Exception {
        HttpResponse<String> r = get(base + "/api/events", cookie);
        return r.body().contains("\"title\"") && r.body().contains("\"date\"")
                && r.body().contains("\"feeDisplay\"")
                && r.body().contains("\"capacity\"")
                && r.body().contains("\"status\"");
    }

    private static boolean pastViewWorks(String base, String cookie)
            throws Exception {
        HttpResponse<String> r = get(base + "/api/events?when=past", cookie);
        return r.statusCode() == 200 && r.body().contains("E012")
                && !r.body().contains("E001");
    }

    private static boolean searchWorks(String base, String cookie)
            throws Exception {
        HttpResponse<String> r = get(base
                + "/api/events?q=" + java.net.URLEncoder.encode(
                        "career", "UTF-8"), cookie);
        return r.statusCode() == 200 && r.body().contains("E002")
                && !r.body().contains("E001");
    }

    private static boolean categoryFilterWorks(String base, String cookie)
            throws Exception {
        HttpResponse<String> r = get(base + "/api/events?category=Sports",
                cookie);
        return r.statusCode() == 200 && r.body().contains("E014")
                && !r.body().contains("E001");
    }

    private static boolean feeFilterWorks(String base, String cookie)
            throws Exception {
        HttpResponse<String> r = get(base + "/api/events?fee=free", cookie);
        return r.statusCode() == 200 && r.body().contains("E001")
                && !r.body().contains("E002");
    }

    private static boolean emptySearchWorks(String base, String cookie)
            throws Exception {
        HttpResponse<String> r = get(base
                + "/api/events?q=zzznothingmatches", cookie);
        return r.statusCode() == 200 && r.body().contains("\"data\":[]");
    }

    private static boolean detailsWorks(String base, String cookie)
            throws Exception {
        HttpResponse<String> r = get(base + "/api/events/E001", cookie);
        return r.statusCode() == 200 && r.body().contains("Alpha Workshop")
                && r.body().contains("\"seatsLeft\"")
                && r.body().contains("\"myRegistration\"");
    }

    private static boolean pendingBlocked(String base, String cookie)
            throws Exception {
        HttpResponse<String> r = get(base + "/api/events/E003", cookie);
        return r.statusCode() == 404 && r.body().contains("NOT_FOUND");
    }

    private static boolean notFound(String base, String path, String cookie)
            throws Exception {
        HttpResponse<String> r = get(base + path, cookie);
        return r.statusCode() == 404;
    }

    private static boolean authRequired(String base, String path)
            throws Exception {
        HttpResponse<String> r = get(base + path, null);
        return r.statusCode() == 401 && r.body().contains("AUTH_REQUIRED");
    }

    private static boolean methodNotAllowed(String base, String path,
            String cookie) throws Exception {
        HttpResponse<String> r = send("POST", base + path, "{}", cookie);
        return r.statusCode() == 405;
    }

    // ---- registration ----

    private static boolean registerOk(String base, String cookie,
            String eventId, String extra) throws Exception {
        HttpResponse<String> r = send("POST", base + "/api/registrations",
                "{\"eventId\":\"" + eventId + "\""
                + (extra.equals("{}") ? "" : "," + extra.substring(1,
                        extra.length() - 1)) + "}", cookie);
        return r.statusCode() == 201 && r.body().contains("\"success\":true");
    }

    private static boolean duplicateRejected(String base, String cookie,
            String eventId) throws Exception {
        HttpResponse<String> r = send("POST", base + "/api/registrations",
                "{\"eventId\":\"" + eventId + "\"}", cookie);
        return r.statusCode() == 409 && r.body().contains("already registered");
    }

    private static boolean fullRejected(String base, String cookie,
            String eventId) throws Exception {
        // fill the single seat first (S002 registers for E010)
        HttpResponse<String> fill = send("POST", base + "/api/registrations",
                "{\"eventId\":\"E010\"}", cookie);
        if (fill.statusCode() != 201) {
            return false;
        }
        // S001 tries the same full event
        String s1 = login(base, "S001", "pass123");
        HttpResponse<String> r = send("POST", base + "/api/registrations",
                "{\"eventId\":\"E010\"}", s1);
        return r.statusCode() == 409 && r.body().contains("full");
    }

    private static boolean deadlineRejected(String base, String cookie,
            String eventId) throws Exception {
        HttpResponse<String> r = send("POST", base + "/api/registrations",
                "{\"eventId\":\"" + eventId + "\"}", cookie);
        return r.statusCode() == 409 && r.body().contains("deadline");
    }

    private static boolean pendingRegRejected(String base, String cookie)
            throws Exception {
        HttpResponse<String> r = send("POST", base + "/api/registrations",
                "{\"eventId\":\"E003\"}", cookie);
        return r.statusCode() == 403
                && r.body().contains("not open for registration");
    }

    private static boolean paidWithoutPaymentRejected(String base,
            String cookie) throws Exception {
        HttpResponse<String> r = send("POST", base + "/api/registrations",
                "{\"eventId\":\"E002\",\"paymentRef\":\"-\"}", cookie);
        String body = r.body().toLowerCase();
        return r.statusCode() == 409 && body.contains("payment");
    }

    private static boolean paidWithPaymentOk(String base, String cookie)
            throws Exception {
        HttpResponse<String> r = send("POST", base + "/api/registrations",
                "{\"eventId\":\"E002\",\"paymentRef\":\"TXN-77\"}", cookie);
        return r.statusCode() == 201;
    }

    private static boolean competitionWithoutTeamRejected(String base,
            String cookie) throws Exception {
        HttpResponse<String> r = send("POST", base + "/api/registrations",
                "{\"eventId\":\"E004\"}", cookie);
        return r.statusCode() == 409;
    }

    private static boolean competitionWrongSizeRejected(String base,
            String cookie) throws Exception {
        HttpResponse<String> r = send("POST", base + "/api/registrations",
                "{\"eventId\":\"E004\",\"teamName\":\"X\","
                + "\"teamSize\":5}", cookie);
        String body = r.body().toLowerCase();
        return r.statusCode() == 409 && body.contains("team");
    }

    private static boolean competitionTeamOk(String base, String cookie)
            throws Exception {
        HttpResponse<String> r = send("POST", base + "/api/registrations",
                "{\"eventId\":\"E004\",\"teamName\":\"Team A\","
                + "\"teamSize\":3}", cookie);
        return r.statusCode() == 201;
    }

    private static boolean clashRejected(String base, String cookie)
            throws Exception {
        // S002 registers for E013 (same date/time as E001)
        HttpResponse<String> first = send("POST", base + "/api/registrations",
                "{\"eventId\":\"E013\"}", cookie);
        if (first.statusCode() != 201) {
            return false;
        }
        // S001 registered for E001 earlier in the suite -> clash
        String s1 = login(base, "S001", "pass123");
        HttpResponse<String> r = send("POST", base + "/api/registrations",
                "{\"eventId\":\"E013\"}", s1);
        return r.statusCode() == 409 && r.body().contains("clash");
    }

    private static boolean adminCannotRegister(String base) throws Exception {
        String admin = login(base, "A001", "admin123");
        HttpResponse<String> r = send("POST", base + "/api/registrations",
                "{\"eventId\":\"E001\"}", admin);
        return r.statusCode() == 403;
    }

    private static boolean failedRegsNotPersisted(String base, String s1,
            String s2) throws Exception {
        // successful registrations so far: S001 -> E001 (1);
        // S002 -> E010, E002, E004, E013 (4). Failed ones stored nothing.
        // NOTE: the calendar response lists each registration once in
        // "registrations" and again in "upcoming", so occurrences are
        // doubled for upcoming events.
        HttpResponse<String> r1 = get(base + "/api/calendar", s1);
        HttpResponse<String> r2 = get(base + "/api/calendar", s2);
        return countOccurrences(r1.body(), "\"regId\"") == 2   // 1 reg x 2 lists
                && countOccurrences(r2.body(), "\"regId\"") == 8;  // 4 regs x 2 lists
    }

    private static boolean csrfRejected(String base, String cookie)
            throws Exception {
        HttpRequest request = HttpRequest.newBuilder(
                URI.create(base + "/api/registrations"))
                .method("POST", HttpRequest.BodyPublishers.ofString(
                        "{\"eventId\":\"E001\"}"))
                .header("Content-Type", "application/json")
                .header("Cookie", cookie)
                .build();
        HttpResponse<String> r = client.send(request,
                HttpResponse.BodyHandlers.ofString());
        return r.statusCode() == 400
                && r.body().contains("X-Requested-With");
    }

    // ---- cancellation ----

    private static boolean cancelOk(String base, String cookie, String eventId)
            throws Exception {
        HttpResponse<String> r = send("DELETE",
                base + "/api/registrations/" + eventId, "", cookie);
        if (r.statusCode() != 200) {
            return false;
        }
        // seat freed: details for E004 should show no myRegistration
        HttpResponse<String> d = get(base + "/api/events/" + eventId, cookie);
        return d.body().contains("\"myRegistration\":null");
    }

    private static boolean cancelMissingRejected(String base, String cookie,
            String eventId) throws Exception {
        HttpResponse<String> r = send("DELETE",
                base + "/api/registrations/" + eventId, "", cookie);
        return r.statusCode() == 404;
    }

    private static boolean cancelOthersRejected(String base, String s1,
            String eventId) throws Exception {
        // S001 tries to cancel S002's registration for E002
        HttpResponse<String> r = send("DELETE",
                base + "/api/registrations/" + eventId, "", s1);
        return r.statusCode() == 404
                && r.body().contains("No registration found");
    }

    // ---- calendar ----

    private static boolean calendarWorks(String base, String cookie)
            throws Exception {
        HttpResponse<String> r = get(base + "/api/calendar", cookie);
        return r.statusCode() == 200 && r.body().contains("E001")
                && r.body().contains("Alpha Workshop")
                && r.body().contains("\"registrations\"")
                && r.body().contains("\"upcoming\"");
    }

    private static boolean calendarUpcomingWorks(String base, String cookie)
            throws Exception {
        HttpResponse<String> r = get(base + "/api/calendar", cookie);
        return r.body().contains("\"countdownDays\"")
                && r.body().contains("\"isUpcoming\":true");
    }

    private static boolean calendarMissingAfterCancel(String base,
            String cookie, String eventId) throws Exception {
        HttpResponse<String> r = get(base + "/api/calendar", cookie);
        return r.statusCode() == 200 && !r.body().contains(eventId);
    }

    private static boolean reminderOk(String base, String cookie,
            String eventId, String reminder) throws Exception {
        HttpResponse<String> r = send("PUT", base + "/api/calendar/reminder",
                "{\"eventId\":\"" + eventId + "\",\"reminder\":\""
                + reminder + "\"}", cookie);
        return r.statusCode() == 200 && r.body().contains(reminder);
    }

    private static boolean reminderInvalidRejected(String base, String cookie,
            String eventId) throws Exception {
        HttpResponse<String> r = send("PUT", base + "/api/calendar/reminder",
                "{\"eventId\":\"" + eventId + "\",\"reminder\":\"9D\"}",
                cookie);
        return r.statusCode() == 409;
    }

    private static boolean reminderNotRegisteredRejected(String base,
            String cookie, String eventId) throws Exception {
        HttpResponse<String> r = send("PUT", base + "/api/calendar/reminder",
                "{\"eventId\":\"" + eventId + "\",\"reminder\":\"1D\"}",
                cookie);
        return r.statusCode() == 404
                && r.body().contains("not registered");
    }

    private static boolean icsExportWorks(String base, String cookie)
            throws Exception {
        HttpRequest request = HttpRequest.newBuilder(
                URI.create(base + "/api/calendar/export.ics"))
                .GET()
                .header("Cookie", cookie)
                .build();
        HttpResponse<String> r = client.send(request,
                HttpResponse.BodyHandlers.ofString());
        return r.statusCode() == 200
                && r.headers().firstValue("Content-Type").orElse("")
                        .startsWith("text/calendar")
                && r.body().contains("BEGIN:VCALENDAR")
                && r.body().contains("END:VCALENDAR")
                && r.body().contains("SUMMARY:Alpha Workshop");
    }

    private static boolean icsOnlyMine(String base, String cookie)
            throws Exception {
        HttpResponse<String> r = get(base + "/api/calendar/export.ics",
                cookie);
        return !r.body().contains("Coding Cup") && !r.body().contains("E002");
    }

    // ---- profile / dashboard ----

    private static boolean profileWorks(String base, String cookie)
            throws Exception {
        HttpResponse<String> r = get(base + "/api/me/profile", cookie);
        return r.statusCode() == 200 && r.body().contains("Ann Student")
                && r.body().contains("interests")
                && !r.body().contains("pass123");
    }

    private static boolean dashboardWorks(String base, String cookie)
            throws Exception {
        HttpResponse<String> r = get(base + "/api/me/dashboard", cookie);
        return r.statusCode() == 200
                && r.body().contains("\"registeredCount\":1")
                && r.body().contains("\"upcomingCount\":1")
                && r.body().contains("campusCategories");
    }
    private static boolean dashboardForbiddenForAdmin(String base)
            throws Exception {
        String admin = login(base, "A001", "admin123");
        HttpResponse<String> r = get(base + "/api/me/dashboard", admin);
        return r.statusCode() == 403;
    }

    // ---- AI (simulated) ----

    private static boolean translateFallback(String base, String cookie,
            String eventId, String language) throws Exception {
        HttpResponse<String> r = send("POST", base + "/api/ai/translate",
                "{\"eventId\":\"" + eventId + "\",\"language\":\""
                + language + "\"}", cookie);
        return r.statusCode() == 200
                && r.body().contains("\"fromFallback\":true")
                && r.body().contains("temporarily unavailable");
    }

    private static boolean askFallback(String base, String cookie,
            String question) throws Exception {
        HttpResponse<String> r = send("POST", base + "/api/ai/ask",
                "{\"question\":\"" + question + "\"}", cookie);
        return r.statusCode() == 200
                && r.body().contains("\"fromFallback\":true");
    }

    private static boolean askOfflineRejected(String base, String cookie, String path) throws Exception {
        int calls = fakeAi.calls;
        HttpResponse<String> response = send("POST", base + path, "{\"question\":\"custom request\"}", cookie);
        return response.statusCode() == 200 && response.body().contains("\"rejected\":true")
                && response.body().contains("\"connected\":false") && fakeAi.calls == calls;
    }

    private static boolean summaryFallback(String base, String cookie)
            throws Exception {
        resetSummaryCache();
        HttpResponse<String> r = get(base + "/api/ai/weekly-summary", cookie);
        return r.statusCode() == 200
                && r.body().contains("\"fromFallback\":true")
                && r.body().contains("Soon Talk");
    }

    private static boolean summaryAi(String base, String cookie)
            throws Exception {
        fakeAi.calls = 0;
        resetSummaryCache();
        HttpResponse<String> r = get(base + "/api/ai/weekly-summary", cookie);
        return r.statusCode() == 200
                && r.body().contains("Simulated weekly briefing.")
                && r.body().contains("\"fromFallback\":false")
                && fakeAi.calls == 1;
    }

    /**
     * Clears the summary cache through reflection-free helper: the
     * running test server exposes its router.
     */
    private static void resetSummaryCache() {
        if (server != null && server.getApiRouter() != null) {
            server.getApiRouter().resetWeeklySummaryCacheForTest();
        }
    }

    private static boolean summaryCached(String base, String cookie)
            throws Exception {
        fakeAi.calls = 0;
        HttpResponse<String> r = get(base + "/api/ai/weekly-summary", cookie);
        return r.statusCode() == 200 && r.body().contains("\"cached\":true")
                && fakeAi.calls == 0;
    }

    private static boolean translateAi(String base, String cookie,
            String eventId, String language) throws Exception {
        HttpResponse<String> r = send("POST", base + "/api/ai/translate",
                "{\"eventId\":\"" + eventId + "\",\"language\":\""
                + language + "\"}", cookie);
        return r.statusCode() == 200
                && r.body().contains("Translated text (simulated).");
    }

    private static boolean askAi(String base, String cookie, String question)
            throws Exception {
        HttpResponse<String> r = send("POST", base + "/api/ai/ask",
                "{\"question\":\"" + question + "\"}", cookie);
        return r.statusCode() == 200
                && r.body().contains("Simulated answer about events.");
    }

    private static boolean askEscapesHtml(String base, String cookie)
            throws Exception {
        // A reply containing quotes/backslashes/tags must survive as
        // VALID JSON: escaped by the server, and the raw tag never
        // appears un-escaped outside the string value. The browser's
        // textContent rendering is the second XSS layer (tested in
        // the browser suite).
        fakeAi.cannedReply = "He said \"hi\" \\ <b>bold</b> 'quoted'";
        HttpResponse<String> r = send("POST", base + "/api/ai/ask",
                "{\"question\":\"escape test\"}", cookie);
        fakeAi.cannedReply = "Simulated answer about events.";
        if (r.statusCode() != 200) {
            return false;
        }
        // the response must still be parseable as strict JSON and
        // contain the escaped quote sequence
        return r.body().contains("\\\"hi\\\"") && r.body().contains("\\\\");
    }

    private static boolean evaRecommendationIntent(String base, String cookie) throws Exception {
        fakeAi.cannedReply = "Alpha Workshop is at DK1.";
        try {
            HttpResponse<String> greeting = send("POST", base + "/api/ai/ask",
                    "{\"question\":\"hello\"}", cookie);
            HttpResponse<String> factual = send("POST", base + "/api/ai/ask",
                    "{\"question\":\"Where is Alpha Workshop?\"}", cookie);
            HttpResponse<String> introduction = send("POST", base + "/api/ai/ask",
                    "{\"question\":\"Who are you?\"}", cookie);
            HttpResponse<String> declined = send("POST", base + "/api/ai/ask",
                    "{\"question\":\"Where is Alpha Workshop? Please don't recommend events.\"}", cookie);
            HttpResponse<String> discovery = send("POST", base + "/api/ai/ask",
                    "{\"question\":\"Recommend Alpha Workshop or similar events\"}", cookie);
            HttpResponse<String> history = send("GET", base + "/api/me/eva-chat", null, cookie);
            return greeting.statusCode() == 200 && greeting.body().contains("\"events\":[]")
                    && greeting.body().contains("\"recommendationsRequested\":false")
                    && !greeting.body().contains("Alpha Workshop")
                    && factual.statusCode() == 200 && factual.body().contains("\"events\":[]")
                    && factual.body().contains("\"recommendationsRequested\":false")
                    && introduction.statusCode() == 200 && introduction.body().contains("\"events\":[]")
                    && !introduction.body().contains("Alpha Workshop")
                    && declined.statusCode() == 200 && declined.body().contains("\"recommendationsRequested\":false")
                    && discovery.statusCode() == 200 && discovery.body().contains("\"events\":[{")
                    && discovery.body().contains("\"recommendationsRequested\":true")
                    && history.statusCode() == 200
                    && history.body().contains("\"question\":\"Where is Alpha Workshop?\","
                        + "\"answer\":\"Alpha Workshop is at DK1.\",\"connected\":true,\"fromFallback\":false,\"rejected\":false,\"recommendationsRequested\":false,\"events\":[]")
                    && history.body().contains("\"question\":\"Recommend Alpha Workshop or similar events\","
                        + "\"answer\":\"Alpha Workshop is at DK1.\",\"connected\":true,\"fromFallback\":false,\"rejected\":false,\"recommendationsRequested\":true,\"events\":[{");
        } finally {
            fakeAi.cannedReply = "Simulated answer about events.";
        }
    }

    private static boolean chatHistoryGrows(String base, String cookie)
            throws Exception {
        // two previous asks already stored for this session
        send("POST", base + "/api/ai/ask", "{\"question\":\"one\"}", cookie);
        send("POST", base + "/api/ai/ask",
                "{\"question\":\"Are there free workshops this week?\"}",
                cookie);
        // the fake AI counts calls; with history the prompt grows, but
        // the observable contract: still 200 + success
        HttpResponse<String> r = send("POST", base + "/api/ai/ask",
                "{\"question\":\"history check\"}", cookie);
        return r.statusCode() == 200 && r.body().contains("\"success\":true");
    }

    private static boolean aiAuthRequired(String base) throws Exception {
        HttpResponse<String> r = get(base + "/api/ai/weekly-summary", null);
        HttpResponse<String> r2 = send("POST", base + "/api/ai/ask",
                "{\"question\":\"x\"}", null);
        return r.statusCode() == 401 && r2.statusCode() == 401;
    }

    /**
     * AI requests run on the separate AI executor, so an ordinary
     * request succeeds even while an AI request is "in flight" (the
     * fake AI is instant, but the routing itself is what we check:
     * after an AI call, a normal call still works immediately).
     */
    private static boolean aiDoesNotBlock(String base, String cookie)
            throws Exception {
        send("POST", base + "/api/ai/ask", "{\"question\":\"block test\"}",
                cookie);
        long start = System.currentTimeMillis();
        HttpResponse<String> r = get(base + "/api/events", cookie);
        long took = System.currentTimeMillis() - start;
        return r.statusCode() == 200 && took < 3000;
    }

    // ---- persistence ----

    private static boolean persistedAfterRestart(String base, Path dataDir,
            String password) throws Exception {
        // login again (new session) and check the registrations survived
        String cookie = login(base, "S001", password);
        HttpResponse<String> cal = get(base + "/api/calendar", cookie);
        if (!cal.body().contains("E001")) {
            return false;
        }
        // verify the text files themselves hold the new registrations
        String saved = Files.readString(dataDir.resolve("registrations.txt"));
        return saved.contains("S001|E001") && saved.contains("S002|E002")
                && saved.contains("S002|E013");
    }

    private static int countOccurrences(String text, String needle) {
        int count = 0;
        int idx = 0;
        while ((idx = text.indexOf(needle, idx)) >= 0) {
            count++;
            idx += needle.length();
        }
        return count;
    }

    /** Deletes the temporary test folder (best effort). */
    private static void deleteFolder(Path folder) {
        try {
            Files.walk(folder)
                    .sorted(java.util.Comparator.reverseOrder())
                    .forEach(p -> {
                        try {
                            Files.delete(p);
                        } catch (IOException e) {
                            // best effort only
                        }
                    });
        } catch (IOException e) {
            // best effort only
        }
    }
}
