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
        all("[data-bg-mode]").forEach((option) => {
            const active = option.dataset.bgMode === (mode === "solid" ? "solid" : "gradient");
            option.classList.toggle("border-navy-brand", active);
            option.classList.toggle("bg-light-surface-subtle", active);
            option.classList.toggle("border-light-outline-variant", !active);
            option.classList.toggle("bg-light-surface-card", !active);
            const check = option.querySelector("[data-bg-check]");
            if (check) check.classList.toggle("hidden", !active);
        });
    }

    function applyDarkSwitch(dark) {
        const sw = q("#dark-mode-switch");
        if (sw) {
            sw.setAttribute("aria-checked", String(dark));
            sw.classList.toggle("bg-navy-brand", dark);
            sw.classList.toggle("bg-light-outline\/50", !dark);
        }
        const knob = q("#dark-mode-knob");
        if (knob) {
            knob.classList.toggle("translate-x-4", dark);
            knob.classList.toggle("translate-x-0\.5", !dark);
        }
    }

    let preferenceSave = Promise.resolve();

    document.addEventListener("campuspulse-theme", () => {
        applyDarkSwitch(CampusPulseTheme.current === "dark");
    });

    function persistPreferences(values) {
        if (values.theme) return CampusPulseTheme.save(values.theme, () => savePreferences(values));
        return savePreferences(values);
    }

    function savePreferences(values) {
        const save = preferenceSave.then(async () => {
            state.preferences = await api.request("PUT", "/api/me/student-account", values);
            applyTheme(state.preferences.theme === "dark");
            applyDarkSwitch(CampusPulseTheme.current === "dark");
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
        const badge = q("#nav-notification-dot");
        if (badge) badge.hidden = !count;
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

    function buildBackdrop() {
        const wrap = el("div", null);
        wrap.id = "cp-ambient-backdrop";
        wrap.setAttribute("aria-hidden", "true");
        wrap.className = "hidden pointer-events-none fixed inset-0 z-0 overflow-hidden"
            + " bg-gradient-to-br from-[#C4D6FC] via-[#EAEFFC] to-[#FCE4A6]";
        const mists = [
            ["-top-24 -right-20 w-[580px] h-[580px] bg-gradient-to-br from-navy-brand/35 via-indigo-500/25 to-sky-400/25 animate-mist-4", ""],
            ["top-1/3 left-1/4 w-[460px] h-[460px] bg-gradient-to-tr from-blue-500/25 via-indigo-400/20 to-violet-400/20 animate-mist-2", ""],
            ["-bottom-24 -left-20 w-[540px] h-[540px] bg-gradient-to-tr from-gold-accent/35 via-red-400/25 to-rose-500/25 animate-mist-1", ""],
            ["bottom-1/4 right-1/4 w-[460px] h-[460px] bg-gradient-to-tr from-red-500/28 via-rose-400/25 to-amber-300/20 animate-mist-3", ""],
            ["top-1/4 -right-16 w-[440px] h-[440px] bg-gradient-to-bl from-amber-300/30 via-gold-accent/25 to-teal-300/25 animate-mist-2", ""],
            ["-top-16 left-1/4 w-[400px] h-[400px] bg-gradient-to-br from-sky-300/30 via-gold-accent/25 to-rose-400/25 animate-mist-3", ""]
        ];
        for (const [cls] of mists) {
            wrap.append(el("div", "pointer-events-none fixed rounded-full blur-3xl " + cls));
        }
        const sheen = el("div", "pointer-events-none fixed inset-0 bg-gradient-to-tr from-transparent via-white/25 to-white/55");
        sheen.id = "cp-ambient-sheen";
        wrap.append(sheen);
        return wrap;
    }

    function buildHeader(page, guide) {
        const sticky = el("div", "sticky top-0 z-30 w-full px-gutter-md sm:px-gutter-xl pt-7 pb-2 pointer-events-none");
        const header = el("header", "pointer-events-auto max-w-[1380px] mx-auto rounded-full bg-navy-brand"
            + " text-on-navy border border-navy-deep shadow-[0_8px_24px_rgba(16,33,84,0.14)]");
        const bar = el("div", "px-5 sm:px-7 py-2 flex flex-wrap lg:flex-nowrap items-center justify-between gap-gutter-md");

        // logo
        const brandBox = el("div", "flex items-center gap-gutter-sm shrink-0");
        const brand = el("a", "inline-flex items-center gap-gutter-sm font-headline text-headline-md"
            + " focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-accent rounded-sm");
        brand.href = url("home");
        brand.append(el("span", "material-symbols-outlined text-[22px] text-gold-accent", "school"));
        const word = el("span");
        const campus = el("span", "text-on-navy", "Campus");
        const pulse = el("span", "text-gold-accent", "Pulse");
        word.append(campus, pulse);
        brand.append(word);
        brandBox.append(brand);
        bar.append(brandBox);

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

        // appearance popover
        const bgWrap = el("div", "relative inline-flex items-center");
        const bgBtn = el("button", "inline-flex items-center justify-center w-8 h-8 rounded-full"
            + " text-on-navy-muted transition-colors duration-state-change ease-state-change hover:bg-navy-hover hover:text-on-navy");
        bgBtn.type = "button";
        bgBtn.id = "bg-style-btn";
        bgBtn.setAttribute("aria-expanded", "false");
        bgBtn.setAttribute("aria-label", "Appearance and colors");
        bgBtn.title = "Appearance & colors";
        bgBtn.append(el("span", "material-symbols-outlined text-[18px]", "palette"));
        bgWrap.append(bgBtn);

        const bgPop = el("div", "hidden absolute right-0 top-full mt-2 w-64 rounded-xl bg-light-surface-card"
            + " border border-light-outline-variant shadow-[0_12px_32px_rgba(16,33,84,0.16)] p-3.5 z-50 text-left");
        bgPop.id = "bg-style-popover";
        const bgHead = el("div", "flex items-center justify-between gap-2 mb-2.5");
        const bgTitle = el("span", "inline-flex items-center gap-1.5 font-label text-label-sm text-navy-brand");
        bgTitle.append(el("span", "material-symbols-outlined text-[16px] text-gold-accent", "palette"), el("span", null, "Appearance & Colors"));
        const bgClose = el("button", "text-light-on-surface-variant hover:text-light-on-surface");
        bgClose.type = "button";
        bgClose.id = "bg-style-close";
        bgClose.setAttribute("aria-label", "Close appearance options");
        bgClose.append(el("span", "material-symbols-outlined text-[16px]", "close"));
        bgHead.append(bgTitle, bgClose);
        bgPop.append(bgHead);

        const darkRow = el("div", "flex items-center justify-between gap-2 rounded-lg bg-light-surface-subtle"
            + " border border-light-outline-variant px-3 py-2 mb-2.5");
        const darkLabel = el("span", "inline-flex items-center gap-2 font-label text-label-sm text-light-on-surface");
        darkLabel.append(el("span", "material-symbols-outlined text-[16px] text-navy-brand", "dark_mode"), el("span", null, "Dark Mode"));
        const darkSwitch = el("button", "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full"
            + " bg-light-outline/50 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-accent");
        darkSwitch.type = "button";
        darkSwitch.id = "dark-mode-switch";
        darkSwitch.setAttribute("role", "switch");
        darkSwitch.setAttribute("aria-checked", "false");
        darkSwitch.setAttribute("aria-label", "Toggle dark mode");
        const darkKnob = el("span", "inline-block h-4 w-4 translate-x-0.5 rounded-full shadow transition-transform duration-150");
        darkKnob.id = "dark-mode-knob";
        darkSwitch.append(darkKnob);
        darkRow.append(darkLabel, darkSwitch);
        bgPop.append(darkRow);

        const modeBox = el("div", "flex flex-col gap-1.5");
        modeBox.append(el("span", "font-label text-[11px] uppercase tracking-wider text-light-on-surface-variant px-0.5", "Backdrop Color"));
        const modes = [
            ["solid", "#F4F6FA", "Classic Solid", "Crisp light surface"],
            ["gradient", null, "Ambient Gradient", "Soft multi-color wash"]
        ];
        for (const [mode, swatch, title, sub] of modes) {
            const option = el("button", "w-full flex items-center justify-between gap-2 rounded-lg border"
                + " border-light-outline-variant bg-light-surface-card px-3 py-2 text-left transition-colors");
            option.type = "button";
            option.dataset.bgMode = mode;
            const left = el("span", "flex items-center gap-2");
            const dot = swatch
                ? el("span", "w-4 h-4 rounded-full bg-[#F4F6FA] border border-light-outline shrink-0")
                : el("span", "w-4 h-4 rounded-full border border-light-outline shrink-0 bg-gradient-to-br from-[#183178]/50 via-[#F2C51B]/60 to-[#B8141C]/40");
            const labels = el("span");
            labels.append(el("span", "block font-label text-label-sm text-light-on-surface", title),
                el("span", "block font-body text-[11px] text-light-on-surface-variant", sub));
            left.append(dot, labels);
            const check = el("span", "material-symbols-outlined text-[16px] text-navy-brand" + (mode === "gradient" ? " hidden" : ""), "check_circle");
            check.dataset.bgCheck = mode;
            option.append(left, check);
            modeBox.append(option);
        }
        bgPop.append(modeBox);
        bgWrap.append(bgPop);
        controls.append(bgWrap);

        // quick guide popover
        if (guide) {
            const qgWrap = el("div", "relative inline-flex items-center");
            const qgBtn = el("button", "inline-flex items-center justify-center w-8 h-8 rounded-full"
                + " text-on-navy-muted transition-colors duration-state-change ease-state-change hover:bg-navy-hover hover:text-on-navy");
            qgBtn.type = "button";
            qgBtn.id = "quick-guide-btn";
            qgBtn.setAttribute("aria-expanded", "false");
            qgBtn.setAttribute("aria-label", "Quick guide");
            qgBtn.title = "Quick guide";
            qgBtn.append(el("span", "material-symbols-outlined text-[18px]", "help"));
            qgWrap.append(qgBtn);

            const qgPop = el("div", "hidden absolute right-0 top-full mt-2 w-72 rounded-xl bg-light-surface-card"
                + " border border-light-outline-variant shadow-[0_12px_32px_rgba(16,33,84,0.16)] p-4 z-50 text-left");
            qgPop.id = "quick-guide-popover";
            const qgHead = el("div", "flex items-center justify-between gap-2 mb-1.5");
            const qgTitle = el("span", "inline-flex items-center gap-1.5 font-label text-label-sm text-navy-brand");
            qgTitle.append(el("span", "material-symbols-outlined text-[16px] text-gold-accent", "lightbulb"), el("span", null, guide.title));
            const qgClose = el("button", "text-light-on-surface-variant hover:text-light-on-surface");
            qgClose.type = "button";
            qgClose.id = "quick-guide-close";
            qgClose.setAttribute("aria-label", "Close guide");
            qgClose.append(el("span", "material-symbols-outlined text-[16px]", "close"));
            qgHead.append(qgTitle, qgClose);
            qgPop.append(qgHead, el("p", "font-body text-body-sm text-light-on-surface-variant mb-2.5", guide.intro));
            const list = el("ul", "flex flex-col gap-1.5 font-body text-[12px] leading-[17px] text-light-on-surface");
            for (const tip of guide.tips) {
                const item = el("li", "flex items-start gap-1.5");
                item.append(el("span", "material-symbols-outlined text-[14px] text-navy-brand mt-0.5 shrink-0", "check_circle"),
                    el("span", null, tip));
                list.append(item);
            }
            qgPop.append(list);
            qgWrap.append(qgPop);
            controls.append(qgWrap);
        }

        // notifications bell
        const bell = el("a", "relative inline-flex items-center rounded-full text-on-navy-muted justify-center"
            + " w-8 h-8 font-label text-label-sm transition-colors duration-state-change ease-state-change hover:bg-navy-hover hover:text-on-navy");
        bell.href = url("notifications");
        bell.setAttribute("aria-label", "Notifications");
        bell.append(el("span", "material-symbols-outlined text-[18px]", "notifications"));
        const dot = el("span", "absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-gold-accent ring-2 ring-navy-brand");
        dot.id = "nav-notification-dot";
        dot.hidden = true;
        dot.setAttribute("aria-hidden", "true");
        bell.append(dot);
        controls.append(bell);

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

        // profile dropdown
        const profileWrap = el("div", "relative");
        const profileBtn = el("button", "inline-flex items-center gap-1.5 rounded-full bg-navy-deep border"
            + " border-navy-hover pl-1 pr-2.5 py-1 hover:bg-navy-hover transition-colors duration-state-change ease-state-change");
        profileBtn.type = "button";
        profileBtn.id = "profile-menu-btn";
        profileBtn.setAttribute("aria-expanded", "false");
        const avatar = el("span", "w-6 h-6 rounded-full bg-gold-accent text-on-gold inline-flex items-center"
            + " justify-center font-label text-[11px]", initialsOf(""));
        avatar.id = "profile-avatar";
        const profileName = el("span", "font-label text-label-sm text-on-navy hidden xl:inline whitespace-nowrap", "");
        profileName.id = "profile-name";
        profileBtn.append(avatar, profileName, el("span", "material-symbols-outlined text-[15px] text-on-navy-muted", "expand_more"));
        profileWrap.append(profileBtn);

        const dropdown = el("div", "hidden absolute right-0 mt-2 w-48 rounded-xl bg-light-surface-card border"
            + " border-light-outline-variant shadow-[0_12px_32px_rgba(16,33,84,0.14)] py-1.5 z-40");
        dropdown.id = "profile-dropdown";
        const menuLinks = [["my-profile", "person", "My Profile"], ["settings", "settings", "Settings"], [null, "lock", "Change Password"]];
        for (const [target, icon, label] of menuLinks) {
            if (target) {
                const link = el("a", "flex items-center gap-2 px-3.5 py-2 font-body text-body-sm"
                    + " text-light-on-surface hover:bg-light-surface-subtle");
                link.href = url(target);
                link.append(el("span", "material-symbols-outlined text-[16px]", icon), el("span", null, label));
                dropdown.append(link);
            } else {
                const link = el("a", "flex items-center gap-2 px-3.5 py-2 font-body text-body-sm"
                    + " text-light-on-surface hover:bg-light-surface-subtle");
                link.href = "#change-password";
                link.id = "nav-change-password";
                link.append(el("span", "material-symbols-outlined text-[16px]", icon), el("span", null, label));
                dropdown.append(link);
            }
        }
        dropdown.append(el("div", "my-1 border-t border-light-outline-variant"));
        const logout = el("button", "w-full text-left flex items-center gap-2 px-3.5 py-2 font-body"
            + " text-body-sm text-hibiscus-red hover:bg-hibiscus-bg");
        logout.type = "button";
        logout.id = "nav-logout";
        logout.append(el("span", "material-symbols-outlined text-[16px]", "logout"), el("span", null, "Log Out"));
        dropdown.append(logout);
        profileWrap.append(dropdown);
        controls.append(profileWrap);

        bar.append(controls);
        header.append(bar);
        sticky.append(header);
        return sticky;
    }

    function buildBreadcrumb(page, breadcrumb, actions) {
        const row = el("div", "px-gutter-lg sm:px-page-pad pt-2 pb-0");
        const inner = el("div", "max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-gutter-md");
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
        const bgBtn = q("#bg-style-btn");
        const bgPop = q("#bg-style-popover");
        const qgBtn = q("#quick-guide-btn");
        const qgPop = q("#quick-guide-popover");
        const profileBtn = q("#profile-menu-btn");
        const dropdown = q("#profile-dropdown");
        const closeAll = (keep) => {
            for (const pop of [bgPop, qgPop, dropdown]) {
                if (pop && pop !== keep && !pop.classList.contains("hidden")) {
                    pop.classList.add("hidden");
                    pop.classList.remove("cp-domino-open");
                }
            }
            for (const btn of [bgBtn, qgBtn, profileBtn]) {
                if (btn) btn.setAttribute("aria-expanded", "false");
            }
        };
        const toggle = (btn, pop) => {
            const willOpen = pop.classList.contains("hidden");
            closeAll(pop);
            pop.classList.toggle("hidden", !willOpen);
            if (willOpen && pop === dropdown) {
                pop.classList.remove("cp-domino-open");
                void pop.offsetWidth;
                pop.classList.add("cp-domino-open");
            }
            btn.setAttribute("aria-expanded", String(willOpen));
        };
        bgBtn?.addEventListener("click", (event) => { event.stopPropagation(); toggle(bgBtn, bgPop); });
        q("#bg-style-close")?.addEventListener("click", (event) => {
            event.stopPropagation();
            closeAll();
        });
        qgBtn?.addEventListener("click", (event) => { event.stopPropagation(); toggle(qgBtn, qgPop); });
        q("#quick-guide-close")?.addEventListener("click", (event) => {
            event.stopPropagation();
            closeAll();
        });
        profileBtn?.addEventListener("click", (event) => { event.stopPropagation(); toggle(profileBtn, dropdown); });
        document.addEventListener("click", () => closeAll());
        document.addEventListener("keydown", (event) => {
            if (event.key === "Escape") closeAll();
        });

        // appearance controls
        q("#dark-mode-switch")?.addEventListener("click", (event) => {
            event.stopPropagation();
            run(async () => {
                const dark = CampusPulseTheme.opposite() === "dark";
                await persistPreferences({ theme: dark ? "dark" : "light" });
            }, event.currentTarget);
        });
        all("[data-bg-mode]").forEach((option) => {
            option.addEventListener("click", (event) => {
                event.stopPropagation();
                const mode = option.dataset.bgMode;
                run(async () => {
                    await persistPreferences({ backgroundMode: mode });
                }, option);
            });
        });

        // logout + change password
        q("#nav-logout")?.addEventListener("click", () => run(async () => {
            await api.logout();
            location.replace("/#/login");
        }));
        q("#nav-change-password")?.addEventListener("click", (event) => {
            event.preventDefault();
            closeAll();
            StudentAccount.passwordDialog();
        });
    }

    function wireHeaderScroll() {
        let scrolled = false;
        const sync = () => {
            const y = window.scrollY || document.documentElement.scrollTop || 0;
            const next = scrolled ? y > 4 : y > 12;
            if (next !== scrolled) {
                scrolled = next;
                document.body.classList.toggle("cp-header-scrolled", scrolled);
            }
        };
        window.addEventListener("scroll", sync, { passive: true });
        sync();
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
            root.prepend(buildBackdrop());
            root.insertBefore(buildHeader(pageName, config.guide), root.querySelector(".relative.z-10") || main.parentElement);

            // personalise
            const initials = initialsOf(state.user.name);
            q("#profile-avatar").textContent = initials;
            q("#profile-name").textContent = state.user.name;

            // preferences -> visuals (backend truth, before content so
            // no theme flicker)
            applyTheme(state.preferences.theme === "dark");
            applyBackground(state.preferences.backgroundMode === "solid" ? "solid" : "gradient");
            applyDarkSwitch(CampusPulseTheme.current === "dark");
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
