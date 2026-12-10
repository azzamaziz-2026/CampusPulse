/**
 * Club Management page logic (frontend/js/admin-clubs.js).
 * List clubs with real statistics, create clubs (first admin
 * account), edit club details, assign administrators - all through
 * the Java backend's existing club architecture.
 */
"use strict";

(() => {
    const { t, node, toast, friendly, run, modal, onPageReady } = window.AdminUI;
    const api = window.CampusPulseApi;

    let clubs = [];
    let assignedAdmins = new Map();
    const facultyFilter = document.getElementById("filter-club-faculty");
    const sort = document.getElementById("sort-clubs");

    function byEvents(a, b) {
        return b.events - a.events || a.club.localeCompare(b.club);
    }

    function matchesSearch(club) {
        const q = (document.getElementById("club-search").value || "").toLowerCase();
        if (facultyFilter.value !== "all" && club.faculty !== facultyFilter.value) return false;
        return !q || (club.club + " " + (club.faculty || "")).toLowerCase().includes(q);
    }

    function filterRows() {
        const tbody = document.getElementById("clubs-tbody");
        tbody.replaceChildren();
        const rows = clubs.filter(matchesSearch).sort(sort.value === "name"
            ? (a, b) => a.club.localeCompare(b.club) : byEvents);
        if (!rows.length) {
            const tr = node("tr");
            const td = node("td", t("empty.none"), "py-3 text-light-on-surface-variant");
            td.colSpan = 6;
            tr.appendChild(td);
            tbody.appendChild(tr);
            return;
        }
        for (const club of rows) drawRow(club, tbody);
    }

    function drawRow(club, tbody) {
        const tr = node("tr", null, "admin-data-row");
        tr.appendChild(node("td", club.faculty || "—", "text-light-on-surface-variant"));
        tr.appendChild(node("td", club.club, "font-label text-label-md text-light-on-surface"));
        tr.appendChild(node("td", assignedAdmins.get(club.club)?.join(", ") || "—", "text-light-on-surface-variant"));
        tr.appendChild(node("td", String(club.events), "tabular-nums"));
        tr.appendChild(node("td", String(club.registrations), "tabular-nums"));
        const actions = node("td", null, "text-right");
        const group = node("div", null, "inline-flex items-center gap-1.5");
        const details = node("button", "Club Details", "rounded-lg bg-navy-brand text-on-navy px-2.5 py-1 font-label text-label-sm hover:bg-navy-hover");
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
        const ranked = clubs.slice().sort(byEvents).slice(0, 3);
        if (!ranked.length) {
            const row = node("tr");
            const cell = node("td", t("empty.none"), "py-3 text-light-on-surface-variant");
            cell.colSpan = 4;
            row.append(cell);
            host.append(row);
        }
        ranked.forEach((club, index) => {
            const row = node("tr", null, "admin-data-row");
            row.append(node("td", index + 1),
                node("td", club.club, "font-label text-label-md"),
                node("td", club.events),
                node("td", club.registrations, "text-right"));
            host.append(row);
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
            const [records, admins, events] = await Promise.all([
                api.adminClubs(), api.adminUsers({ role: "CLUB_ADMIN" }),
                api.adminEvents({ status: "APPROVED", when: "upcoming" })
            ]);
            clubs = records;
            assignedAdmins = new Map();
            for (const admin of admins) {
                const names = assignedAdmins.get(admin.club) || [];
                names.push(admin.name + " (" + admin.id + ")");
                assignedAdmins.set(admin.club, names);
            }
            const activeClubs = new Set(events.map((event) => event.club));
            const counts = {
                clubs: clubs.length,
                admins: admins.length,
                upcoming: clubs.filter((club) => activeClubs.has(club.club)).length,
                events: clubs.reduce((total, club) => total + club.events, 0)
            };
            for (const metric of document.querySelectorAll("[data-club-count]")) {
                metric.textContent = counts[metric.dataset.clubCount].toLocaleString();
            }
            const current = facultyFilter.value;
            const faculties = [...new Set(clubs.map((club) => club.faculty).filter(Boolean))].sort();
            facultyFilter.replaceChildren(new Option("All faculties", "all"),
                ...faculties.map((faculty) => new Option(faculty, faculty)));
            facultyFilter.value = faculties.includes(current) ? current : "all";
        } catch (err) {
            toast(friendly(err), "error");
            return;
        }
        filterRows();
        drawActive();
    }

    onPageReady(() => {
        const search = document.getElementById("club-search");
        search.addEventListener("input", filterRows);
        facultyFilter.addEventListener("change", filterRows);
        sort.addEventListener("change", filterRows);
        document.getElementById("reset-club-filters").addEventListener("click", () => {
            search.value = "";
            facultyFilter.value = "all";
            sort.value = "events";
            filterRows();
        });
        document.getElementById("add-club-btn").addEventListener("click", openCreate);
        load();
    });
})();
