package campuspulse.server;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;

import campuspulse.ai.FakeAIAssistant;

/**
 * Phase 6C integration tests: the Club Admin web interface API.
 *
 * Covers: authorization (student/other-club denials), event creation
 * for all three types + validation failures, AI extraction and
 * categorisation (SIMULATED - no live ILMU calls, zero credits),
 * My Events filters, editing (status reset + ownership), deletion
 * (including orphan-registration cleanup), registration management,
 * and persistence across restart. Runs on ISOLATED temp data.
 *
 * Run:  java -cp out campuspulse.server.Phase6CTest
 */
public class Phase6CTest {

    private static int passed = 0;
    private static int failed = 0;
    private static int checkNumber = 0;

    private static final HttpClient client = HttpClient.newHttpClient();
    private static FakeAIAssistant fakeAi = new FakeAIAssistant();
    private static CampusPulseServer server;

    public static void main(String[] args) throws Exception {
        System.out.println("Phase 6C integration tests (club admin web API)");
        System.out.println("=================================================");

        Path temp = Files.createTempDirectory("campuspulse-phase6c-");
        Path dataDir = temp.resolve("data");
        Files.createDirectories(dataDir);
        writeSeedData(dataDir);

        CampusPulseServer localServer = new CampusPulseServer(
                dataDir.toString(), temp.toString(), fakeAi);
        server = localServer;
        int port = 8093;
        try {
            localServer.start(port);
        } catch (IOException e) {
            System.out.println("Could not start test server on port " + port
                    + ": " + e.getMessage());
            System.exit(1);
        }

        String base = "http://127.0.0.1:" + port;

        try {
            String pekom = login(base, "C001", "club123");   // PEKOM admin
            String rovers = login(base, "C002", "rovers123"); // ROVERS admin
            String student = login(base, "S001", "pass123");

            // ============ 1. authorization ============
            test("club admin login works",
                    pekom != null && pekom.startsWith("CPSESSION"));
            test("student denied club dashboard (403)",
                    forbidden(base, "/api/club/dashboard", student));
            test("student denied club events (403)",
                    forbidden(base, "/api/club/events", student));
            test("student denied create event (403)",
                    forbiddenPost(base, "/api/club/create-event", student));
            test("student denied AI extract (403)",
                    forbiddenPost(base, "/api/ai/extract", student));
            test("student denied AI categorise (403)",
                    forbiddenPost(base, "/api/ai/categorise", student));
            test("unauthenticated request rejected (401)",
                    authRequired(base, "/api/club/events"));
            test("ROVERS admin cannot see PEKOM's event (404)",
                    otherClubEventBlocked(base, rovers, "E001"));
            test("ROVERS admin cannot edit PEKOM's event (403/404)",
                    otherClubEditBlocked(base, rovers, "E001"));
            test("ROVERS admin cannot delete PEKOM's event",
                    otherClubDeleteBlocked(base, rovers, "E001"));
            test("ROVERS admin cannot see PEKOM registrations (404)",
                    otherClubRegsBlocked(base, rovers, "E001"));
            test("club admin cannot approve own event (no route / 404+405)",
                    approveNotAvailable(base, pekom, "E001"));

            // ============ 2. club dashboard ============
            test("dashboard returns club stats",
                    dashboardWorks(base, pekom));
            test("dashboard counts are correct",
                    dashboardCounts(base, pekom));

            // ============ 3. event creation ============
            String eCreated = createEvent(base, pekom, "FREE",
                    "New Free Workshop", "Workshop", null);
            test("free event published (201)",
                    eCreated != null);
            test("created event has APPROVED status",
                    eCreated != null && eCreated.contains("\"status\":\"APPROVED\""));
            test("created event club forced from admin profile",
                    eCreated != null && eCreated.contains("\"club\":\"PEKOM\""));

            String pCreated = createEvent(base, pekom, "PAID",
                    "New Paid Talk", "Career", "25.50");
            test("paid event created with fee (201)",
                    pCreated != null && pCreated.contains("\"fee\":25.5"));

            String cCreated = createEvent(base, pekom, "COMPETITION",
                    "New Comp", "Competition", null, "2", "5", "RM100");
            test("competition event created with team range (201)",
                    cCreated != null && cCreated.contains("\"teamMin\":2")
                    && cCreated.contains("\"teamMax\":5"));

            test("missing title rejected (400)",
                    createRejected(base, pekom, "FREE", "", "Workshop"));
            test("invalid date rejected (400)",
                    createRejected(base, pekom, "FREE", "T", "Workshop",
                            null, null, null, "not-a-date"));
            test("invalid capacity rejected (Java rule, 409)",
                    createBusinessRejected(base, pekom, "FREE", "T",
                            "Workshop", null, "0"));
            test("deadline after event date rejected (409)",
                    createBusinessRejected(base, pekom, "FREE", "T",
                            "Workshop", deadlineAfterDate(), null));
            test("unsupported category rejected (409)",
                    createBusinessRejected(base, pekom, "FREE", "T",
                            "Partying", null, null));
            test("paid event without fee rejected (400)",
                    createRejected(base, pekom, "PAID", "T", "Workshop"));
            test("competition with bad team range rejected (400)",
                    createRejected(base, pekom, "COMPETITION", "T",
                            "Competition", null, "5", "2"));
            test("failed creations did not persist",
                    failedCreationsNotPersisted(base, pekom, 3));
            test("create without CSRF header rejected (400)",
                    createWithoutXhrRejected(base, pekom));

            // ============ 4. my events ============
            test("my events lists own club events only",
                    myEventsOwnOnly(base, pekom));
            test("status filter (PENDING) works",
                    myEventsStatusFilter(base, pekom));
            test("when filter (upcoming) works",
                    myEventsWhenFilter(base, pekom));
            test("keyword search works",
                    myEventsSearch(base, pekom));
            test("registration counts included",
                    myEventsHasCounts(base, pekom));

            // ============ 5. editing ============
            test("edit own live event preserves publication",
                    editWorks(base, pekom));
            test("edit with invalid data rejected (409)",
                    editInvalidRejected(base, pekom));
            test("edited event preserved its registrations",
                    editKeptRegistrations(base, pekom));

            // ============ 6. deletion ============
            test("delete own event works",
                    deleteWorks(base, pekom));
            test("deleted event gone from my events",
                    deletedGone(base, pekom));
            test("cancelling an event preserves registration history",
                    deletionCleanedRegistrations(base, pekom, dataDir));

            // ============ 7. registration management ============
            test("registrations list shows students with names",
                    regsShowNames(base, pekom));
            test("registration totals and seats correct",
                    regsTotals(base, pekom));
            test("password never in registrations response",
                    regsNoPassword(base, pekom));

            // ============ 8. AI extraction (SIMULATED) ============
            fakeAi.cannedReply = "AI Night 2.0|10/01/2027|20:00|DK9|"
                    + "Workshop|0|80|08/01/2027|Free pizza";
            test("AI extraction returns draft fields",
                    extractWorks(base, pekom));
            test("extraction does NOT create an event",
                    extractionCreatesNothing(base, pekom));
            fakeAi.failMode = true;
            test("AI outage falls back to keyword extraction",
                    extractFallback(base, pekom));
            test("fallback result is flagged",
                    extractFallbackFlagged(base, pekom));
            fakeAi.failMode = false;
            fakeAi.cannedReply = "short|broken";   // wrong field count
            test("malformed AI reply triggers fallback",
                    extractMalformedFallsBack(base, pekom));
            fakeAi.cannedReply = "AI Night|10/01/2027|20:00|DK9|"
                    + "Party Time|0|80|08/01/2027|-";
            test("unsupported category from AI is blanked",
                    extractBadCategoryBlanked(base, pekom));
            fakeAi.cannedReply = "X|10/01/2027|20:00|DK9|"
                    + "Workshop|0|80|08/01/2027|-";

            // ============ 9. AI categorisation (SIMULATED) ============
            fakeAi.cannedReply = "Workshop";
            test("categorise returns valid category",
                    categoriseWorks(base, pekom));
            fakeAi.cannedReply = "Not A Category";
            test("invalid AI category falls back to keyword guess",
                    categoriseInvalidFallsBack(base, pekom));
            fakeAi.cannedReply = "Workshop";

            String workspace = base + "/api/club/workspace";
            test("old club account defaults to gradient",
                    get(workspace, pekom).body().contains("\"backgroundMode\":\"gradient\""));
            test("club appearance saves for the active account only",
                    send("PUT", workspace, "{\"backgroundMode\":\"solid\"}", pekom).statusCode() == 200
                    && get(workspace, rovers).body().contains("\"backgroundMode\":\"gradient\""));
            test("invalid club appearance is rejected",
                    send("PUT", workspace, "{\"backgroundMode\":\"invalid\"}", pekom).statusCode() == 409);

            // ============ 10. persistence across restart ============
            localServer.stop();
            CampusPulseServer server2 = new CampusPulseServer(
                    dataDir.toString(), temp.toString(), fakeAi);
            server2.start(port);
            try {
                test("created events persist across restart",
                        persisted(base, dataDir, "club123", "New Free Workshop"));
                test("club appearance survives restart",
                        get(workspace, login(base, "C001", "club123")).body()
                                .contains("\"backgroundMode\":\"solid\""));
            } finally {
                server2.stop();
            }

        } finally {
            localServer.stop();
            deleteFolder(temp);
        }

        System.out.println("=================================================");
        System.out.println("PASSED: " + passed + "   FAILED: " + failed);
        if (failed == 0) {
            System.out.println("ALL PHASE 6C TESTS PASSED");
            System.out.println("(AI responses were SIMULATED - no live "
                    + "ILMU requests, no credits used)");
        } else {
            System.out.println("PHASE 6C TESTS FAILED");
            System.exit(1);
        }
    }

    // =================================================================
    // seed data
    // =================================================================

    private static void writeSeedData(Path dataDir) throws IOException {
        String later = LocalDate.now().plusDays(20).toString();
        String soon = LocalDate.now().plusDays(10).toString();
        String past = LocalDate.now().minusDays(5).toString();
        String today = LocalDate.now().toString();
        Files.writeString(dataDir.resolve("users.txt"),
                "STU|S001|Ann Student|pass123|coding\r\n"
                + "STU|S002|Ben Student|pass456|sports\r\n"
                + "CLUB|C001|PEKOM Admin|club123|PEKOM\r\n"
                + "CLUB|C002|Rovers Admin|rovers123|ROVERS\r\n"
                + "SYS|A001|Sys Admin|admin123|-\r\n");
        Files.writeString(dataDir.resolve("events.txt"),
                // E001: PEKOM approved, has registrations
                "FREE|E001|Alpha Workshop|PEKOM|" + later + "|20:00|DK1|"
                + "Workshop|60|" + soon + "|APPROVED|-|coding night\r\n"
                // E002: ROVERS approved (other club)
                + "FREE|E002|Rovers Hike|ROVERS|" + later + "|08:00|Trail|"
                + "Sports|30|" + soon + "|APPROVED|-|hiking\r\n"
                // E003: PEKOM pending
                + "FREE|E003|Pending Talk|PEKOM|" + later + "|10:00|DK2|"
                + "Academic Talk|50|" + soon + "|PENDING|-|waiting\r\n"
                // E004: PEKOM rejected
                + "FREE|E004|Rejected Thing|PEKOM|" + later + "|12:00|DK3|"
                + "Club Activity|40|" + soon + "|REJECTED|-|no\r\n"
                // E005: PEKOM past approved
                + "FREE|E005|Past Meetup|PEKOM|" + past + "|18:00|DK4|"
                + "Club Activity|20|" + past + "|APPROVED|-|done\r\n"
                // E006: PEKOM approved with 2 seeded registrations
                // (for the registration-list tests)
                + "FREE|E006|Reg Target Event|PEKOM|" + later + "|16:00|DK6|"
                + "Workshop|50|" + soon + "|APPROVED|-|reg list test\r\n");
        // S001 and S002 registered on E006 (PEKOM's approved event);
        // E001's registrations exercise the deletion-cleanup test
        Files.writeString(dataDir.resolve("registrations.txt"),
                "R001|S001|E001|" + today + "|1D;-;-;0\r\n"
                + "R002|S002|E001|" + today + "|NONE;-;-;0\r\n"
                + "R003|S001|E006|" + today + "|1D;-;-;0\r\n"
                + "R004|S002|E006|" + today + "|NONE;-;-;0\r\n");
    }

    // =================================================================
    // helpers
    // =================================================================

    private static void test(String name, boolean ok) {
        checkNumber++;
        if (ok) {
            passed++;
            System.out.println("PASS: T-6C-" + checkNumber + " " + name);
        } else {
            failed++;
            System.out.println("FAIL: T-6C-" + checkNumber + " " + name);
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

    // ---- generic checks ----

    private static boolean forbidden(String base, String path, String cookie)
            throws Exception {
        HttpResponse<String> r = get(base + path, cookie);
        return r.statusCode() == 403;
    }

    private static boolean forbiddenPost(String base, String path,
            String cookie) throws Exception {
        HttpResponse<String> r = send("POST", base + path, "{}", cookie);
        return r.statusCode() == 403;
    }

    private static boolean authRequired(String base, String path)
            throws Exception {
        HttpResponse<String> r = get(base + path, null);
        return r.statusCode() == 401;
    }

    // ---- authorization specifics ----

    private static boolean otherClubEventBlocked(String base, String cookie,
            String eventId) throws Exception {
        HttpResponse<String> r = get(base + "/api/club/events/" + eventId,
                cookie);
        return r.statusCode() == 404;
    }

    private static boolean otherClubEditBlocked(String base, String cookie,
            String eventId) throws Exception {
        HttpResponse<String> r = send("PUT",
                base + "/api/club/events/" + eventId,
                validEventJson("Whatever"), cookie);
        return r.statusCode() == 403 || r.statusCode() == 404;
    }

    private static boolean otherClubDeleteBlocked(String base, String cookie,
            String eventId) throws Exception {
        HttpResponse<String> r = send("DELETE",
                base + "/api/club/events/" + eventId, "", cookie);
        return r.statusCode() == 403 || r.statusCode() == 404;
    }

    private static boolean otherClubRegsBlocked(String base, String cookie,
            String eventId) throws Exception {
        HttpResponse<String> r = get(base
                + "/api/club/events/registrations?eventId=" + eventId, cookie);
        return r.statusCode() == 404;
    }

    private static boolean approveNotAvailable(String base, String cookie,
            String eventId) throws Exception {
        // there is intentionally NO approval endpoint for club admins:
        // the only setStatus route is via the System Admin (Phase 6D).
        // Calling a made-up approve route must get 404 or 405 - never a
        // successful approval.
        HttpResponse<String> r = send("POST",
                base + "/api/club/events/" + eventId + "/approve", "{}",
                cookie);
        return r.statusCode() == 404 || r.statusCode() == 405;
    }

    // ---- dashboard ----

    private static boolean dashboardWorks(String base, String cookie)
            throws Exception {
        HttpResponse<String> r = get(base + "/api/club/dashboard", cookie);
        return r.statusCode() == 200 && r.body().contains("\"club\":\"PEKOM\"")
                && r.body().contains("\"total\"") && r.body().contains("\"pending\"");
    }

    private static boolean dashboardCounts(String base, String cookie)
            throws Exception {
        HttpResponse<String> r = get(base + "/api/club/dashboard", cookie);
        // PEKOM seed: 5 events (E001 approved, E003 pending, E004 rejected,
        // E005 past+approved, E006 approved), 4 registrations (E001+E006)
        return r.body().contains("\"total\":5")
                && r.body().contains("\"approved\":3")
                && r.body().contains("\"pending\":1")
                && r.body().contains("\"rejected\":1")
                && r.body().contains("\"past\":1")
                && r.body().contains("\"registrations\":4");
    }

    // ---- creation ----

    /** Creates an event; returns the response body (null on failure). */
    private static String createEvent(String base, String cookie,
            String type, String title, String category, String fee)
            throws Exception {
        return createEvent(base, cookie, type, title, category, fee,
                null, null, null);
    }

    private static String createEvent(String base, String cookie,
            String type, String title, String category, String fee,
            String teamMin, String teamMax, String prize) throws Exception {
        String json = validEventJson(title);
        json = json.replace("\"type\":\"FREE\"", "\"type\":\"" + type + "\"")
                .replace("\"category\":\"Workshop\"",
                        "\"category\":\"" + category + "\"");
        if (fee != null) {
            json = json.substring(0, json.length() - 1)
                    + ",\"fee\":" + fee + "}";
        }
        if (teamMin != null) {
            json = json.substring(0, json.length() - 1)
                    + ",\"teamMin\":" + teamMin + ",\"teamMax\":" + teamMax
                    + ",\"prize\":\"" + prize + "\"}";
        }
        HttpResponse<String> r = send("POST", base + "/api/club/create-event",
                json, cookie);
        return r.statusCode() == 201 ? r.body() : null;
    }

    private static String validEventJson(String title) {
        String later = LocalDate.now().plusDays(30).toString();
        String deadline = LocalDate.now().plusDays(25).toString();
        return "{\"type\":\"FREE\",\"title\":\"" + title + "\","
                + "\"category\":\"Workshop\",\"date\":\"" + later + "\","
                + "\"time\":\"19:00\",\"venue\":\"DK5\","
                + "\"capacity\":\"50\",\"deadline\":\"" + deadline + "\","
                + "\"description\":\"test\"}";
    }

    private static String deadlineAfterDate() {
        // date +30 days, deadline +40 days (invalid: after the event)
        return LocalDate.now().plusDays(40).toString();
    }

    private static boolean createRejected(String base, String cookie,
            String type, String title, String category) throws Exception {
        return createRejected(base, cookie, type, title, category,
                null, null, null, null);
    }

    private static boolean createRejected(String base, String cookie,
            String type, String title, String category, String date,
            String time, String capacity, String deadline) throws Exception {
        String later = date != null ? date
                : LocalDate.now().plusDays(30).toString();
        String dl = deadline != null ? deadline
                : LocalDate.now().plusDays(25).toString();
        String cap = capacity != null ? capacity : "50";
        String tm = time != null ? time : "19:00";
        String json = "{\"type\":\"" + type + "\",\"title\":\"" + title
                + "\",\"category\":\"" + category + "\",\"date\":\"" + later
                + "\",\"time\":\"" + tm + "\",\"venue\":\"DK5\","
                + "\"capacity\":\"" + cap + "\",\"deadline\":\"" + dl + "\"}";
        HttpResponse<String> r = send("POST", base + "/api/club/create-event",
                json, cookie);
        return r.statusCode() == 400;
    }

    private static boolean createRejected(String base, String cookie,
            String type, String title, String category, String fee,
            String teamMin, String teamMax) throws Exception {
        // overload for paid/competition validation: valid base fields
        String json = validEventJson(title).replace("\"type\":\"FREE\"",
                "\"type\":\"" + type + "\"");
        if (fee != null) {
            // omit the fee entirely (paid without fee)
        }
        if (teamMin != null) {
            json = json.substring(0, json.length() - 1)
                    + ",\"teamMin\":" + teamMin + ",\"teamMax\":" + teamMax
                    + ",\"prize\":\"RM10\"}";
        }
        HttpResponse<String> r = send("POST", base + "/api/club/create-event",
                json, cookie);
        return r.statusCode() == 400;
    }

    private static boolean createBusinessRejected(String base, String cookie,
            String type, String title, String category, String deadlineOverride,
            String capacityOverride) throws Exception {
        String json = validEventJson(title);
        json = json.replace("\"type\":\"FREE\"", "\"type\":\"" + type + "\"");
        if (category != null) {
            json = json.replace("\"category\":\"Workshop\"",
                    "\"category\":\"" + category + "\"");
        }
        if (deadlineOverride != null) {
            json = json.replaceAll("\"deadline\":\"[^\"]*\"",
                    "\"deadline\":\"" + deadlineOverride + "\"");
        }
        if (capacityOverride != null) {
            json = json.replaceAll("\"capacity\":\"[^\"]*\"",
                    "\"capacity\":\"" + capacityOverride + "\"");
        }
        HttpResponse<String> r = send("POST", base + "/api/club/create-event",
                json, cookie);
        return r.statusCode() == 409;
    }

    private static boolean failedCreationsNotPersisted(String base,
            String cookie, int expected) throws Exception {
        HttpResponse<String> r = get(base + "/api/club/events", cookie);
        // seed 5 PEKOM events + 3 successful creations = 8
        return countOccurrences(r.body(), "\"id\":\"") == (5 + expected);
    }

    private static boolean createWithoutXhrRejected(String base,
            String cookie) throws Exception {
        HttpRequest request = HttpRequest.newBuilder(
                URI.create(base + "/api/club/create-event"))
                .method("POST", HttpRequest.BodyPublishers.ofString(
                        validEventJson("CSRF test")))
                .header("Content-Type", "application/json")
                .header("Cookie", cookie)
                .build();
        HttpResponse<String> r = client.send(request,
                HttpResponse.BodyHandlers.ofString());
        return r.statusCode() == 400;
    }

    // ---- my events ----

    private static boolean myEventsOwnOnly(String base, String cookie)
            throws Exception {
        HttpResponse<String> r = get(base + "/api/club/events", cookie);
        return r.statusCode() == 200 && r.body().contains("E001")
                && !r.body().contains("E002");   // ROVERS event hidden
    }

    private static boolean myEventsStatusFilter(String base, String cookie)
            throws Exception {
        HttpResponse<String> r = get(base
                + "/api/club/events?status=PENDING", cookie);
        return r.statusCode() == 200
                && countOccurrences(r.body(), "\"id\":\"") >= 1
                && !r.body().contains("\"status\":\"APPROVED\"")
                && !r.body().contains("\"status\":\"REJECTED\"");
    }

    private static boolean myEventsWhenFilter(String base, String cookie)
            throws Exception {
        HttpResponse<String> r = get(base
                + "/api/club/events?when=upcoming", cookie);
        return r.statusCode() == 200 && !r.body().contains("E005");
    }

    private static boolean myEventsSearch(String base, String cookie)
            throws Exception {
        HttpResponse<String> r = get(base
                + "/api/club/events?q=" + java.net.URLEncoder.encode(
                        "Alpha", "UTF-8"), cookie);
        return r.statusCode() == 200 && r.body().contains("E001")
                && !r.body().contains("E003");
    }

    private static boolean myEventsHasCounts(String base, String cookie)
            throws Exception {
        HttpResponse<String> r = get(base + "/api/club/events", cookie);
        return r.body().contains("\"registrations\":2")
                && r.body().contains("\"seatsLeft\":58");
    }

    // ---- editing ----

    private static boolean editWorks(String base, String cookie)
            throws Exception {
        // edit E001 (approved) -> title change; status stays APPROVED
        String json = validEventJson("Alpha Workshop v2");
        json = json.replace("\"date\":\""
                + LocalDate.now().plusDays(30) + "\"",
                "\"date\":\"" + LocalDate.now().plusDays(20) + "\"")
                .replace("\"deadline\":\""
                + LocalDate.now().plusDays(25) + "\"",
                "\"deadline\":\"" + LocalDate.now().plusDays(15) + "\"");
        HttpResponse<String> r = send("PUT",
                base + "/api/club/events/E001", json, cookie);
        return r.statusCode() == 200
                && r.body().contains("Alpha Workshop v2")
                && r.body().contains("\"status\":\"APPROVED\"");
    }

    private static boolean editInvalidRejected(String base, String cookie)
            throws Exception {
        // blank title -> 400; also capacity 0 -> Java rule 409
        String json = validEventJson("");
        HttpResponse<String> r = send("PUT",
                base + "/api/club/events/E001", json, cookie);
        return r.statusCode() == 400;
    }

    private static boolean editKeptRegistrations(String base, String cookie)
            throws Exception {
        HttpResponse<String> r = get(base
                + "/api/club/events/registrations?eventId=E001", cookie);
        return r.statusCode() == 200 && r.body().contains("S001")
                && r.body().contains("S002");
    }

    // ---- deletion ----

    private static boolean deleteWorks(String base, String cookie)
            throws Exception {
        HttpResponse<String> r = send("DELETE",
                base + "/api/club/events/E004", "", cookie);
        return r.statusCode() == 200;
    }

    private static boolean deletedGone(String base, String cookie)
            throws Exception {
        HttpResponse<String> r = get(base + "/api/club/events", cookie);
        return r.statusCode() == 200 && !r.body().contains("E004");
    }

    private static boolean deletionCleanedRegistrations(String base,
            String cookie, Path dataDir) throws Exception {
        HttpResponse<String> result = send("DELETE", base + "/api/club/events/E001", "", cookie);
        String saved = Files.readString(dataDir.resolve("registrations.txt"));
        HttpResponse<String> history = get(base + "/api/club/events/registrations?eventId=E001", cookie);
        return result.statusCode() == 200 && saved.contains("E001") && saved.contains("E006")
                && history.body().contains("\"status\":\"CANCELLED\"")
                && history.body().contains("\"total\":0")
                && history.body().contains("Event cancelled by the club");
    }

    // ---- registration management ----

    private static boolean regsShowNames(String base, String cookie)
            throws Exception {
        // the seeded E001 was deleted in the deletion section; verify the
        // list on the seeded E002-style flow instead: create + register
        // via the ADMIN-approved path is not possible for club admins, so
        // we use the registrations made BEFORE deletion. Recreate: the
        // create-event + register flow needs an APPROVED event - a club
        // admin's new event is always PENDING (students cannot register).
        // So the names test uses the pre-deletion registrations: we
        // re-verify via a fresh approved event seeded at start (E006).
        HttpResponse<String> r = get(base
                + "/api/club/events/registrations?eventId=E006", cookie);
        return r.statusCode() == 200 && r.body().contains("Ann Student")
                && r.body().contains("Ben Student")
                && r.body().contains("\"total\":2");
    }

    private static boolean regsTotals(String base, String cookie)
            throws Exception {
        // E006: capacity 50, 2 registrations (seeded) -> 48 seats left
        HttpResponse<String> r = get(base
                + "/api/club/events/registrations?eventId=E006", cookie);
        return r.statusCode() == 200 && r.body().contains("\"total\":2")
                && r.body().contains("\"capacity\":50")
                && r.body().contains("\"seatsLeft\":48");
    }

    private static boolean regsNoPassword(String base, String cookie)
            throws Exception {
        HttpResponse<String> r = get(base
                + "/api/club/events/registrations?eventId=E003", cookie);
        return !r.body().contains("pass123") && !r.body().contains("password");
    }

    // ---- AI extraction (simulated) ----

    private static boolean extractWorks(String base, String cookie)
            throws Exception {
        HttpResponse<String> r = send("POST", base + "/api/ai/extract",
                "{\"announcement\":\"pekom AI night 2.0 jan 10 8pm dk9 free "
                + "pizza, cap 80, register by jan 8\"}", cookie);
        return r.statusCode() == 200 && r.body().contains("AI Night 2.0")
                && r.body().contains("\"fromFallback\":false")
                && r.body().contains("Workshop");
    }

    private static boolean extractionCreatesNothing(String base,
            String cookie) throws Exception {
        HttpResponse<String> before = get(base + "/api/club/events", cookie);
        int countBefore = countOccurrences(before.body(), "\"id\":\"");
        send("POST", base + "/api/ai/extract",
                "{\"announcement\":\"another announcement\"}", cookie);
        HttpResponse<String> after = get(base + "/api/club/events", cookie);
        return countOccurrences(after.body(), "\"id\":\"") == countBefore;
    }

    private static boolean extractFallback(String base, String cookie)
            throws Exception {
        HttpResponse<String> r = send("POST", base + "/api/ai/extract",
                "{\"announcement\":\"coding workshop this friday 8pm\"}",
                cookie);
        return r.statusCode() == 200
                && r.body().contains("\"fromFallback\":true");
    }

    private static boolean extractFallbackFlagged(String base,
            String cookie) throws Exception {
        HttpResponse<String> r = send("POST", base + "/api/ai/extract",
                "{\"announcement\":\"coding workshop\"}", cookie);
        // fallback note explains why the AI was not used
        return r.body().contains("fallbackNote");
    }

    private static boolean extractMalformedFallsBack(String base,
            String cookie) throws Exception {
        HttpResponse<String> r = send("POST", base + "/api/ai/extract",
                "{\"announcement\":\"some announcement text\"}", cookie);
        return r.statusCode() == 200
                && r.body().contains("\"fromFallback\":true");
    }

    private static boolean extractBadCategoryBlanked(String base,
            String cookie) throws Exception {
        HttpResponse<String> r = send("POST", base + "/api/ai/extract",
                "{\"announcement\":\"party event\"}", cookie);
        return r.statusCode() == 200
                && !r.body().contains("\"category\":\"Party Time\"");
    }

    // ---- AI categorisation (simulated) ----

    private static boolean categoriseWorks(String base, String cookie)
            throws Exception {
        HttpResponse<String> r = send("POST", base + "/api/ai/categorise",
                "{\"text\":\"intro to machine learning session\"}", cookie);
        return r.statusCode() == 200 && r.body().contains("Workshop");
    }

    private static boolean categoriseInvalidFallsBack(String base,
            String cookie) throws Exception {
        // AI answers nonsense -> keyword fallback picks a valid category
        HttpResponse<String> r = send("POST", base + "/api/ai/categorise",
                "{\"text\":\"futsal friendly match\"}", cookie);
        return r.statusCode() == 200
                && (r.body().contains("Sports") || r.body().contains("Club Activity"))
                && !r.body().contains("Not A Category");
    }

    // ---- persistence ----

    private static boolean persisted(String base, Path dataDir,
            String password, String title) throws Exception {
        String cookie = login(base, "C001", password);
        HttpResponse<String> events = get(base + "/api/club/events", cookie);
        return events.body().contains(title);
    }

    // ---- misc ----

    private static String extractId(String responseBody) {
        if (responseBody == null) {
            return null;
        }
        int idx = responseBody.indexOf("\"id\":\"");
        if (idx < 0) {
            return null;
        }
        int start = idx + 6;
        int end = responseBody.indexOf('"', start);
        return responseBody.substring(start, end);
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
