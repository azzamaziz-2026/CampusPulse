/**
 * Centers the two supplied navy/gold account forms on the interactive
 * canvas backdrop. Authentication and registration use CampusPulseApi.
 */

/* global window, document, CampusPulseApi */

window.LoginPage = (() => {
    "use strict";

    /** Set by app.js so this page can hand control back to the shell. */
    let onAuthSuccess = null;
    let onAuthFailure = null;

    /** Copy for every language (EN/BM/ZH/TA, from the design reference). */
    const COPY = {
        en: {
            heroTitle: "Every UM campus event, in one place.",
            heroSubtitle: "Discover club workshops, RSVP in seconds, "
                + "or manage your organization's events.",
            tabSignIn: "Sign In",
            tabCreate: "Create Account",
            headingSignIn: "Sign In",
            headingCreate: "Create Account",
            email: "UM Email or User ID",
            emailPlaceholder: "aiman@siswa.um.edu.my",
            password: "Password",
            passwordPlaceholder: "Enter your password",
            signin: "Sign In",
            studentCreated: "Account created. Sign in to continue.",
            fullname: "Full Name",
            fullnamePlaceholder: "e.g. Aiman Hakim",
            role: "Account Type",
            roleStudent: "Student",
            roleClub: "Club Admin",
            createEmail: "UM Email",
            createEmailPlaceholder: "aiman@siswa.um.edu.my",
            createPassword: "Password",
            createPasswordPlaceholder: "At least 6 characters",
            createPasswordHelper: "Create a new CampusPulse password \u2014 "
                + "do not enter your UM email password.",
            cont: "Continue",
            privacy: "Sign in with your Universiti Malaya email to RSVP "
                + "for events or manage verified club listings.",
            signingIn: "Signing in\u2026",
            creating: "Creating account\u2026",
            needBoth: "Please enter both your email/user ID and password.",
            needAll: "Please fill in your name, email and password."
        },
        bm: {
            heroTitle: "Setiap acara kampus UM, di satu tempat.",
            heroSubtitle: "Terokai bengkel kelab, sahkan kehadiran dalam "
                + "sekelip mata, atau urus acara kelab anda.",
            tabSignIn: "Log Masuk",
            tabCreate: "Daftar Akaun",
            headingSignIn: "Log Masuk",
            headingCreate: "Daftar Akaun",
            email: "E-mel UM atau ID Pengguna",
            emailPlaceholder: "aiman@siswa.um.edu.my",
            password: "Kata Laluan",
            passwordPlaceholder: "Masukkan kata laluan anda",
            signin: "Log Masuk",
            studentCreated: "Akaun telah dicipta. Log masuk untuk meneruskan.",
            fullname: "Nama Penuh",
            fullnamePlaceholder: "cth. Aiman Hakim",
            role: "Jenis Akaun",
            roleStudent: "Pelajar",
            roleClub: "Pentadbir Kelab",
            createEmail: "E-mel UM",
            createEmailPlaceholder: "aiman@siswa.um.edu.my",
            createPassword: "Kata Laluan",
            createPasswordPlaceholder: "Sekurang-kurangnya 6 aksara",
            createPasswordHelper: "Cipta kata laluan CampusPulse baharu \u2014 "
                + "jangan masukkan kata laluan e-mel UM anda.",
            cont: "Teruskan",
            privacy: "Log masuk menggunakan e-mel Universiti Malaya anda "
                + "untuk RSVP acara atau mengurus penyenaraian kelab "
                + "yang disahkan.",
            signingIn: "Sedang log masuk\u2026",
            creating: "Mendaftar akaun\u2026",
            needBoth: "Sila masukkan e-mel/ID pengguna dan kata laluan anda.",
            needAll: "Sila isi nama, e-mel dan kata laluan anda."
        },
        zh: {
            heroTitle: "马大校园活动，尽在一处。",
            heroSubtitle: "探索社团工作坊、秒速报名 RSVP，或管理您的社团活动。",
            tabSignIn: "登录",
            tabCreate: "创建账户",
            headingSignIn: "登录",
            headingCreate: "创建账户",
            email: "马大邮箱或用户 ID",
            emailPlaceholder: "aiman@siswa.um.edu.my",
            password: "密码",
            passwordPlaceholder: "输入您的密码",
            signin: "登录",
            fullname: "姓名",
            fullnamePlaceholder: "例如：Aiman Hakim",
            role: "账户类型",
            roleStudent: "学生",
            roleClub: "社团管理员",
            createEmail: "马大邮箱",
            createEmailPlaceholder: "aiman@siswa.um.edu.my",
            createPassword: "密码",
            createPasswordPlaceholder: "至少 6 个字符",
            createPasswordHelper: "创建新的 CampusPulse 密码——请勿输入您的马大邮箱密码。",
            cont: "继续",
            privacy: "使用您的马来亚大学邮箱登录，即可报名活动或管理已认证的社团活动信息。",
            signingIn: "正在登录……",
            creating: "正在创建账户……",
            needBoth: "请输入邮箱/用户 ID 和密码。",
            needAll: "请填写姓名、邮箱和密码。"
        },
        ta: {
            heroTitle: "மலாயா வளாக நிகழ்வுகள் அனைத்தும் ஒரே இடத்தில்.",
            heroSubtitle: "சங்கப் பயிலரங்குகளைக் கண்டறியவும், நொடிகளில் "
                + "RSVP செய்யவும் அல்லது உங்கள் சங்க நிகழ்வுகளை நிர்வகிக்கவும்.",
            tabSignIn: "உள்நுழை",
            tabCreate: "கணக்கை உருவாக்கு",
            headingSignIn: "உள்நுழை",
            headingCreate: "கணக்கை உருவாக்கு",
            email: "UM மின்னஞ்சல் அல்லது பயனர் ID",
            emailPlaceholder: "aiman@siswa.um.edu.my",
            password: "கடவுச்சொல்",
            passwordPlaceholder: "உங்கள் கடவுச்சொல்லை உள்ளிடவும்",
            signin: "உள்நுழை",
            fullname: "முழுப் பெயர்",
            fullnamePlaceholder: "எ.கா. Aiman Hakim",
            role: "கணக்கு வகை",
            roleStudent: "மாணவர்",
            roleClub: "சங்க நிர்வாகி",
            createEmail: "UM மின்னஞ்சல்",
            createEmailPlaceholder: "aiman@siswa.um.edu.my",
            createPassword: "கடவுச்சொல்",
            createPasswordPlaceholder: "குறைந்தது 6 எழுத்துகள்",
            createPasswordHelper: "புதிய CampusPulse கடவுச்சொல்லை உருவாக்கவும் \u2014 "
                + "உங்கள் UM மின்னஞ்சல் கடவுச்சொல்லை உள்ளிடாதீர்கள்.",
            cont: "தொடரவும்",
            privacy: "நிகழ்வுகளுக்கு RSVP செய்ய அல்லது சரிபார்க்கப்பட்ட சங்கப் "
                + "பட்டியல்களை நிர்வகிக்க உங்கள் மலாயா பல்கலைக்கழக "
                + "மின்னஞ்சலில் உள்நுழையவும்.",
            signingIn: "உள்நுழைகிறது\u2026",
            creating: "கணக்கை உருவாக்குகிறது\u2026",
            needBoth: "மின்னஞ்சல்/பயனர் ID மற்றும் கடவுச்சொல்லை உள்ளிடவும்.",
            needAll: "பெயர், மின்னஞ்சல் மற்றும் கடவுச்சொல்லை நிரப்பவும்."
        }
    };

    const LANGS = ["en", "bm", "zh", "ta"];
    const LANG_LABEL = { en: "EN", bm: "BM", zh: "ZH", ta: "TA" };

    /** Current state of this page. */
    let lang = "en";
    let mode = "signin";       // "signin" | "create"
    let role = "STUDENT";      // selected account type in Create mode

    // ---- small DOM helpers (XSS-safe: textContent only) ----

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

    function t(id) {
        return COPY[lang][id];
    }

    // ---- server messages (must survive language switches) ----

    let serverMessage = null;   // error text from the last failed request

    function showError(message) {
        serverMessage = message;
        const box = document.getElementById("login-alert");
        if (!box) {
            return;
        }
        box.replaceChildren();
        const alertEl = el("div", "alert alert-error", message);
        alertEl.setAttribute("role", "alert");
        box.appendChild(alertEl);
    }

    function clearError() {
        serverMessage = null;
        const box = document.getElementById("login-alert");
        if (box) {
            box.replaceChildren();
        }
    }

    // =================================================================
    // rendering
    // =================================================================

    function render() {
        const app = document.getElementById("app");
        app.replaceChildren();

        const layout = el("div", "login-page");
        layout.appendChild(buildCardPanel());
        app.appendChild(layout);
        startProximityGrid(layout.querySelector("canvas"));

        applyLanguage();
        applyMode();
        applyRole();
        if (serverMessage) {
            showError(serverMessage);
        }
    }

    function buildBrand() {
        const brand = el("a", "login-brand");
        brand.href = "/";
        const mark = el("span", "login-brand-mark material-symbols-outlined",
            "school");
        mark.setAttribute("aria-hidden", "true");
        const name = el("span", "login-brand-name");
        name.appendChild(el("span", "login-brand-campus", "Campus"));
        name.appendChild(el("span", "login-brand-pulse", "Pulse"));
        brand.appendChild(mark);
        brand.appendChild(name);
        return brand;
    }

    function startProximityGrid(canvas) {
        const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const layout = canvas.closest(".login-page");
        var pointer = { x: -9999, y: -9999, active: false };
        var points = [];
        var width = 0;
        var height = 0;

        function buildGrid() {
          const spacing = layout.classList.contains("login-welcome") ? 22 : 38;
          var rect = canvas.getBoundingClientRect();
          var dpr = Math.min(window.devicePixelRatio || 1, 2);
          width = rect.width;
          height = rect.height;
          canvas.width = Math.max(1, Math.floor(width * dpr));
          canvas.height = Math.max(1, Math.floor(height * dpr));
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

          points = [];
          var cols = Math.ceil(width / spacing) + 1;
          var rows = Math.ceil(height / spacing) + 1;
          var offsetX = (width - (cols - 1) * spacing) / 2;
          var offsetY = (height - (rows - 1) * spacing) / 2;

          for (var r = 0; r < rows; r++) {
            for (var c = 0; c < cols; c++) {
              points.push({
                x: offsetX + c * spacing,
                y: offsetY + r * spacing,
                scale: 1,
                alpha: 0
              });
            }
          }
        }

        function paint() {
          const radius = layout.classList.contains("login-welcome") ? 145 : 155;
          ctx.clearRect(0, 0, width, height);
          var isDark = CampusPulseTheme.current === "dark";
          var baseR = isDark ? 200 : 24;
          var baseG = isDark ? 211 : 49;
          var baseB = isDark ? 236 : 120;
          var activeR = isDark ? 242 : 24;
          var activeG = isDark ? 197 : 49;
          var activeB = isDark ? 27 : 120;

          for (var i = 0; i < points.length; i++) {
            var p = points[i];
            var targetScale = 1;
            var targetGlow = 0;

            if (pointer.active) {
              var dx = p.x - pointer.x;
              var dy = p.y - pointer.y;
              var dist = Math.sqrt(dx * dx + dy * dy);
              if (dist < radius) {
                var t = 1 - dist / radius;
                var eased = t * t * (3 - 2 * t);
                targetScale = 1 + eased * 1.45;
                targetGlow = eased;
              }
            }

            p.scale += (targetScale - p.scale) * 0.16;
            p.alpha += (targetGlow - p.alpha) * 0.16;

            var arm = 4 * p.scale;
            var opacity = 0.16 + p.alpha * 0.72;
            var rCol = Math.round(baseR + (activeR - baseR) * p.alpha);
            var gCol = Math.round(baseG + (activeG - baseG) * p.alpha);
            var bCol = Math.round(baseB + (activeB - baseB) * p.alpha);

            ctx.strokeStyle = 'rgba(' + rCol + ',' + gCol + ',' + bCol + ',' + opacity.toFixed(3) + ')';
            ctx.lineWidth = 1.25 + p.alpha * 0.9;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(p.x - arm, p.y);
            ctx.lineTo(p.x + arm, p.y);
            ctx.moveTo(p.x, p.y - arm);
            ctx.lineTo(p.x, p.y + arm);
            ctx.stroke();
          }


        }

        canvas.parentElement.addEventListener('pointermove', function (e) {
          var rect = canvas.getBoundingClientRect();
          pointer.x = e.clientX - rect.left;
          pointer.y = e.clientY - rect.top;
          pointer.active = true;
        });

        canvas.parentElement.addEventListener('pointerleave', function () {
          pointer.active = false;
        });

        function drawFrame() {
            if (!canvas.isConnected) {
                resize.disconnect();
                modes.disconnect();
                return;
            }
            paint();
            if (!motion.matches) window.requestAnimationFrame(drawFrame);
        }

        function refreshGrid() {
            buildGrid();
            paint();
        }
        const resize = new ResizeObserver(refreshGrid);
        resize.observe(canvas);
        const modes = new MutationObserver(refreshGrid);
        modes.observe(layout, { attributes: true, attributeFilter: ["class"] });
        modes.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
        refreshGrid();
        if (!motion.matches) window.requestAnimationFrame(drawFrame);
    }

    /** Utility bar (theme + language) and the auth card. */
    function buildCardPanel() {
        const panel = el("main", "login-main");
        const backdrop = el("div", "login-backdrop");
        backdrop.setAttribute("aria-hidden", "true");
        for (const shape of ["navy-top", "navy-middle", "gold-bottom"]) {
            backdrop.appendChild(el("div", "login-glow " + shape));
        }
        backdrop.appendChild(el("canvas", "login-grid"));
        const ribbon = el("div", "login-ribbon");
        const track = el("div", "login-ribbon-track");
        for (let copy = 0; copy < 2; copy++) {
            const group = el("div", "login-ribbon-group");
            for (let item = 0; item < 4; item++) {
                group.append(el("span", null, "All Your Campus Events in One Place"),
                    el("span", "login-ribbon-dot", "\u2022"));
            }
            track.appendChild(group);
        }
        ribbon.appendChild(track);
        backdrop.appendChild(ribbon);
        panel.appendChild(backdrop);

        const bar = el("div", "login-utility");
        const themeBtn = el("button", "login-icon-btn material-symbols-outlined",
            CampusPulseTheme.current === "dark" ? "light_mode" : "bedtime");
        themeBtn.setAttribute("type", "button");
        themeBtn.setAttribute("id", "login-theme-toggle");
        themeBtn.setAttribute("aria-label", "Toggle dark mode");
        themeBtn.setAttribute("aria-pressed", String(CampusPulseTheme.current === "dark"));
        themeBtn.addEventListener("click", () => {
            CampusPulseTheme.chooseGuest(CampusPulseTheme.opposite());
            themeBtn.textContent = CampusPulseTheme.current === "dark" ? "light_mode" : "bedtime";
            themeBtn.setAttribute("aria-pressed", String(CampusPulseTheme.current === "dark"));
        });
        bar.appendChild(themeBtn);

        const langGroup = el("div", "login-langs");
        langGroup.setAttribute("role", "group");
        langGroup.setAttribute("aria-label", "Language selection");
        for (const code of LANGS) {
            const btn = el("button", "login-lang-btn", LANG_LABEL[code]);
            btn.setAttribute("type", "button");
            btn.setAttribute("data-lang", code);
            btn.setAttribute("aria-pressed", code === lang ? "true" : "false");
            btn.addEventListener("click", () => {
                lang = code;
                applyLanguage();
                updateLangButtons();
            });
            langGroup.appendChild(btn);
        }
        bar.appendChild(langGroup);
        const header = el("header", "login-header");
        header.append(buildBrand(), bar);
        panel.appendChild(header);

        const card = el("article", "login-card");
        const heading = el("h2", "login-card-heading", t("headingSignIn"));
        heading.setAttribute("id", "login-card-heading");
        card.appendChild(heading);

        // --- tabs ---
        const tabs = el("div", "login-tabs");
        tabs.setAttribute("role", "tablist");
        tabs.setAttribute("aria-label", "Account mode");
        const tabCreate = el("button", "login-tab", t("tabCreate"));
        tabCreate.setAttribute("role", "tab");
        tabCreate.setAttribute("id", "login-tab-create");
        tabCreate.setAttribute("aria-selected", "false");
        tabCreate.setAttribute("aria-controls", "login-panel-create");
        tabCreate.addEventListener("click", () => setMode("create"));
        const tabSignIn = el("button", "login-tab", t("tabSignIn"));
        tabSignIn.setAttribute("role", "tab");
        tabSignIn.setAttribute("id", "login-tab-signin");
        tabSignIn.setAttribute("aria-selected", "true");
        tabSignIn.setAttribute("aria-controls", "login-panel-signin");
        tabSignIn.addEventListener("click", () => setMode("signin"));
        tabs.appendChild(tabCreate);
        tabs.appendChild(tabSignIn);
        card.appendChild(tabs);

        const alertBox = el("div", "login-alert-box");
        alertBox.setAttribute("id", "login-alert");
        card.appendChild(alertBox);

        card.appendChild(buildSignInPanel());
        card.appendChild(buildCreatePanel());

        card.appendChild(el("p", "login-privacy", t("privacy")));
        panel.appendChild(card);
        return panel;
    }

    function buildSignInPanel() {
        const panel = el("div", "login-panel");
        panel.setAttribute("role", "tabpanel");
        panel.setAttribute("id", "login-panel-signin");
        panel.setAttribute("aria-labelledby", "login-tab-signin");

        const form = el("form", "login-form");
        form.setAttribute("novalidate", "novalidate");

        const emailField = el("div", "field");
        const emailLabel = el("label", null, t("email"));
        emailLabel.setAttribute("for", "login-id");
        emailField.appendChild(emailLabel);
        const emailInput = el("input", "input");
        emailInput.setAttribute("id", "login-id");
        emailInput.setAttribute("name", "id");
        emailInput.setAttribute("type", "text");
        emailInput.setAttribute("autocomplete", "username");
        emailInput.setAttribute("placeholder", t("emailPlaceholder"));
        emailInput.addEventListener("input", clearError);
        emailField.appendChild(emailInput);
        form.appendChild(emailField);

        const pwField = el("div", "field");
        const pwLabel = el("label", null, t("password"));
        pwLabel.setAttribute("for", "login-password");
        pwField.appendChild(pwLabel);
        const pwRow = el("div", "password-row");
        const pwInput = el("input", "input");
        pwInput.setAttribute("id", "login-password");
        pwInput.setAttribute("name", "password");
        pwInput.setAttribute("type", "password");
        pwInput.setAttribute("autocomplete", "current-password");
        pwInput.setAttribute("placeholder", t("passwordPlaceholder"));
        pwInput.addEventListener("input", clearError);
        pwRow.appendChild(pwInput);
        pwRow.appendChild(buildPasswordToggle(pwInput));
        pwField.appendChild(pwRow);
        form.appendChild(pwField);

        const submit = el("button", "btn btn-gold");
        submit.setAttribute("type", "submit");
        submit.setAttribute("id", "login-submit");
        submit.appendChild(el("span", "btn-label", t("signin")));
        submit.appendChild(buildIcon("arrow_forward"));
        form.appendChild(submit);

        form.addEventListener("submit", (event) => doSignIn(event, form, submit));
        panel.appendChild(form);
        return panel;
    }

    function buildCreatePanel() {
        const panel = el("div", "login-panel");
        panel.setAttribute("role", "tabpanel");
        panel.setAttribute("id", "login-panel-create");
        panel.setAttribute("aria-labelledby", "login-tab-create");
        panel.classList.add("hidden");

        const form = el("form", "login-form");
        form.setAttribute("novalidate", "novalidate");

        const nameField = el("div", "field");
        const nameLabel = el("label", null, t("fullname"));
        nameLabel.setAttribute("for", "login-fullname");
        nameField.appendChild(nameLabel);
        const nameInput = el("input", "input");
        nameInput.setAttribute("id", "login-fullname");
        nameInput.setAttribute("name", "fullname");
        nameInput.setAttribute("type", "text");
        nameInput.setAttribute("autocomplete", "name");
        nameInput.setAttribute("placeholder", t("fullnamePlaceholder"));
        nameInput.addEventListener("input", clearError);
        nameField.appendChild(nameInput);
        form.appendChild(nameField);

        const roleField = el("div", "field");
        roleField.appendChild(el("label", null, t("role")));
        const roleGroup = el("div", "login-roles");
        roleGroup.setAttribute("role", "radiogroup");
        roleGroup.setAttribute("aria-label", "Account type");
        const roleStudent = el("button", "login-role-btn", t("roleStudent"));
        roleStudent.setAttribute("type", "button");
        roleStudent.setAttribute("id", "login-role-student");
        roleStudent.setAttribute("role", "radio");
        roleStudent.addEventListener("click", () => setRole("STUDENT"));
        const roleClub = el("button", "login-role-btn", t("roleClub"));
        roleClub.setAttribute("type", "button");
        roleClub.setAttribute("id", "login-role-club");
        roleClub.setAttribute("role", "radio");
        roleClub.addEventListener("click", () => setRole("CLUB_ADMIN"));
        roleGroup.appendChild(roleStudent);
        roleGroup.appendChild(roleClub);
        roleField.appendChild(roleGroup);
        form.appendChild(roleField);

        const emailField = el("div", "field");
        const emailLabel = el("label", null, t("createEmail"));
        emailLabel.setAttribute("for", "login-create-email");
        emailField.appendChild(emailLabel);
        const emailInput = el("input", "input");
        emailInput.setAttribute("id", "login-create-email");
        emailInput.setAttribute("name", "email");
        emailInput.setAttribute("type", "email");
        emailInput.setAttribute("autocomplete", "email");
        emailInput.setAttribute("placeholder", t("createEmailPlaceholder"));
        emailInput.addEventListener("input", clearError);
        emailField.appendChild(emailInput);
        form.appendChild(emailField);

        const pwField = el("div", "field");
        const pwLabel = el("label", null, t("createPassword"));
        pwLabel.setAttribute("for", "login-create-password");
        pwField.appendChild(pwLabel);
        const pwRow = el("div", "password-row");
        const pwInput = el("input", "input");
        pwInput.setAttribute("id", "login-create-password");
        pwInput.setAttribute("name", "password");
        pwInput.setAttribute("type", "password");
        pwInput.setAttribute("autocomplete", "new-password");
        pwInput.setAttribute("placeholder", t("createPasswordPlaceholder"));
        pwInput.addEventListener("input", clearError);
        pwRow.appendChild(pwInput);
        pwRow.appendChild(buildPasswordToggle(pwInput));
        pwField.appendChild(pwRow);
        pwField.appendChild(el("div", "field-hint", t("createPasswordHelper")));
        form.appendChild(pwField);

        const submit = el("button", "btn btn-gold");
        submit.setAttribute("type", "submit");
        submit.setAttribute("id", "create-submit");
        submit.appendChild(el("span", "btn-label", t("cont")));
        submit.appendChild(buildIcon("arrow_forward"));
        form.appendChild(submit);

        form.addEventListener("submit", (event) => doCreate(event, form, submit));
        panel.appendChild(form);
        return panel;
    }

    /** A Material Symbols Outlined icon span (e.g. arrow_forward). */
    function buildIcon(name) {
        const icon = el("span", "btn-icon material-symbols-outlined", name);
        icon.setAttribute("aria-hidden", "true");
        return icon;
    }

    /**
     * Changes a CTA button's text label while keeping its trailing
     * arrow icon intact (the label span always comes first).
     */
    function setBtnLabel(button, text) {
        const label = button.querySelector(".btn-label");
        if (label) {
            label.textContent = text;
        } else {
            button.insertBefore(el("span", "btn-label", text),
                button.firstChild);
        }
    }

    /**
     * Inline password visibility toggle: a small icon button inside
     * the input (visibility / visibility_off), keyboard accessible.
     */
    function buildPasswordToggle(input) {
        const toggle = el("button", "login-password-toggle material-symbols-outlined",
            "visibility");
        toggle.setAttribute("type", "button");
        toggle.setAttribute("aria-label", "Show password");
        toggle.setAttribute("aria-pressed", "false");
        toggle.addEventListener("click", () => {
            const hidden = input.getAttribute("type") === "password";
            input.setAttribute("type", hidden ? "text" : "password");
            toggle.textContent = hidden ? "visibility_off" : "visibility";
            toggle.setAttribute("aria-label",
                hidden ? "Hide password" : "Show password");
            toggle.setAttribute("aria-pressed", hidden ? "true" : "false");
            input.focus();
        });
        return toggle;
    }

    // ---- state application ----

    function setMode(newMode) {
        if (mode === newMode) {
            return;
        }
        mode = newMode;
        clearError();
        applyMode();
        applyLanguage();
    }

    function applyMode() {
        const tabCreate = document.getElementById("login-tab-create");
        const tabSignIn = document.getElementById("login-tab-signin");
        const panelCreate = document.getElementById("login-panel-create");
        const panelSignIn = document.getElementById("login-panel-signin");
        if (!tabCreate || !tabSignIn || !panelCreate || !panelSignIn) {
            return;
        }
        const isCreate = mode === "create";
        document.querySelector(".login-page").classList.toggle("login-welcome", isCreate);
        tabCreate.classList.toggle("active", isCreate);
        tabCreate.setAttribute("aria-selected", isCreate ? "true" : "false");
        tabCreate.setAttribute("tabindex", isCreate ? "0" : "-1");
        tabSignIn.classList.toggle("active", !isCreate);
        tabSignIn.setAttribute("aria-selected", isCreate ? "false" : "true");
        tabSignIn.setAttribute("tabindex", isCreate ? "-1" : "0");
        panelCreate.classList.toggle("hidden", !isCreate);
        panelSignIn.classList.toggle("hidden", isCreate);
        const heading = document.getElementById("login-card-heading");
        if (heading) {
            heading.textContent = isCreate ? t("headingCreate") : t("headingSignIn");
        }
    }

    function setRole(newRole) {
        if (role === newRole) {
            return;
        }
        role = newRole;
        applyRole();
    }

    function applyRole() {
        const student = document.getElementById("login-role-student");
        const club = document.getElementById("login-role-club");
        if (!student || !club) {
            return;
        }
        student.classList.toggle("active", role === "STUDENT");
        student.setAttribute("aria-checked", role === "STUDENT" ? "true" : "false");
        club.classList.toggle("active", role === "CLUB_ADMIN");
        club.setAttribute("aria-checked", role === "CLUB_ADMIN" ? "true" : "false");
    }

    function updateLangButtons() {
        const buttons = document.querySelectorAll(".login-lang-btn");
        for (let i = 0; i < buttons.length; i++) {
            const isActive = buttons[i].getAttribute("data-lang") === lang;
            buttons[i].classList.toggle("active", isActive);
            buttons[i].setAttribute("aria-pressed", isActive ? "true" : "false");
        }
    }

    /** Re-renders all translated text in place (keeps typed values). */
    function applyLanguage() {
        const map = [
            ["#login-card-heading", mode === "create" ? "headingCreate" : "headingSignIn"],
            ["#login-tab-create", "tabCreate"],
            ["#login-tab-signin", "tabSignIn"]
        ];
        for (const [selector, key] of map) {
            const node = document.querySelector(selector);
            if (node) {
                node.textContent = t(key);
            }
        }
        // sign-in labels
        const idLabel = document.querySelector('label[for="login-id"]');
        if (idLabel) {
            idLabel.textContent = t("email");
        }
        const idInput = document.getElementById("login-id");
        if (idInput) {
            idInput.setAttribute("placeholder", t("emailPlaceholder"));
        }
        const pwLabel = document.querySelector('label[for="login-password"]');
        if (pwLabel) {
            pwLabel.textContent = t("password");
        }
        const pwInput = document.getElementById("login-password");
        if (pwInput) {
            pwInput.setAttribute("placeholder", t("passwordPlaceholder"));
        }
        const signInBtn = document.getElementById("login-submit");
        if (signInBtn) {
            setBtnLabel(signInBtn, t("signin"));
        }
        // create labels
        const nameLabel = document.querySelector('label[for="login-fullname"]');
        if (nameLabel) {
            nameLabel.textContent = t("fullname");
        }
        const nameInput = document.getElementById("login-fullname");
        if (nameInput) {
            nameInput.setAttribute("placeholder", t("fullnamePlaceholder"));
        }
        const roleLabel = document.getElementById("login-role-label");
        const roleStudent = document.getElementById("login-role-student");
        const roleClub = document.getElementById("login-role-club");
        if (roleStudent) {
            roleStudent.textContent = t("roleStudent");
        }
        if (roleClub) {
            roleClub.textContent = t("roleClub");
        }
        const createEmailLabel = document.querySelector(
            'label[for="login-create-email"]');
        if (createEmailLabel) {
            createEmailLabel.textContent = t("createEmail");
        }
        const createEmailInput = document.getElementById("login-create-email");
        if (createEmailInput) {
            createEmailInput.setAttribute("placeholder", t("createEmailPlaceholder"));
        }
        const createPwLabel = document.querySelector(
            'label[for="login-create-password"]');
        if (createPwLabel) {
            createPwLabel.textContent = t("createPassword");
        }
        const createPwInput = document.getElementById("login-create-password");
        if (createPwInput) {
            createPwInput.setAttribute("placeholder", t("createPasswordPlaceholder"));
        }
        const hint = document.querySelector(
            '#login-panel-create .field-hint');
        if (hint) {
            hint.textContent = t("createPasswordHelper");
        }
        const createBtn = document.getElementById("create-submit");
        if (createBtn) {
            setBtnLabel(createBtn, t("cont"));
        }
        // footer
        const privacy = document.querySelector(".login-privacy");
        if (privacy) {
            privacy.textContent = t("privacy");
        }
        updateLangButtons();
    }

    // =================================================================
    // actions
    // =================================================================

    async function doSignIn(event, form, submit) {
        event.preventDefault();
        clearError();
        const id = form.elements.id.value.trim();
        const password = form.elements.password.value;
        if (!id || !password) {
            showError(t("needBoth"));
            return;
        }
        submit.disabled = true;
        setBtnLabel(submit, t("signingIn"));
        try {
            const user = await CampusPulseApi.login(id, password);
            if (onAuthSuccess) {
                onAuthSuccess(user);
            }
        } catch (err) {
            if (CampusPulseApi.isNetworkError(err)) {
                showError("Cannot reach the CampusPulse server. "
                    + "Please check that the server is running (see README).");
            } else {
                showError(err.message || "Login failed.");
            }
            if (onAuthFailure) {
                onAuthFailure(err);
            }
        } finally {
            submit.disabled = false;
            setBtnLabel(submit, t("signin"));
        }
    }

    async function doCreate(event, form, submit) {
        event.preventDefault();
        clearError();
        const name = form.elements.fullname.value.trim();
        const email = form.elements.email.value.trim();
        const password = form.elements.password.value;
        if (!name || !email || !password) {
            showError(t("needAll"));
            return;
        }
        submit.disabled = true;
        setBtnLabel(submit, t("creating"));
        try {
            const user = await CampusPulseApi.registerAccount(
                name, email, password, role);
            if (user.role === "STUDENT") {
                form.reset();
                setMode("signin");
                const loginId = document.getElementById("login-id");
                loginId.value = email;
                loginId.focus();
                const notice = el("p", "login-onboarding-notice", t("studentCreated"));
                notice.setAttribute("role", "status");
                document.querySelector(".login-onboarding-notice")?.remove();
                document.getElementById("login-panel-signin").prepend(notice);
                return;
            }
            if (onAuthSuccess) {
                onAuthSuccess(user);
            }
        } catch (err) {
            if (CampusPulseApi.isNetworkError(err)) {
                showError("Cannot reach the CampusPulse server. "
                    + "Please check that the server is running (see README).");
            } else {
                showError(err.message || "Account creation failed.");
            }
            if (onAuthFailure) {
                onAuthFailure(err);
            }
        } finally {
            submit.disabled = false;
            setBtnLabel(submit, t("cont"));
        }
    }

    // =================================================================
    // public interface (used by app.js)
    // =================================================================

    /**
     * Shows the page. callbacks:
     *   onSuccess(user) - after a successful login or registration
     *   onFailure(err)  - optional, after a failed attempt
     */
    function show(callbacks) {
        onAuthSuccess = callbacks && callbacks.onSuccess ? callbacks.onSuccess : null;
        onAuthFailure = callbacks && callbacks.onFailure ? callbacks.onFailure : null;
        mode = "signin";
        clearError();
        render();
        const first = document.getElementById("login-id");
        if (first) {
            first.focus();
        }
    }

    return { show };
})();
