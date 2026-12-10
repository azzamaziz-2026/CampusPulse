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
    const TABS = ["all", "upcoming", "past", "PENDING", "APPROVED", "REJECTED"];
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
            const label = key === "all" ? "All Events" : key === "upcoming" ? "Upcoming" : key === "past" ? "Past" : t("status." + key.toLowerCase());
            const btn = node("button", label,
                key === currentTab
                    ? "rounded-lg bg-navy-brand text-on-navy px-3.5 py-2 font-label text-label-sm"
                    : "rounded-lg bg-light-surface-card text-light-on-surface-variant border border-light-outline-variant px-3.5 py-2 font-label text-label-sm hover:bg-light-surface-subtle");
            btn.type = "button";
            btn.setAttribute("role", "tab");
            btn.setAttribute("aria-selected", String(key === currentTab));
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
        const club = document.getElementById("filter-club").value;
        if (club !== "all" && ev.club !== club) return false;
        const status = document.getElementById("filter-status").value;
        if (status !== "all" && ev.status !== status) return false;
        return true;
    }

    function filterRows() {
        const tbody = document.getElementById("events-tbody");
        tbody.replaceChildren();
        const rows = events.filter(matchesFilters);
        if (!rows.length) {
            const tr = node("tr");
            const td = node("td", t("empty.none"), "py-3 text-light-on-surface-variant");
            td.colSpan = 10;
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
        const tr = node("tr", null, "admin-data-row");
        const name = node("td");
        const details = node("button", ev.title, "admin-event-name font-label text-label-md text-light-on-surface");
        details.type = "button";
        details.addEventListener("click", () => openDetails(ev));
        name.append(details);
        const creator = isStudentEvent(ev) ? (ev.submittedBy || ev.submitterId) + " (Student)" : ev.club;
        const types = { FREE: "Free", PAID: "Paid", COMPETITION: "Competition" };
        tr.append(node("td", ev.id, "text-light-on-surface-variant tabular-nums"), name,
            node("td", creator), node("td", ev.category), node("td", types[ev.type] || ev.type),
            node("td", fmtDate(ev.date)), node("td", fmtDate(ev.deadline)),
            node("td", (ev.registrations || 0) + " / " + ev.capacity, "tabular-nums"));
        const status = node("td");
        status.append(statusBadge(ev.status));
        const actions = node("td", null, "text-right");
        if (ev.status === "PENDING" && isStudentEvent(ev)) {
            const review = node("a", "Review Request", "rounded-lg bg-gold-accent text-on-gold px-2.5 py-1 font-label text-label-sm whitespace-nowrap");
            review.href = "/admin/event-approvals.html?id=" + encodeURIComponent(ev.id);
            actions.append(review);
        } else if (ev.status === "APPROVED") {
            actions.append(actionButton("Registrations", "regs", () => openRegistrations(ev)));
        } else {
            actions.append(actionButton(t("action.viewDetails"), "view", () => openDetails(ev)));
        }
        tr.append(status, actions);
        tbody.append(tr);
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
        const controls = node("div", null, "flex flex-wrap items-center gap-1.5 pt-gutter-sm");
        if (ev.status === "PENDING" && isStudentEvent(ev)) {
            controls.append(
                actionButton(t("action.approve"), "approve", () => { m.dismiss(); approveEvent(ev); }),
                actionButton(t("action.reject"), "reject", () => { m.dismiss(); rejectEvent(ev); }));
        }
        if (ev.status === "APPROVED") {
            controls.append(
                actionButton(t("action.viewRegistrations"), "regs", () => { m.dismiss(); openRegistrations(ev); }),
                actionButton(t("action.revoke"), "revoke", () => { m.dismiss(); revokeEvent(ev); }));
        }
        if (ev.status !== "DELETED") {
            controls.append(actionButton(t("action.delete"), "delete", () => { m.dismiss(); deleteEvent(ev); }));
        }
        m.body.append(statusBadge(ev.status), controls);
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
        const visible = events.filter((event) => tabMatches(event, "all"));
        const clubFilter = document.getElementById("filter-club");
        const selectedClub = clubFilter.value;
        const clubs = [...new Set(visible.map((event) => event.club).filter(Boolean))].sort();
        clubFilter.replaceChildren(new Option("All clubs", "all"), ...clubs.map((club) => new Option(club, club)));
        if (clubs.includes(selectedClub)) clubFilter.value = selectedClub;
        const counts = {
            total: visible.length,
            upcoming: visible.filter((event) => !isPast(event)).length,
            past: visible.filter(isPast).length,
            registrations: visible.reduce((sum, event) => sum + Number(event.registrations || 0), 0)
        };
        for (const [key, count] of Object.entries(counts)) {
            document.querySelector('[data-event-summary="' + key + '"]').textContent = count.toLocaleString();
        }
        drawTabs();
        filterRows();
    }

    onPageReady(() => {
        const cat = document.getElementById("filter-cat");
        for (const c of CATEGORIES) cat.add(new Option(c, c));
        document.getElementById("event-search").addEventListener("input", filterRows);
        document.getElementById("filter-cat").addEventListener("change", filterRows);
        document.getElementById("filter-club").addEventListener("change", filterRows);
        document.getElementById("filter-status").addEventListener("change", filterRows);
        document.getElementById("reset-filters").addEventListener("click", () => {
            document.getElementById("event-search").value = "";
            document.getElementById("filter-cat").value = "all";
            document.getElementById("filter-club").value = "all";
            document.getElementById("filter-status").value = "all";
            filterRows();
        });
        load();
    });
})();
