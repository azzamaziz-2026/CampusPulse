/* Authentication uses the two supplied reference states and the shared API. */
(function () {
    "use strict";

    const view = document.getElementById("auth");
    const text = {
        "tab-create-label": "Daftar Akaun",
        "tab-signin-label": "Log Masuk",
        "label-fullname": "Nama Penuh",
        "label-role": "Jenis Akaun",
        "role-student-label": "Pelajar",
        "role-club-label": "Pentadbir Kelab",
        "label-email": "E-mel UM",
        "label-password": "Kata Laluan",
        "password-helper": "Cipta kata laluan CampusPulse baharu — jangan masukkan kata laluan e-mel UM anda.",
        "btn-continue": "Teruskan",
        "btn-signin": "Log Masuk",
        "privacy-note": "Log masuk menggunakan e-mel Universiti Malaya anda untuk RSVP acara atau mengurus penyenaraian kelab yang disahkan."
    };
    const studentRoutes = {
        "/events": "explore-events", "/calendar": "my-calendar",
        "/ask": "ask-eva", "/profile": "my-profile",
        "/submit-request": "submit-event-request", "/my-registrations": "my-registrations",
        "/notifications": "notifications", "/settings": "settings"
    };
    const clubRoutes = {
        "/my-events": "my-events", "/events": "my-events",
        "/create-event": "create-event", "/registrations": "registrations",
        "/profile": "club-profile", "/calendar": "club-calendar",
        "/ask": "ask-eva", "/settings": "settings"
    };
    const requestedRoute = location.hash.slice(1).split("?")[0];
    const panels = {};
    let language = document.documentElement.lang === "ms" ? "bm" : "en";
    let mode;
    let grid;
    let submitting = false;

    function openWorkspace(user) {
        CampusPulseTheme.clearEntry();
        if (user.role === "STUDENT") {
            if (user.onboardingStatus === "NOT_STARTED") {
                location.replace("/student/onboarding.html");
                return;
            }
            const eventId = requestedRoute.startsWith("/event/") && requestedRoute.slice(7);
            const page = eventId ? "event-details" : (studentRoutes[requestedRoute] || "home");
            location.replace("/student/" + page + ".html"
                + (eventId ? "?id=" + encodeURIComponent(eventId) : ""));
        } else if (user.role === "CLUB_ADMIN") {
            const eventId = requestedRoute.startsWith("/edit-event/") && requestedRoute.slice(12);
            const page = eventId ? "create-event" : (clubRoutes[requestedRoute] || "dashboard");
            location.replace("/club/" + page + ".html"
                + (eventId ? "?id=" + encodeURIComponent(eventId) : ""));
        } else if (user.role === "SYSTEM_ADMIN") {
            location.replace("/admin/dashboard.html");
        }
    }

    function languageText(english, malay) {
        return language === "bm" ? malay : english;
    }

    function setLanguage(next) {
        language = next;
        document.documentElement.lang = next === "bm" ? "ms" : "en";
        for (const [id, malay] of Object.entries(text)) {
            const element = document.getElementById(id);
            if (!element) continue;
            element.dataset.english ??= element.textContent.trim();
            element.textContent = languageText(element.dataset.english, malay);
        }
        document.getElementById("card-heading").textContent =
            document.getElementById("tab-" + mode + "-label").textContent;
        for (const code of ["en", "bm"]) {
            const button = document.getElementById("lang-" + code);
            button.dataset.referenceStyle ??= button.className;
            button.className = button.dataset.referenceStyle;
            const active = code === language;
            button.setAttribute("aria-pressed", String(active));
            if (next === "en") continue;
            const palette = ["bg-navy-brand", "dark:bg-gold-accent", "text-on-navy", "dark:text-on-gold"];
            const neutral = ["bg-white/85", "dark:bg-dark-surface-card/85", "text-light-on-surface",
                "dark:text-dark-on-surface", "border", "border-light-outline-variant",
                "dark:border-dark-outline-variant"];
            button.classList.remove(...(active ? neutral : palette));
            button.classList.add(...(active ? palette : neutral));
        }
    }

    function setRole(student) {
        const active = ["bg-light-surface-card", "dark:bg-dark-surface-card", "text-light-on-surface",
            "dark:text-dark-on-surface", "shadow-sm"];
        const inactive = ["bg-transparent", "text-light-on-surface-variant", "dark:text-dark-on-surface-variant"];
        for (const [id, selected] of [["role-student", student], ["role-club", !student]]) {
            const button = document.getElementById(id);
            button.setAttribute("aria-checked", String(selected));
            button.tabIndex = selected ? 0 : -1;
            button.classList.remove(...(selected ? inactive : active));
            button.classList.add(...(selected ? active : inactive));
        }
    }

    function announce(message, kind) {
        const status = view.querySelector(".auth-status");
        status.dataset.kind = kind;
        status.textContent = message;
        status.hidden = !message;
    }

    async function submit(event) {
        event.preventDefault();
        if (submitting) return;
        const form = event.currentTarget;
        const fields = new FormData(form);
        const create = mode === "create";
        const button = form.querySelector('[type="submit"]');
        const label = button.firstElementChild;
        announce("", "");
        submitting = true;
        button.disabled = true;
        label.textContent = create ? languageText("Creating account…", "Mendaftar akaun…")
            : languageText("Signing in…", "Sedang log masuk…");
        try {
            if (create) {
                const student = document.getElementById("role-student").getAttribute("aria-checked") === "true";
                const email = fields.get("email").trim();
                const user = await CampusPulseApi.registerAccount(fields.get("fullname").trim(),
                    email, fields.get("password"), student ? "STUDENT" : "CLUB_ADMIN",
                    CampusPulseTheme.entryAppearance());
                form.reset();
                if (user.role === "STUDENT") {
                    show("signin");
                    const login = view.querySelector('[name="signin-email"]');
                    login.value = email;
                    login.focus();
                    announce(languageText("Account created. Sign in to continue.",
                        "Akaun telah dicipta. Log masuk untuk meneruskan."), "success");
                } else {
                    openWorkspace(user);
                }
            } else {
                openWorkspace(await CampusPulseApi.login(fields.get("signin-email").trim(),
                    fields.get("signin-password"), CampusPulseTheme.entryAppearance()));
            }
        } catch (error) {
            announce(error.message, "error");
        } finally {
            submitting = false;
            button.disabled = false;
            label.textContent = languageText(label.dataset.english, text[label.id]);
        }
    }

    function bindPanel(name, content) {
        const status = document.createElement("p");
        status.className = "auth-status";
        status.role = "status";
        status.hidden = true;
        content.querySelector("article").append(status);
        content.querySelector("#panel-" + name + " form").addEventListener("submit", submit);

        const alternate = name === "signin" ? "create" : "signin";
        const alternateTab = content.querySelector("#tab-" + alternate);
        alternateTab.addEventListener("click", function () {
            if (!submitting) {
                show(alternate);
                document.getElementById("tab-" + alternate).focus();
            }
        });
        content.querySelector('[role="tablist"]').addEventListener("keydown", function (event) {
            if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
                event.preventDefault();
                alternateTab.click();
            }
        });

        content.querySelector("#theme-toggle").addEventListener("click", function () {
            if (!submitting) CampusPulseTheme.chooseEntry({ theme: CampusPulseTheme.opposite() });
        });
        for (const code of ["en", "bm"]) {
            content.querySelector("#lang-" + code).addEventListener("click", function () {
                if (!submitting) {
                    CampusPulseTheme.chooseEntry({ language: code === "bm" ? "ms" : "en" });
                    setLanguage(code);
                }
            });
        }
        if (name === "create") {
            const student = content.querySelector("#role-student");
            const club = content.querySelector("#role-club");
            club.tabIndex = -1;
            student.addEventListener("click", () => setRole(true));
            club.addEventListener("click", () => setRole(false));
            student.parentElement.addEventListener("keydown", function (event) {
                if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
                event.preventDefault();
                const selectStudent = event.target === club;
                setRole(selectStudent);
                (selectStudent ? student : club).focus();
            });
        }
    }

    function show(name) {
        grid?.abort();
        if (mode) panels[mode] = view.removeChild(view.firstElementChild);
        if (!panels[name]) {
            const template = document.getElementById(name + "-view");
            const content = template.content.firstElementChild.cloneNode(true);
            bindPanel(name, content);
            panels[name] = content;
        }
        view.append(panels[name]);
        mode = name;
        document.title = name === "signin" ? "CampusPulse — Sign In" : "CampusPulse — Welcome";
        setLanguage(language);
        announce("", "");
        grid = new AbortController();
        startAuthGrid(name === "create", grid.signal);
    }

    show(requestedRoute === "/welcome" ? "create" : "signin");
    CampusPulseApi.me().then(openWorkspace).catch(() => {
        // Guest sessions start on the selected account form.
        setLanguage(language);
    });
})();
