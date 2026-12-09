/**
 * All Events page logic (frontend/js/admin-all-events.js).
 * Shows events from BOTH creators (Club Admins and Students).
 * Actions depend on ownership + status, mirroring the backend rules:
 *  - pending student events: View / Approve / Reject / Delete
 *  - published events (any creator): View / Registrations / Revoke / Delete
 *  - terminal states: View only (+ registrations)
 */
"use strict";

(() => {
    const { t, node, icon, toast, friendly, run, confirmModal, reasonModal, modal, onPageReady } = window.AdminUI;
    const api = window.CampusPulseApi;

    const CATEGORIES = ["Academic Talk", "Workshop", "Competition", "Sports", "Club Activity", "Career", "Volunteering", "Community / Social"];
    const TABS = ["all", "upcoming", "past", "PENDING", "APPROVED", "REJECTED", "REVOKED", "DELETED"];
    let events = [];
    let currentTab = "all";

    function fmtDate(value) {
        if (!value) return "";
        try { return new Date(value + "T12:00:00Z").toLocaleDateString("en-MY", { dateStyle: "medium", timeZone: "UTC" }); }
        catch (e) { return value; }
    }

    function isStudentEvent(ev) {
        return ev.club === "INDEPENDENT" || (ev.submitterId && ev.submitterId !== "-");
    }

    function creatorRole(ev) {
        return isStudentEvent(ev) ? "STUDENT" : "CLUB_ADMIN";
    }

    function statusBadge(status) {
        const map = {
            PENDING: "badge-pending", APPROVED: "badge-approved", REJECTED: "badge-rejected",
            REVOKED: "badge-revoked", DELETED: "badge-deleted", CANCELLED: "badge-neutral"
        };
        return node("span", t("status." + status.toLowerCase()), "badge " + (map[status] || "badge-neutral"));
    }

    function isPast(ev) {
        return new Date(ev.date + "T12:00:00Z") < new Date(new Date().toDateString());
    }

    function drawTabs() {
        const host = document.getElementById("tabs");
        host.replaceChildren();
        for (const key of TABS) {
            const count = events.filter((ev) => tabMatches(ev, key)).length;
            const label = key === "all" ? "All Events" : key === "upcoming" ? "Upcoming" : key === "past" ? "Past" : t("status." + key.toLowerCase());
            const btn = node("button", label + " (" + count + ")",
                key === currentTab
                    ? "rounded-lg bg-navy-brand text-on-navy px-4 py-2 font-label text-label-md"
                    : "rounded-lg bg-light-surface-card text-light-on-surface-variant border border-light-outline-variant px-4 py-2 font-label text-label-md hover:bg-light-surface-subtle");
            btn.type = "button";
            btn.setAttribute("role", "tab");
            btn.addEventListener("click", () => { currentTab = key; drawTabs(); filterRows(); });
            host.appendChild(btn);
        }
    }

    function tabMatches(ev, key) {
        if (key === "all") return ev.status !== "DELETED";
        if (key === "upcoming") return ev.status !== "DELETED" && !isPast(ev);
        if (key === "past") return ev.status !== "DELETED" && isPast(ev);
        return ev.status === key;
    }

    function matchesFilters(ev) {
        if (!tabMatches(ev, currentTab)) return false;
        const q = (document.getElementById("event-search").value || "").toLowerCase();
        if (q && (ev.title + " " + ev.id + " " + ev.club).toLowerCase().indexOf(q) < 0) return false;
        const cat = document.getElementById("filter-cat").value;
        if (cat !== "all" && ev.category !== cat) return false;
        const type = document.getElementById("filter-type").value;
        if (type !== "all" && ev.type !== type) return false;
        const creator = document.getElementById("filter-creator").value;
        if (creator !== "all" && creatorRole(ev) !== creator) return false;
        return true;
    }

    function filterRows() {
        const tbody = document.getElementById("events-tbody");
        tbody.replaceChildren();
        const rows = events.filter(matchesFilters);
        if (!rows.length) {
            const tr = node("tr");
            const td = node("td", t("empty.none"), "py-3 text-light-on-surface-variant");
            td.colSpan = 8;
            tr.appendChild(td);
            tbody.appendChild(tr);
            return;
        }
        for (const ev of rows) drawRow(ev, tbody);
    }

    function actionButton(label, kind, onClick) {
        const styles = {
            view: "rounded-lg border border-light-outline-variant bg-light-surface-card px-2.5 py-1 font-label text-label-sm text-navy-brand hover:bg-light-surface-subtle whitespace-nowrap",
            approve: "rounded-lg bg-success-bg text-success-green px-2.5 py-1 font-label text-label-sm hover:opacity-90",
            reject: "rounded-lg bg-hibiscus-bg text-hibiscus-red px-2.5 py-1 font-label text-label-sm hover:opacity-90",
            revoke: "rounded-lg bg-hibiscus-bg text-hibiscus-red px-2.5 py-1 font-label text-label-sm hover:opacity-90",
            delete: "rounded-lg border border-hibiscus-red bg-light-surface-card text-hibiscus-red px-2.5 py-1 font-label text-label-sm hover:bg-hibiscus-bg",
            regs: "rounded-lg border border-light-outline-variant bg-light-surface-card px-2.5 py-1 font-label text-label-sm text-navy-brand hover:bg-light-surface-subtle whitespace-nowrap"
        };
        const btn = node("button", label, styles[kind]);
        btn.type = "button";
        btn.addEventListener("click", onClick);
        return btn;
    }

    function drawRow(ev, tbody) {
        const tr = node("tr");
        tr.appendChild(node("td", ev.title, "font-label text-label-md text-light-on-surface"));
        const creator = node("td", (isStudentEvent(ev) ? (ev.submittedBy || ev.submitterId) : ev.club) + " · " + (isStudentEvent(ev) ? "Student" : "Club Admin"), "text-light-on-surface-variant");
        tr.appendChild(creator);
        tr.appendChild(node("td", isStudentEvent(ev) ? "—" : ev.club));
        tr.appendChild(node("td", ev.category));
        tr.appendChild(node("td", fmtDate(ev.date), "tabular-nums"));
        const status = node("td");
        status.appendChild(statusBadge(ev.status));
        tr.appendChild(status);
        tr.appendChild(node("td", String(ev.registrations || 0), "tabular-nums"));
        const actions = node("td", null, "text-right");
        const group = node("div", null, "inline-flex items-center gap-1.5");

        group.appendChild(actionButton(t("action.viewDetails"), "view", () => openDetails(ev)));

        if (ev.status === "PENDING" && isStudentEvent(ev)) {
            group.appendChild(actionButton(t("action.approve"), "approve", (e) => approveEvent(ev, e.currentTarget)));
            group.appendChild(actionButton(t("action.reject"), "reject", (e) => rejectEvent(ev, e.currentTarget)));
        }
        if (ev.status === "APPROVED") {
            group.appendChild(actionButton(t("action.viewRegistrations"), "regs", () => openRegistrations(ev)));
            group.appendChild(actionButton(t("action.revoke"), "revoke", (e) => revokeEvent(ev, e.currentTarget)));
        }
        if (ev.status !== "DELETED" && ev.status !== "REVOKED") {
            group.appendChild(actionButton(t("action.delete"), "delete", (e) => deleteEvent(ev, e.currentTarget)));
        } else if (ev.status === "REVOKED") {
            group.appendChild(actionButton(t("action.delete"), "delete", (e) => deleteEvent(ev, e.currentTarget)));
        }

        actions.appendChild(group);
        tr.appendChild(actions);
        tbody.appendChild(tr);
    }

    function openDetails(ev) {
        const m = modal(ev.title, { size: "lg" });
        const info = node("div", null, "grid grid-cols-1 sm:grid-cols-2 gap-gutter-lg font-body text-body-sm");
        const general = node("div", null, "flex flex-col gap-gutter-xs");
        general.appendChild(node("h3", "General Information", "font-label text-label-md text-navy-brand"));
        general.append(
            node("p", "Creator: " + (isStudentEvent(ev) ? (ev.submittedBy || ev.submitterId) + " (Student)" : ev.club + " (Club Admin)")),
            node("p", "Category: " + ev.category + " · Type: " + ev.type),
            node("p", "Status: " + t("status." + ev.status.toLowerCase())),
            node("p", ev.description || "", "text-light-on-surface-variant"));
        const details = node("div", null, "flex flex-col gap-gutter-xs");
        details.appendChild(node("h3", "Date, Location & Registration", "font-label text-label-md text-navy-brand"));
        details.append(
            node("p", "Date & Time: " + fmtDate(ev.date) + " · " + (ev.time || ""), "tabular-nums"),
            node("p", "Venue: " + (ev.venue || "")),
            node("p", "Deadline: " + fmtDate(ev.deadline), "tabular-nums"),
            node("p", "Capacity: " + ev.capacity + " · Fee: " + (ev.feeDisplay || ""), "tabular-nums"),
            node("p", "Registrations: " + (ev.registrations || 0), "tabular-nums"));
        if (ev.moderationReason) {
            details.appendChild(node("p", "Moderation reason: " + ev.moderationReason, "text-hibiscus-red"));
        }
        info.append(general, details);
        m.body.appendChild(info);
        m.body.appendChild(statusBadge(ev.status));
    }

    async function openRegistrations(ev) {
        const m = modal(ev.title + " — " + t("action.viewRegistrations"), { size: "lg" });
        const loading = node("div", null, "loading");
        loading.append(node("span", null, "spinner"), node("span", null, t("loading")));
        m.body.appendChild(loading);
        let regs;
        try {
            regs = await api.get("/api/admin/events/" + encodeURIComponent(ev.id) + "/registrations");
        } catch (err) {
            loading.replaceChildren(node("p", friendly(err), "font-body text-body-sm text-hibiscus-red"));
            return;
        }
        const wrap = node("div", null, "flex flex-col gap-gutter-md");
        if (!regs.length) {
            wrap.appendChild(node("p", t("empty.none"), "font-body text-body-sm text-light-on-surface-variant"));
        } else {
            const table = node("table", null, "admin-table");
            const thead = node("thead");
            const hr = node("tr");
            for (const h of ["Student", "ID", "Reg ID", "Date", "Status", "Team"]) {
                hr.appendChild(node("th", h));
            }
            thead.appendChild(hr);
            table.appendChild(thead);
            const tbody = node("tbody");
            for (const r of regs) {
                const tr = node("tr");
                tr.appendChild(node("td", r.studentName || r.studentId));
                tr.appendChild(node("td", r.studentId, "tabular-nums"));
                tr.appendChild(node("td", r.regId, "tabular-nums"));
                tr.appendChild(node("td", r.registeredOn || r.date, "tabular-nums"));
                tr.appendChild(node("td", r.cancelled ? t("status.cancelled") : t("status.active")));
                tr.appendChild(node("td", r.teamName && r.teamName !== "-" ? r.teamName : "—"));
                tbody.appendChild(tr);
            }
            table.appendChild(tbody);
            wrap.appendChild(table);
        }
        loading.replaceWith(wrap);
    }

    async function approveEvent(ev, button) {
        const ok = await confirmModal("Approve Request?",
            "Once approved, this event will be published to the student feed.", "Confirm");
        if (!ok) return;
        await run(async () => {
            await api.put("/api/admin/events/" + encodeURIComponent(ev.id), { status: "APPROVED" });
            toast("Event approved", "success");
            load();
        }, button);
    }

    async function rejectEvent(ev, button) {
        const reason = await reasonModal("Reject Request",
            "Provide a clear reason so the student organizer can revise and resubmit.",
            "Confirm Rejection");
        if (reason == null) return;
        await run(async () => {
            await api.put("/api/admin/events/" + encodeURIComponent(ev.id), { status: "REJECTED", reason });
            toast("Event rejected", "success");
            load();
        }, button);
    }

    async function revokeEvent(ev, button) {
        const reason = await reasonModal("Revoke Event",
            "Revoking withdraws this published event from public availability. Existing registrations are preserved.",
            "Confirm Revocation");
        if (reason == null) return;
        await run(async () => {
            await api.put("/api/admin/events/" + encodeURIComponent(ev.id), { status: "REVOKED", reason });
            toast("Event revoked", "success");
            load();
        }, button);
    }

    async function deleteEvent(ev, button) {
        const reason = await reasonModal("Delete Event",
            "This soft-deletes the event. It disappears from all listings but its records and registration history are preserved.",
            "Confirm Deletion");
        if (reason == null) return;
        await run(async () => {
            await api.put("/api/admin/events/" + encodeURIComponent(ev.id), { status: "DELETED", reason });
            toast("Event deleted", "success");
            load();
        }, button);
    }

    async function load() {
        try {
            events = await api.adminEvents({});
        } catch (err) {
            toast(friendly(err), "error");
            return;
        }
        drawTabs();
        filterRows();
    }

    onPageReady(() => {
        const cat = document.getElementById("filter-cat");
        for (const c of CATEGORIES) cat.add(new Option(c, c));
        document.getElementById("event-search").addEventListener("input", filterRows);
        document.getElementById("filter-cat").addEventListener("change", filterRows);
        document.getElementById("filter-type").addEventListener("change", filterRows);
        document.getElementById("filter-creator").addEventListener("change", filterRows);
        document.getElementById("reset-filters").addEventListener("click", () => {
            document.getElementById("event-search").value = "";
            document.getElementById("filter-cat").value = "all";
            document.getElementById("filter-type").value = "all";
            document.getElementById("filter-creator").value = "all";
            filterRows();
        });
        load();
    });
})();
