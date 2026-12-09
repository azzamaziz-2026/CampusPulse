/**
 * Event Approvals page logic (frontend/js/admin-approvals.js).
 * Moderation queue for individual STUDENT events only - the Java
 * backend guarantees club events never appear here and can never be
 * rejected. Approve/Reject call the authoritative backend rules.
 */
"use strict";

(() => {
    const { t, node, icon, toast, friendly, run, confirmModal, reasonModal, modal, onPageReady } = window.AdminUI;
    const api = window.CampusPulseApi;

    const CATEGORIES = ["Academic Talk", "Workshop", "Competition", "Sports", "Club Activity", "Career", "Volunteering", "Community / Social"];
    let events = [];
    let currentTab = "pending";

    function fmtDate(value) {
        if (!value) return "";
        try { return new Date(value + "T12:00:00Z").toLocaleDateString("en-MY", { dateStyle: "medium", timeZone: "UTC" }); }
        catch (e) { return value; }
    }

    function statusBadge(status) {
        const map = { PENDING: "badge-pending", APPROVED: "badge-approved", REJECTED: "badge-rejected" };
        return node("span", t("status." + status.toLowerCase()), "badge " + (map[status] || "badge-neutral"));
    }

    function drawSummary(pending, approved, rejected) {
        const host = document.getElementById("summary-cards");
        host.replaceChildren(
            summaryCard(t("status.pending") + " Requests", pending, "hourglass_top", "bg-gold-soft text-on-gold", "text-light-on-surface"),
            summaryCard(t("status.approved") + " Requests", approved, "check_circle", "bg-success-bg text-success-green", "text-success-green"),
            summaryCard(t("status.rejected") + " Requests", rejected, "cancel", "bg-hibiscus-bg text-hibiscus-red", "text-hibiscus-red")
        );
    }

    function summaryCard(label, value, iconName, iconClasses, valueClasses) {
        const card = node("article", null, "rounded-xl bg-light-surface-card border border-light-outline-variant p-card-pad shadow-card flex items-center justify-between");
        const left = node("div", null, "flex flex-col gap-gutter-xs");
        left.append(
            node("span", label, "font-label text-label-sm text-light-on-surface-variant"),
            node("span", String(value), "font-headline text-headline-lg tabular-nums " + valueClasses));
        const ico = node("span", null, "w-10 h-10 rounded-lg inline-flex items-center justify-center " + iconClasses);
        ico.appendChild(icon(iconName, "text-[20px]"));
        card.append(left, ico);
        return card;
    }

    function drawTabs() {
        const counts = { pending: 0, approved: 0, rejected: 0 };
        for (const ev of events) counts[ev.status.toLowerCase()] = (counts[ev.status.toLowerCase()] || 0) + 1;
        const host = document.getElementById("tabs");
        host.replaceChildren();
        for (const key of ["pending", "approved", "rejected"]) {
            const btn = node("button", t("status." + key) + " (" + counts[key] + ")",
                key === currentTab
                    ? "rounded-lg bg-navy-brand text-on-navy px-4 py-2 font-label text-label-md"
                    : "rounded-lg bg-light-surface-card text-light-on-surface-variant border border-light-outline-variant px-4 py-2 font-label text-label-md hover:bg-light-surface-subtle");
            btn.type = "button";
            btn.setAttribute("role", "tab");
            btn.setAttribute("aria-selected", String(key === currentTab));
            btn.addEventListener("click", () => { currentTab = key; drawTabs(); filterRows(); });
            host.appendChild(btn);
        }
    }

    function matchesFilters(ev) {
        if (ev.status.toLowerCase() !== currentTab) return false;
        const q = (document.getElementById("approval-search").value || "").toLowerCase();
        if (q && (ev.title + " " + ev.id + " " + (ev.submittedBy || "")).toLowerCase().indexOf(q) < 0) return false;
        const cat = document.getElementById("filter-cat").value;
        if (cat !== "all" && ev.category !== cat) return false;
        const type = document.getElementById("filter-type").value;
        if (type !== "all" && ev.type !== type) return false;
        return true;
    }

    function filterRows() {
        const tbody = document.getElementById("approvals-tbody");
        tbody.replaceChildren();
        const rows = events.filter(matchesFilters);
        if (!rows.length) {
            const tr = node("tr");
            const td = node("td", t("empty.none"), "py-3 text-light-on-surface-variant");
            td.colSpan = 9;
            tr.appendChild(td);
            tbody.appendChild(tr);
            return;
        }
        for (const ev of rows) drawRow(ev, tbody);
    }

    function drawRow(ev, tbody) {
        const tr = node("tr");
        tr.appendChild(node("td", ev.id, "text-light-on-surface-variant tabular-nums"));
        tr.appendChild(node("td", ev.title, "font-label text-label-md text-light-on-surface"));
        tr.appendChild(node("td", ev.submittedBy || ev.submitterId, "text-light-on-surface-variant"));
        tr.appendChild(node("td", ev.category));
        tr.appendChild(node("td", ev.type));
        tr.appendChild(node("td", fmtDate(ev.date), "tabular-nums"));
        tr.appendChild(node("td", String(ev.capacity), "tabular-nums"));
        const statusCell = node("td");
        statusCell.appendChild(statusBadge(ev.status));
        tr.appendChild(statusCell);
        const actions = node("td", null, "text-right");
        const group = node("div", null, "inline-flex items-center gap-1.5");
        const view = node("button", t("action.viewDetails"), "rounded-lg border border-light-outline-variant bg-light-surface-card px-2.5 py-1 font-label text-label-sm text-navy-brand hover:bg-light-surface-subtle whitespace-nowrap");
        view.type = "button";
        view.addEventListener("click", () => openReview(ev));
        group.appendChild(view);
        if (ev.status === "PENDING") {
            const approve = node("button", t("action.approve"), "rounded-lg bg-success-bg text-success-green px-2.5 py-1 font-label text-label-sm hover:opacity-90");
            approve.type = "button";
            approve.addEventListener("click", () => approveEvent(ev, approve));
            const reject = node("button", t("action.reject"), "rounded-lg bg-hibiscus-bg text-hibiscus-red px-2.5 py-1 font-label text-label-sm hover:opacity-90");
            reject.type = "button";
            reject.addEventListener("click", () => rejectEvent(ev, reject));
            group.append(approve, reject);
        }
        actions.appendChild(group);
        tr.appendChild(actions);
        tbody.appendChild(tr);
    }

    function openReview(ev) {
        const m = modal(ev.title, { size: "lg" });
        const badge = statusBadge(ev.status);
        m.box.querySelector("h3").after(node("div", null, "pb-gutter-md"));
        const info = node("div", null, "grid grid-cols-1 sm:grid-cols-2 gap-gutter-lg font-body text-body-sm");
        const general = node("div", null, "flex flex-col gap-gutter-xs");
        general.appendChild(node("h3", "General Information", "font-label text-label-md text-navy-brand"));
        general.append(
            node("p", null, null),
            node("p", "Event Type: Independent Student Event"),
            node("p", "Lead Organizer: " + (ev.submittedBy || ev.submitterId)),
            node("p", "Category: " + ev.category + " · Type: " + ev.type),
            node("p", ev.description || "", "text-light-on-surface-variant"));
        const details = node("div", null, "flex flex-col gap-gutter-xs");
        details.appendChild(node("h3", "Date, Location & Registration", "font-label text-label-md text-navy-brand"));
        details.append(
            node("p", "Date & Time: " + fmtDate(ev.date) + " · " + (ev.time || ""), "tabular-nums"),
            node("p", "Venue: " + (ev.venue || "")),
            node("p", "Deadline: " + fmtDate(ev.deadline), "tabular-nums"),
            node("p", "Capacity: " + ev.capacity + " · Fee: " + (ev.feeDisplay || ""), "tabular-nums"),
            node("p", "Submitted: " + (ev.submittedOn || "—"), "tabular-nums"));
        if (ev.moderationReason) {
            details.appendChild(node("p", "Reason: " + ev.moderationReason, "text-hibiscus-red"));
        }
        info.append(general, details);
        m.body.appendChild(info);
        m.body.appendChild(badge);
        if (ev.status === "PENDING") {
            const actions = node("div", null, "flex items-center justify-end gap-gutter-md pt-gutter-md border-t border-light-outline-variant");
            const reject = node("button", "Reject Request", "rounded-lg bg-hibiscus-bg text-hibiscus-red px-4 py-2 font-label text-label-md hover:opacity-90");
            reject.type = "button";
            reject.addEventListener("click", async () => {
                m.dismiss();
                await rejectEvent(ev, null);
            });
            const approve = node("button", "Approve Request", "rounded-lg bg-success-green text-on-navy px-4 py-2 font-label text-label-md hover:opacity-90");
            approve.type = "button";
            approve.addEventListener("click", async () => {
                m.dismiss();
                await approveEvent(ev, null);
            });
            actions.append(reject, approve);
            m.body.appendChild(actions);
        }
    }

    function showToast(message) {
        const toastEl = document.getElementById("status-toast");
        document.getElementById("status-toast-msg").textContent = message;
        toastEl.classList.remove("hidden");
        toastEl.classList.add("flex");
        setTimeout(() => { toastEl.classList.add("hidden"); toastEl.classList.remove("flex"); }, 5000);
    }

    async function approveEvent(ev, button) {
        const ok = await confirmModal("Approve Request?",
            "Once approved, this independent student event will immediately become visible in the CampusPulse Event Feed.",
            "Confirm");
        if (!ok) return;
        await run(async () => {
            await api.put("/api/admin/events/" + encodeURIComponent(ev.id), { status: "APPROVED" });
            showToast("Student request approved and published to the student feed.");
            load();
        }, button);
    }

    async function rejectEvent(ev, button) {
        const reason = await reasonModal("Reject Request",
            "Provide a clear reason so the student organizer can revise and resubmit.",
            "Confirm Rejection",
            "e.g. Missing venue booking confirmation from HEPA…");
        if (reason == null) return;
        await run(async () => {
            await api.put("/api/admin/events/" + encodeURIComponent(ev.id), { status: "REJECTED", reason });
            showToast("Request rejected and feedback sent to student organizer.");
            load();
        }, button);
    }

    async function load() {
        try {
            events = await api.adminPending().then(async (pending) => {
                // the full moderation history of student requests
                const all = await api.adminEvents({});
                return all.filter((ev) => ev.submitterId && ev.submitterId !== "-" && ev.club === "INDEPENDENT");
            });
        } catch (err) {
            toast(friendly(err), "error");
            return;
        }
        const counts = { pending: 0, approved: 0, rejected: 0 };
        for (const ev of events) counts[ev.status.toLowerCase()] = (counts[ev.status.toLowerCase()] || 0) + 1;
        drawSummary(counts.pending, counts.approved, counts.rejected);
        drawTabs();
        filterRows();
        // deep-link ?id=E012 opens the review modal directly
        const wanted = new URLSearchParams(location.search).get("id");
        if (wanted) {
            const ev = events.find((e) => e.id === wanted);
            if (ev) openReview(ev);
        }
    }

    onPageReady(() => {
        const cat = document.getElementById("filter-cat");
        for (const c of CATEGORIES) {
            const opt = new Option(c, c);
            cat.add(opt);
        }
        document.getElementById("approval-search").addEventListener("input", filterRows);
        document.getElementById("filter-cat").addEventListener("change", filterRows);
        document.getElementById("filter-type").addEventListener("change", filterRows);
        document.getElementById("reset-filters").addEventListener("click", () => {
            document.getElementById("approval-search").value = "";
            document.getElementById("filter-cat").value = "all";
            document.getElementById("filter-type").value = "all";
            filterRows();
        });
        load();
    });
})();
