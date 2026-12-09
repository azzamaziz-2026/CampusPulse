package campuspulse.server;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Files;
import java.nio.file.Path;

import campuspulse.storage.FileManager;
import campuspulse.manager.UserManager;

/**
 * Phase 9 (Student V3) integration tests: the new per-account
 * backgroundMode preference and its backward-compatible text-file
 * persistence.
 *
 * Covers: student-account JSON shape (booleans stay booleans, the
 * new backgroundMode is a quoted string), updating it through
 * PUT /api/me/student-account, validation of bad values, reload of
 * OLD users.txt lines (no background column), reload of NEW lines,
 * and the settings of a second account staying independent.
 *
 * Run: java -cp out campuspulse.server.Phase9V3Test
 */
public class Phase9V3Test {

    private static int checkNumber = 0;
    private static int passed = 0;
    private static int failed = 0;

    private static final HttpClient client = HttpClient.newHttpClient();

    public static void main(String[] args) throws Exception {
        System.out.println("Phase 9 Student V3 preference tests (backgroundMode)");
        System.out.println("==================================================");

        Path temp = Files.createTempDirectory("campuspulse-phase9-");
        Path dataDir = temp.resolve("data");
        Path frontendDir = temp.resolve("frontend");
        Files.createDirectories(dataDir);
        Files.createDirectories(frontendDir);
        // old-format STU lines (18 fields, NO backgroundMode column)
        Files.writeString(dataDir.resolve("users.txt"),
                "STU|S001|Old Format Student|pass123|coding\r\n"
                + "STU|S002|Second Student|pass456|sports\r\n"
                + "CLUB|C001|Test Admin|club123|PEKOM\r\n"
                + "SYS|A001|Test Sys|admin123|-\r\n");
        Files.writeString(dataDir.resolve("events.txt"), "");
        Files.writeString(dataDir.resolve("registrations.txt"), "");
        Files.writeString(frontendDir.resolve("index.html"), "<!DOCTYPE html>");

        int port = 8098;
        CampusPulseServer server = new CampusPulseServer(
                dataDir.toString(), frontendDir.toString());
        try {
            server.start(port);
        } catch (IOException e) {
            System.out.println("Could not start test server on port " + port
                    + ": " + e.getMessage());
            System.exit(1);
        }

        String base = "http://127.0.0.1:" + port;
        String xhr = "XMLHttpRequest";
        String student = loginCookie(base, "S001", "pass123");
        String student2 = loginCookie(base, "S002", "pass456");

        try {
            // ============ 1. JSON shape ============
            HttpResponse<String> account = send("GET",
                    base + "/api/me/student-account", null, xhr, student);
            test("student-account GET works",
                    account.statusCode() == 200);
            test("old file loads with backgroundMode defaulted",
                    account.body().contains("\"backgroundMode\":\"gradient\""));
            test("boolean preferences stay unquoted booleans",
                    account.body().contains("\"eventReminders\":true")
                            && account.body().contains("\"registrationUpdates\":true")
                            && account.body().contains("\"eventUpdates\":true"));
            test("string preferences stay quoted",
                    account.body().contains("\"language\":\"en\"")
                            && account.body().contains("\"theme\":\"light\"")
                            && account.body().contains("\"reminder\":\"1D\""));

            // ============ 2. update + validation ============
            HttpResponse<String> updated = send("PUT",
                    base + "/api/me/student-account",
                    "{\"backgroundMode\":\"solid\"}", xhr, student);
            test("backgroundMode=solid saved (200)",
                    updated.statusCode() == 200
                            && updated.body().contains("\"backgroundMode\":\"solid\""));
            HttpResponse<String> reread = send("GET",
                    base + "/api/me/student-account", null, xhr, student);
            test("backgroundMode persists in the account payload",
                    reread.body().contains("\"backgroundMode\":\"solid\""));
            test("invalid backgroundMode rejected with 409",
                    send("PUT", base + "/api/me/student-account",
                            "{\"backgroundMode\":\"neon\"}", xhr, student)
                            .statusCode() == 409);
            test("update requires CSRF (400 without header)",
                    send("PUT", base + "/api/me/student-account",
                            "{\"backgroundMode\":\"gradient\"}", null, student)
                            .statusCode() == 400);
            HttpResponse<String> afterBad = send("GET",
                    base + "/api/me/student-account", null, xhr, student);
            test("failed update does not change the value",
                    afterBad.body().contains("\"backgroundMode\":\"solid\""));

            // other account untouched
            HttpResponse<String> other = send("GET",
                    base + "/api/me/student-account", null, xhr, student2);
            test("second account keeps its own default",
                    other.body().contains("\"backgroundMode\":\"gradient\""));

            // ============ 3. file persistence ============
            server.stop();
            String usersText = Files.readString(dataDir.resolve("users.txt"));
            test("users.txt stores the new backgroundMode column",
                    usersText.contains("|solid"));
            test("old accounts keep their position-based columns",
                    usersText.contains("STU|S001|Old Format Student"));

            // ============ 4. reload both formats ============
            // restart: new-format line (S001 has |solid) + old-format S002
            CampusPulseServer server2 = new CampusPulseServer(
                    dataDir.toString(), frontendDir.toString());
            server2.start(port);
            try {
                HttpResponse<String> again = send("GET",
                        base + "/api/me/student-account", null, xhr,
                        loginCookie(base, "S001", "pass123"));
                test("solid preference survives a restart",
                        again.body().contains("\"backgroundMode\":\"solid\""));
                HttpResponse<String> again2 = send("GET",
                        base + "/api/me/student-account", null, xhr,
                        loginCookie(base, "S002", "pass456"));
                test("old-format account still loads (default gradient)",
                        again2.statusCode() == 200
                                && again2.body().contains("\"backgroundMode\":\"gradient\""));
                test("club admin still logs in after the format change",
                        loginCookie(base, "C001", "club123") != null);
            } finally {
                server2.stop();
            }
        } finally {
            try {
                server.stop();
            } catch (Exception ignored) {
                // already stopped
            }
        }

        System.out.println("==================================================");
        System.out.println("PASSED: " + passed + "   FAILED: " + failed);
        if (failed == 0) {
            System.out.println("ALL PHASE 9 V3 TESTS PASSED");
        } else {
            System.exit(1);
        }
    }

    private static void test(String name, boolean ok) {
        checkNumber++;
        if (ok) {
            passed++;
            System.out.println("PASS: T-9-" + checkNumber + " " + name);
        } else {
            failed++;
            System.out.println("FAIL: T-9-" + checkNumber + " " + name);
        }
    }

    private static String loginCookie(String base, String id, String password)
            throws Exception {
        HttpResponse<String> r = send("POST", base + "/api/auth/login",
                "{\"id\":\"" + id + "\",\"password\":\"" + password + "\"}",
                "XMLHttpRequest", null);
        return r.headers().firstValue("Set-Cookie").orElse("").split(";")[0];
    }

    private static HttpResponse<String> send(String method, String url,
            String body, String xhr, String cookie) throws Exception {
        HttpRequest.Builder b = HttpRequest.newBuilder(URI.create(url))
                .method(method, HttpRequest.BodyPublishers.ofString(
                        body == null ? "" : body));
        if (xhr != null) {
            b.header("X-Requested-With", xhr);
        }
        if (cookie != null) {
            b.header("Cookie", cookie);
        }
        b.header("Content-Type", "application/json");
        return client.send(b.build(), HttpResponse.BodyHandlers.ofString());
    }
}
