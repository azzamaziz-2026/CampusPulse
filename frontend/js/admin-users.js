/**
 * User Management page logic (frontend/js/admin-users.js).
 * Create, view, suspend/reactivate and password-reset - every
 * action goes through the Java backend's authoritative rules
 * (role checks, self-suspend guard, last-admin guard, etc.).
 * Passwords are never displayed or logged anywhere.
 */
"use strict";

(() => {
    const { t, node, icon, toast, friendly, run, confirmModal, reasonModal, modal, onPageReady } = window.AdminUI;
    const api = window.CampusPulseApi;

    let users = [];
    let roleFilter = "all";
    const roleTabs = [...document.querySelectorAll("[data-user-role]")];
    const facultyFilter = document.getElementById("filter-faculty");

    function setRoleFilter(role) {
        roleFilter = role;
        for (const tab of roleTabs) {
            const active = tab.dataset.userRole === role;
            tab.setAttribute("aria-pressed", String(active));
            for (const name of ["bg-navy-brand", "text-on-navy"]) tab.classList.toggle(name, active);
            for (const name of ["bg-light-surface-card", "border", "border-light-outline-variant",
                "text-light-on-surface-variant", "hover:bg-light-surface-subtle"]) tab.classList.toggle(name, !active);
        }
    }

    function roleBadge(role) {
        const map = {
            STUDENT: "badge-role-student",
            CLUB_ADMIN: "badge-role-club",
            SYSTEM_ADMIN: "badge-role-system"
        };
        const labels = { STUDENT: "Student", CLUB_ADMIN: "Club Admin", SYSTEM_ADMIN: "System Admin" };
        return node("span", labels[role] || role, "badge " + (map[role] || "badge-neutral"));
    }

    function statusBadge(u) {
        if (u.suspended) return node("span", t("status.suspended"), "badge badge-rejected");
        return node("span", t("status.active"), "badge badge-success");
    }

    function matchesFilters(u) {
        const q = (document.getElementById("user-search").value || "").toLowerCase();
        if (q && (u.name + " " + u.id + " " + (u.email || "")).toLowerCase().indexOf(q) < 0) return false;
        if (roleFilter !== "all" && u.role !== roleFilter) return false;
        if (facultyFilter.value !== "all" && u.faculty !== facultyFilter.value) return false;
        const status = document.getElementById("filter-status").value;
        if (status === "active" && u.suspended) return false;
        if (status === "suspended" && !u.suspended) return false;
        return true;
    }

    function filterRows() {
        const tbody = document.getElementById("users-tbody");
        tbody.replaceChildren();
        const rows = users.filter(matchesFilters);
        if (!rows.length) {
            const tr = node("tr");
            const td = node("td", t("empty.none"), "py-3 text-light-on-surface-variant");
            td.colSpan = 6;
            tr.appendChild(td);
            tbody.appendChild(tr);
            return;
        }
        for (const u of rows) drawRow(u, tbody);
    }

    function actionButton(label, kind, onClick) {
        const styles = {
            view: "rounded-lg border border-light-outline-variant bg-light-surface-card px-2.5 py-1 font-label text-label-sm text-navy-brand hover:bg-light-surface-subtle",
            suspend: "rounded-lg bg-hibiscus-bg text-hibiscus-red px-2.5 py-1 font-label text-label-sm hover:opacity-90",
            reactivate: "rounded-lg bg-success-bg text-success-green px-2.5 py-1 font-label text-label-sm hover:opacity-90",
            reset: "rounded-lg border border-light-outline-variant bg-light-surface-card px-2.5 py-1 font-label text-label-sm text-navy-brand hover:bg-light-surface-subtle"
        };
        const btn = node("button", label, styles[kind]);
        btn.type = "button";
        btn.addEventListener("click", onClick);
        return btn;
    }

    function drawRow(u, tbody) {
        const tr = node("tr", null, "admin-data-row");
        tr.appendChild(node("td", u.id, "text-light-on-surface-variant tabular-nums"));
        tr.appendChild(node("td", u.name, "font-label text-label-md text-light-on-surface"));
        const roleCell = node("td");
        roleCell.appendChild(roleBadge(u.role));
        tr.appendChild(roleCell);
        tr.appendChild(node("td", u.club || u.faculty || "—", "text-light-on-surface-variant"));
        const statusCell = node("td");
        statusCell.appendChild(statusBadge(u));
        tr.appendChild(statusCell);

        const actions = node("td", null, "text-right");
        const group = node("div", null, "inline-flex items-center gap-1.5");
        group.appendChild(actionButton(t("action.profile") === "action.profile" ? "Profile" : t("action.profile"), "view", () => openProfile(u)));
        group.appendChild(actionButton("Reset Password", "reset", () => resetPassword(u)));
        if (u.suspended) {
            group.appendChild(actionButton("Reactivate", "reactivate", (e) => reactivate(u, e.currentTarget)));
        } else {
            group.appendChild(actionButton("Suspend", "suspend", (e) => suspend(u, e.currentTarget)));
        }
        actions.appendChild(group);
        tr.appendChild(actions);
        tbody.appendChild(tr);
    }

    function openProfile(u) {
        const m = modal(u.name, { size: "md" });
        const info = node("div", null, "flex flex-col gap-gutter-xs font-body text-body-sm");
        info.append(
            node("p", "User ID: " + u.id),
            node("p", "Role: " + (u.roleDescription || u.role)),
            node("p", "Email: " + (u.email || "—")),
            node("p", "Status: " + (u.suspended ? t("status.suspended") + " — " + u.suspensionReason : t("status.active"))));
        if (u.suspendedOn) info.appendChild(node("p", "Suspended on: " + u.suspendedOn));
        if (u.club) info.appendChild(node("p", "Club: " + u.club));
        if (u.faculty) info.appendChild(node("p", "Faculty: " + u.faculty));
        if (u.mustChangePassword) info.appendChild(node("p", "Awaiting mandatory password change.", "text-hibiscus-red"));
        m.body.appendChild(info);
        const badges = node("div", null, "flex gap-gutter-sm");
        badges.append(roleBadge(u.role), statusBadge(u));
        m.body.appendChild(badges);
    }

    function openCreate() {
        const m = modal("Create User Account", { size: "md" });
        const form = node("form", null, "flex flex-col gap-gutter-md");
        const fields = [
            { name: "name", label: "Full Name", type: "text", required: true },
            { name: "email", label: "UM Email (optional)", type: "email" },
            { name: "password", label: "Password (min 6 chars)", type: "password", required: true },
            { name: "confirm", label: "Confirm Password", type: "password", required: true },
            { name: "role", label: "Role", type: "select", options: [["STUDENT", "Student"], ["CLUB_ADMIN", "Club Admin"], ["SYSTEM_ADMIN", "System Admin"]] },
            { name: "club", label: "Club (Club Admins only)", type: "text" }
        ];
        const controls = {};
        for (const f of fields) {
            const label = node("label", null, "flex flex-col gap-gutter-xs font-label text-label-md");
            label.appendChild(node("span", f.label));
            let input;
            if (f.type === "select") {
                input = document.createElement("select");
                for (const [value, text] of f.options) input.add(new Option(text, value));
            } else {
                input = document.createElement("input");
                input.type = f.type;
            }
            input.required = !!f.required;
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
        const submit = node("button", "Create Account", "rounded-lg bg-navy-brand text-on-navy px-4 py-2 font-label text-label-md");
        submit.type = "submit";
        actions.append(cancel, submit);
        form.appendChild(actions);
        form.addEventListener("submit", (e) => {
            e.preventDefault();
            error.hidden = true;
            if (controls.password.value !== controls.confirm.value) {
                error.textContent = "The passwords do not match.";
                error.hidden = false;
                return;
            }
            run(async () => {
                await api.post("/api/admin/users/create", {
                    name: controls.name.value,
                    email: controls.email.value,
                    password: controls.password.value,
                    role: controls.role.value,
                    club: controls.club.value
                });
                m.dismiss();
                toast("Account created", "success");
                load();
            }, submit);
        });
        m.body.appendChild(form);
    }

    async function suspend(u, button) {
        const reason = await reasonModal("Suspend Account",
            "The user can no longer log in. Their events and registrations are preserved.",
            "Confirm Suspension");
        if (reason == null) return;
        await run(async () => {
            await api.put("/api/admin/users/" + encodeURIComponent(u.id) + "/suspend", { reason });
            toast("Account suspended", "success");
            load();
        }, button);
    }

    async function reactivate(u, button) {
        const ok = await confirmModal("Reactivate Account",
            "The user will be able to log in again with their existing account.", "Confirm");
        if (!ok) return;
        await run(async () => {
            await api.put("/api/admin/users/" + encodeURIComponent(u.id) + "/reactivate", {});
            toast("Account reactivated", "success");
            load();
        }, button);
    }

    function resetPassword(u) {
        const m = modal("Reset Password — " + u.name, { size: "md" });
        const form = node("form", null, "flex flex-col gap-gutter-md");
        const hint = node("p", "Set a temporary password. The user must choose a new one at the next login. The temporary password is never logged.",
            "font-body text-body-sm text-light-on-surface-variant");
        form.appendChild(hint);
        const pw = document.createElement("input");
        pw.type = "password";
        pw.required = true;
        pw.placeholder = "Temporary password (min 6 chars)";
        pw.className = "w-full";
        const confirm = document.createElement("input");
        confirm.type = "password";
        confirm.required = true;
        confirm.placeholder = "Confirm temporary password";
        confirm.className = "w-full";
        form.append(pw, confirm);
        const error = node("p", null, "font-label text-label-sm text-hibiscus-red");
        error.hidden = true;
        form.appendChild(error);
        const actions = node("div", null, "flex justify-end gap-gutter-md");
        const cancel = node("button", t("action.cancel"), "rounded-lg border border-light-outline-variant px-4 py-2 font-label text-label-md");
        cancel.type = "button";
        cancel.addEventListener("click", () => m.dismiss());
        const submit = node("button", "Reset Password", "rounded-lg bg-navy-brand text-on-navy px-4 py-2 font-label text-label-md");
        submit.type = "submit";
        actions.append(cancel, submit);
        form.appendChild(actions);
        form.addEventListener("submit", (e) => {
            e.preventDefault();
            error.hidden = true;
            if (pw.value !== confirm.value) {
                error.textContent = "The temporary passwords do not match.";
                error.hidden = false;
                return;
            }
            run(async () => {
                await api.put("/api/admin/users/" + encodeURIComponent(u.id) + "/reset-password", {
                    password: pw.value, confirm: confirm.value
                });
                m.dismiss();
                toast("Temporary password set", "success");
            }, submit);
        });
        m.body.appendChild(form);
    }

    async function load() {
        try {
            users = await api.adminUsers({});
        } catch (err) {
            toast(friendly(err), "error");
            return;
        }
        const counts = { all: users.length, STUDENT: 0, CLUB_ADMIN: 0, SYSTEM_ADMIN: 0 };
        for (const user of users) counts[user.role]++;
        const number = new Intl.NumberFormat(document.documentElement.lang || "en");
        for (const metric of document.querySelectorAll("[data-user-count]")) {
            metric.textContent = number.format(counts[metric.dataset.userCount]);
        }
        const current = facultyFilter.value;
        const faculties = [...new Set(users.map((user) => user.faculty).filter(Boolean))].sort();
        facultyFilter.replaceChildren(new Option("All faculties", "all"),
            ...faculties.map((faculty) => new Option(faculty, faculty)));
        facultyFilter.value = faculties.includes(current) ? current : "all";
        filterRows();
    }

    onPageReady(() => {
        document.getElementById("user-search").addEventListener("input", filterRows);
        for (const tab of roleTabs) {
            tab.addEventListener("click", () => {
                setRoleFilter(tab.dataset.userRole);
                filterRows();
            });
        }
        facultyFilter.addEventListener("change", filterRows);
        document.getElementById("filter-status").addEventListener("change", filterRows);
        document.getElementById("reset-filters").addEventListener("click", () => {
            document.getElementById("user-search").value = "";
            setRoleFilter("all");
            facultyFilter.value = "all";
            document.getElementById("filter-status").value = "all";
            filterRows();
        });
        document.getElementById("create-user-btn").addEventListener("click", openCreate);
        load();
    });
})();
