/* ===================================================================
   CampusPulse Student Account V3 — shared shell.

   Renders the V3 floating navigation bar (identical to the
   design-reference markup), the animated ambient backdrop, the
   breadcrumb row and the page <main> scaffold, then boots the page
   controller registered via StudentV3.page().

   The backend stays authoritative: dark/light theme and
   solid/ambient background are stored per account through
   PUT /api/me/student-account and re-applied on every page load.
   =================================================================== */
/* global CampusPulseApi, CampusPulseAcademics, StudentAccount */
"use strict";

const StudentV3 = (() => {
    const api = CampusPulseApi;
    const q = (sel, root = document) => root.querySelector(sel);
    const all = (sel, root = document) => Array.from(root.querySelectorAll(sel));
    const el = (tag, classes, text) => {
        const node = document.createElement(tag);
        if (classes) node.className = classes;
        if (text != null) node.textContent = text;
        return node;
    };
    const timeZone = "Asia/Kuala_Lumpur";
    const today = () => new Intl.DateTimeFormat("en-CA", { timeZone }).format(new Date());
    const dateObject = (value) => new Date(value + "T12:00:00Z");
    const locale = () => (state.preferences && state.preferences.language === "ms") ? "ms-MY" : "en-MY";
    const date = (value, options = { dateStyle: "medium" }) =>
        value ? dateObject(value).toLocaleDateString(locale(), { ...options, timeZone }) : "";
    const clock = (value) => value ? new Date("2000-01-01T" + value + "+08:00")
        .toLocaleTimeString("en-MY", { hour: "numeric", minute: "2-digit", timeZone }) : "";
    const join = (...values) => values.filter(Boolean).join(" · ");
    const days = (value) => Math.round((dateObject(value) - dateObject(today())) / 86400000);
    const countdown = (value) => days(value) < 0 ? "Past event" : days(value) === 0
        ? "Today" : "Starts in " + days(value) + (days(value) === 1 ? " day" : " days");
    const shortDate = (value) => date(value, { month: "short", day: "numeric" });
    const url = (name) => "/student/" + name + ".html";
    const eventUrl = (id) => url("event-details") + "?id=" + encodeURIComponent(id);
    const reminders = { NONE: "No reminder", "1H": "1 Hour Before", "1D": "1 Day Before", "3D": "3 Days Before" };
    const categories = ["Academic Talk", "Workshop", "Competition", "Sports", "Club Activity", "Career", "Volunteering", "Community / Social"];

    // category pill colours + icons (from the reference cards)
    const categoryStyle = {
        "Academic Talk": ["bg-sky-50", "text-sky-700", "psychology"],
        "Workshop": ["bg-purple-50", "text-purple-700", "code"],
        "Competition": ["bg-orange-50", "text-orange-700", "emoji_events"],
        "Sports": ["bg-success-bg", "text-success-green", "sports_soccer"],
        "Club Activity": ["bg-pink-50", "text-pink-700", "groups"],
        "Career": ["bg-teal-50", "text-teal-700", "work"],
        "Volunteering": ["bg-gold-soft", "text-on-gold", "volunteer_activism"],
        "Community / Social": ["bg-blue-50", "text-blue-700", "volunteer_activism"]
    };
    const categoryPill = (root, category) => {
        const style = categoryStyle[category] || ["bg-gold-soft", "text-on-gold", "event"];
        const pill = el("span", "rounded-full " + style[0] + " " + style[1]
            + " px-3 py-1 font-label text-label-sm", category);
        root.append(pill);
        return style[2];
    };

    // state filled by init()
    const state = { user: null, preferences: null, unread: 0 };

    // ---------- shared feedback ----------
    function say(message, error = false) {
        let toast = q("#cp-feedback");
        if (!toast) {
            toast = el("div", "cp-feedback");
            toast.id = "cp-feedback";
            toast.setAttribute("role", "status");
            document.body.append(toast);
        }
        toast.classList.toggle("feedback-error", error);
        toast.setAttribute("role", error ? "alert" : "status");
        toast.textContent = message;
        toast.hidden = false;
        clearTimeout(toast.dismissTimer);
        toast.dismissTimer = setTimeout(() => { toast.hidden = true; }, 6500);
    }

    async function run(task, button) {
        if (button) button.disabled = true;
        try {
            return await task();
        } catch (error) {
            if (api.errorCode(error) === "AUTH_REQUIRED") location.replace("/#/login");
            else say(error.message || "Something went wrong.", true);
        } finally {
            if (button) button.disabled = false;
        }
    }

    // ---------- theme / background preferences (backend-authoritative) ----------
    function applyTheme(dark) {
        CampusPulseTheme.restore(dark ? "dark" : "light");
    }

    function applyBackground(mode) {
        document.body.classList.toggle("cp-gradient-bg", mode !== "solid");
        const button = q("#bg-style-btn");
        if (button) {
            button.classList.toggle("text-gold-accent", mode !== "solid");
            button.classList.toggle("text-on-navy-muted", mode === "solid");
        }
        CampusPulseHeader.syncAppearance(mode);
    }

    function applyDarkSwitch() {
        CampusPulseHeader.syncAppearance(state.preferences?.backgroundMode);
    }

    document.addEventListener("campuspulse-theme", applyDarkSwitch);

    let preferenceSave = Promise.resolve();

    function persistPreferences(values) {
        if (values.theme) return CampusPulseTheme.save(values.theme, () => savePreferences(values));
        return savePreferences(values);
    }

    function savePreferences(values) {
        const save = preferenceSave.then(async () => {
            state.preferences = await api.request("PUT", "/api/me/student-account", values);
            applyTheme(state.preferences.theme === "dark");
            applyDarkSwitch();
            applyBackground(state.preferences.backgroundMode);
            document.dispatchEvent(new Event("student-preferences-saved"));
            return state.preferences;
        });
        preferenceSave = save.catch(() => {});
        return save;
    }

    // ---------- unread notification badge ----------
    function updateBadge(count) {
        state.unread = count;
        CampusPulseHeader.setUnread(document, "#nav-notification-dot", count);
    }

    // ---------- V3 shell markup ----------
    const NAV = [
        ["home", "home", "Home"],
        ["explore-events", "explore", "Explore Events"],
        ["my-registrations", "confirmation_number", "My Registrations"],
        ["my-calendar", "calendar_month", "My Calendar"],
        ["submit-event-request", "post_add", "Submit Request"],
        ["ask-eva", "auto_awesome", "Ask EVA"]
    ];

    function buildHeader(page, guide) {
        const sticky = el("div", "sticky top-0 z-30 w-full px-gutter-md sm:px-gutter-xl pt-7 pb-2 pointer-events-none");
        const header = el("header", "pointer-events-auto max-w-[1380px] mx-auto rounded-full bg-navy-brand"
            + " text-on-navy border border-navy-deep shadow-[0_8px_24px_rgba(16,33,84,0.14)]");
        const bar = el("div", "px-5 sm:px-7 py-2 flex flex-wrap lg:flex-nowrap items-center justify-between gap-gutter-md");

        bar.append(CampusPulseHeader.brand(url("home")));

        // nav pills
        const nav = el("nav", "flex flex-wrap lg:flex-nowrap items-center gap-1");
        nav.setAttribute("aria-label", "Student navigation");
        for (const [name, icon, label] of NAV) {
            const link = el("a", name === page
                ? "inline-flex items-center gap-1 rounded-full bg-navy-hover text-on-navy border border-gold-accent/60 px-3 py-1.5 font-label text-label-sm whitespace-nowrap"
                : "inline-flex items-center gap-1 rounded-full text-on-navy-muted px-3 py-1.5 font-label text-label-sm"
                  + " whitespace-nowrap transition-colors duration-state-change ease-state-change hover:bg-navy-hover hover:text-on-navy");
            link.href = url(name);
            if (name === page) link.setAttribute("aria-current", "page");
            link.append(el("span", "material-symbols-outlined text-[16px]" + (name === page ? " text-gold-accent" : ""), icon), el("span", null, label));
            nav.append(link);
        }
        bar.append(nav);

        // right controls
        const controls = el("div", "flex items-center gap-1.5 shrink-0");

        controls.append(CampusPulseHeader.appearance());
        if (guide) controls.append(CampusPulseHeader.quickGuide(guide));
        controls.append(CampusPulseHeader.notification({ href: url("notifications") }));

        // settings icon
        const gear = el("a", page === "settings"
            ? "inline-flex items-center justify-center w-8 h-8 rounded-full bg-navy-hover text-gold-accent border border-gold-accent/60"
            : "inline-flex items-center justify-center w-8 h-8 rounded-full text-on-navy-muted transition-colors"
              + " duration-state-change ease-state-change hover:bg-navy-hover hover:text-on-navy");
        gear.href = url("settings");
        gear.setAttribute("aria-label", "Settings");
        if (page === "settings") gear.setAttribute("aria-current", "page");
        gear.append(el("span", "material-symbols-outlined text-[18px]", "settings"));
        controls.append(gear);

        controls.append(CampusPulseHeader.profile({
            student: true,
            menuLinks: [[url("my-profile"), "person", "My Profile"],
                [url("settings"), "settings", "Settings"], [null, "lock", "Change Password"]]
        }));

        bar.append(controls);
        header.append(bar);
        sticky.append(header);
        return sticky;
    }

    function buildBreadcrumb(page, breadcrumb, actions) {
        const row = el("div", "px-gutter-lg sm:px-page-pad pt-2 pb-0");
        const narrow = { settings: "max-w-4xl", "my-profile": "max-w-5xl",
            "ask-eva": "max-w-5xl", notifications: "max-w-5xl", home: "student-breadcrumb" };
        const inner = el("div", (narrow[page] || "max-w-6xl")
            + " mx-auto flex flex-wrap items-center justify-between gap-gutter-md");
        const nav = el("nav", "flex items-center gap-1.5 font-label text-label-sm text-light-on-surface-variant");
        nav.setAttribute("aria-label", "Breadcrumb");
        if (page === "event-details") {
            nav.append(el("span", null, "Explore Events"), el("span", "material-symbols-outlined text-[14px]", "chevron_right"));
        } else {
            nav.append(el("span", null, "Student"), el("span", "material-symbols-outlined text-[14px]", "chevron_right"));
        }
        const current = el("span", "text-navy-brand font-medium", breadcrumb);
        nav.append(current);
        inner.append(nav);
        if (actions) inner.append(actions);
        row.append(inner);
        return row;
    }

    function initialsOf(name) {
        return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0] || "").join("").toUpperCase() || "S";
    }

    // ---------- shell wiring ----------
    function wirePopovers() {
        CampusPulseHeader.wire(document.querySelector(".sticky.top-0.z-30"), {
            save: persistPreferences,
            run,
            logout: () => run(async () => {
                await api.logout();
                location.replace("/#/login");
            }),
            changePassword: () => StudentAccount.passwordDialog()
        });
    }

    function wireHeaderScroll() {
        CampusPulseHeader.sticky(document.body, "cp-header-scrolled");
    }

    // ---------- page registry ----------
    const pages = {};

    function page(name, controller) {
        pages[name] = controller;
    }

    function mainClass(widthClass) {
        return "flex-1 p-gutter-lg sm:p-page-pad flex flex-col gap-gutter-xl " + widthClass + " w-full mx-auto";
    }

    /** Boot a Student V3 page: shell + controller. */
    async function boot(config) {
        const pageName = document.body.dataset.page;
        try {
            state.user = await api.me();
            if (state.user.role !== "STUDENT") {
                location.replace("/");
                return;
            }
            if (state.user.onboardingStatus === "NOT_STARTED") {
                location.replace("/student/onboarding.html");
                return;
            }
            state.preferences = await api.request("GET", "/api/me/student-account");

            // build the V3 shell around the existing <main>
            const main = q("main");
            const root = document.getElementById("cp-page-root") || document.body.firstElementChild;
            root.prepend(CampusPulseTheme.createBackdrop());
            root.insertBefore(buildHeader(pageName, config.guide), root.querySelector(".relative.z-10") || main.parentElement);

            // personalise
            const initials = initialsOf(state.user.name);
            q("#profile-avatar").textContent = initials;
            q("#profile-name").textContent = state.user.name;

            // preferences -> visuals (backend truth, before content so
            // no theme flicker)
            applyTheme(state.preferences.theme === "dark");
            applyBackground(state.preferences.backgroundMode === "solid" ? "solid" : "gradient");
            applyDarkSwitch();
            updateBadge(state.preferences.unreadCount);

            // breadcrumb row with optional right-side actions
            const workspace = q(".relative.z-10") || main.parentElement;
            workspace.insertBefore(buildBreadcrumb(pageName, config.breadcrumb, config.actions?.()), main);

            wirePopovers();
            wireHeaderScroll();

            const controller = pages[pageName];
            if (controller) await controller({ main, state });
            document.documentElement.lang = state.preferences.language === "ms" ? "ms" : "en";
            if (state.preferences.language === "ms") StudentAccount.translateInterface();
        } catch (error) {
            if (api.errorCode(error) === "AUTH_REQUIRED") {
                location.replace("/#/login");
                return;
            }
            const main = q("main");
            if (main) {
                main.replaceChildren();
                const card = el("section", "rounded-xl bg-light-surface-card border border-light-outline-variant p-card-pad");
                card.setAttribute("role", "alert");
                card.append(el("p", "font-body text-body-md pb-gutter-md", error.message || "Could not load this page."));
                const retry = el("button", "rounded-lg border border-light-outline-variant px-4 py-2 font-label text-label-sm text-navy-brand hover:bg-light-surface-subtle", "Retry");
                retry.type = "button";
                retry.addEventListener("click", () => location.reload());
                card.append(retry);
                main.append(card);
            }
        }
    }

    return {
        api, q, all, el, page, boot, say, run, url, eventUrl, date, clock, join, days,
        countdown, shortDate, today, timeZone, reminders, categories, categoryStyle, categoryPill,
        mainClass, updateBadge, applyTheme, applyBackground, persistPreferences,
        initialsOf,
        get user() { return state.user; },
        get preferences() { return state.preferences; },
        get state() { return state; }
    };
})();

window.StudentV3 = StudentV3;
