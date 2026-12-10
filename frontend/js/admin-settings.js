/**
 * Admin Settings page logic (frontend/js/admin-settings.js).
 * Every preference (language, theme, notifications, reduce motion)
 * is persisted per-administrator in the Java backend's text files
 * via PUT /api/admin/account - never in browser storage alone.
 */
"use strict";

(() => {
    const { t, node, toast, run, confirmModal, modal, onPageReady } = window.AdminUI;
    const api = window.CampusPulseApi;

    function stylePill(btn, active) {
        btn.setAttribute("aria-pressed", String(active));
        for (const name of ["bg-navy-brand", "text-on-navy"]) btn.classList.toggle(name, active);
        for (const name of ["bg-light-surface-card", "text-light-on-surface", "border",
            "border-light-outline-variant", "hover:bg-light-surface-subtle"]) btn.classList.toggle(name, !active);
    }

    function styleToggle(btn, checked) {
        btn.setAttribute("aria-checked", String(checked));
    }

    function draw(account) {
        document.querySelectorAll("[data-pill-group='lang']").forEach((b) =>
            stylePill(b, b.dataset.value === account.language));
        document.querySelectorAll("[data-pill-group='theme']").forEach((b) =>
            stylePill(b, b.dataset.value === CampusPulseTheme.current));
        document.querySelectorAll("[data-setting]").forEach((b) =>
            styleToggle(b, String(b.dataset.setting !== "reduceMotion"
                ? account[b.dataset.setting] : account.reduceMotion) === "true"));
        document.documentElement.classList.toggle("reduce-motion", account.reduceMotion === "true");
        document.getElementById("security-name").textContent = "System Admin · " + account.name;
        document.getElementById("security-details").textContent =
            "Admin ID: " + account.id + (account.email ? " · " + account.email : "")
            + (account.department ? " · " + account.department : "");
    }

    async function save(changes) {
        const account = await window.AdminUI.saveAppearance(changes);
        draw(account);
        if (changes.language) {
            location.reload();   // re-render the whole page in the new language
            return;
        }
        toast("Settings saved", "success");
    }

    function changePassword() {
        const m = modal("Change Password", { size: "md" });
        const form = node("form", null, "flex flex-col gap-gutter-md");
        const fields = [
            { name: "current", label: "Current Password" },
            { name: "next", label: "New Password" },
            { name: "confirm", label: "Confirm New Password" }
        ];
        const controls = {};
        for (const f of fields) {
            const label = node("label", null, "flex flex-col gap-gutter-xs font-label text-label-md");
            label.appendChild(node("span", f.label));
            const input = document.createElement("input");
            input.type = "password";
            input.required = true;
            input.className = "w-full";
            controls[f.name] = input;
            label.appendChild(input);
            form.appendChild(label);
        }
        const error = node("p", null, "font-label text-label-sm text-hibiscus-red");
        error.hidden = true;
        form.appendChild(error);
        const actions = node("div", null, "flex justify-end gap-gutter-md");
        const cancel = node("button", t("action.cancel"), "rounded-lg border border-light-outline-variant px-4 py-2 font-label text-label-md");
        cancel.type = "button";
        cancel.addEventListener("click", () => m.dismiss());
        const submit = node("button", "Change Password", "rounded-lg bg-navy-brand text-on-navy px-4 py-2 font-label text-label-md");
        submit.type = "submit";
        actions.append(cancel, submit);
        form.appendChild(actions);
        form.addEventListener("submit", (e) => {
            e.preventDefault();
            error.hidden = true;
            if (controls.next.value !== controls.confirm.value) {
                error.textContent = "The new passwords do not match.";
                error.hidden = false;
                return;
            }
            run(async () => {
                await api.put("/api/admin/password", {
                    currentPassword: controls.current.value,
                    newPassword: controls.next.value,
                    confirmPassword: controls.confirm.value
                });
                m.dismiss();
                toast("Password changed", "success");
            }, submit);
        });
        m.body.appendChild(form);
    }

    onPageReady((account) => {
        draw(account);

        document.querySelectorAll("[data-pill-group='lang']").forEach((btn) => {
            btn.addEventListener("click", () => run(() => save({ language: btn.dataset.value }), btn));
        });
        document.querySelectorAll("[data-pill-group='theme']").forEach((btn) => {
            btn.addEventListener("click", () => run(() => save({ theme: btn.dataset.value }), btn));
        });
        document.querySelectorAll("[data-setting]").forEach((btn) => {
            btn.addEventListener("click", () => {
                const key = btn.dataset.setting;
                const current = String(btn.getAttribute("aria-checked")) === "true";
                const changes = {};
                changes[key] = String(!current);
                run(() => save(changes), btn);
            });
        });
        document.getElementById("change-password-btn").addEventListener("click", changePassword);
        document.getElementById("edit-profile-btn").addEventListener("click", () => {
            location.href = "/admin/profile.html";
        });
        document.getElementById("sign-out-btn").addEventListener("click", async () => {
            const ok = await confirmModal(t("logout.title"), t("logout.body"), t("logout.confirm"));
            if (!ok) return;
            try { await api.logout(); } catch (err) { /* clear local state anyway */ }
            location.replace("/index.html#/login");
        });
    });
})();
