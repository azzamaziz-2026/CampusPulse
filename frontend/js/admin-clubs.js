/**
 * Club Management page logic (frontend/js/admin-clubs.js).
 * List clubs with real statistics, create clubs (first admin
 * account), edit club details, assign administrators - all through
 * the Java backend's existing club architecture.
 */
"use strict";

(() => {
    const { t, node, icon, toast, friendly, run, confirmModal, modal, onPageReady } = window.AdminUI;
    const api = window.CampusPulseApi;

    let clubs = [];

    function matchesSearch(club) {
        const q = (document.getElementById("club-search").value || "").toLowerCase();
        return !q || club.club.toLowerCase().indexOf(q) >= 0;
    }

    function filterRows() {
        const tbody = document.getElementById("clubs-tbody");
        tbody.replaceChildren();
        const rows = clubs.filter(matchesSearch);
        if (!rows.length) {
            const tr = node("tr");
            const td = node("td", t("empty.none"), "py-3 text-light-on-surface-variant");
            td.colSpan = 5;
            tr.appendChild(td);
            tbody.appendChild(tr);
            return;
        }
        for (const club of rows) drawRow(club, tbody);
    }

    function drawRow(club, tbody) {
        const tr = node("tr");
        tr.appendChild(node("td", club.club, "font-label text-label-md text-light-on-surface"));
        tr.appendChild(node("td", club.admins, "text-light-on-surface-variant"));
        tr.appendChild(node("td", String(club.events), "tabular-nums"));
        tr.appendChild(node("td", String(club.registrations), "tabular-nums"));
        const actions = node("td", null, "text-right");
        const group = node("div", null, "inline-flex items-center gap-1.5");
        const details = node("button", t("action.viewDetails"), "rounded-lg border border-light-outline-variant bg-light-surface-card px-2.5 py-1 font-label text-label-sm text-navy-brand hover:bg-light-surface-subtle");
        details.type = "button";
        details.addEventListener("click", () => openDetails(club));
        const edit = node("button", "Edit", "rounded-lg border border-light-outline-variant bg-light-surface-card px-2.5 py-1 font-label text-label-sm text-navy-brand hover:bg-light-surface-subtle");
        edit.type = "button";
        edit.addEventListener("click", () => openEdit(club));
        const assign = node("button", "Assign Admin", "rounded-lg bg-success-bg text-success-green px-2.5 py-1 font-label text-label-sm hover:opacity-90");
        assign.type = "button";
        assign.addEventListener("click", () => openAssign(club));
        group.append(details, edit, assign);
        actions.appendChild(group);
        tr.appendChild(actions);
        tbody.appendChild(tr);
    }

    function drawActive() {
        const host = document.getElementById("active-clubs");
        host.replaceChildren();
        const ranked = clubs.slice().sort((a, b) => b.events - a.events).slice(0, 5);
        if (!ranked.length) {
            host.appendChild(node("p", t("empty.none"), "font-body text-body-sm text-light-on-surface-variant"));
            return;
        }
        const max = Math.max(1, ...ranked.map((c) => c.events));
        ranked.forEach((club, i) => {
            const li = node("li", null, "flex flex-col gap-gutter-xs");
            const head = node("div", null, "flex items-center justify-between");
            head.append(
                node("span", (i + 1) + ". " + club.club, "font-label text-label-md text-light-on-surface"),
                node("span", String(club.events), "font-label text-label-sm text-navy-brand tabular-nums"));
            const track = node("div", null, "h-2 rounded-full bg-light-surface-subtle w-full");
            const fill = node("div", null, "h-2 rounded-full bg-navy-brand");
            fill.style.width = Math.round(club.events * 100 / max) + "%";
            track.appendChild(fill);
            li.append(head, track);
            host.appendChild(li);
        });
    }

    function openDetails(club) {
        const m = modal(club.club, { size: "md" });
        const info = node("div", null, "flex flex-col gap-gutter-xs font-body text-body-sm");
        info.append(
            node("p", "Club: " + club.club),
            node("p", "Faculty: " + (club.faculty || "—")),
            node("p", "Admins: " + club.admins),
            node("p", "Events: " + club.events),
            node("p", "Registrations: " + club.registrations));
        m.body.appendChild(info);
    }

    function openEdit(club) {
        const m = modal("Edit Club — " + club.club, { size: "md" });
        const form = node("form", null, "flex flex-col gap-gutter-md");
        const name = document.createElement("input");
        name.value = club.club;
        name.required = true;
        name.className = "w-full";
        const faculty = document.createElement("input");
        faculty.value = club.faculty || "";
        faculty.placeholder = "Faculty or department";
        faculty.className = "w-full";
        const nameL = node("label", null, "flex flex-col gap-gutter-xs font-label text-label-md");
        nameL.append(node("span", "Club Name"), name);
        const facL = node("label", null, "flex flex-col gap-gutter-xs font-label text-label-md");
        facL.append(node("span", "Faculty / Department"), faculty);
        form.append(nameL, facL);
        const hint = node("p", "Renaming a club updates every admin, event and registration reference.", "font-body text-body-sm text-light-on-surface-variant");
        form.appendChild(hint);
        const actions = node("div", null, "flex justify-end gap-gutter-md");
        const cancel = node("button", t("action.cancel"), "rounded-lg border border-light-outline-variant px-4 py-2 font-label text-label-md");
        cancel.type = "button";
        cancel.addEventListener("click", () => m.dismiss());
        const submit = node("button", "Save Changes", "rounded-lg bg-navy-brand text-on-navy px-4 py-2 font-label text-label-md");
        submit.type = "submit";
        actions.append(cancel, submit);
        form.appendChild(actions);
        form.addEventListener("submit", (e) => {
            e.preventDefault();
            run(async () => {
                await api.put("/api/admin/clubs", {
                    club: club.club, name: name.value, faculty: faculty.value
                });
                m.dismiss();
                toast("Club updated", "success");
                load();
            }, submit);
        });
        m.body.appendChild(form);
    }

    function openAssign(club) {
        const m = modal("Assign Admin — " + club.club, { size: "md" });
        const form = node("form", null, "flex flex-col gap-gutter-md");
        const info = node("p", "Current admins: " + club.admins + ". Reassigning moves the Club Admin to this club (they can manage one club at a time).",
            "font-body text-body-sm text-light-on-surface-variant");
        form.appendChild(info);
        const input = document.createElement("input");
        input.placeholder = "Club Admin ID (e.g. C001)";
        input.required = true;
        input.className = "w-full";
        const list = node("label", null, "flex flex-col gap-gutter-xs font-label text-label-md");
        list.append(node("span", "Club Admin"), input);
        form.appendChild(list);
        const actions = node("div", null, "flex justify-end gap-gutter-md");
        const cancel = node("button", t("action.cancel"), "rounded-lg border border-light-outline-variant px-4 py-2 font-label text-label-md");
        cancel.type = "button";
        cancel.addEventListener("click", () => m.dismiss());
        const submit = node("button", "Assign", "rounded-lg bg-navy-brand text-on-navy px-4 py-2 font-label text-label-md");
        submit.type = "submit";
        actions.append(cancel, submit);
        form.appendChild(actions);
        form.addEventListener("submit", (e) => {
            e.preventDefault();
            run(async () => {
                await api.put("/api/admin/clubs", {
                    club: club.club, administratorId: input.value.trim()
                });
                m.dismiss();
                toast("Administrator assigned", "success");
                load();
            }, submit);
        });
        m.body.appendChild(form);
    }

    function openCreate() {
        const m = modal("Add New Club", { size: "md" });
        const form = node("form", null, "flex flex-col gap-gutter-md");
        const fields = [
            { name: "club", label: "Club Name", required: true },
            { name: "faculty", label: "Faculty / Department" },
            { name: "adminName", label: "First Club Admin Name", required: true },
            { name: "adminEmail", label: "Club Admin Email (optional)" },
            { name: "adminPassword", label: "Club Admin Password (min 6)", required: true, type: "password" }
        ];
        const controls = {};
        for (const f of fields) {
            const label = node("label", null, "flex flex-col gap-gutter-xs font-label text-label-md");
            label.appendChild(node("span", f.label));
            const input = document.createElement("input");
            input.type = f.type || "text";
            input.required = !!f.required;
            input.className = "w-full";
            controls[f.name] = input;
            label.appendChild(input);
            form.appendChild(label);
        }
        const hint = node("p", "A club is created together with its first Club Admin account (the existing data model represents clubs through their admins).",
            "font-body text-body-sm text-light-on-surface-variant");
        form.appendChild(hint);
        const actions = node("div", null, "flex justify-end gap-gutter-md");
        const cancel = node("button", t("action.cancel"), "rounded-lg border border-light-outline-variant px-4 py-2 font-label text-label-md");
        cancel.type = "button";
        cancel.addEventListener("click", () => m.dismiss());
        const submit = node("button", "Create Club", "rounded-lg bg-navy-brand text-on-navy px-4 py-2 font-label text-label-md");
        submit.type = "submit";
        actions.append(cancel, submit);
        form.appendChild(actions);
        form.addEventListener("submit", (e) => {
            e.preventDefault();
            run(async () => {
                await api.post("/api/admin/clubs/create", {
                    club: controls.club.value,
                    faculty: controls.faculty.value,
                    adminName: controls.adminName.value,
                    adminEmail: controls.adminEmail.value,
                    adminPassword: controls.adminPassword.value
                });
                m.dismiss();
                toast("Club created", "success");
                load();
            }, submit);
        });
        m.body.appendChild(form);
    }

    async function load() {
        try {
            clubs = await api.adminClubs();
        } catch (err) {
            toast(friendly(err), "error");
            return;
        }
        filterRows();
        drawActive();
    }

    onPageReady(() => {
        document.getElementById("club-search").addEventListener("input", filterRows);
        document.getElementById("add-club-btn").addEventListener("click", openCreate);
        load();
    });
})();
