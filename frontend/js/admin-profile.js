/**
 * Admin Profile page logic (frontend/js/admin-profile.js).
 * Shows the authenticated administrator's real record and lets
 * them edit their profile or change their password through the
 * Java backend (never in frontend JS alone).
 */
"use strict";

(() => {
    const { t, node, toast, friendly, run, modal, onPageReady } = window.AdminUI;
    const api = window.CampusPulseApi;

    function draw(account) {
        document.getElementById("profile-avatar").textContent =
            String(account.name || "?").trim().split(/\s+/).slice(0, 2)
                .map((p) => p.charAt(0)).join("").toUpperCase();
        document.getElementById("profile-name").textContent = account.name;
        document.getElementById("profile-role").textContent = account.roleDescription || "System Admin";
        const fields = [
            ["Admin ID", account.id],
            ["Email", account.email || "—"],
            ["Department", account.department || "—"],
            ["Role", "SYSTEM_ADMIN (cannot be changed)"]
        ];
        const host = document.getElementById("profile-fields");
        host.replaceChildren();
        for (const [label, value] of fields) {
            const div = node("div", null, "flex flex-col gap-gutter-xs");
            div.appendChild(node("dt", label, "font-label text-label-sm text-light-on-surface-variant"));
            div.appendChild(node("dd", value, "font-body text-body-md text-light-on-surface"));
            host.appendChild(div);
        }
        if (account.bio) {
            const bio = node("div", null, "flex flex-col gap-gutter-xs sm:col-span-2");
            bio.appendChild(node("dt", "Biography", "font-label text-label-sm text-light-on-surface-variant"));
            bio.appendChild(node("dd", account.bio, "font-body text-body-md text-light-on-surface"));
            host.appendChild(bio);
        }
    }

    function openEdit(account) {
        const m = modal("Edit Admin Profile", { size: "md" });
        const form = node("form", null, "flex flex-col gap-gutter-md");
        const fields = [
            { name: "name", label: "Full Name", value: account.name, required: true },
            { name: "email", label: "Email", value: account.email },
            { name: "department", label: "Department", value: account.department },
            { name: "bio", label: "Biography", value: account.bio }
        ];
        const controls = {};
        for (const f of fields) {
            const label = node("label", null, "flex flex-col gap-gutter-xs font-label text-label-md");
            label.appendChild(node("span", f.label));
            const input = document.createElement(f.name === "bio" ? "textarea" : "input");
            if (f.name === "bio") input.rows = 3;
            input.value = f.value || "";
            input.required = !!f.required;
            input.className = "w-full";
            controls[f.name] = input;
            label.appendChild(input);
            form.appendChild(label);
        }
        const actions = node("div", null, "flex justify-end gap-gutter-md");
        const cancel = node("button", t("action.cancel"), "rounded-lg border border-light-outline-variant px-4 py-2 font-label text-label-md");
        cancel.type = "button";
        cancel.addEventListener("click", () => m.dismiss());
        const submit = node("button", "Save", "rounded-lg bg-navy-brand text-on-navy px-4 py-2 font-label text-label-md");
        submit.type = "submit";
        actions.append(cancel, submit);
        form.appendChild(actions);
        form.addEventListener("submit", (e) => {
            e.preventDefault();
            run(async () => {
                await api.put("/api/admin/account", {
                    name: controls.name.value,
                    email: controls.email.value,
                    department: controls.department.value,
                    bio: controls.bio.value
                });
                m.dismiss();
                toast("Profile updated - reloading…", "success");
                setTimeout(() => location.reload(), 900);
            }, submit);
        });
        m.body.appendChild(form);
    }

    function openChangePassword() {
        const m = modal("Change Password", { size: "md" });
        const form = node("form", null, "flex flex-col gap-gutter-md");
        const fields = [
            { name: "current", label: "Current Password", type: "password" },
            { name: "next", label: "New Password", type: "password" },
            { name: "confirm", label: "Confirm New Password", type: "password" }
        ];
        const controls = {};
        for (const f of fields) {
            const label = node("label", null, "flex flex-col gap-gutter-xs font-label text-label-md");
            label.appendChild(node("span", f.label));
            const input = document.createElement("input");
            input.type = f.type;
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
        document.getElementById("edit-profile-btn").addEventListener("click", () => openEdit(account));
        document.getElementById("change-password-btn").addEventListener("click", openChangePassword);
    });
})();
