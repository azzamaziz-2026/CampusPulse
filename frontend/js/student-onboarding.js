/* global CampusPulseApi, QuickSetupDropdowns */
(() => {
    "use strict";

    const api = CampusPulseApi;
    const endpoint = "/api/me/onboarding";
    const home = "/student/home.html";
    const panels = Object.fromEntries(Array.from(document.querySelectorAll("[data-step]"),
        (panel) => [panel.dataset.step, panel]));
    const feedback = document.querySelector("#onboarding-feedback");
    const skipDialog = document.querySelector("#skip-confirm-modal");
    const continueSetup = document.querySelector("#skip-cancel-btn");
    const confirmSkip = document.querySelector("#skip-confirm-btn");
    const skipFeedback = document.querySelector("#skip-confirm-feedback");
    const redo = new URLSearchParams(location.search).get("redo") === "1";
    const selected = new Set();
    const draft = { faculty: "", major: "", matric: "", appExperience: "NEW" };
    let step;
    let categories;
    let active = false;
    let prefilledMatric = "";
    let validationTimer;
    let validationVersion = 0;
    const pickerControls = [];

    function buttons(panel) {
        return Array.from(panel.querySelectorAll("main button"));
    }

    function button(panel, label) {
        return buttons(panel).find((item) => Array.from(item.children)
            .some((child) => child.textContent.trim() === label) || item.textContent.trim() === label);
    }

    const guides = {
        "about": {
            "title": "Quick Setup: About You",
            "intro": "Tell us your faculty, programme, and year of study to personalise CampusPulse.",
            "tips": [
                "Select your faculty first to filter matching programmes.",
                "You can skip setup anytime and update this in My Profile later."
            ]
        },
        "errors": {
            "title": "Quick Setup: Validation",
            "intro": "Required academic fields are highlighted when left empty before continuing.",
            "tips": [
                "Fill in all fields marked with * to proceed to Step 2.",
                "Use the dropdowns to pick your faculty and programme."
            ]
        },
        "experience": {
            "title": "Quick Setup: Experience",
            "intro": "Let us know how familiar you are with CampusPulse so we can tailor your start.",
            "tips": [
                "Pick the option that best matches your experience.",
                "You can still access the Quick Guide (?) on any screen."
            ]
        },
        "interests": {
            "title": "Quick Setup: Interests",
            "intro": "Choose event categories you care about to power your Home recommendations.",
            "tips": [
                "Select at least 3 interests for the best matches.",
                "You can change your interests anytime in My Profile."
            ]
        },
        "complete": {
            "title": "Setup Complete",
            "intro": "Your profile is ready and your personalised CampusPulse feed is set up.",
            "tips": [
                "Click Go to Home to start exploring recommended events.",
                "Your selected interests are already active."
            ]
        }
    };
    const tools = document.createElement("div");
    tools.className = "setup-tools cp-role-header";
    const progress = document.createElement("div");
    progress.className = "setup-progress";
    for (let i = 0; i < 3; i++) progress.append(document.createElement("span"));
    const skip = document.createElement("button");
    skip.type = "button";
    skip.className = "setup-skip bg-light-surface-card border border-light-outline-variant rounded-full font-label text-label-sm";
    skip.dataset.skipSetup = "";
    skip.textContent = "Skip setup?";
    const guide = CampusPulseHeader.quickGuide(guides.about);
    tools.append(progress, skip, CampusPulseHeader.appearance(), guide);

    function updateTools(panel, name) {
        const index = name === "experience" ? 1 : name === "interests" ? 2 : 0;
        progress.hidden = name === "complete";
        skip.hidden = name === "complete";
        progress.setAttribute("aria-label", "Step " + (index + 1) + " of 3");
        for (let i = 0; i < progress.children.length; i++) {
            progress.children[i].classList.toggle("current", i === index);
        }
        const content = CampusPulseHeader.quickGuide(guides[name]);
        const next = content.querySelector("#quick-guide-popover");
        const current = guide.querySelector("#quick-guide-popover");
        current.firstElementChild.firstElementChild.lastElementChild.textContent = guides[name].title;
        current.querySelector("p").replaceWith(next.querySelector("p"));
        current.querySelector("ul").replaceWith(next.querySelector("ul"));
        const row = panel.querySelector("[data-stage-title]").parentElement;
        row.classList.add("setup-stage-heading");
        row.append(tools);
    }

    function applyAppearance(account) {
        document.body.classList.toggle("cp-gradient-bg", account.backgroundMode === "gradient");
        CampusPulseHeader.syncAppearance(account.backgroundMode);
    }

    async function saveAppearance(changes) {
        const write = () => api.put("/api/me/student-account", changes);
        const account = changes.theme ? await CampusPulseTheme.save(changes.theme, write) : await write();
        applyAppearance(account);
    }

    const stageOrder = ["about", "errors", "experience", "interests", "complete"];
    const stageAnimations = ["step-stage-enter", "step-stage-next", "step-stage-prev"];

    function show(name, focus = true) {
        QuickSetupDropdowns.close();
        clearTimeout(validationTimer);
        validationVersion++;
        const previous = step;
        step = name;
        document.body.dataset.onboardingStep = name;
        Object.entries(panels).forEach(([key, panel]) => { panel.hidden = key !== name; });
        feedback.hidden = true;
        if (name === "about" || name === "errors") {
            renderAcademic(panels[name]);
        }
        const panel = panels[name];
        updateTools(panel, name);
        panel.classList.remove(...stageAnimations);
        const direction = !previous || name === "complete" ? 0
            : stageOrder.indexOf(name) > stageOrder.indexOf(previous) ? 1 : 2;
        panel.classList.add(stageAnimations[direction]);
        if (focus) panel.querySelector("h1").focus();
    }

    function formFields(panel) {
        return Array.from(panel.querySelectorAll("input[data-field]"));
    }

    function renderAcademic(panel) {
        formFields(panel).forEach((input) => { input.value = draft[input.dataset.field]; });
        pickerControls.forEach((refresh) => refresh());
        updatePrefill();
    }

    function updatePrefill() {
        const fromEmail = Boolean(prefilledMatric && draft.matric === prefilledMatric);
        panels.about.querySelector("[data-prefill]").hidden = !fromEmail;
        panels.about.querySelector("[data-matric-help]").textContent = fromEmail
            ? "Pre-filled from your email — you can edit it if anything looks wrong."
            : "Enter the matric number on your UM student record.";
    }

    function showFieldErrors(errors) {
        const panel = panels.errors;
        let count = 0;
        for (const input of formFields(panel)) {
            const message = errors[input.dataset.field];
            if (message) count++;
            const error = document.getElementById(input.getAttribute("aria-describedby"));
            error.hidden = !message;
            error.textContent = message || "";
            input.setAttribute("aria-invalid", String(Boolean(message)));
            input.classList.toggle("border-hibiscus-red", Boolean(message));
            input.classList.toggle("bg-hibiscus-bg/25", Boolean(message));
            input.classList.toggle("border-light-outline-variant", !message);
        }
        pickerControls.forEach((refresh) => refresh());
        panel.querySelector("[data-error-count]").textContent = count
            ? count + (count === 1 ? " field needs attention" : " fields need attention") : "";
        panel.querySelector('[role="alert"]').hidden = count === 0;
        const next = button(panel, "Next");
        next.disabled = Boolean(count);
        next.className = count ? next.dataset.disabledStyle : button(panels.about, "Next").className;
        QuickSetupDropdowns.position();
    }

    async function request(action, extra = {}) {
        return api.request("POST", endpoint, { action, mode: redo ? "redo" : "initial", ...extra });
    }

    function errorMessage(error) {
        if (api.errorCode(error) === "AUTH_REQUIRED") {
            location.replace("/#/login");
            return;
        }
        const target = skipDialog.open ? skipFeedback : feedback;
        target.textContent = error.message || "Something went wrong. Please try again.";
        target.hidden = false;
    }

    function wireSkip() {
        document.querySelectorAll("[data-skip-setup]").forEach((control) => {
            control.onclick = () => {
                if (active) return;
                QuickSetupDropdowns.close();
                skipFeedback.hidden = true;
                skipDialog.showModal();
            };
        });
        continueSetup.onclick = () => {
            if (!active) skipDialog.close();
        };
        skipDialog.addEventListener("cancel", (event) => {
            if (active) event.preventDefault();
        });
        confirmSkip.onclick = () => action(confirmSkip, async () => {
            skipFeedback.hidden = true;
            continueSetup.disabled = true;
            try {
                await request("skip");
                location.replace(home);
            } finally {
                continueSetup.disabled = false;
            }
        });
    }

    async function action(control, task) {
        if (active) return;
        active = true;
        control.disabled = true;
        feedback.hidden = true;
        try {
            await task();
        } catch (error) {
            errorMessage(error);
        } finally {
            active = false;
            control.disabled = false;
        }
    }

    function wireAcademic() {
        button(panels.errors, "Next").dataset.disabledStyle = button(panels.errors, "Next").className;
        for (const panel of [panels.about, panels.errors]) {
            const next = button(panel, "Next");
            const advance = () => action(next, async () => {
                QuickSetupDropdowns.close();
                const errors = await request("validate", draft);
                if (Object.values(errors).some(Boolean)) {
                    show("errors");
                    showFieldErrors(errors);
                    panels.errors.querySelector('[aria-invalid="true"]').focus();
                    QuickSetupDropdowns.close();
                    return;
                }
                show("experience");
            });
            const form = panel.querySelector("form");
            form.id = "onboarding-form-" + panel.dataset.step;
            next.type = "submit";
            next.setAttribute("form", form.id);
            form.addEventListener("submit", (event) => {
                event.preventDefault();
                if (!next.disabled) advance();
            });
            for (const input of formFields(panel)) {
                input.addEventListener("input", () => {
                    draft[input.dataset.field] = input.value;
                    if (input.dataset.field === "matric") updatePrefill();
                    if (step !== "errors") return;
                    const version = ++validationVersion;
                    clearTimeout(validationTimer);
                    next.disabled = true;
                    validationTimer = setTimeout(async () => {
                        try {
                            const errors = await request("validate", draft);
                            if (version === validationVersion) showFieldErrors(errors);
                        } catch (error) {
                            if (version === validationVersion) {
                                next.disabled = false;
                                errorMessage(error);
                            }
                        }
                    }, 160);
                });
            }
            for (const root of panel.querySelectorAll("[data-combobox]")) {
                pickerControls.push(QuickSetupDropdowns.wire(root, () => draft.faculty));
            }
        }
    }

    function wireExperience() {
        const panel = panels.experience;
        const cards = Array.from(panel.querySelectorAll(".exp-card"));
        const styles = cards.map((card) => card.className);
        function display() {
            cards.forEach((card, index) => {
                const pressed = draft.appExperience === (index === 0 ? "NEW" : "RETURNING");
                card.dataset.selected = String(pressed);
                card.className = styles[pressed ? 0 : 1];
                card.setAttribute("aria-pressed", String(pressed));
                card.querySelector(".exp-check").classList.toggle("text-navy-brand", pressed);
                card.querySelector(".exp-check").classList.toggle("text-transparent", !pressed);
            });
        }
        cards.forEach((card, index) => card.addEventListener("click", () => {
            draft.appExperience = index === 0 ? "NEW" : "RETURNING";
            display();
        }));
        button(panel, "Back").onclick = () => show("about");
        button(panel, "Next").onclick = () => show("interests");
        display();
    }

    function renderCompletion(account) {
        const panel = panels.complete;
        panel.querySelector("[data-student-summary]").textContent =
            [account.name, account.matric, account.faculty, account.major].filter(Boolean).join(" · ");
        const holder = panel.querySelector("[data-selected-interests]");
        const samples = Array.from(holder.children);
        holder.replaceChildren();
        const known = ["Workshop", "Competition", "Career"];
        const tags = account.interests ? account.interests.split(",") : [];
        for (const tag of tags) {
            const index = known.indexOf(tag);
            const chip = samples[Math.max(0, index)].cloneNode(true);
            if (index < 0) {
                chip.classList.remove("bg-purple-100", "text-purple-800");
                chip.classList.add("bg-light-surface-subtle", "text-navy-brand");
            }
            const card = Array.from(panels.interests.querySelectorAll(".interest-card"))
                .find((item) => item.querySelector("strong").textContent === tag);
            if (card) chip.firstElementChild.textContent = card.querySelector(".material-symbols-outlined").textContent;
            chip.lastElementChild.textContent = tag;
            holder.append(chip);
        }
        if (!tags.length) holder.textContent = "No interests selected";
        panel.querySelector("main button").onclick = () => location.replace(home);
        show("complete");
    }

    function wireInterests() {
        const panel = panels.interests;
        const cards = Array.from(panel.querySelectorAll(".interest-card"));
        function display() {
            for (const card of cards) {
                const category = card.querySelector("strong").textContent;
                card.hidden = !categories.includes(category);
                const pressed = selected.has(category);
                card.dataset.selected = String(pressed);
                card.setAttribute("aria-pressed", String(pressed));
                card.classList.toggle(card.dataset.activeBg, pressed);
                card.classList.toggle(card.dataset.activeBorder, pressed);
                card.classList.toggle("border-light-outline-variant", !pressed);
                card.classList.toggle("bg-light-surface-card", !pressed);
                const check = card.querySelector(".card-check");
                check.classList.toggle(card.dataset.checkColor, pressed);
                check.classList.toggle("text-transparent", !pressed);
            }
            panel.querySelector("#interest-count").textContent = selected.size
                ? selected.size + (selected.size === 1 ? " interest selected" : " interests selected")
                : "No interests selected";
        }
        for (const card of cards) {
            card.addEventListener("click", () => {
                const category = card.querySelector("strong").textContent;
                if (selected.has(category)) selected.delete(category);
                else selected.add(category);
                display();
            });
        }
        panel.querySelector("#select-all-btn").onclick = () => {
            categories.forEach((item) => selected.add(item));
            display();
        };
        panel.querySelector("#clear-all-btn").onclick = () => {
            selected.clear();
            display();
        };
        button(panel, "Back").onclick = () => show("experience");
        for (const [label, useInterests] of [["Skip for Now", false], ["Finish Setup", true]]) {
            const control = button(panel, label);
            control.onclick = () => action(control, async () => {
                const interests = useInterests ? categories.filter((item) => selected.has(item)).join(",") : "";
                const account = await request("complete", { ...draft, interests });
                renderCompletion(account);
            });
        }
        display();
    }

    async function start() {
        try {
            const user = await api.me();
            if (user.role !== "STUDENT") {
                location.replace("/");
                return;
            }
            const account = await api.request("GET", endpoint);
            if (!redo && account.onboardingStatus !== "NOT_STARTED") {
                location.replace(home);
                return;
            }
            categories = account.categories;
            for (const category of account.interests.split(",")) {
                if (categories.includes(category)) selected.add(category);
            }
            draft.faculty = account.faculty;
            draft.major = account.major;
            if (account.appExperience) draft.appExperience = account.appExperience;
            prefilledMatric = account.matric ? "" : account.suggestedMatric;
            draft.matric = account.matric || prefilledMatric;
            CampusPulseTheme.restore(account.theme);
            document.body.prepend(CampusPulseTheme.createBackdrop());
            panels.about.querySelector("[data-stage-title]").parentElement.append(tools);
            CampusPulseHeader.wire(tools, {
                save: saveAppearance,
                run: (task, control) => action(control, task)
            });
            document.addEventListener("campuspulse-theme", () =>
                CampusPulseHeader.syncAppearance(document.body.classList.contains("cp-gradient-bg") ? "gradient" : "solid"));
            applyAppearance(await api.get("/api/me/student-account"));
            wireSkip();
            wireAcademic();
            wireExperience();
            wireInterests();
            show("about", false);
        } catch (error) {
            errorMessage(error);
        }
    }

    for (const panel of Object.values(panels)) {
        panel.addEventListener("animationend", (event) => {
            if (event.target !== panel) return;
            panel.classList.remove(...stageAnimations);
            QuickSetupDropdowns.position();
        });
    }

    start();
})();
