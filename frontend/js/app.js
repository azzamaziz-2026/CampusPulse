/**
 * CampusPulse application shell (Phase 6A).
 *
 * Wires the app layout, navigation (role-based, from the backend's
 * /api/auth/me answer), the temporary login page and the
 * frontend-backend connection test page.
 *
 * SECURITY NOTES:
 * - User content is ALWAYS inserted with textContent, never
 *   innerHTML, so event titles/names from other users can never
 *   inject scripts (XSS defence).
 * - The role shown in navigation comes from the Java backend only;
 *   hiding a menu item is convenience, NOT authorization. Java
 *   re-checks every request server-side.
 */

/* global window, document, CampusPulseApi, CampusPulseRouter */

(() => {
    "use strict";

    const app = document.getElementById("app");

    /** Currently logged-in user (or null) - refreshed from /api/auth/me. */
    let currentUser = null;

    // =================================================================
    // small rendering helpers (all XSS-safe)
    // =================================================================

    function el(tag, className, text) {
        const node = document.createElement(tag);
        if (className) {
            node.className = className;
        }
        if (text !== undefined && text !== null) {
            node.textContent = String(text);
        }
        return node;
    }

    function toast(message, kind) {
        const host = document.getElementById("toasts");
        if (!host) {
            return;
        }
        const item = el("div", "toast toast-" + (kind || "info"));
        item.setAttribute("role", "status");
        item.appendChild(el("span", null, message));
        const close = el("button", "toast-close", "\u00D7");
        close.setAttribute("aria-label", "Dismiss notification");
        close.addEventListener("click", () => item.remove());
        item.appendChild(close);
        host.appendChild(item);
        window.setTimeout(() => item.remove(), 6000);
    }

    function loadingView(label) {
        const box = el("div", "loading");
        box.appendChild(el("span", "spinner"));
        box.appendChild(el("span", null, label || "Loading\u2026"));
        return box;
    }

    function emptyState(title, hint) {
        const box = el("div", "empty-state");
        box.appendChild(el("div", "empty-icon", "\uD83D\uDD53"));
        box.appendChild(el("h3", null, title));
        if (hint) {
            box.appendChild(el("p", null, hint));
        }
        return box;
    }

    function badge(text, kind) {
        return el("span", "badge badge-" + (kind || "primary"), text);
    }

    // =================================================================
    // application layout (shell with sidebar + topbar)
    // =================================================================

    /**
     * Navigation model, verified against the backend roles
     * (User.getMenuItems()). Items are Phase 6B placeholders -
     * they only route to "not built yet" pages.
     */
    const NAV_BY_ROLE = {
        STUDENT: [
            { label: "Dashboard", path: "/dashboard", icon: "dashboard" },
            { label: "Event Feed", path: "/events", icon: "explore" },
            { label: "My Calendar", path: "/calendar", icon: "calendar_month" },
            { label: "Ask EVA", path: "/ask", icon: "auto_awesome" },
            { label: "Submit Event Request", path: "/submit-request", icon: "post_add" },
            { label: "Profile", path: "/profile", icon: "account_circle" }
        ],
        CLUB_ADMIN: [
            { label: "Dashboard", path: "/club-dashboard", icon: "dashboard" },
            { label: "Event Feed", path: "/events", icon: "explore" },
            { label: "My Events", path: "/my-events", icon: "event" },
            { label: "Create Event", path: "/create-event", icon: "post_add" },
            { label: "Registrations", path: "/registrations", icon: "how_to_reg" },
            { label: "Profile", path: "/profile", icon: "account_circle" }
        ],
        SYSTEM_ADMIN: [
            { label: "Admin Dashboard", path: "/admin", icon: "dashboard" },
            { label: "Pending Events", path: "/pending", icon: "pending_actions" },
            { label: "All Events", path: "/all-events", icon: "event_note" },
            { label: "User Management", path: "/users", icon: "manage_accounts" },
            { label: "Club Management", path: "/clubs", icon: "groups" },
            { label: "Statistics", path: "/admin-stats", icon: "insights" },
            { label: "Event Feed", path: "/events", icon: "explore" }
        ]
    };

    /** Page subtitle shown under the topbar title per route. */
    const PAGE_SUBTITLES = {
        "/dashboard": "Your UM event activity, upcoming RSVPs, and category breakdown",
        "/events": "Discover upcoming UM club activities, workshops, and competitions",
        "/calendar": "Track your registered UM events, venues, and upcoming deadlines",
        "/ask": "Your AI campus guide for approved UM events, venues, and deadlines",
        "/submit-request": "Propose an independent student-led UM event not affiliated with any club",
        "/profile": "Your CampusPulse account details"
    };

    function renderShell() {
        app.replaceChildren();

        document.body.classList.remove("login-dark");
        if (darkMode) {
            document.body.classList.add("cp-dark");
        }

        const shell = el("div", "cp-shell cp-page");
        shell.appendChild(buildSidebar());
        const mainCol = el("div", "cp-main");
        mainCol.appendChild(buildTopbar());
        mainCol.appendChild(buildMain());
        shell.appendChild(mainCol);
        app.appendChild(shell);
    }

    /** Dark-mode state, persisted across pages. */
    let darkMode = false;

    function buildSidebar() {
        const sidebar = el("aside", "cp-sidebar");
        sidebar.setAttribute("id", "sidebar");

        const top = el("div");
        top.style.display = "flex";
        top.style.flexDirection = "column";
        top.style.gap = "24px";

        // brand: gold school icon + Playfair wordmark (per design)
        const brand = el("a", "cp-brand");
        brand.href = "#top";
        brand.appendChild(iconSpan("school", "cp-brand-icon"));
        const wordmark = el("span");
        wordmark.appendChild(el("span", "cp-brand-campus", "Campus"));
        wordmark.appendChild(el("span", "cp-brand-pulse", "Pulse"));
        brand.appendChild(wordmark);
        top.appendChild(brand);
        top.appendChild(el("p", "cp-brand-sub", "Campus events hub \u00B7 UM"));

        const nav = el("nav", "cp-nav");
        nav.setAttribute("aria-label", "Main navigation");
        const menuGroup = el("div", "cp-nav-group");
        menuGroup.appendChild(el("span", "cp-nav-label", "Menu"));

        const items = (NAV_BY_ROLE[currentUser.role] || []);
        for (const item of items) {
            menuGroup.appendChild(buildNavItem(item.label, item.path, item.icon));
        }
        nav.appendChild(menuGroup);

        // tools section (all roles)
        const toolsGroup = el("div", "cp-nav-group");
        toolsGroup.appendChild(el("span", "cp-nav-label", "Tools"));
        toolsGroup.appendChild(buildNavItem("Connection Test",
            "/connection-test", "hub"));
        nav.appendChild(toolsGroup);
        top.appendChild(nav);

        sidebar.appendChild(top);

        // footer: Settings (links to Profile per design decision)
        const footer = el("div", "cp-sidebar-footer");
        footer.appendChild(buildNavItem("Settings", "/profile", "settings"));
        sidebar.appendChild(footer);
        return sidebar;
    }

    /** One sidebar nav item with icon + label. */
    function buildNavItem(label, path, iconName) {
        const link = el("a", "cp-nav-item");
        link.href = "#" + path;
        link.dataset.path = path;
        if (iconName) {
            link.appendChild(iconSpan(iconName));
        }
        link.appendChild(el("span", null, label));
        if (isActive(path)) {
            link.classList.add("active");
        }
        link.addEventListener("click", () => {
            markActive(path);
        });
        return link;
    }

    /** Material Symbols icon helper (shared with the student pages). */
    function iconSpan(name, className) {
        const node = el("span", "material-symbols-outlined"
            + (className ? " " + className : ""), name);
        node.setAttribute("aria-hidden", "true");
        return node;
    }

    /** True when the nav item matches the current route. */
    function isActive(path) {
        const current = CampusPulseRouter.currentPath();
        return current === path || current.indexOf(path + "/") === 0
            || (path === "/events" && current.indexOf("/event/") === 0);
    }

    /** Highlights the nav item + updates the topbar title/subtitle. */
    function markActive(path) {
        const links = document.querySelectorAll(".cp-nav-item");
        for (let i = 0; i < links.length; i++) {
            const linkPath = links[i].getAttribute("data-path") || "";
            if (linkPath) {
                links[i].classList.toggle("active", linkPath === path);
            }
        }
        const title = document.getElementById("page-title");
        if (title) {
            const items = (NAV_BY_ROLE[currentUser.role] || []);
            for (const item of items) {
                if (item.path === path) {
                    title.textContent = item.label;
                }
            }
        }
        const sub = document.getElementById("page-subtitle");
        if (sub) {
            sub.textContent = PAGE_SUBTITLES[path] || "";
        }
    }

    function buildTopbar() {
        const topbar = el("header", "cp-topbar");

        const titles = el("div", "cp-topbar-titles");
        const title = el("h1", "cp-headline-lg", "CampusPulse");
        title.setAttribute("id", "page-title");
        titles.appendChild(title);
        const sub = el("p", "cp-topbar-sub", "");
        sub.setAttribute("id", "page-subtitle");
        titles.appendChild(sub);
        topbar.appendChild(titles);

        const right = el("div", "cp-topbar-actions");

        const themeBtn = el("button", "cp-icon-btn material-symbols-outlined",
            darkMode ? "light_mode" : "bedtime");
        themeBtn.setAttribute("type", "button");
        themeBtn.setAttribute("aria-label", "Toggle dark mode");
        themeBtn.addEventListener("click", () => {
            darkMode = !darkMode;
            document.body.classList.toggle("cp-dark", darkMode);
            themeBtn.textContent = darkMode ? "light_mode" : "bedtime";
        });
        right.appendChild(themeBtn);

        const pill = el("div", "cp-user-pill");
        pill.appendChild(el("span", "cp-user-name", currentUser.name));
        pill.appendChild(el("span", "cp-role-chip", roleLabel(currentUser.role)));
        right.appendChild(pill);

        const logoutBtn = el("button", "cp-logout-btn");
        logoutBtn.appendChild(iconSpan("logout"));
        logoutBtn.appendChild(el("span", null, "Logout"));
        logoutBtn.addEventListener("click", doLogout);
        right.appendChild(logoutBtn);

        topbar.appendChild(right);
        return topbar;
    }

    function buildMain() {
        const content = el("main", "cp-content");
        content.setAttribute("id", "page-content");
        content.appendChild(loadingView("Loading page\u2026"));
        const skip = el("a", "skip-link", "Skip to content");
        skip.href = "#page-content";
        app.appendChild(skip);
        return content;
    }

    function roleLabel(role) {
        if (role === "STUDENT") {
            return "Student";
        }
        if (role === "CLUB_ADMIN") {
            return "Club Admin";
        }
        if (role === "SYSTEM_ADMIN") {
            return "System Admin";
        }
        return "Guest";
    }

    function openStudentPage() {
        if (currentUser.onboardingStatus === "NOT_STARTED") {
            window.location.replace("/student/onboarding.html");
            return;
        }
        const routes = {
            "/events": "explore-events", "/calendar": "my-calendar",
            "/ask": "ask-eva", "/profile": "my-profile",
            "/submit-request": "submit-event-request",
            "/my-registrations": "my-registrations",
            "/notifications": "notifications", "/settings": "settings"
        };
        const path = CampusPulseRouter.currentPath();
        const eventId = path.startsWith("/event/") && path.slice(7);
        const page = eventId ? "event-details" : (routes[path] || "home");
        window.location.replace("/student/" + page + ".html"
            + (eventId ? "?id=" + encodeURIComponent(eventId) : ""));
    }

    function openClubPage() {
        const route = CampusPulseRouter.currentPath();
        const routes = { "/my-events": "my-events", "/create-event": "create-event",
            "/registrations": "registrations", "/profile": "club-profile", "/events": "my-events",
            "/calendar": "club-calendar", "/ask": "ask-eva", "/settings": "settings" };
        const page = route.startsWith("/edit-event/") ? "create-event" : routes[route] || "dashboard";
        location.replace("/club/" + page + ".html"
            + (route.startsWith("/edit-event/") ? "?id=" + encodeURIComponent(route.slice(12)) : ""));
    }

    function openAdminPage() {
        // System Admin module v2: dedicated /admin/*.html pages
        location.replace("/admin/dashboard.html");
    }

    /** Landing page per role (from the backend-confirmed role). */
    function homePathFor(role) {
        if (role === "CLUB_ADMIN") {
            return "/club-dashboard";
        }
        if (role === "SYSTEM_ADMIN") {
            return "/admin";
        }
        return "/events";
    }

    // =================================================================
    // authentication flow
    // =================================================================

    async function doLogout() {
        try {
            await CampusPulseApi.logout();
        } catch (err) {
            // even a failed logout clears the local state
        }
        currentUser = null;
        toast("You have been logged out.", "success");
        CampusPulseRouter.replace("/login");
        renderShellForRoute();
    }

    /**
     * Login view (Phase 7): the designed navy/gold login page with
     * Sign In + Create Account tabs, implemented in
     * js/pages/login.js. On success the app shell takes over.
     */
    function renderLoginView() {
        document.body.classList.remove("login-dark");
        document.body.classList.remove("cp-dark");
        window.LoginPage.show({
            onSuccess: (user) => {
                currentUser = user;
                if (user.role === "STUDENT") {
                    openStudentPage();
                    return;
                }
                if (user.role === "CLUB_ADMIN") {
                    openClubPage();
                    return;
                }
                if (user.role === "SYSTEM_ADMIN") {
                    openAdminPage();
                    return;
                }
                document.body.classList.remove("login-dark");
                toast("Welcome, " + user.name + "!", "success");
                CampusPulseRouter.replace(homePathFor(user.role));
                renderShell();
                CampusPulseRouter.start();
            }
        });
    }

    // =================================================================
    // pages
    // =================================================================

    /** Placeholder page for Phase 6B screens. */
    function placeholderPage(title, note) {
        return {
            render(query, container) {
                const card = el("div", "card");
                card.appendChild(el("h2", "card-title", title));
                card.appendChild(el("p", null,
                    note || "This screen is built in a later phase."));
                card.appendChild(el("p", "text-muted",
                    "Placeholder \u2014 Phase 6A only establishes the foundation."));
                container.appendChild(card);
            }
        };
    }

    /**
     * Connection test page: live checks against the real Java server
     * (no mocked results). Demonstrates the full auth flow.
     */
    const connectionTestPage = {
        render(query, container) {
            const card = el("div", "card");
            card.appendChild(el("h2", "card-title",
                "Frontend \u2192 Backend Connection Test"));
            card.appendChild(el("p", "text-muted",
                "Every check below runs live against the Java server. "
                + "Demo accounts: S001/student123, C001/club123, A001/admin123."));

            const list = el("ul", "test-list");
            list.setAttribute("id", "connection-tests");
            card.appendChild(list);

            const runBtn = el("button", "btn btn-primary", "Run all tests");
            runBtn.setAttribute("id", "run-tests");
            card.appendChild(runBtn);

            const suite = [
                { name: "Server connection (GET /api/health)", run: testHealth },
                { name: "Successful login (demo account)", run: () => testLogin("S001", "student123") },
                { name: "Failed login (wrong password)", run: () => testBadLogin() },
                { name: "Profile after login (GET /api/auth/me)", run: testMe },
                { name: "Role recognition from backend", run: testRole },
                { name: "Logout (POST /api/auth/logout)", run: testLogout },
                { name: "Protected request after logout", run: testAfterLogout },
                { name: "Server unavailable handling", run: testUnreachable }
            ];

            runBtn.addEventListener("click", () => runSuite(suite, list));
            container.appendChild(card);

            // auto-run once when the page opens
            window.setTimeout(() => runSuite(suite, list), 100);
        }
    };

    function runSuite(suite, list) {
        list.innerHTML = "";
        (async () => {
            for (const test of suite) {
                const row = el("li");
                row.appendChild(el("span", "test-status pending", "running"));
                row.appendChild(el("span", null, test.name));
                const detail = el("span", "test-detail", "");
                row.appendChild(detail);
                list.appendChild(row);
                const status = row.querySelector(".test-status");
                try {
                    const info = await test.run();
                    status.textContent = "PASS";
                    status.className = "test-status pass";
                    detail.textContent = info || "";
                } catch (err) {
                    status.textContent = "FAIL";
                    status.className = "test-status fail";
                    detail.textContent = (err && err.message) || "unexpected error";
                }
            }
            toast("Connection test finished \u2014 see results above.", "info");
        })();
    }

    async function testHealth() {
        const data = await CampusPulseApi.health();
        return "users=" + data.userCount + " events=" + data.eventCount;
    }

    async function testLogin(id, password) {
        const user = await CampusPulseApi.login(id, password);
        currentUser = user;
        return user.id + " (" + user.role + ")";
    }

    async function testBadLogin() {
        try {
            await CampusPulseApi.login("S001", "wrong-password");
            throw new Error("login unexpectedly succeeded");
        } catch (err) {
            if (CampusPulseApi.errorCode(err) === "INVALID_LOGIN") {
                return "401 INVALID_LOGIN (as expected)";
            }
            throw err;
        }
    }

    async function testMe() {
        const user = await CampusPulseApi.me();
        currentUser = user;
        return "id=" + user.id + " name=" + user.name;
    }

    async function testRole() {
        const user = await CampusPulseApi.me();
        if (!user.role) {
            throw new Error("no role in profile");
        }
        return "role=" + user.role;
    }

    async function testLogout() {
        await CampusPulseApi.logout();
        currentUser = null;
        return "session invalidated";
    }

    async function testAfterLogout() {
        try {
            await CampusPulseApi.me();
            throw new Error("protected request unexpectedly succeeded");
        } catch (err) {
            if (CampusPulseApi.errorCode(err) === "AUTH_REQUIRED") {
                return "401 AUTH_REQUIRED (as expected)";
            }
            throw err;
        }
    }

    /**
     * Server-unavailable check WITHOUT needing to stop the server:
     * request a URL that cannot be resolved, and confirm the client
     * reports a friendly network error (same code path as a dead server).
     * ".invalid" is a reserved TLD (RFC 2606) that never resolves, so
     * no real host is contacted and no localhost address is hardcoded.
     */
    async function testUnreachable() {
        try {
            // guaranteed-unresolvable origin: network-level failure
            await CampusPulseApi.request("GET",
                "https://campuspulse-unreachable.invalid/api/health");
            throw new Error("request unexpectedly succeeded");
        } catch (err) {
            if (CampusPulseApi.isNetworkError(err)) {
                return "network error handled gracefully";
            }
            throw err;
        }
    }

    // =================================================================
    // boot: restore session or show login
    // =================================================================

    async function boot() {
        // register pages
        CampusPulseRouter.register("/login", { render: renderLoginPage });
        CampusPulseRouter.register("/connection-test", connectionTestPage);

        // ---- Phase 6B student pages ----
        CampusPulseRouter.register("/events", window.EventsPage);
        CampusPulseRouter.register("/calendar", window.CalendarPage);
        CampusPulseRouter.register("/ask", window.AskPage);
        CampusPulseRouter.register("/dashboard", window.DashboardPage);
        CampusPulseRouter.register("/profile", window.ProfilePage);
        // Phase 8: student event request submission
        CampusPulseRouter.register("/submit-request",
            window.SubmitRequestPage);
        // event details: /event/{id}
        CampusPulseRouter.register("/event", window.EventDetailsPage);
        CampusPulseRouter.registerPattern(/^\/event\/[^/]+$/,
            window.EventDetailsPage);

        // ---- Phase 6C club admin pages ----
        CampusPulseRouter.register("/club-dashboard",
            window.ClubDashboardPage);
        CampusPulseRouter.register("/my-events", window.MyEventsPage);
        CampusPulseRouter.register("/create-event", window.EventFormPage);
        CampusPulseRouter.register("/registrations",
            window.RegistrationsPage);
        // edit event: /edit-event/{id}
        CampusPulseRouter.registerPattern(/^\/edit-event\/[^/]+$/,
            window.EventFormPage);

        // ---- Phase 6D system admin pages ----
        CampusPulseRouter.register("/admin", window.AdminDashboardPage);
        CampusPulseRouter.register("/pending", window.PendingEventsPage);
        CampusPulseRouter.register("/all-events", window.AllEventsPage);
        CampusPulseRouter.register("/users", window.UserManagementPage);
        CampusPulseRouter.register("/clubs", window.ClubManagementPage);
        CampusPulseRouter.register("/admin-stats", window.AdminStatsPage);

        CampusPulseRouter.setNotFound({
            render(query, container) {
                container.appendChild(emptyState(
                    "Page not found",
                    "The page " + CampusPulseRouter.currentPath()
                    + " does not exist."));
            }
        });

        // try to restore an existing session
        try {
            currentUser = await CampusPulseApi.me();
        } catch (err) {
            currentUser = null;
        }

        if (currentUser && currentUser.role === "STUDENT") {
            openStudentPage();
            return;
        }
        if (currentUser && currentUser.role === "CLUB_ADMIN") {
            openClubPage();
            return;
        }
        if (currentUser && currentUser.role === "SYSTEM_ADMIN") {
            openAdminPage();
            return;
        }
        if (currentUser) {
            renderShell();
            if (CampusPulseRouter.currentPath() === "/"
                    || CampusPulseRouter.currentPath() === "/login") {
                CampusPulseRouter.replace(homePathFor(currentUser.role));
            }
            // keep the topbar title/subtitle + nav highlight in sync
            // with every route change (hash navigation)
            window.addEventListener("hashchange", () => {
                if (currentUser) {
                    syncTopbarToRoute();
                } else if (CampusPulseRouter.currentPath() !== "/login") {
                    renderLoginView();
                }
            });
            syncTopbarToRoute();
            CampusPulseRouter.start();
        } else {
            renderLoginView();
            if (CampusPulseRouter.currentPath() !== "/login") {
                CampusPulseRouter.replace("/login");
            }
            window.addEventListener("hashchange", () => {
                if (!currentUser && CampusPulseRouter.currentPath() !== "/login") {
                    renderLoginView();
                }
            });
        }
    }

    /** Updates title/subtitle/active nav for the current route. */
    function syncTopbarToRoute() {
        const current = CampusPulseRouter.currentPath();
        let best = null;
        const items = (NAV_BY_ROLE[currentUser.role] || []);
        for (const item of items) {
            if (item.path === current
                    || current.indexOf(item.path + "/") === 0) {
                best = item.path;
            }
        }
        if (best === null && current.indexOf("/event/") === 0) {
            best = "/events";
        }
        if (best === null && current.indexOf("/edit-event/") === 0) {
            best = "/my-events";
        }
        if (best === null) {
            best = current;
        }
        markActive(best);
    }

    function renderLoginPage(query, container) {
        // the login view replaces the whole app, not just #page-content
        renderLoginView();
    }

    /** After logout the shell must be swapped back for the login view. */
    function renderShellForRoute() {
        renderLoginView();
    }

    window.addEventListener("DOMContentLoaded", boot);
})();
