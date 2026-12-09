package campuspulse.server;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;

/**
 * Phase 6D integration tests: the System Admin web interface API.
 *
 * Covers: authorization (student/club-admin denials, escalation
 * attempts), the pending queue, approval and rejection (including
 * invalid transitions), all-events filters, user management
 * (self-delete and last-admin guards), club overview, statistics,
 * and the full 22-step cross-role lifecycle on isolated data.
 *
 * Run:  java -cp out campuspulse.server.Phase6DTest
 */
public class Phase6DTest {

    private static int passed = 0;
    private static int failed = 0;
    private static int checkNumber = 0;

    private static final HttpClient client = HttpClient.newHttpClient();

    public static void main(String[] args) throws Exception {
        System.out.println("Phase 6D integration tests (system admin web API)");
        System.out.println("==================================================");

        Path temp = Files.createTempDirectory("campuspulse-phase6d-");
        Path dataDir = temp.resolve("data");
        Files.createDirectories(dataDir);
        writeSeedData(dataDir);

        CampusPulseServer server = new CampusPulseServer(
                dataDir.toString(), temp.toString(),
                new campuspulse.ai.FakeAIAssistant());
        int port = 8094;
        try {
            server.start(port);
        } catch (IOException e) {
            System.out.println("Could not start test server on port " + port
                    + ": " + e.getMessage());
            System.exit(1);
        }

        String base = "http://127.0.0.1:" + port;

        try {
            String admin = login(base, "A001", "admin123");
            String club = login(base, "C001", "club123");
            String student = login(base, "S001", "pass123");
            String student2 = login(base, "S002", "pass456");

            // ============ 1. authorization ============
            test("system admin login works", admin != null);
            test("student denied admin dashboard (403)",
                    forbidden(base, "/api/admin/dashboard", student));
            test("student denied pending queue (403)",
                    forbidden(base, "/api/admin/pending", student));
            test("club admin denied admin dashboard (403)",
                    forbidden(base, "/api/admin/dashboard", club));
            test("club admin denied approve (403)",
                    forbiddenPut(base, "/api/admin/events/E003", club));
            test("club admin denied user management (403)",
                    forbidden(base, "/api/admin/users", club));
            test("unauthenticated admin request rejected (401)",
                    authRequired(base, "/api/admin/dashboard"));

            // ============ 2. dashboard ============
            test("admin dashboard stats correct",
                    dashboardWorks(base, admin));

            // ============ 3. pending queue ============
            test("pending queue lists pending events with submitter",
                    pendingWorks(base, admin));
            test("pending queue excludes approved/rejected",
                    pendingOnlyPending(base, admin));

            // ============ 4. approval ============
            test("approve pending event works",
                    decideWorks(base, admin, "E003", "APPROVED"));
            test("approved event now visible to students",
                    visibleToStudents(base, student, "E003"));
            test("duplicate approval rejected (409)",
                    duplicateApprovalRejected(base, admin, "E003"));
            test("approve nonexistent event 404",
                    decideMissing(base, admin, "ENOPE"));

            // ============ 5. rejection ============
            test("reject pending event works (with reason)",
                    decideWorks(base, admin, "E004", "REJECTED"));
            test("rejected event hidden from students",
                    !visibleToStudents(base, student, "E004"));
            test("rejection status visible to submitting student",
                    statusVisibleToClub(base, student2, "E004", "REJECTED"));
            test("invalid status value rejected (400)",
                    invalidStatusRejected(base, admin, "E005"));
            test("approve without CSRF rejected (400)",
                    decideWithoutXhrRejected(base, admin, "E005"));

            // ============ 6. all events ============
            test("all events lists everything across clubs",
                    allEventsWorks(base, admin));
            test("all events status filter works",
                    allEventsStatusFilter(base, admin));
            test("all events category filter works",
                    allEventsCategoryFilter(base, admin));

            // ============ 7. user management ============
            test("users list with roles, no passwords",
                    usersWorks(base, admin));
            test("users role filter works",
                    usersRoleFilter(base, admin));
            test("users name search works",
                    usersSearch(base, admin));
            test("admin cannot delete own account (409)",
                    selfDeleteRejected(base, admin));
            test("cannot delete the last system admin (409)",
                    lastAdminDeleteRejected(base, admin));
            test("deleting a student works and persists",
                    deleteUserWorks(base, admin, dataDir));

            // ============ 8. clubs ============
            test("clubs overview with admins and counts",
                    clubsWorks(base, admin));

            // ============ 9. statistics ============
            test("stats: categories and club activity",
                    statsWorks(base, admin));

            // ============ 10. full cross-role lifecycle (Task 12) ============
            String lifecycleResult = crossRoleLifecycle(base, dataDir);
            test("cross-role lifecycle (publish->"
                    + "register->calendar->club sees->persist)",
                    lifecycleResult == null);
            if (lifecycleResult != null) {
                System.out.println("        (lifecycle failed at: "
                        + lifecycleResult + ")");
            }

            String preference = "/api/admin/account";
            test("old admin account defaults to gradient",
                    get(base + preference, admin).body().contains("\"backgroundMode\":\"gradient\""));
            test("admin appearance saves; other roles are denied",
                    send("PUT", base + preference, "{\"backgroundMode\":\"solid\"}", admin).statusCode() == 200
                    && forbiddenPut(base, preference, student));
            test("invalid admin appearance is rejected",
                    send("PUT", base + preference, "{\"backgroundMode\":\"invalid\"}", admin).statusCode() == 409);

            // ============ 11. persistence after restart ============
            server.stop();
            CampusPulseServer server2 = new CampusPulseServer(
                    dataDir.toString(), temp.toString(),
                    new campuspulse.ai.FakeAIAssistant());
            server2.start(port);
            try {
                test("approvals and deletions persist across restart",
                        persisted(base, dataDir));
                String newSession = login(base, "A001", "admin123");
                test("admin appearance survives restart",
                        get(base + preference, newSession).body().contains("\"backgroundMode\":\"solid\""));
            } finally {
                server2.stop();
            }

        } finally {
            server.stop();
            deleteFolder(temp);
        }

        System.out.println("==================================================");
        System.out.println("PASSED: " + passed + "   FAILED: " + failed);
        if (failed == 0) {
            System.out.println("ALL PHASE 6D TESTS PASSED");
        } else {
            System.out.println("PHASE 6D TESTS FAILED");
            System.exit(1);
        }
    }

    // =================================================================
    // seed data
    // =================================================================

    private static void writeSeedData(Path dataDir) throws IOException {
        String later = LocalDate.now().plusDays(25).toString();
        String soon = LocalDate.now().plusDays(10).toString();
        String today = LocalDate.now().toString();
        Files.writeString(dataDir.resolve("users.txt"),
                "STU|S001|Ann Student|pass123|coding\r\n"
                + "STU|S002|Ben Student|pass456|sports\r\n"
                + "CLUB|C001|PEKOM Admin|club123|PEKOM\r\n"
                + "CLUB|C002|Rovers Admin|rovers123|ROVERS\r\n"
                + "SYS|A001|Sys Admin|admin123|-\r\n"
                + "SYS|A002|Second Admin|admin456|-\r\n");
        Files.writeString(dataDir.resolve("events.txt"),
                // E001: approved, has registrations
                "FREE|E001|Alpha Workshop|PEKOM|" + later + "|20:00|DK1|"
                + "Workshop|60|" + soon + "|APPROVED|-|coding\r\n"
                // E003: pending STUDENT request (approval test target).
                // System Admin module v2: only independent student events
                // enter the approval queue - club events publish directly.
                // Fields: ...|Extra|Desc|EndTime|Submitter|Org|Email|Submitted|Revised|Fee|escaped|Pay|Reason|By
                + "FREE|E003|Pending Talk|INDEPENDENT|" + later + "|10:00|DK2|"
                + "Academic Talk|50|" + soon + "|PENDING|-|waiting|-|S001|-|-|2026-01-01|-||escaped|-|-|-\r\n"
                // E004: pending STUDENT request (rejection test target)
                + "FREE|E004|Reject Me|INDEPENDENT|" + later + "|12:00|DK3|"
                + "Club Activity|40|" + soon + "|PENDING|-|no|-|S002|-|-|2026-01-01|-||escaped|-|-|-\r\n"
                // E005: pending STUDENT request (invalid transition tests)
                + "FREE|E005|Guard Event|INDEPENDENT|" + later + "|14:00|DK4|"
                + "Volunteering|30|" + soon + "|PENDING|-|guards|-|S001|-|-|2026-01-01|-||escaped|-|-|-\r\n"
                // E006: ROVERS approved (other club)
                + "FREE|E006|Rovers Hike|ROVERS|" + later + "|08:00|Trail|"
                + "Sports|30|" + soon + "|APPROVED|-|hike\r\n"
                // E007: pending CLUB event - must NOT appear in the queue
                + "FREE|E007|Club Direct Publish|PEKOM|" + later + "|16:00|DK5|"
                + "Career|30|" + soon + "|PENDING|-|club event never queues\r\n");
        Files.writeString(dataDir.resolve("registrations.txt"),
                "R001|S001|E001|" + today + "|1D;-;-;0\r\n"
                + "R002|S002|E001|" + today + "|NONE;-;-;0\r\n");
    }

    // =================================================================
    // helpers
    // =================================================================

    private static void test(String name, boolean ok) {
        checkNumber++;
        if (ok) {
            passed++;
            System.out.println("PASS: T-6D-" + checkNumber + " " + name);
        } else {
            failed++;
            System.out.println("FAIL: T-6D-" + checkNumber + " " + name);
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

    private static boolean forbidden(String base, String path, String cookie)
            throws Exception {
        return get(base + path, cookie).statusCode() == 403;
    }

    private static boolean forbiddenPut(String base, String path,
            String cookie) throws Exception {
        return send("PUT", base + path, "{\"status\":\"APPROVED\"}", cookie)
                .statusCode() == 403;
    }

    private static boolean authRequired(String base, String path)
            throws Exception {
        return get(base + path, null).statusCode() == 401;
    }

    // ---- dashboard ----

    private static boolean dashboardWorks(String base, String cookie)
            throws Exception {
        HttpResponse<String> r = get(base + "/api/admin/dashboard", cookie);
        return r.statusCode() == 200
                && r.body().contains("\"students\":2")
                && r.body().contains("\"clubAdmins\":2")
                && r.body().contains("\"systemAdmins\":2")
                && r.body().contains("\"totalEvents\":6")
                && r.body().contains("\"pendingEvents\":4")
                && r.body().contains("\"registrations\":2");
    }

    // ---- pending queue ----

    private static boolean pendingWorks(String base, String cookie)
            throws Exception {
        HttpResponse<String> r = get(base + "/api/admin/pending", cookie);
        // student requests appear with their submitter; the pending
        // CLUB event (E007) must NOT be in the approval queue
        return r.statusCode() == 200 && r.body().contains("E003")
                && r.body().contains("E004") && r.body().contains("E005")
                && r.body().contains("Ann Student") && !r.body().contains("E007");
    }

    private static boolean pendingOnlyPending(String base, String cookie)
            throws Exception {
        HttpResponse<String> r = get(base + "/api/admin/pending", cookie);
        return !r.body().contains("E001") && !r.body().contains("E006");
    }

    // ---- approval / rejection ----

    private static boolean decideWorks(String base, String cookie,
            String eventId, String status) throws Exception {
        // rejections now require a meaningful reason (module v2 rules)
        String body = "{\"status\":\"" + status + "\""
                + (status.equals("REJECTED") ? ",\"reason\":\"Test rejection reason\"" : "")
                + "}";
        HttpResponse<String> r = send("PUT",
                base + "/api/admin/events/" + eventId, body, cookie);
        return r.statusCode() == 200 && r.body().contains("\"success\":true");
    }

    private static boolean visibleToStudents(String base, String cookie,
            String eventId) throws Exception {
        HttpResponse<String> r = get(base + "/api/events", cookie);
        return r.statusCode() == 200 && r.body().contains(eventId);
    }

    private static boolean duplicateApprovalRejected(String base,
            String cookie, String eventId) throws Exception {
        // E003 is already APPROVED -> deciding again is 409
        // (module v2 message comes from EventManager.approveStudentEvent)
        HttpResponse<String> r = send("PUT",
                base + "/api/admin/events/" + eventId,
                "{\"status\":\"APPROVED\"}", cookie);
        return r.statusCode() == 409
                && r.body().contains("Only PENDING");
    }

    private static boolean decideMissing(String base, String cookie,
            String eventId) throws Exception {
        HttpResponse<String> r = send("PUT",
                base + "/api/admin/events/" + eventId,
                "{\"status\":\"APPROVED\"}", cookie);
        return r.statusCode() == 404;
    }

    private static boolean statusVisibleToClub(String base, String cookie,
            String eventId, String expectedStatus) throws Exception {
        // E004 is an independent STUDENT request (module v2 rules):
        // its rejection status is visible to the submitter instead
        HttpResponse<String> r = get(base + "/api/me/requests", cookie);
        return r.statusCode() == 200 && r.body().contains(eventId)
                && r.body().contains(expectedStatus);
    }

    private static boolean invalidStatusRejected(String base, String cookie,
            String eventId) throws Exception {
        HttpResponse<String> r = send("PUT",
                base + "/api/admin/events/" + eventId,
                "{\"status\":\"MAYBE\"}", cookie);
        return r.statusCode() == 400;
    }

    private static boolean decideWithoutXhrRejected(String base,
            String cookie, String eventId) throws Exception {
        HttpRequest request = HttpRequest.newBuilder(
                URI.create(base + "/api/admin/events/" + eventId))
                .method("PUT", HttpRequest.BodyPublishers.ofString(
                        "{\"status\":\"APPROVED\"}"))
                .header("Content-Type", "application/json")
                .header("Cookie", cookie)
                .build();
        HttpResponse<String> r = client.send(request,
                HttpResponse.BodyHandlers.ofString());
        return r.statusCode() == 400;
    }

    // ---- all events ----

    private static boolean allEventsWorks(String base, String cookie)
            throws Exception {
        HttpResponse<String> r = get(base + "/api/admin/events", cookie);
        return r.statusCode() == 200 && r.body().contains("E001")
                && r.body().contains("E006")   // ROVERS club too
                && r.body().contains("\"registrations\":2");
    }

    private static boolean allEventsStatusFilter(String base, String cookie)
            throws Exception {
        HttpResponse<String> r = get(base
                + "/api/admin/events?status=APPROVED", cookie);
        return r.statusCode() == 200 && r.body().contains("E001")
                && !r.body().contains("\"status\":\"PENDING\"");
    }

    private static boolean allEventsCategoryFilter(String base,
            String cookie) throws Exception {
        HttpResponse<String> r = get(base
                + "/api/admin/events?category=Sports", cookie);
        return r.statusCode() == 200 && r.body().contains("E006")
                && !r.body().contains("E001");
    }

    // ---- user management ----

    private static boolean usersWorks(String base, String cookie)
            throws Exception {
        HttpResponse<String> r = get(base + "/api/admin/users", cookie);
        return r.statusCode() == 200 && r.body().contains("Ann Student")
                && r.body().contains("PEKOM Admin")
                && !r.body().contains("pass123")
                && !r.body().contains("password");
    }

    private static boolean usersRoleFilter(String base, String cookie)
            throws Exception {
        HttpResponse<String> r = get(base
                + "/api/admin/users?role=CLUB_ADMIN", cookie);
        return r.statusCode() == 200 && r.body().contains("C001")
                && r.body().contains("C002") && !r.body().contains("S001");
    }

    private static boolean usersSearch(String base, String cookie)
            throws Exception {
        HttpResponse<String> r = get(base
                + "/api/admin/users?q=" + java.net.URLEncoder.encode(
                        "Ben", "UTF-8"), cookie);
        return r.statusCode() == 200 && r.body().contains("S002")
                && !r.body().contains("S001");
    }

    private static boolean selfDeleteRejected(String base, String cookie)
            throws Exception {
        HttpResponse<String> r = send("DELETE",
                base + "/api/admin/users/A001", "", cookie);
        return r.statusCode() == 409
                && r.body().contains("own admin account");
    }

    private static boolean lastAdminDeleteRejected(String base,
            String cookie) throws Exception {
        // A002 is one of two admins; deleting A001 is also self-delete.
        // Delete A002 (not self, not last... wait - two admins exist, so
        // deleting A002 is allowed). To test the LAST-admin guard we
        // first delete A002 (allowed), then try A001 (self + last).
        HttpResponse<String> r2 = send("DELETE",
                base + "/api/admin/users/A002", "", cookie);
        if (r2.statusCode() != 200) {
            return false;
        }
        // now A001 is the only admin AND the current user
        HttpResponse<String> r1 = send("DELETE",
                base + "/api/admin/users/A001", "", cookie);
        return r1.statusCode() == 409;
    }

    private static boolean deleteUserWorks(String base, String cookie,
            Path dataDir) throws Exception {
        // delete a student; the users file must no longer contain them
        HttpResponse<String> r = send("DELETE",
                base + "/api/admin/users/S002", "", cookie);
        if (r.statusCode() != 200) {
            return false;
        }
        String saved = Files.readString(dataDir.resolve("users.txt"));
        return !saved.contains("S002|");
    }

    // ---- clubs ----

    private static boolean clubsWorks(String base, String cookie)
            throws Exception {
        HttpResponse<String> r = get(base + "/api/admin/clubs", cookie);
        return r.statusCode() == 200 && r.body().contains("PEKOM")
                && r.body().contains("ROVERS")
                && r.body().contains("Rovers Admin (C002)")
                && r.body().contains("\"registrations\":2");
    }

    // ---- statistics ----

    private static boolean statsWorks(String base, String cookie)
            throws Exception {
        HttpResponse<String> r = get(base + "/api/admin/stats", cookie);
        return r.statusCode() == 200
                && r.body().contains("eventsByCategoryApproved")
                && r.body().contains("eventsByCategoryAll")
                && r.body().contains("registrationsByClub")
                && r.body().contains("PEKOM");
    }

    // ---- cross-role lifecycle (Task 12, on isolated data) ----

    /**
     * Runs the 22-step lifecycle; returns null on success or the step
     * name where it failed.
     */
    private static String crossRoleLifecycle(String base, Path dataDir)
            throws Exception {
        // 1-3: club admin creates an event -> PENDING
        String club = login(base, "C001", "club123");
        String later = LocalDate.now().plusDays(30).toString();
        String deadline = LocalDate.now().plusDays(25).toString();
        String json = "{\"type\":\"FREE\",\"title\":\"Lifecycle Event\","
                + "\"category\":\"Workshop\",\"date\":\"" + later
                + "\",\"time\":\"18:00\",\"venue\":\"DK9\","
                + "\"capacity\":\"30\",\"deadline\":\"" + deadline
                + "\",\"description\":\"lifecycle\"}";
        HttpResponse<String> created = send("POST",
                base + "/api/club/create-event", json, club);
        if (created.statusCode() != 201
                || !created.body().contains("\"status\":\"APPROVED\"")) {
            return "create";
        }
        String id = extractId(created.body());

        String student = login(base, "S001", "pass123");
        HttpResponse<String> published = get(base + "/api/events", student);
        if (!published.body().contains(id)) return "immediate-visibility";
        String admin = login(base, "A001", "admin123");
        HttpResponse<String> pending = get(base + "/api/admin/pending", admin);
        if (pending.body().contains(id)) return "published-event-in-review-queue";

        // 16-18: student registers; calendar shows it; seats update
        HttpResponse<String> reg = send("POST",
                base + "/api/registrations",
                "{\"eventId\":\"" + id + "\"}", student);
        if (reg.statusCode() != 201) {
            return "register";
        }
        HttpResponse<String> calendar = get(base + "/api/calendar", student);
        if (!calendar.body().contains("Lifecycle Event")) {
            return "calendar";
        }
        HttpResponse<String> details = get(base + "/api/events/" + id,
                student);
        if (!details.body().contains("\"seatsLeft\":29")) {
            return "seats";
        }

        // 19-20: club admin sees the registration
        HttpResponse<String> clubRegs = get(base
                + "/api/club/events/registrations?eventId=" + id, club);
        if (!clubRegs.body().contains("Ann Student")
                || !clubRegs.body().contains("\"total\":1")) {
            return "club-sees-registration";
        }

        // 21-22: restart -> persists (checked by the caller separately,
        // but verify the file now)
        String savedEvents = Files.readString(dataDir.resolve("events.txt"));
        String savedRegs = Files.readString(
                dataDir.resolve("registrations.txt"));
        if (!savedEvents.contains("Lifecycle Event")
                || !savedRegs.contains(id)) {
            return "files";
        }
        return null;   // success
    }

    // ---- persistence ----

    private static boolean persisted(String base, Path dataDir)
            throws Exception {
        String student = login(base, "S001", "pass123");
        HttpResponse<String> feed = get(base + "/api/events", student);
        // E003 approved in section 4 stays approved+visible
        if (!feed.body().contains("E003")) {
            return false;
        }
        // E004 rejected stays hidden
        if (feed.body().contains("E004")) {
            return false;
        }
        // S002 deleted stays deleted
        HttpResponse<String> users = get(base + "/api/admin/users",
                login(base, "A001", "admin123"));
        return !users.body().contains("S002");
    }

    private static String extractId(String responseBody) {
        int idx = responseBody.indexOf("\"id\":\"");
        if (idx < 0) {
            return null;
        }
        int start = idx + 6;
        int end = responseBody.indexOf('"', start);
        return responseBody.substring(start, end);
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
