package campuspulse.server;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;

import campuspulse.exception.InvalidFileFormatException;

/**
 * Phase 6A integration tests: the web server, static-file security,
 * the JSON layer and the authentication/session API.
 *
 * All tests run against an ISOLATED copy of the data in a temporary
 * folder - real user data in data/ is never touched, and no AI
 * service is contacted.
 *
 * Run:  java -cp out campuspulse.server.Phase6ATest
 */
public class Phase6ATest {

    private static int passed = 0;
    private static int failed = 0;
    private static int checkNumber = 0;

    private static final HttpClient client = HttpClient.newHttpClient();

    public static void main(String[] args) throws Exception {
        System.out.println("Phase 6A integration tests (web server + API)");
        System.out.println("===============================================");

        // ---- isolated test environment ----
        Path temp = Files.createTempDirectory("campuspulse-phase6a-");
        Path dataDir = temp.resolve("data");
        Path frontendDir = temp.resolve("frontend");
        Path cssDir = frontendDir.resolve("css");
        Files.createDirectories(dataDir);
        Files.createDirectories(cssDir);
        Files.writeString(dataDir.resolve("users.txt"),
                "STU|S001|Test Student|pass123|coding\r\n"
                + "CLUB|C001|Test Admin|club123|PEKOM\r\n"
                + "SYS|A001|Test Sys|admin123|-\r\n");
        Files.writeString(dataDir.resolve("events.txt"),
                "FREE|E001|Test Event|PEKOM|2027-01-15|20:00|DK1|Workshop|"
                + "60|2027-01-10|APPROVED|-|desc\r\n");
        Files.writeString(dataDir.resolve("registrations.txt"), "");
    /** Private file that must NEVER be served through the server. */
    Files.writeString(temp.resolve("config.txt"),
            "apiKey=sk-TESTKEYPLACEHOLDER1234567890\r\nmodel=test\r\n");
        Files.writeString(frontendDir.resolve("index.html"),
                "<!DOCTYPE html><html><head><title>CP</title>"
                + "<link rel=\"stylesheet\" href=\"/css/fixture.css\"></head>"
                + "<body><h1>CampusPulse test page</h1></body></html>");
        Files.writeString(cssDir.resolve("fixture.css"), "body{color:#333}\n");
        // a file type that is never allowed
        Files.writeString(frontendDir.resolve("evil.exe"), "MZfake");

        int port = 8091;   // a rarely-used port for the test server
        CampusPulseServer server = new CampusPulseServer(
                dataDir.toString(), frontendDir.toString());
        try {
            server.start(port);
        } catch (IOException e) {
            System.out.println("Could not start test server on port " + port
                    + ": " + e.getMessage());
            System.out.println("Close other CampusPulse servers and retry.");
            System.exit(1);
        }

        String base = "http://127.0.0.1:" + port;
        String xhr = "XMLHttpRequest";

        try {
            // ================= 1. server + static files =================
            test("server started and health responds",
                    healthCheck(base));
            test("static index.html served with text/html",
                    staticFileOk(base + "/", "text/html", "CampusPulse test page"));
            test("static css served with text/css",
                    staticFileOk(base + "/css/fixture.css", "text/css", "body"));
            test("unknown asset returns 404 JSON",
                    notFoundJson(base + "/css/missing.css"));
            test("non-GET static request returns 405",
                    methodNotAllowed("PUT", base + "/index.html", null));

            // ================= 2. directory traversal / private files =====
            test("directory traversal ../config.txt blocked (raw request)",
                    rawRequestBlocked(port, "GET /../config.txt HTTP/1.1"));
            test("directory traversal ../data/users.txt blocked (raw request)",
                    rawRequestBlocked(port, "GET /../data/users.txt HTTP/1.1"));
            test("encoded traversal %2e%2e blocked",
                    notFoundJson(base + "/%2e%2e/config.txt"));
            test("config.txt not reachable from frontend root",
                    notFoundJson(base + "/config.txt"));
            test("data files not reachable",
                    notFoundJson(base + "/data/users.txt"));
            test("dangerous extension (exe) never served",
                    notFoundJson(base + "/evil.exe"));
            test("config file content never leaked",
                    configNotLeaked(base));

            // ================= 3. JSON layer =================
            testJsonParsing();

            // ================= 4. API: health =================
            test("health returns valid JSON envelope",
                    healthEnvelope(base));
            test("health endpoint rejects POST",
                    methodNotAllowed("POST", base + "/api/health", xhr, null));

            // ================= 5. API: login =================
            test("unknown API endpoint returns 404",
                    notFoundJson(base + "/api/does-not-exist"));
            test("login requires POST",
                    methodNotAllowed("GET", base + "/api/auth/login", xhr, null));
            test("login without X-Requested-With rejected (CSRF)",
                    csrfRejected(base));
            test("valid login returns user profile",
                    validLogin(base));
            test("login response never contains the password",
                    noPasswordInLogin(base));
            test("wrong password rejected with 401",
                    invalidLogin(base));
            test("missing fields rejected with 400",
                    missingFields(base));
            test("malformed JSON body rejected with 400",
                    malformedBody(base));

            // ================= 6. sessions =================
            String cookie = loginCookie(base);
            test("login sets an HttpOnly session cookie",
                    cookie != null && cookie.contains("HttpOnly"));
            test("session restores profile via /api/auth/me",
                    meOk(base, cookie));
            test("role comes from the backend",
                    meHasRole(base, cookie));
            test("invalid session token rejected with 401",
                    meRejected(base, "CPSESSION=" + "deadbeef"));
            test("no cookie at all rejected with 401",
                    meRejected(base, null));
            test("expired session is rejected with 401",
                    expiredSessionRejected(base, server));
            test("concurrent sessions for different users",
                    concurrentSessions(base));

            // ================= 7. logout =================
            test("logout clears the session",
                    logoutInvalidates(base, cookie));
            test("protected request after logout rejected",
                    meRejected(base, cookie));

            // ================= 8. concurrent-style sequencing =================
            test("several requests in a row all succeed",
                    sequentialRequests(base));

        } finally {
            server.stop();
            deleteFolder(temp);
        }

        System.out.println("===============================================");
        System.out.println("PASSED: " + passed + "   FAILED: " + failed);
        if (failed == 0) {
            System.out.println("ALL PHASE 6A TESTS PASSED");
            System.out.println("Test folder used: " + temp);
        } else {
            System.out.println("PHASE 6A TESTS FAILED");
            System.exit(1);
        }
    }

    // =================================================================
    // check helpers
    // =================================================================

    private static void test(String name, boolean ok) {
        checkNumber++;
        if (ok) {
            passed++;
            System.out.println("PASS: T-6A-" + checkNumber + " " + name);
        } else {
            failed++;
            System.out.println("FAIL: T-6A-" + checkNumber + " " + name);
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

    // =================================================================
    // individual checks
    // =================================================================

    /** The secret-looking value planted in the temp config.txt (never a real key). */
    private static final String FAKE_KEY = "sk-TESTKEYPLACEHOLDER1234567890";

    private static boolean healthCheck(String base) throws Exception {
        HttpResponse<String> r = get(base + "/api/health", null);
        return r.statusCode() == 200 && r.body().contains("\"success\":true");
    }

    private static boolean healthEnvelope(String base) throws Exception {
        HttpResponse<String> r = get(base + "/api/health", null);
        return r.body().contains("\"message\"") && r.body().contains("\"data\"")
                && r.body().contains("\"userCount\"");
    }

    private static boolean staticFileOk(String url, String contentType,
            String mustContain) throws Exception {
        HttpResponse<String> r = get(url, null);
        return r.statusCode() == 200
                && r.headers().firstValue("Content-Type").orElse("")
                        .startsWith(contentType)
                && r.body().contains(mustContain);
    }

    private static boolean notFoundJson(String url) throws Exception {
        HttpResponse<String> r = get(url, null);
        return r.statusCode() == 404 && r.body().contains("\"success\":false");
    }

    private static boolean methodNotAllowed(String method, String url,
            String xhr, String body) throws Exception {
        HttpResponse<String> r = send(method, url, body, xhr, null);
        return r.statusCode() == 405 && r.body().contains("METHOD_NOT_ALLOWED");
    }

    private static boolean methodNotAllowed(String method, String url,
            String body) throws Exception {
        HttpResponse<String> r = send(method, url, body, null, null);
        return r.statusCode() == 405;
    }

    /** Sends a raw socket request so the path is not normalised. */
    private static boolean rawRequestBlocked(int port, String requestLine)
            throws Exception {
        try (java.net.Socket socket = new java.net.Socket("127.0.0.1", port)) {
            socket.setSoTimeout(5000);
            String request = requestLine + "\r\nHost: 127.0.0.1\r\n"
                    + "Connection: close\r\n\r\n";
            socket.getOutputStream().write(request.getBytes(StandardCharsets.UTF_8));
            socket.getOutputStream().flush();
            String response = new String(socket.getInputStream().readAllBytes(),
                    StandardCharsets.UTF_8);
            // must be rejected (404 or 405) and never contain the key content
            return (response.startsWith("HTTP/1.1 404")
                    || response.startsWith("HTTP/1.1 405"))
                    && !response.contains(FAKE_KEY)
                    && !response.contains("Test Student");
        }
    }

    /** Requests the frontend config path variants; none may leak the key. */
    private static boolean configNotLeaked(String base) throws Exception {
        String[] urls = { "/config.txt", "/./config.txt", "//config.txt" };
        for (int i = 0; i < urls.length; i++) {
            HttpResponse<String> r = get(base + urls[i], null);
            if (r.statusCode() == 200
                    || r.body().contains(FAKE_KEY)) {
                return false;
            }
        }
        return true;
    }

    private static void testJsonParsing() {
        // escaping
        test("JSON escaping handles quotes, backslash and newline",
                JsonUtil.escape("a\"b\\c\nd").equals("a\\\"b\\\\c\\nd"));
        // round-trip parse
        boolean okRound = false;
        try {
            String[][] f = JsonUtil.parseObject(
                    "{\"id\":\"S001\",\"password\":\"p\\\"x\",\"n\":1.5,\"b\":true}");
            okRound = "S001".equals(JsonUtil.getValue(f, "id"))
                    && "p\"x".equals(JsonUtil.getValue(f, "password"))
                    && "1.5".equals(JsonUtil.getValue(f, "n"))
                    && "true".equals(JsonUtil.getValue(f, "b"));
        } catch (InvalidFileFormatException e) {
            okRound = false;
        }
        test("JSON parser round-trips values and escapes", okRound);

        // malformed inputs must throw
        String[] bad = {
            "", "not json", "{", "{\"id\": }", "{\"id\" \"x\"}",
            "{\"id\":\"unterminated", "{id:\"x\"}", "{\"id\":\"x\",}",
            "{} trailing", "[1,2]", "{\"a\":badtoken}"
        };
        boolean allRejected = true;
        for (int i = 0; i < bad.length; i++) {
            try {
                JsonUtil.parseObject(bad[i]);
                allRejected = false;
                System.out.println("        (accepted bad input #" + i + ")");
            } catch (InvalidFileFormatException e) {
                // expected
            }
        }
        test("JSON parser rejects malformed bodies", allRejected);

        // empty object and duplicate keys
        boolean emptyOk = false;
        boolean dupOk = false;
        try {
            String[][] empty = JsonUtil.parseObject("  { }  ");
            emptyOk = empty.length == 0;
            String[][] dup = JsonUtil.parseObject("{\"a\":\"1\",\"a\":\"2\"}");
            dupOk = "2".equals(JsonUtil.getValue(dup, "a"));
        } catch (InvalidFileFormatException e) {
            // leave false
        }
        test("JSON parser accepts an empty object", emptyOk);
        test("JSON parser keeps the last duplicate key", dupOk);
    }

    private static boolean csrfRejected(String base) throws Exception {
        // valid JSON but NO X-Requested-With header
        HttpResponse<String> r = send("POST", base + "/api/auth/login",
                "{\"id\":\"S001\",\"password\":\"pass123\"}", null, null);
        return r.statusCode() == 400;
    }

    private static boolean validLogin(String base) throws Exception {
        HttpResponse<String> r = send("POST", base + "/api/auth/login",
                "{\"id\":\"S001\",\"password\":\"pass123\"}",
                "XMLHttpRequest", null);
        return r.statusCode() == 200 && r.body().contains("\"role\":\"STUDENT\"")
                && r.body().contains("Test Student");
    }

    private static boolean noPasswordInLogin(String base) throws Exception {
        HttpResponse<String> r = send("POST", base + "/api/auth/login",
                "{\"id\":\"S001\",\"password\":\"pass123\"}",
                "XMLHttpRequest", null);
        return !r.body().contains("pass123");
    }

    private static boolean invalidLogin(String base) throws Exception {
        HttpResponse<String> r = send("POST", base + "/api/auth/login",
                "{\"id\":\"S001\",\"password\":\"WRONG\"}",
                "XMLHttpRequest", null);
        return r.statusCode() == 401 && r.body().contains("INVALID_LOGIN");
    }

    private static boolean missingFields(String base) throws Exception {
        HttpResponse<String> r = send("POST", base + "/api/auth/login",
                "{\"id\":\"S001\"}", "XMLHttpRequest", null);
        return r.statusCode() == 400 && r.body().contains("INVALID_INPUT");
    }

    private static boolean malformedBody(String base) throws Exception {
        HttpResponse<String> r = send("POST", base + "/api/auth/login",
                "{\"id\": broken", "XMLHttpRequest", null);
        return r.statusCode() == 400 && r.body().contains("INVALID_INPUT");
    }

    private static String loginCookie(String base) throws Exception {
        HttpResponse<String> r = send("POST", base + "/api/auth/login",
                "{\"id\":\"S001\",\"password\":\"pass123\"}",
                "XMLHttpRequest", null);
        return r.headers().firstValue("Set-Cookie").orElse(null);
    }

    private static boolean meOk(String base, String cookie) throws Exception {
        HttpResponse<String> r = get(base + "/api/auth/me", cookie);
        return r.statusCode() == 200 && r.body().contains("S001");
    }

    private static boolean meHasRole(String base, String cookie) throws Exception {
        HttpResponse<String> r = get(base + "/api/auth/me", cookie);
        return r.statusCode() == 200 && r.body().contains("\"role\":\"STUDENT\"");
    }

    private static boolean meRejected(String base, String cookie)
            throws Exception {
        HttpResponse<String> r = get(base + "/api/auth/me", cookie);
        return r.statusCode() == 401 && r.body().contains("AUTH_REQUIRED");
    }

    private static boolean logoutInvalidates(String base, String cookie)
            throws Exception {
        // cookie value only (strip attributes)
        String token = cookie.split(";")[0];
        HttpResponse<String> r = send("POST", base + "/api/auth/logout", "{}",
                "XMLHttpRequest", token);
        return r.statusCode() == 200 && r.body().contains("\"success\":true");
    }

    private static boolean sequentialRequests(String base) throws Exception {
        for (int i = 0; i < 10; i++) {
            HttpResponse<String> r = get(base + "/api/health", null);
            if (r.statusCode() != 200) {
                return false;
            }
        }
        return true;
    }

    /**
     * Expiration check without waiting an hour: ages every session
     * via the test hook, then confirms /api/auth/me rejects it.
     */
    private static boolean expiredSessionRejected(String base,
            CampusPulseServer server) throws Exception {
        HttpResponse<String> login = send("POST", base + "/api/auth/login",
                "{\"id\":\"A001\",\"password\":\"admin123\"}",
                "XMLHttpRequest", null);
        String cookie = login.headers().firstValue("Set-Cookie").orElse(null);
        if (cookie == null) {
            return false;
        }
        String token = cookie.split(";")[0];
        server.getSessionManager().ageAllSessions(
                SessionManager.SESSION_LIFETIME_MINUTES + 1);
        HttpResponse<String> me = get(base + "/api/auth/me", token);
        return me.statusCode() == 401 && me.body().contains("AUTH_REQUIRED");
    }

    /** Two users logged in at once both keep working sessions. */
    private static boolean concurrentSessions(String base) throws Exception {
        HttpResponse<String> s1 = send("POST", base + "/api/auth/login",
                "{\"id\":\"S001\",\"password\":\"pass123\"}",
                "XMLHttpRequest", null);
        HttpResponse<String> s2 = send("POST", base + "/api/auth/login",
                "{\"id\":\"C001\",\"password\":\"club123\"}",
                "XMLHttpRequest", null);
        String c1 = s1.headers().firstValue("Set-Cookie").orElse("").split(";")[0];
        String c2 = s2.headers().firstValue("Set-Cookie").orElse("").split(";")[0];
        if (c1.isEmpty() || c2.isEmpty() || c1.equals(c2)) {
            return false;
        }
        HttpResponse<String> me1 = get(base + "/api/auth/me", c1);
        HttpResponse<String> me2 = get(base + "/api/auth/me", c2);
        return me1.statusCode() == 200 && me1.body().contains("STUDENT")
                && me2.statusCode() == 200 && me2.body().contains("CLUB_ADMIN");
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
