/* Shared workspace header markup and interaction. The Student classes remain
   the visual baseline. Role adapters supply navigation and account actions. */
"use strict";

const CampusPulseHeader = (() => {
    function el(tag, classes, text) {
        const item = document.createElement(tag);
        if (classes) item.className = classes;
        if (text != null) item.textContent = text;
        return item;
    }

    function brand(href, role) {
        const brandBox = el("div", "flex items-center gap-gutter-sm shrink-0");
        const brand = el("a", "inline-flex items-center gap-gutter-sm font-headline text-headline-md"
            + " focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-accent rounded-sm");
        brand.href = href;
        brand.append(el("span", "material-symbols-outlined text-[22px] text-gold-accent", "school"));
        const word = el("span");
        const campus = el("span", "text-on-navy", "Campus");
        const pulse = el("span", "text-gold-accent", "Pulse");
        word.append(campus, pulse);
        brand.append(word);
        brandBox.append(brand);
        if (role) brandBox.append(el("span", "workspace-role-chip", role));
        return brandBox;
    }

    function appearance() {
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
        bgBtn.dataset.headerIcon = "";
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
        return bgWrap;
    }

    function quickGuide(guide) {
        const qgWrap = el("div", "relative inline-flex items-center");
        const qgBtn = el("button", "inline-flex items-center justify-center w-8 h-8 rounded-full"
            + " text-on-navy-muted transition-colors duration-state-change ease-state-change hover:bg-navy-hover hover:text-on-navy");
        qgBtn.type = "button";
        qgBtn.dataset.headerIcon = "";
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
        return qgWrap;
    }

    function notification({ href, label = "Notifications", dotId = "nav-notification-dot" }) {
        const bell = el(href ? "a" : "button", "relative inline-flex items-center rounded-full text-on-navy-muted justify-center"
            + " w-8 h-8 font-label text-label-sm transition-colors duration-state-change ease-state-change hover:bg-navy-hover hover:text-on-navy");
        if (href) bell.href = href;
        else bell.type = "button";
        bell.setAttribute("aria-label", label);
        bell.dataset.headerIcon = "";
        bell.append(el("span", "material-symbols-outlined text-[18px]", "notifications"));
        const dot = el("span", "absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-gold-accent ring-2 ring-navy-brand");
        dot.id = dotId;
        dot.hidden = true;
        dot.setAttribute("aria-hidden", "true");
        bell.append(dot);
        return bell;
    }

    function setUnread(root, selector, count) {
        const dot = root.querySelector(selector);
        if (dot) dot.hidden = count === 0;
    }

    function profile({ name = "", initials = "?", menuLinks, student = false, logoutLabel = "Log Out", profileLabel = "Profile" }) {
        const profileWrap = el("div", "relative");
        const profileBtn = el("button", "inline-flex items-center gap-1.5 rounded-full bg-navy-deep border"
            + " border-navy-hover pl-1 pr-2.5 py-1 hover:bg-navy-hover transition-colors duration-state-change ease-state-change");
        profileBtn.type = "button";
        profileBtn.id = "profile-menu-btn";
        profileBtn.setAttribute("aria-expanded", "false");
        profileBtn.setAttribute("aria-label", profileLabel);
        const avatar = el("span", "w-6 h-6 rounded-full bg-gold-accent text-on-gold inline-flex items-center"
            + " justify-center font-label text-[11px]", initials);
        if (student) avatar.id = "profile-avatar";
        const profileName = el("span", "font-label text-label-sm text-on-navy hidden xl:inline whitespace-nowrap", name);
        if (student) profileName.id = "profile-name";
        profileBtn.append(avatar, profileName, el("span", "material-symbols-outlined text-[15px] text-on-navy-muted", "expand_more"));
        profileWrap.append(profileBtn);

        const dropdown = el("div", "hidden absolute right-0 mt-2 w-48 rounded-xl bg-light-surface-card border"
            + " border-light-outline-variant shadow-[0_12px_32px_rgba(16,33,84,0.14)] py-1.5 z-40");
        dropdown.id = "profile-dropdown";

        for (const [target, icon, label] of menuLinks) {
            if (target) {
                const link = el("a", "flex items-center gap-2 px-3.5 py-2 font-body text-body-sm"
                    + " text-light-on-surface hover:bg-light-surface-subtle");
                link.href = target;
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
        logout.append(el("span", "material-symbols-outlined text-[16px]", "logout"), el("span", null, logoutLabel));
        dropdown.append(logout);
        profileWrap.append(dropdown);
        return profileWrap;
    }


    function syncAppearance(mode) {
        const dark = CampusPulseTheme.current === "dark";
        const palette = document.querySelector(".cp-role-header #bg-style-btn");
        palette?.classList.toggle("text-gold-accent", mode !== "solid");
        palette?.classList.toggle("text-on-navy-muted", mode === "solid");
        const sw = document.querySelector("#dark-mode-switch");
        sw?.setAttribute("aria-checked", String(dark));
        sw?.classList.toggle("bg-navy-brand", dark);
        sw?.classList.toggle("bg-light-outline/50", !dark);
        const knob = document.querySelector("#dark-mode-knob");
        knob?.classList.toggle("translate-x-4", dark);
        knob?.classList.toggle("translate-x-0.5", !dark);
        for (const option of document.querySelectorAll("[data-bg-mode]")) {
            const active = option.dataset.bgMode === (mode === "solid" ? "solid" : "gradient");
            option.setAttribute("aria-pressed", String(active));
            option.classList.toggle("border-navy-brand", active);
            option.classList.toggle("bg-light-surface-subtle", active);
            option.classList.toggle("border-light-outline-variant", !active);
            option.classList.toggle("bg-light-surface-card", !active);
            option.querySelector("[data-bg-check]").classList.toggle("hidden", !active);
        }
    }

    function wire(root, { save, run, logout, changePassword, notify }) {
        const pairs = [
            ["#bg-style-btn", "#bg-style-popover", "#bg-style-close"],
            ["#quick-guide-btn", "#quick-guide-popover", "#quick-guide-close"],
            ["#profile-menu-btn", "#profile-dropdown"],
            ["[data-notification-toggle]", ".notif-panel"]
        ].map(([trigger, panel, close]) => [
            root.querySelector(trigger), root.querySelector(panel), close ? root.querySelector(close) : null
        ]).filter(([trigger, panel]) => trigger && panel);
        for (const wrap of root.querySelectorAll("[data-header-menu]")) {
            pairs.push([wrap.firstElementChild, wrap.lastElementChild, null]);
        }

        function fitPanel(panel) {
            panel.style.removeProperty("translate");
            const bounds = panel.getBoundingClientRect();
            const right = document.documentElement.clientWidth - 8;
            const offset = Math.min(0, right - bounds.right) + Math.max(0, 8 - bounds.left);
            if (offset) panel.style.translate = offset + "px 0";
        }

        function setOpen(button, panel, open) {
            panel.hidden = !open;
            panel.classList.toggle("hidden", !open);
            button.setAttribute("aria-expanded", String(open));
            panel.classList.toggle("cp-domino-open", open && panel.id === "profile-dropdown");
            if (open) fitPanel(panel);
        }

        function closeAll(except) {
            for (const [button, panel] of pairs) {
                if (panel !== except) setOpen(button, panel, false);
            }
        }

        pairs.forEach(([button, panel, close], index) => {
            if (!panel.id) panel.id = "workspace-header-panel-" + index;
            button.setAttribute("aria-controls", panel.id);
            button.addEventListener("click", () => {
                const open = button.getAttribute("aria-expanded") !== "true";
                closeAll(panel);
                setOpen(button, panel, open);
                if (open && panel.classList.contains("notif-panel")) notify?.();
            });
            close?.addEventListener("click", () => {
                setOpen(button, panel, false);
                button.focus();
            });
        });
        document.addEventListener("click", (event) => {
            if (!pairs.some(([button, panel]) => button.contains(event.target) || panel.contains(event.target))) {
                closeAll();
            }
        });
        window.addEventListener("resize", () => {
            const open = pairs.find(([button]) => button.getAttribute("aria-expanded") === "true");
            if (open) fitPanel(open[1]);
        });
        document.addEventListener("keydown", (event) => {
            if (event.key !== "Escape") return;
            const open = pairs.find(([button]) => button.getAttribute("aria-expanded") === "true");
            if (!open) return;
            closeAll();
            open[0].focus();
        });

        const theme = root.querySelector("#dark-mode-switch");
        theme.addEventListener("click", () => run(() => save({ theme: CampusPulseTheme.opposite() }), theme));
        for (const option of root.querySelectorAll("[data-bg-mode]")) {
            option.addEventListener("click", () => run(() => save({ backgroundMode: option.dataset.bgMode }), option));
        }
        root.querySelector("#nav-logout")?.addEventListener("click", () => { closeAll(); logout(); });
        root.querySelector("#nav-change-password")?.addEventListener("click", (event) => {
            event.preventDefault();
            closeAll();
            changePassword?.();
        });
    }

    function menu(label, symbol, items) {
        const wrap = el("div", "workspace-menu");
        wrap.dataset.headerMenu = "";
        const active = items.some(item => item.getAttribute("aria-current") === "page");
        const trigger = el("button", "workspace-nav-link" + (active ? " workspace-nav-active" : ""));
        trigger.type = "button";
        trigger.setAttribute("aria-expanded", "false");
        const chevron = el("span", "material-symbols-outlined text-[15px] header-menu-chevron", "expand_more");
        chevron.setAttribute("aria-hidden", "true");
        trigger.append(el("span", "material-symbols-outlined text-[16px]" + (active ? " text-gold-accent" : ""), symbol),
            el("span", null, label), chevron);
        const panel = el("div", "workspace-menu-panel hidden");
        panel.hidden = true;
        panel.append(...items);
        wrap.append(trigger, panel);
        return wrap;
    }

    const guides = {
        "club/ask-eva": {
            "title": "Ask EVA",
            "intro": "Ask EVA for club analytics summaries, scheduling conflicts, or event copy ideas.",
            "tips": [
                "Use quick prompts to draft announcements or check capacity.",
                "Ask about peak registration days for your club."
            ]
        },
        "club/analytics": {
            "title": "Club Analytics",
            "intro": "Track registration trends, category performance, and attendance across club events.",
            "tips": [
                "Compare registrations over time using the trend chart.",
                "Check top-performing event categories to plan future sessions."
            ]
        },
        "club/club-calendar": {
            "title": "Club Calendar",
            "intro": "View your club's monthly event schedule and daily agenda.",
            "tips": [
                "Hover an event card in Selected Date or Upcoming Events to see full details.",
                "Click the highlight icon to spotlight all event dates on the grid."
            ]
        },
        "club/club-profile": {
            "title": "Club Profile",
            "intro": "Update your club's public description, committee contacts, and social links.",
            "tips": [
                "Students see this info when viewing your club's events.",
                "Keep your advisor and president contact details current."
            ]
        },
        "club/create-event": {
            "title": "Create Event",
            "intro": "Create a new club event manually or paste an announcement to auto-fill with AI.",
            "tips": [
                "Paste a WhatsApp/Telegram message and click Extract with AI.",
                "Complete the 3 step cards below, then Preview or Publish."
            ]
        },
        "club/dashboard": {
            "title": "Club Dashboard",
            "intro": "Overview of PEKOM's active events, registration totals, and upcoming schedule.",
            "tips": [
                "Hover an Upcoming Club Event card to reveal Date, Time, Place, and actions.",
                "Use Registration Overview bars to spot events nearing full capacity."
            ]
        },
        "club/my-events": {
            "title": "My Events",
            "intro": "Manage all events created by your club, monitor capacity, and open participant lists.",
            "tips": [
                "Use tabs and search to filter Upcoming or Past events.",
                "Click Registrations on any card to view signed-up students."
            ]
        },
        "club/notifications": {
            "title": "Notifications",
            "intro": "Stay on top of new student registrations, capacity milestones, and system updates.",
            "tips": [
                "Filter notifications by Registrations or System Alerts.",
                "Click Mark all as read once reviewed."
            ]
        },
        "club/registrations": {
            "title": "Registrations",
            "intro": "Inspect participants, team details, and payment references for each club event.",
            "tips": [
                "Select an event from the dropdown to switch participant lists.",
                "Click View on any row to open full student and team details."
            ]
        },
        "club/settings": {
            "title": "Club Settings",
            "intro": "Manage club admin permissions, registration defaults, and notification preferences.",
            "tips": [
                "Set default approval or reminder rules for new events.",
                "Manage committee access and account security."
            ]
        },
        "admin/all-events": {
            "title": "All Events",
            "intro": "Search and moderate all published, upcoming, and past events across every student club.",
            "tips": [
                "Filter by status or faculty to quickly locate specific campus events.",
                "Inspect event capacity and flag or unpublish events if policy issues arise."
            ]
        },
        "admin/clubs": {
            "title": "Club Management",
            "intro": "Oversee registered student clubs, verify club profiles, and manage committee leads.",
            "tips": [
                "Review club verification status and active event counts at a glance.",
                "Open any club row to inspect its committee admins or update status."
            ]
        },
        "admin/dashboard": {
            "title": "System Admin Dashboard",
            "intro": "Platform-wide overview of pending approvals, active events, club health, and recent audit activity.",
            "tips": [
                "Review pending student event requests directly from the Event Approvals queue.",
                "Monitor platform registration trends and club activity across faculties."
            ]
        },
        "admin/approvals": {
            "title": "Event Approvals",
            "intro": "Review, approve, or reject student-submitted event requests before they go live on CampusPulse.",
            "tips": [
                "Click View on any request to inspect venue, capacity, and organizer details.",
                "Use Approve or Reject with feedback to notify the student organizer immediately."
            ]
        },
        "admin/profile": {
            "title": "Admin Profile",
            "intro": "Manage your System Admin account details, contact information, and security credentials.",
            "tips": [
                "Keep your institutional email and office contact up to date.",
                "Use Settings to configure notification preferences and dark mode."
            ]
        },
        "admin/settings": {
            "title": "System Settings",
            "intro": "Configure platform-wide governance rules, approval defaults, and personal admin preferences.",
            "tips": [
                "Toggle approval requirements and notification defaults for new submissions.",
                "Use Appearance options to switch between light and dark themes."
            ]
        },
        "admin/users": {
            "title": "User Management",
            "intro": "Manage student, club admin, and system admin accounts, roles, and access status.",
            "tips": [
                "Filter by role or status to audit active club administrators.",
                "Use row actions to update roles or suspend accounts when needed."
            ]
        },
        "admin/logs": {
            "title": "System Audit Log",
            "intro": "Chronological record of administrative actions, approvals, role changes, and system events.",
            "tips": [
                "Filter logs by action type or actor to trace recent changes.",
                "Review timestamps and target IDs for compliance and security audits."
            ]
        }
    };

    function workspace({ home, role, navigation, guide, bell, notifications, account, menuLinks, logoutLabel }) {
        const header = el("header", "workspace-header cp-role-header");
        const controls = el("div", "workspace-nav workspace-header-actions");
        const name = account.name || "";
        const initials = name.trim().split(/\s+/).slice(0, 2).map(word => word.charAt(0)).join("").toUpperCase();
        controls.append(appearance());
        if (guide) controls.append(quickGuide(guide));
        if (notifications) {
            const wrap = el("div", "relative");
            bell.dataset.notificationToggle = "";
            bell.setAttribute("aria-expanded", "false");
            wrap.append(bell, notifications);
            controls.append(wrap);
        } else controls.append(bell);
        controls.append(profile({ name, initials, menuLinks, logoutLabel }));
        header.append(brand(home, role), navigation, controls);
        return header;
    }

    function sticky(header, className) {
        let scrolled = false;
        function sync() {
            const next = window.scrollY > (scrolled ? 4 : 12);
            if (next === scrolled) return;
            scrolled = next;
            header.classList.toggle(className, scrolled);
        }
        window.addEventListener("scroll", sync, { passive: true });
        sync();
    }

    return { guides, setUnread, brand, appearance, quickGuide, notification, profile, syncAppearance, wire, menu, workspace, sticky };
})();
