/**
 * CampusPulse System Admin module v2 - shared shell (frontend/js/admin.js).
 *
 * Loaded by every /admin/*.html page. Provides:
 *  - route guard (only SYSTEM_ADMIN sessions can use the pages;
 *    the Java backend re-checks every request anyway)
 *  - shared sidebar + topbar rendering with real session data
 *  - notification panel wired to /api/admin/notifications
 *  - light/dark theme + English/Bahasa Malaysia i18n, persisted
 *    per-administrator through /api/admin/account
 *  - modal + toast helpers (XSS-safe: textContent only)
 *
 * SECURITY: all text is inserted with textContent, never innerHTML
 * (except trusted static layout strings below, which contain no
 * user data). Authorisation is enforced by the Java backend.
 */
"use strict";

const AdminUI = (() => {
    const api = window.CampusPulseApi;
    const page = document.body.dataset.page || "";
    const NAV = [
        { key: "dashboard", path: "/admin/dashboard.html", icon: "dashboard", tid: "nav.dashboard" },
        { key: "approvals", path: "/admin/event-approvals.html", icon: "fact_check", tid: "nav.approvals" },
        { key: "all-events", path: "/admin/all-events.html", icon: "event_note", tid: "nav.allEvents" },
        { key: "users", path: "/admin/user-management.html", icon: "manage_accounts", tid: "nav.users" },
        { key: "clubs", path: "/admin/club-management.html", icon: "groups", tid: "nav.clubs" },
        { key: "logs", path: "/admin/view-log.html", icon: "receipt_long", tid: "nav.logs" },
        { key: "profile", path: "/admin/profile.html", icon: "account_circle", tid: "nav.profile" },
        { key: "settings", path: "/admin/settings.html", icon: "settings", tid: "nav.settings" }
    ];

    // ---- translations (English + Bahasa Malaysia) ----
    const STRINGS = {
        en: {
            "nav.dashboard": "System Admin Dashboard", "nav.approvals": "Event Approvals",
            "nav.allEvents": "All Events", "nav.users": "User Management",
            "nav.clubs": "Club Management", "nav.logs": "System Audit Log",
            "nav.profile": "Admin Profile", "nav.settings": "Settings",
            "nav.logout": "Log out", "role.chip": "System Admin",
            "topbar.breadcrumb": "System Admin",
            "action.viewDetails": "View Details", "action.approve": "Approve",
            "action.reject": "Reject", "action.revoke": "Revoke",
            "action.delete": "Delete", "action.viewRegistrations": "Registrations",
            "action.resetFilters": "Reset Filters", "action.cancel": "Cancel",
            "action.confirm": "Confirm", "action.close": "Back",
            "action.inspect": "Inspect", "action.search": "Search",
            "status.pending": "Pending", "status.approved": "Approved",
            "status.rejected": "Rejected", "status.revoked": "Revoked",
            "status.deleted": "Deleted", "status.cancelled": "Cancelled",
            "status.suspended": "Suspended", "status.active": "Active",
            "empty.none": "No records to show", "loading": "Loading…",
            "error.network": "Could not reach the CampusPulse server. Is it running?",
            "error.forbidden": "This page is only available to system admins.",
            "logout.title": "Log out of CampusPulse?",
            "logout.body": "You will need to sign in again to access the admin panel.",
            "logout.confirm": "Log Out", "notif.title": "Notifications",
            "notif.markAll": "Mark all as read", "notif.empty": "No notifications",
            "notif.unread": "unread", "notif.viewAll": "View all",
            "session.required": "Please sign in as a system admin to continue.",
            "dash.pendingTitle": "Pending Event Approvals",
            "dash.pendingSub": "Recent independent student event requests awaiting verification",
            "dash.viewAll": "View All Pending Events", "dash.chartTitle": "Event Registrations Over Time",
            "dash.chartSub": "Monthly student sign-ups across all approved campus events",
            "dash.lastSix": "Last 6 months", "dash.activityTitle": "Recent Activity",
            "dash.viewLog": "View Log",
            "table.eventName": "Event name", "table.submittedBy": "Submitted by",
            "table.category": "Category", "table.eventDate": "Event date",
            "table.submitted": "Submitted", "table.action": "Action",
            "table.requestId": "Request ID", "table.organizer": "Student organizer",
            "table.eventType": "Event type", "table.capacity": "Capacity",
            "table.status": "Status",
            "appr.subtitle": "Review and manage independent student-led event requests.",
            "allevents.subtitle": "Every campus event across clubs and independent student organizers.",
            "allevents.search": "Search", "allevents.creator": "Creator",
            "allevents.event": "Event", "allevents.club": "Club",
            "allevents.regs": "Registrations",
            "users.subtitle": "Manage student, club admin and system admin accounts.",
            "users.create": "Create User Account", "users.search": "Search",
            "users.role": "Role", "users.email": "Email", "users.clubCol": "Club / Faculty",
            "users.status": "Status", "users.id": "User ID", "users.name": "Name",
            "clubs.subtitle": "Manage clubs, their admins and activity.",
            "clubs.add": "Add New Club", "clubs.title": "Clubs", "clubs.club": "Club",
            "clubs.admins": "Admins", "clubs.events": "Events", "clubs.regs": "Registrations",
            "clubs.activeTitle": "Most Active Clubs",
            "clubs.activeSub": "Published events per club",
            "log.subtitle": "Persistent, append-only audit trail of every administrative action.",
            "log.export": "Export Log CSV", "log.search": "Search", "log.category": "Category",
            "log.id": "Log ID", "log.timestamp": "Timestamp", "log.actor": "Actor",
            "log.actionCol": "Action", "log.target": "Target", "log.outcome": "Outcome",
            "log.showing": "Showing", "log.page": "Page"
        },
        ms: {
            "nav.dashboard": "Papan Pemuka Sistem", "nav.approvals": "Persetujuan Acara",
            "nav.allEvents": "Semua Acara", "nav.users": "Pengurusan Pengguna",
            "nav.clubs": "Pengurusan Kelab", "nav.logs": "Log Audit Sistem",
            "nav.profile": "Profil Pentadbir", "nav.settings": "Tetapan",
            "nav.logout": "Log keluar", "role.chip": "Pentadbir Sistem",
            "topbar.breadcrumb": "Pentadbir Sistem",
            "action.viewDetails": "Lihat Butiran", "action.approve": "Luluskan",
            "action.reject": "Tolak", "action.revoke": "Tarik Balik",
            "action.delete": "Padam", "action.viewRegistrations": "Pendaftaran",
            "action.resetFilters": "Set Semula Tapisan", "action.cancel": "Batal",
            "action.confirm": "Sahkan", "action.close": "Kembali",
            "action.inspect": "Periksa", "action.search": "Cari",
            "status.pending": "Menunggu", "status.approved": "Diluluskan",
            "status.rejected": "Ditolak", "status.revoked": "Ditarik Balik",
            "status.deleted": "Dipadam", "status.cancelled": "Dibatalkan",
            "status.suspended": "Digantung", "status.active": "Aktif",
            "empty.none": "Tiada rekod untuk dipaparkan", "loading": "Memuatkan…",
            "error.network": "Pelayan CampusPulse tidak dapat dihubungi. Adakah ia berjalan?",
            "error.forbidden": "Halaman ini hanya untuk pentadbir sistem.",
            "logout.title": "Log keluar dari CampusPulse?",
            "logout.body": "Anda perlu log masuk semula untuk mengakses panel pentadbir.",
            "logout.confirm": "Log Keluar", "notif.title": "Pemberitahuan",
            "notif.markAll": "Tanda semua sebagai dibaca", "notif.empty": "Tiada pemberitahuan",
            "notif.unread": "belum dibaca", "notif.viewAll": "Lihat semua",
            "session.required": "Sila log masuk sebagai pentadbir sistem untuk teruskan.",
            "dash.pendingTitle": "Persetujuan Acara Menunggu",
            "dash.pendingSub": "Permintaan acara pelajar bebas yang menunggu pengesahan",
            "dash.viewAll": "Lihat Semua Acara Menunggu", "dash.chartTitle": "Pendaftaran Acara Masa",
            "dash.chartSub": "Pendaftaran pelajar bulanan merentas semua acara kampus diluluskan",
            "dash.lastSix": "6 bulan terakhir", "dash.activityTitle": "Aktiviti Terkini",
            "dash.viewLog": "Lihat Log",
            "table.eventName": "Nama acara", "table.submittedBy": "Dihantar oleh",
            "table.category": "Kategori", "table.eventDate": "Tarikh acara",
            "table.submitted": "Dihantar", "table.action": "Tindakan",
            "table.requestId": "ID Permintaan", "table.organizer": "Penganjur pelajar",
            "table.eventType": "Jenis acara", "table.capacity": "Kapasiti",
            "table.status": "Status",
            "appr.subtitle": "Semak dan urus permintaan acara pelajar bebas.",
            "allevents.subtitle": "Semua acara kampus merentas kelab dan penganjur pelajar bebas.",
            "allevents.search": "Cari", "allevents.creator": "Pencipta",
            "allevents.event": "Acara", "allevents.club": "Kelab",
            "allevents.regs": "Pendaftaran",
            "users.subtitle": "Urus akaun pelajar, pentadbir kelab dan pentadbir sistem.",
            "users.create": "Cipta Akaun Pengguna", "users.search": "Cari",
            "users.role": "Peranan", "users.email": "E-mel", "users.clubCol": "Kelab / Fakulti",
            "users.status": "Status", "users.id": "ID Pengguna", "users.name": "Nama",
            "clubs.subtitle": "Urus kelab, pentadbir mereka dan aktiviti.",
            "clubs.add": "Tambah Kelab Baru", "clubs.title": "Kelab", "clubs.club": "Kelab",
            "clubs.admins": "Pentadbir", "clubs.events": "Acara", "clubs.regs": "Pendaftaran",
            "clubs.activeTitle": "Kelab Paling Aktif",
            "clubs.activeSub": "Acara diterbitkan setiap kelab",
            "log.subtitle": "Jejak audit kekal setiap tindakan pentadbiran.",
            "log.export": "Eksport Log CSV", "log.search": "Cari", "log.category": "Kategori",
            "log.id": "ID Log", "log.timestamp": "Cap Masa", "log.actor": "Pelaku",
            "log.actionCol": "Tindakan", "log.target": "Sasaran", "log.outcome": "Hasil",
            "log.showing": "Memaparkan", "log.page": "Halaman"
        }
    };

    let lang = "en";
    let account = null;
    let unreadCount = 0;
    let ready = false;
    const listeners = [];

    function t(key) {
        const table = STRINGS[lang] || STRINGS.en;
        return table[key] || STRINGS.en[key] || key;
    }

    function node(tag, text, classes) {
        const el = document.createElement(tag);
        if (classes) el.className = classes;
        if (text != null) el.textContent = text;
        return el;
    }

    function icon(name, classes) {
        const el = node("span", name, "material-symbols-outlined" + (classes ? " " + classes : ""));
        el.setAttribute("aria-hidden", "true");
        return el;
    }

    function initials(name) {
        return String(name || "?").trim().split(/\s+/).slice(0, 2)
            .map((part) => part.charAt(0)).join("").toUpperCase();
    }

    function toast(message, kind) {
        let host = document.querySelector(".admin-toasts");
        if (!host) {
            host = node("div", null, "admin-toasts");
            host.style.cssText = "position:fixed;right:1rem;bottom:1rem;z-index:70;display:flex;flex-direction:column;gap:8px;";
            document.body.appendChild(host);
        }
        const item = node("div", message, "admin-toast toast-" + (kind || "info"));
        item.setAttribute("role", "status");
        item.style.marginBottom = "0";
        host.appendChild(item);
        setTimeout(() => item.remove(), 6000);
    }

    function friendly(err) {
        if (api.errorCode(err) === "FORBIDDEN") return t("error.forbidden");
        if (api.errorCode(err) === "AUTH_REQUIRED") {
            location.replace("/index.html#/login");
            return t("session.required");
        }
        if (api.errorCode(err) === "NETWORK_ERROR" || api.isNetworkError && api.isNetworkError(err)) {
            return t("error.network");
        }
        return (err && err.message) || "Something went wrong.";
    }

    /** Wraps an API task with button-busy state + error toast. */
    async function run(task, button) {
        if (button) button.disabled = true;
        try {
            return await task();
        } catch (err) {
            toast(friendly(err), "error");
            return undefined;
        } finally {
            if (button) button.disabled = false;
        }
    }

    // ---- modal helper ----
    function modal(title, options) {
        options = options || {};
        const overlay = node("div", null, "admin-modal");
        overlay.setAttribute("role", "dialog");
        overlay.setAttribute("aria-modal", "true");
        overlay.setAttribute("aria-label", title);
        overlay.dataset.size = options.size || "md";
        const box = node("div", null, null);
        const head = node("div", null, "flex items-start justify-between gap-gutter-md");
        const h = node("h3", title, "font-headline text-headline-md text-light-on-surface");
        head.appendChild(h);
        const close = node("button", null, "rounded-lg border border-light-outline-variant bg-light-surface-card px-3 py-1.5 font-label text-label-sm text-light-on-surface");
        close.type = "button";
        close.appendChild(icon("close", "text-[18px]"));
        close.setAttribute("aria-label", t("action.close"));
        head.appendChild(close);
        box.appendChild(head);
        const body = node("div", null, "flex flex-col gap-gutter-md");
        box.appendChild(body);
        overlay.appendChild(box);
        const dismiss = () => overlay.remove();
        close.addEventListener("click", dismiss);
        overlay.addEventListener("click", (e) => { if (e.target === overlay) dismiss(); });
        document.addEventListener("keydown", function onKey(e) {
            if (e.key === "Escape") { dismiss(); document.removeEventListener("keydown", onKey); }
        });
        document.body.appendChild(overlay);
        return { body, box, dismiss };
    }

    /** Confirm dialog returning a Promise<boolean>. */
    function confirmModal(title, message, confirmLabel) {
        return new Promise((resolve) => {
            const m = modal(title, {});
            const p = node("p", message, "font-body text-body-sm text-light-on-surface-variant");
            m.body.appendChild(p);
            const actions = node("div", null, "flex justify-end gap-gutter-md");
            const cancel = node("button", t("action.cancel"),
                "rounded-lg border border-light-outline-variant px-4 py-2 font-label text-label-md");
            cancel.type = "button";
            const ok = node("button", confirmLabel || t("action.confirm"),
                "rounded-lg bg-navy-brand text-on-navy px-4 py-2 font-label text-label-md");
            ok.type = "button";
            actions.append(cancel, ok);
            m.body.appendChild(actions);
            cancel.addEventListener("click", () => { m.dismiss(); resolve(false); });
            ok.addEventListener("click", () => { m.dismiss(); resolve(true); });
        });
    }

    /** Prompt dialog with a required textarea (rejection/deletion reasons). */
    function reasonModal(title, message, confirmLabel, placeholder) {
        return new Promise((resolve) => {
            const m = modal(title, {});
            const p = node("p", message, "font-body text-body-sm text-light-on-surface-variant");
            m.body.appendChild(p);
            const area = document.createElement("textarea");
            area.rows = 3;
            area.placeholder = placeholder || "";
            area.className = "w-full";
            const error = node("p", null, "font-label text-label-sm text-hibiscus-red");
            error.hidden = true;
            m.body.append(area, error);
            const actions = node("div", null, "flex justify-end gap-gutter-md");
            const cancel = node("button", t("action.cancel"),
                "rounded-lg border border-light-outline-variant px-4 py-2 font-label text-label-md");
            cancel.type = "button";
            const ok = node("button", confirmLabel || t("action.confirm"),
                "rounded-lg bg-hibiscus-red text-on-navy px-4 py-2 font-label text-label-md");
            ok.type = "button";
            actions.append(cancel, ok);
            m.body.appendChild(actions);
            cancel.addEventListener("click", () => { m.dismiss(); resolve(null); });
            ok.addEventListener("click", () => {
                if (!area.value.trim()) {
                    error.textContent = lang === "ms" ? "Sebab diperlukan." : "A reason is required.";
                    error.hidden = false;
                    return;
                }
                m.dismiss();
                resolve(area.value.trim());
            });
        });
    }

    // ---- shell rendering ----
    function renderShell() {
        const shell = node("div", null, "workspace-shell");
        const main = document.querySelector("main");
        const header = buildTopbar();
        const breadcrumb = node("nav", null, "workspace-breadcrumb");
        breadcrumb.setAttribute("aria-label", "Breadcrumb");
        const current = NAV.find((item) => item.key === page);
        const titleText = page === "dashboard" ? (lang === "ms" ? "Papan Pemuka" : "Dashboard")
            : current ? t(current.tid) : "";
        breadcrumb.append(node("span", t("topbar.breadcrumb")), icon("chevron_right"),
            node("span", titleText));
        const heading = node("div", null, "flex flex-col gap-gutter-xs");
        heading.append(node("h1", titleText, "workspace-page-title font-headline text-headline-lg"));
        if (page === "dashboard" && account.name) {
            const date = new Intl.DateTimeFormat(lang === "ms" ? "ms-MY" : "en-MY", {
                dateStyle: "full", timeZone: "Asia/Kuala_Lumpur"
            }).format(new Date());
            const greeting = lang === "ms" ? "Selamat kembali, " : "Welcome back, ";
            heading.append(node("p", greeting + account.name + " \u00b7 " + date,
                "font-body text-body-md text-light-on-surface-variant"));
        }
        main.prepend(heading);
        const backdrop = node("div", null, "workspace-backdrop");
        backdrop.setAttribute("aria-hidden", "true");
        for (let i = 0; i < 6; i++) backdrop.appendChild(node("div", null, "workspace-mist"));
        shell.append(backdrop, header, breadcrumb, main);
        window.addEventListener("scroll", () => {
            header.classList.toggle("workspace-header-scrolled", window.scrollY > 24);
        }, { passive: true });
        const app = document.getElementById("app") || document.body;
        app.prepend(shell);
        applyTheme();
        refreshNotifications();
    }

    function navLink(item, label) {
        const link = node("a", null, "workspace-nav-link");
        link.href = item.path;
        if (page === item.key) link.setAttribute("aria-current", "page");
        link.append(icon(item.icon, "text-[16px]"), node("span", label || t(item.tid)));
        return link;
    }

    function dropdown(label, symbol, panel) {
        const wrap = node("div", null, "workspace-menu");
        const button = node("button", null, "workspace-nav-link");
        button.type = "button";
        button.append(icon(symbol, "text-[18px]"), label ? node("span", label) : icon("expand_more", "text-[14px]"));
        if (!label) button.setAttribute("aria-label", "Appearance and colors");
        button.setAttribute("aria-expanded", "false");
        panel.classList.add("workspace-menu-panel");
        panel.hidden = true;
        function setOpen(open) {
            panel.hidden = !open;
            button.setAttribute("aria-expanded", String(open));
        }
        button.addEventListener("click", () => setOpen(panel.hidden));
        document.addEventListener("click", (event) => {
            if (!wrap.contains(event.target)) setOpen(false);
        });
        wrap.addEventListener("keydown", (event) => {
            if (event.key === "Escape" && !panel.hidden) {
                setOpen(false);
                button.focus();
            }
        });
        wrap.append(button, panel);
        return wrap;
    }

    function buildTopbar() {
        const header = node("header", null, "workspace-header");
        const brand = node("a", null, "workspace-brand font-headline text-headline-md");
        brand.href = "/admin/dashboard.html";
        const wordmark = node("span");
        wordmark.append(node("span", "Campus"), node("span", "Pulse", "text-gold-accent"));
        brand.append(icon("school", "text-gold-accent"), wordmark,
            node("span", t("role.chip"), "workspace-role-chip"));
        const nav = node("nav", null, "workspace-nav");
        nav.setAttribute("aria-label", "System admin navigation");
        const management = node("div");
        for (const item of NAV.slice(2, 5)) management.appendChild(navLink(item));
        const system = node("div");
        for (const item of NAV.slice(5, 7)) system.appendChild(navLink(item));
        nav.append(navLink(NAV[0], lang === "ms" ? "Papan Pemuka" : "Dashboard"), navLink(NAV[1]),
            dropdown(lang === "ms" ? "Pengurusan" : "Management", "manage_accounts", management),
            dropdown(lang === "ms" ? "Sistem" : "System", "shield", system), navLink(NAV[7]));
        const actions = node("div", null, "workspace-nav workspace-header-actions");
        const appearance = node("div");
        appearance.appendChild(node("strong", "Appearance & Colors"));
        const theme = node("button", "Dark Mode", "workspace-appearance-option");
        theme.type = "button";
        theme.id = "theme-toggle";
        theme.setAttribute("role", "switch");
        theme.setAttribute("aria-label", "Dark Mode");
        theme.addEventListener("click", () => run(async () => {
            await saveAppearance({ theme: CampusPulseTheme.opposite() });
        }, theme));
        appearance.appendChild(theme);
        for (const [mode, label] of [["solid", "Classic Solid"], ["gradient", "Ambient Gradient"]]) {
            const button = node("button", label, "workspace-appearance-option");
            button.type = "button";
            button.dataset.adminBackground = mode;
            button.addEventListener("click", () => run(() => saveAppearance({ backgroundMode: mode }), button));
            appearance.appendChild(button);
        }
        actions.appendChild(dropdown("", "palette", appearance));
        header.append(brand, nav);
        // notification bell + panel
        const bellWrap = node("div", null, "relative");
        const bell = node("button", null, "relative inline-flex items-center justify-center w-9 h-9 rounded-full bg-light-surface-card text-light-on-surface border border-light-outline-variant hover:bg-light-surface-subtle");
        bell.type = "button";
        bell.setAttribute("aria-label", t("notif.title"));
        bell.appendChild(icon("notifications", "text-[18px]"));
        const dot = node("span", null, "w-2 h-2 rounded-full bg-hibiscus-red");
        dot.style.cssText = "position:absolute;top:6px;right:8px;";
        dot.id = "notif-dot";
        dot.hidden = true;
        bell.appendChild(dot);
        bellWrap.appendChild(bell);
        const panel = buildNotifPanel();
        bellWrap.appendChild(panel);
        bell.addEventListener("click", () => {
            panel.hidden = !panel.hidden;
            if (!panel.hidden) refreshNotifications();
        });
        actions.appendChild(bellWrap);

        const profile = node("div");
        profile.append(navLink(NAV[6]), navLink(NAV[7]));
        const logout = node("button", null, "workspace-nav-link");
        logout.type = "button";
        logout.append(icon("logout", "text-[16px]"), node("span", t("nav.logout")));
        logout.addEventListener("click", confirmLogout);
        profile.appendChild(logout);
        actions.appendChild(dropdown(account.name || t("nav.profile"), "account_circle", profile));
        header.appendChild(actions);
        return header;
    }

    function buildNotifPanel() {
        const panel = node("div", null, "notif-panel p-gutter-md flex flex-col gap-gutter-sm");
        panel.hidden = true;
        const head = node("div", null, "flex items-center justify-between");
        head.appendChild(node("span", t("notif.title"), "font-label text-label-md text-light-on-surface"));
        const markAll = node("button", t("notif.markAll"), "font-label text-label-sm text-navy-brand hover:underline");
        markAll.type = "button";
        markAll.addEventListener("click", () => run(async () => {
            await api.put("/api/admin/notifications", { action: "readAll" });
            refreshNotifications();
        }, markAll));
        head.appendChild(markAll);
        panel.appendChild(head);
        const list = node("div", null, "flex flex-col gap-gutter-xs");
        list.id = "notif-list";
        panel.appendChild(list);
        return panel;
    }

    async function refreshNotifications() {
        const list = document.getElementById("notif-list");
        if (!list) return;
        try {
            const data = await api.get("/api/admin/notifications");
            unreadCount = data.unread;
            const dot = document.getElementById("notif-dot");
            if (dot) dot.hidden = unreadCount === 0;
            list.replaceChildren();
            if (!data.notifications.length) {
                list.appendChild(node("p", t("notif.empty"), "font-body text-body-sm text-light-on-surface-variant py-gutter-md"));
                return;
            }
            for (const n of data.notifications) {
                const row = node("div", null, "notif-item flex flex-col gap-gutter-xs rounded-lg p-gutter-md " + (n.read ? "read" : "bg-light-surface-subtle"));
                row.appendChild(node("span", n.title, "font-label text-label-md text-light-on-surface"));
                row.appendChild(node("span", n.message, "font-body text-body-sm text-light-on-surface-variant"));
                const foot = node("div", null, "flex items-center justify-between");
                foot.appendChild(node("span", n.date, "font-label text-label-sm text-light-on-surface-variant"));
                if (!n.read) {
                    const mark = node("button", t("notif.markAll"), "font-label text-label-sm text-navy-brand hover:underline");
                    mark.type = "button";
                    mark.textContent = lang === "ms" ? "Tanda dibaca" : "Mark as read";
                    mark.addEventListener("click", () => run(async () => {
                        await api.put("/api/admin/notifications", { action: "read", id: n.id });
                        refreshNotifications();
                    }, mark));
                    foot.appendChild(mark);
                }
                row.appendChild(foot);
                list.appendChild(row);
            }
        } catch (err) {
            // silent: the bell panel simply stays empty on failure
        }
    }

    async function confirmLogout() {
        const ok = await confirmModal(t("logout.title"), t("logout.body"), t("logout.confirm"));
        if (!ok) return;
        try { await api.logout(); } catch (err) { /* local clear anyway */ }
        location.replace("/index.html#/login");
    }

    // ---- theme + language ----
    function applyTheme() {
        CampusPulseTheme.restore(account.theme);
        document.documentElement.classList.toggle("reduce-motion", account.reduceMotion === "true");
        const mode = account.backgroundMode === "solid" ? "solid" : "gradient";
        document.body.classList.toggle("workspace-gradient", mode === "gradient");
        for (const option of document.querySelectorAll("[data-admin-background]")) {
            option.setAttribute("aria-pressed", String(option.dataset.adminBackground === mode));
        }
        syncThemeControls();
    }

    function syncThemeControls() {
        document.getElementById("theme-toggle")?.setAttribute("aria-checked", String(CampusPulseTheme.current === "dark"));
        for (const option of document.querySelectorAll("[data-pill-group='theme']")) {
            const selected = option.dataset.value === CampusPulseTheme.current;
            option.setAttribute("aria-pressed", String(selected));
            option.className = selected
                ? "rounded-lg bg-navy-brand text-on-navy px-3 py-1.5 font-label text-label-sm"
                : "rounded-lg bg-light-surface-card text-light-on-surface border border-light-outline-variant px-3 py-1.5 font-label text-label-sm hover:bg-light-surface-subtle";
        }
    }

    document.addEventListener("campuspulse-theme", syncThemeControls);

    function saveAppearance(changes) {
        if (changes.theme) return CampusPulseTheme.save(changes.theme, () => saveAccount(changes));
        return saveAccount(changes);
    }

    async function saveAccount(changes) {
        account = await api.put("/api/admin/account", changes);
        applyTheme();
        return account;
    }

    function applyLanguage() {
        document.documentElement.lang = lang === "ms" ? "ms" : "en";
        for (const el of document.querySelectorAll("[data-i18n]")) {
            const key = el.getAttribute("data-i18n");
            const value = t(key);
            if (value !== key) el.textContent = value;
        }
    }

    // ---- boot ----
    async function boot() {
        try {
            account = await api.get("/api/admin/account");
        } catch (err) {
            if (api.errorCode(err) === "AUTH_REQUIRED" || api.errorCode(err) === "FORBIDDEN") {
                location.replace("/index.html#/login");
                return;
            }
            if (api.errorCode(err) === "PASSWORD_CHANGE_REQUIRED") {
                location.replace("/index.html#/login");
                return;
            }
            account = { language: "en", theme: CampusPulseTheme.current };
        }
        if (account && account.mustChangePassword && page !== "settings" && page !== "profile") {
            // temporary password in use: force the change first
            location.replace("/admin/settings.html");
            return;
        }
        lang = account.language === "ms" ? "ms" : "en";
        renderShell();
        applyTheme();
        applyLanguage();
        ready = true;
        for (const fn of listeners) fn(account);
        // notify page code that the shell + account are ready
        document.dispatchEvent(new CustomEvent("admin-ready", { detail: account }));
    }

    function onPageReady(fn) {
        if (ready) fn(account);
        else listeners.push(fn);
    }

    return {
        t, node, icon, initials, toast, friendly, run,
        modal, confirmModal, reasonModal,
        refreshNotifications, applyTheme, applyLanguage, saveAppearance,
        boot, onPageReady,
        get account() { return account; },
        get language() { return lang; },
        STRINGS
    };
})();

window.AdminUI = AdminUI;
document.addEventListener("DOMContentLoaded", () => AdminUI.boot());
