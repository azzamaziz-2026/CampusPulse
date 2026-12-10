/* global CampusPulseAcademics */
const QuickSetupDropdowns = (() => {
    "use strict";

    // Icon names follow the v4 reference. Labels and search results come from the UM catalogue.
    const icons = {
        "Academy of Islamic Studies": "account_balance",
        "Academy of Malay Studies": "menu_book",
        "Faculty of Arts and Social Sciences": "groups",
        "Faculty of Built Environment": "architecture",
        "Faculty of Business and Economics": "trending_up",
        "Faculty of Computer Science & Information Technology (FCSIT)": "computer",
        "Faculty of Creative Arts": "palette",
        "Faculty of Dentistry": "medical_services",
        "Faculty of Education": "school",
        "Faculty of Engineering": "engineering",
        "Faculty of Languages and Linguistics": "translate",
        "Faculty of Law": "gavel",
        "Faculty of Medicine": "stethoscope",
        "Faculty of Science": "science",
        "Software Engineering": "code",
        "Artificial Intelligence": "neurology",
        "Information Systems": "hub",
        "Data Science": "analytics",
        "Computer System and Network": "lan",
        "Bachelor of Muamalat Management": "account_balance",
        "Bachelor of Shariah": "balance",
        "Bachelor of Usuluddin": "menu_book",
        "Bachelor of Malay Studies": "translate",
        "Bachelor of Malay Literature": "auto_stories",
        "Bachelor of Arts Anthropology and Sociology": "groups",
        "Bachelor of Geography": "public"
    };
    const normalize = (text) => text.trim().toLowerCase();
    let opened;

    function wire(root, getFaculty) {
        const faculty = root.dataset.combobox === "faculty";
        const input = root.querySelector('input[role="combobox"]');
        const panel = root.querySelector("[data-picker-popup]");
        const list = panel.querySelector("[data-options-list]");
        const count = panel.querySelector("[data-count-label]");
        const toggle = root.querySelector("[data-toggle-btn]");
        const clear = root.querySelector("[data-clear-btn]");
        const chevron = toggle.firstElementChild;
        const searchIcon = input.previousElementSibling;
        const rowTemplate = document.getElementById("academic-option-template");
        const customTemplate = document.querySelector('[data-combobox="major"] [data-custom-entry]');
        const custom = faculty ? customTemplate.cloneNode(true) : root.querySelector("[data-custom-entry]");
        const manual = custom.querySelector("button");
        const maximumListHeight = faculty ? 320 : 244;
        const catalogue = () => faculty ? CampusPulseAcademics.faculties : CampusPulseAcademics.programmes(getFaculty());
        let options = [];
        let current = -1;
        let filtering = false;
        let committing = false;

        // The pinned manual entry is an option inside the popup's listbox.
        panel.id = list.id;
        panel.setAttribute("role", "listbox");
        panel.setAttribute("aria-label", list.getAttribute("aria-label"));
        list.removeAttribute("id");
        list.removeAttribute("aria-label");
        list.setAttribute("role", "presentation");
        manual.setAttribute("role", "option");
        manual.id = panel.id + "-custom";
        if (faculty) list.after(custom);

        function refreshControls() {
            clear.hidden = !input.value;
            const invalid = input.getAttribute("aria-invalid") === "true";
            searchIcon.classList.toggle("text-hibiscus-red", invalid);
            toggle.classList.toggle("text-hibiscus-red", invalid);
        }

        function position() {
            const rect = input.getBoundingClientRect();
            const viewport = window.visualViewport;
            const top = viewport?.offsetTop ?? 0;
            const bottom = top + (viewport?.height ?? window.innerHeight);
            if (rect.bottom <= top || rect.top >= bottom) {
                close();
                return;
            }
            const gap = 6;
            const margin = 8;
            const viewLeft = viewport?.offsetLeft ?? 0;
            const viewWidth = viewport?.width ?? window.innerWidth;
            const width = Math.min(rect.width, Math.max(0, viewWidth - 2 * margin));
            const left = Math.min(Math.max(rect.left, viewLeft + margin), viewLeft + viewWidth - margin - width);
            const below = Math.max(0, bottom - rect.bottom - gap - margin);
            const above = Math.max(0, rect.top - top - gap - margin);

            // The popup is positioned within the combobox, which scales during stage transitions.
            const anchor = root.getBoundingClientRect();
            const scale = anchor.width / root.offsetWidth;
            panel.style.left = (left - anchor.left) / scale + "px";
            panel.style.width = width / scale + "px";
            panel.style.maxHeight = "";
            list.style.maxHeight = maximumListHeight + "px";
            const height = panel.getBoundingClientRect().height;
            const chrome = height - list.getBoundingClientRect().height;
            const placeAbove = height > below && above > below;
            const available = placeAbove ? above : below;
            list.style.maxHeight = Math.max(0, Math.min(maximumListHeight, (available - chrome) / scale)) + "px";
            panel.style.maxHeight = available / scale + "px";
            const popupTop = placeAbove ? rect.top - gap - panel.getBoundingClientRect().height : rect.bottom + gap;
            panel.style.top = (popupTop - anchor.top) / scale + "px";
        }

        function close() {
            if (panel.hidden) return;
            panel.hidden = true;
            root.dataset.open = "false";
            input.setAttribute("aria-expanded", "false");
            toggle.setAttribute("aria-expanded", "false");
            input.removeAttribute("aria-activedescendant");
            chevron.classList.remove("rotate-180");
            opened = null;
        }

        function pick(value) {
            committing = true;
            input.value = value;
            input.focus({ preventScroll: true });
            input.dispatchEvent(new Event("input", { bubbles: true }));
            close();
            committing = false;
        }

        function programLabel(label) {
            return label.match(/^Bachelor of Computer Science \((.+)\)$/)?.[1] || label;
        }

        function render() {
            const typed = normalize(input.value);
            const values = catalogue();
            const matches = values.filter((label) => !filtering || normalize(label).includes(typed));
            count.textContent = matches.length + (matches.length === 1 ? " option" : " options");
            current = -1;
            input.removeAttribute("aria-activedescendant");
            options = [];
            list.replaceChildren();
            matches.forEach((label, index) => {
                const saved = typed === normalize(label) || (!faculty && typed === normalize(programLabel(label)));
                const row = rowTemplate.content.firstElementChild.cloneNode(true);
                const option = row.firstElementChild;
                const icon = option.querySelector(".material-symbols-outlined");
                const title = option.querySelector("[data-option-label]");
                option.id = panel.id + "-option-" + index;
                option.tabIndex = -1;
                option.setAttribute("aria-selected", String(saved));
                icon.textContent = icons[programLabel(label)] || (faculty ? "school" : "menu_book");
                title.textContent = label;
                if (saved) {
                    option.classList.remove("text-light-on-surface", "hover:bg-light-surface-subtle");
                    option.classList.add("bg-navy-brand/10", "text-navy-brand");
                    icon.parentElement.classList.remove("bg-light-surface-subtle", "text-light-on-surface-variant");
                    icon.parentElement.classList.add("bg-navy-brand", "text-on-navy");
                    title.classList.replace("font-body", "font-label");
                    title.classList.replace("text-body-md", "text-label-md");
                    const check = document.createElement("span");
                    check.className = "material-symbols-outlined text-[18px] text-navy-brand shrink-0";
                    check.setAttribute("aria-hidden", "true");
                    check.style.fontVariationSettings = "'FILL' 1";
                    check.textContent = "check_circle";
                    option.append(check);
                }
                option.addEventListener("click", () => pick(label));
                options.push(option);
                list.append(row);
            });

            const hasExact = values.some((label) => typed === normalize(label) ||
                (!faculty && typed === normalize(programLabel(label))));
            const useTyped = Boolean(typed && !hasExact);
            custom.hidden = faculty && !useTyped;
            manual.dataset.value = useTyped ? input.value.trim() : "";
            manual.setAttribute("aria-selected", "false");
            if (faculty) {
                manual.querySelector("[data-custom-title]").textContent = useTyped
                    ? 'Use "' + manual.dataset.value + '"' : "Not listed? Enter your faculty";
                manual.querySelector("[data-custom-sub]").textContent = useTyped
                    ? "Add this as your custom faculty" : "Type any faculty name above to use it";
            }
            if (!custom.hidden) options.push(manual);
            list.scrollTop = 0;
        }

        function open(filter = false) {
            if (committing) return;
            if (opened && opened.close !== close) opened.close();
            opened = { root, close, position };
            filtering = filter;
            panel.hidden = false;
            root.dataset.open = "true";
            input.setAttribute("aria-expanded", "true");
            toggle.setAttribute("aria-expanded", "true");
            chevron.classList.add("rotate-180");
            render();
            position();
        }

        function move(delta) {
            if (panel.hidden) open();
            if (!options.length || panel.hidden) return;
            options[current]?.removeAttribute("data-highlighted");
            if (current < 0) current = delta > 0 ? 0 : options.length - 1;
            else current = (current + delta + options.length) % options.length;
            const option = options[current];
            option.dataset.highlighted = "";
            input.setAttribute("aria-activedescendant", option.id);
            if (list.contains(option)) {
                const row = option.getBoundingClientRect();
                const container = list.getBoundingClientRect();
                if (row.top < container.top) list.scrollTop += row.top - container.top;
                if (row.bottom > container.bottom) list.scrollTop += row.bottom - container.bottom;
            }
        }

        input.addEventListener("focus", () => { if (panel.hidden) open(); });
        input.addEventListener("click", () => { if (panel.hidden) open(); });
        input.addEventListener("input", () => {
            refreshControls();
            if (!committing) open(true);
        });
        toggle.setAttribute("aria-controls", panel.id);
        toggle.setAttribute("aria-expanded", "false");
        toggle.addEventListener("click", () => {
            if (!panel.hidden) {
                close();
                return;
            }
            input.focus({ preventScroll: true });
            if (panel.hidden) open();
        });
        clear.addEventListener("click", () => {
            input.focus({ preventScroll: true });
            input.value = "";
            input.dispatchEvent(new Event("input", { bubbles: true }));
        });
        manual.addEventListener("click", () => {
            if (manual.dataset.value) pick(manual.dataset.value);
            else {
                clear.click();
                input.focus({ preventScroll: true });
            }
        });
        panel.addEventListener("mousedown", (event) => {
            if (event.target.closest("button")) event.preventDefault();
        });
        root.addEventListener("keydown", (event) => {
            if (event.key === "Escape" && !panel.hidden) {
                event.preventDefault();
                event.stopPropagation();
                close();
            } else if (event.target === input && !event.isComposing) {
                if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                    event.preventDefault();
                    move(event.key === "ArrowDown" ? 1 : -1);
                } else if (event.key === "Enter" && !panel.hidden) {
                    event.preventDefault();
                    if (options[current]) options[current].click();
                    else close();
                }
            }
        });
        root.addEventListener("focusout", (event) => {
            if (event.relatedTarget && !root.contains(event.relatedTarget)) close();
        });
        refreshControls();
        return refreshControls;
    }

    document.addEventListener("pointerdown", (event) => {
        if (opened && !opened.root.contains(event.target)) opened.close();
    });
    window.addEventListener("resize", () => opened?.position());
    window.addEventListener("scroll", () => opened?.position());
    window.visualViewport?.addEventListener("resize", () => opened?.position());
    window.visualViewport?.addEventListener("scroll", () => opened?.position());

    return { wire, close: () => opened?.close(), position: () => opened?.position() };
})();
