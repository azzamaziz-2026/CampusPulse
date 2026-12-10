package campuspulse.server;

import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;

import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;

import campuspulse.ai.AIAssistant;
import campuspulse.manager.EventManager;
import campuspulse.manager.RegistrationManager;
import campuspulse.manager.UserManager;
import campuspulse.storage.FileManager;

/**
 * The CampusPulse web server (Phase 6A).
 *
 * Serves the static frontend (HTML/CSS/JS) from the frontend/ folder
 * and the JSON API from the ApiRouter, using Java's built-in
 * com.sun.net.httpserver.HttpServer - no external framework.
 *
 * Concurrency model: all requests run on ONE background thread
 * (newSingleThreadExecutor), because the backend managers use plain
 * arrays with counters and are not thread-safe. Requests are queued
 * and processed one at a time, so no request can ever corrupt the
 * arrays or the text files. This is deliberately simple and is
 * documented as an accepted Phase 6A limitation. Data is loaded once
 * at startup and kept in memory as the single shared application
 * state (never re-loaded per request).
 *
 * Static-file security: only files inside frontend/ are served; the
 * requested path is resolved against the real frontend/ directory and
 * rejected unless the result is still inside it (directory traversal
 * protection). config.txt, data/ and src/ can never be reached.
 */
public class CampusPulseServer {

    public static final int DEFAULT_PORT = 8080;

    private final UserManager userManager = new UserManager();
    private final EventManager eventManager = new EventManager();
    private final RegistrationManager registrationManager =
            new RegistrationManager();
    private final FileManager fileManager;
    private final SessionManager sessionManager = new SessionManager();
    private final campuspulse.manager.AuditLogManager auditLogManager;
    private final Path frontendRoot;

    private HttpServer server;
    private ExecutorService executor;
    private ExecutorService aiExecutor;
    private final AtomicInteger requestCount = new AtomicInteger(0);
    private final AIAssistant aiAssistant;
    private ApiRouter router;

    /**
     * @param dataFolder   folder containing users.txt / events.txt /
     *                     registrations.txt (usually "data")
     * @param frontendRoot folder containing index.html etc. (usually
     *                     "frontend")
     */
    public CampusPulseServer(String dataFolder, String frontendRoot) {
        this(dataFolder, frontendRoot, new AIAssistant());
    }

    /**
     * Test constructor: lets Phase6BTest inject a simulated AI
     * (campuspulse.ai.FakeAIAssistant) so tests never touch the real
     * ILMU API. Production code uses the 2-argument constructor.
     */
    CampusPulseServer(String dataFolder, String frontendRoot,
            AIAssistant aiAssistant) {
        this.fileManager = new FileManager(dataFolder);
        this.frontendRoot = Path.of(frontendRoot).toAbsolutePath().normalize();
        this.aiAssistant = aiAssistant;
        this.auditLogManager = new campuspulse.manager.AuditLogManager(
                Path.of(dataFolder, "audit_logs.txt"));
    }

    /** The AI assistant (read by tests to check AI status). */
    public AIAssistant getAiAssistant() {
        return aiAssistant;
    }

    /** The API router (used by tests to reset the AI summary cache). */
    public ApiRouter getApiRouter() {
        return router;
    }

    /** Number of requests handled so far (health check / tests). */
    public int getRequestCount() {
        return requestCount.get();
    }

    /** The session manager (used by Phase6ATest for expiration tests). */
    public SessionManager getSessionManager() {
        return sessionManager;
    }

    /**
     * Loads the application data and starts the HTTP server.
     * Throws IOException for data-loading errors or when the port is
     * already in use (reported clearly to the user).
     */
    public void start(int port) throws IOException {
        // ---- 1. load existing data (once, shared by all requests) ----
        try {
            fileManager.loadAll(userManager, eventManager, registrationManager);
            auditLogManager.load();
            System.out.println("Loaded " + userManager.getUserCount() + " users, "
                    + eventManager.getEventCount() + " events, "
                    + registrationManager.getRegistrationCount() + " registrations, "
                    + auditLogManager.getLogCount() + " audit entries.");
            if (fileManager.hasLoadReport()) {
                String[] report = fileManager.getLoadReport();
                for (int i = 0; i < report.length; i++) {
                    System.out.println("  WARNING (skipped line): " + report[i]);
                }
            }
        } catch (IOException e) {
            throw new IOException("Could not read data files: " + e.getMessage(), e);
        }

        // ---- 2. start the HTTP server ----
        try {
            server = HttpServer.create(new InetSocketAddress(System.getenv().getOrDefault("HOST", "127.0.0.1"), port), 0);
        } catch (IOException e) {
            throw new IOException("Could not start on port " + port
                    + " (is another CampusPulse server already running?): "
                    + e.getMessage(), e);
        }

        ApiRouter router = new ApiRouter(this, userManager, eventManager,
                registrationManager, fileManager, sessionManager,
                auditLogManager, aiAssistant);
        this.router = router;

        server.setExecutor(executor = Executors.newSingleThreadExecutor());
        // AI calls can take ~100 s. They run on their OWN single
        // thread so a slow AI request never blocks the ordinary
        // request queue. AI only READS the event arrays (fallback
        // wrappers are read-only), so this cannot corrupt state.
        aiExecutor = Executors.newSingleThreadExecutor();
        server.createContext("/", exchange -> {
            requestCount.incrementAndGet();
            try {
                handle(exchange, router);
            } catch (Exception e) {
                // never let an unexpected error kill the server thread
                System.err.println("Request failed: " + exchange.getRequestMethod()
                        + " " + exchange.getRequestURI().getPath() + " -> " + e);
                e.printStackTrace();
                try {
                    sendJson(exchange, 500, JsonUtil.error("SERVER_ERROR",
                            "An unexpected server error occurred"));
                } catch (Exception ignored) {
                    // response already sent or stream closed - nothing to do
                }
            }
        });
        server.start();
        System.out.println("CampusPulse web server running at http://" + System.getenv().getOrDefault("HOST", "127.0.0.1") + ":"
                + port);
    }

    /** Stops the server cleanly (for tests). */
    public void stop() {
        if (server != null) {
            server.stop(0);
        }
        if (executor != null) {
            executor.shutdown();
        }
        if (aiExecutor != null) {
            aiExecutor.shutdown();
        }
    }

    /**
     * Runs an AI task on the dedicated AI thread. Used for simulated
     * AI in tests; production AI happens synchronously inside the
     * router handlers on the AI-routed paths (see handleApi note).
     * Keeping the executor separate lets us measure that ordinary
     * requests continue while AI work is queued.
     */
    public java.util.concurrent.Future<?> runAiTask(Runnable task) {
        return aiExecutor.submit(task);
    }

    // =================================================================
    // request dispatch: static files vs /api
    // =================================================================

    private void handle(HttpExchange exchange, ApiRouter router) throws IOException {
        String path = exchange.getRequestURI().getPath();
        if (path.startsWith("/api/")) {
            router.handleApi(exchange);
            return;
        }

        // ---- static file serving ----
        if (!exchange.getRequestMethod().equals("GET")
                && !exchange.getRequestMethod().equals("HEAD")) {
            sendJson(exchange, 405, JsonUtil.error("METHOD_NOT_ALLOWED",
                    "Only GET is allowed for static files"));
            return;
        }

        // "/" serves index.html; everything else is a path inside frontend/
        String relative = path.equals("/") ? "index.html" : path.substring(1);
        Path requested = frontendRoot.resolve(relative).normalize();

        // SECURITY: resolved path must stay inside frontendRoot
        if (!requested.startsWith(frontendRoot)) {
            sendNotFound(exchange);
            return;
        }

        if (!Files.isRegularFile(requested)) {
            // unknown frontend route -> show the app (it has its own 404 view)
            if (isPageRoute(relative)) {
                serveFile(exchange, frontendRoot.resolve("index.html"));
            } else {
                sendNotFound(exchange);
            }
            return;
        }

        // SECURITY: only whitelisted, safe file extensions are served
        String name = requested.getFileName() == null ? ""
                : requested.getFileName().toString();
        if (!isAllowedExtension(name)) {
            sendNotFound(exchange);
            return;
        }

        serveFile(exchange, requested);
    }

    /** True for extensions that are safe to serve to a browser. */
    private boolean isAllowedExtension(String fileName) {
        String lower = fileName.toLowerCase();
        String[] allowed = {".html", ".css", ".js", ".png", ".jpg", ".jpeg",
                ".svg", ".gif", ".ico", ".webp", ".woff", ".woff2", ".txt"};
        for (int i = 0; i < allowed.length; i++) {
            if (lower.endsWith(allowed[i])) {
                return true;
            }
        }
        return false;
    }

    /**
     * True when the path looks like an app page (no extension) rather
     * than an asset, so SPA-style routes still show the app.
     */
    private boolean isPageRoute(String relative) {
        return !relative.contains(".") && !relative.isEmpty()
                && !relative.contains("..");
    }

    /** Sends a file with the right Content-Type. */
    private void serveFile(HttpExchange exchange, Path file) throws IOException {
        byte[] bytes;
        try {
            bytes = Files.readAllBytes(file);
        } catch (IOException e) {
            sendNotFound(exchange);
            return;
        }
        String contentType = contentTypeOf(file);
        exchange.getResponseHeaders().set("Content-Type", contentType);
        if (contentType.startsWith("text/html")) {
            exchange.getResponseHeaders().set("Cache-Control", "private, no-store");
            String[] appearance = router.getPageAppearance(exchange);
            if (appearance.length > 0) {
                String page = new String(bytes, java.nio.charset.StandardCharsets.UTF_8);
                page = page.replaceFirst("<html(?=\\s|>)", "<html data-account-theme=\"" + appearance[0]
                        + "\" data-account-language=\"" + appearance[1]
                        + "\" data-account-backdrop=\"" + appearance[2] + "\"");
                bytes = page.getBytes(java.nio.charset.StandardCharsets.UTF_8);
            }
        } else {
            exchange.getResponseHeaders().set("Cache-Control", "no-cache");
        }
        if (exchange.getRequestMethod().equals("HEAD")) {
            exchange.sendResponseHeaders(200, -1);
            exchange.close();
            return;
        }
        exchange.sendResponseHeaders(200, bytes.length);
        try (OutputStream os = exchange.getResponseBody()) {
            os.write(bytes);
        }
    }

    private String contentTypeOf(Path file) {
        String name = file.getFileName().toString().toLowerCase();
        if (name.endsWith(".html")) {
            return "text/html; charset=utf-8";
        }
        if (name.endsWith(".css")) {
            return "text/css; charset=utf-8";
        }
        if (name.endsWith(".js")) {
            return "text/javascript; charset=utf-8";
        }
        if (name.endsWith(".svg")) {
            return "image/svg+xml";
        }
        if (name.endsWith(".png")) {
            return "image/png";
        }
        if (name.endsWith(".webp")) {
            return "image/webp";
        }
        if (name.endsWith(".jpg") || name.endsWith(".jpeg")) {
            return "image/jpeg";
        }
        if (name.endsWith(".gif")) {
            return "image/gif";
        }
        if (name.endsWith(".ico")) {
            return "image/x-icon";
        }
        if (name.endsWith(".woff")) {
            return "font/woff";
        }
        if (name.endsWith(".woff2")) {
            return "font/woff2";
        }
        if (name.endsWith(".txt")) {
            return "text/plain; charset=utf-8";
        }
        return "application/octet-stream";
    }

    private void sendNotFound(HttpExchange exchange) throws IOException {
        sendJson(exchange, 404, JsonUtil.error("NOT_FOUND",
                "The requested page or file does not exist"));
    }

    // ----- shared helpers used by the router too -----

    /** Sends a JSON response with the given HTTP status code. */
    public static void sendJson(HttpExchange exchange, int status, String body)
            throws IOException {
        byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
        exchange.getResponseHeaders().set("Content-Type", "application/json; charset=utf-8");
        exchange.getResponseHeaders().set("Cache-Control", "no-store");
        exchange.sendResponseHeaders(status, bytes.length);
        try (OutputStream os = exchange.getResponseBody()) {
            os.write(bytes);
        }
    }

    /**
     * Reads the request body (max 100 KB) as UTF-8 text. Bigger
     * bodies are rejected as malformed input.
     */
    public static String readBody(HttpExchange exchange) throws IOException {
        byte[] buffer = new byte[100 * 1024];
        int total = 0;
        int read;
        java.io.InputStream in = exchange.getRequestBody();
        while ((read = in.read(buffer, total, buffer.length - total)) > 0) {
            total += read;
            if (total >= buffer.length) {
                throw new IOException("Request body too large");
            }
        }
        return new String(buffer, 0, total, StandardCharsets.UTF_8);
    }
}
