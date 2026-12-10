/**
 * Event Approvals page logic (frontend/js/admin-approvals.js).
 * Moderation queue for individual STUDENT events only - the Java
 * backend guarantees club events never appear here and can never be
 * rejected. Approve/Reject call the authoritative backend rules.
 */
"use strict";

(() => {
    const { t, node, icon, toast, friendly, run, onPageReady } = window.AdminUI;
    const api = window.CampusPulseApi;

    const CATEGORIES = ["Academic Talk", "Workshop", "Competition", "Sports", "Club Activity", "Career", "Volunteering", "Community / Social"];
    const byId = (id) => document.getElementById(id);
    const review = byId("review-modal");
    const approve = byId("approve-modal");
    const reject = byId("reject-modal");
    const reason = byId("reject-reason");
    const types = { FREE: "Free", PAID: "Paid", COMPETITION: "Competition" };
    let events = [];
    let selected;
    let toastTimer;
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
        const faculty = byId("filter-faculty").value;
        if (faculty !== "all" && ev.faculty !== faculty) return false;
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
        const tr = node("tr", null, "admin-data-row");
        tr.appendChild(node("td", ev.id, "text-light-on-surface-variant tabular-nums"));
        tr.appendChild(node("td", ev.title, "font-label text-label-md text-light-on-surface"));
        tr.appendChild(node("td", [ev.submittedBy || ev.submitterId, ev.faculty].filter(Boolean).join(" · "), "text-light-on-surface-variant"));
        tr.appendChild(node("td", ev.category));
        tr.appendChild(node("td", types[ev.type] || ev.type));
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
            const approveButton = node("button", t("action.approve"), "rounded-lg bg-success-bg text-success-green px-2.5 py-1 font-label text-label-sm hover:opacity-90");
            approveButton.type = "button";
            approveButton.addEventListener("click", () => openDecision(ev, approve));
            const rejectButton = node("button", t("action.reject"), "rounded-lg bg-hibiscus-bg text-hibiscus-red px-2.5 py-1 font-label text-label-sm hover:opacity-90");
            rejectButton.type = "button";
            rejectButton.addEventListener("click", () => openDecision(ev, reject));
            group.append(approveButton, rejectButton);
        }
        actions.appendChild(group);
        tr.appendChild(actions);
        tbody.appendChild(tr);
    }

    function openReview(ev) {
        selected = ev;
        byId("review-title").textContent = ev.title;
        const fields = {
            reference: ev.id + (ev.submittedOn && ev.submittedOn !== "-" ? " · Submitted " + fmtDate(ev.submittedOn.slice(0, 10)) : ""),
            organizer: [ev.submittedBy || ev.submitterId, ev.faculty].filter(Boolean).join(" · "),
            category: ev.category,
            type: types[ev.type] || ev.type,
            description: ev.description,
            date: [fmtDate(ev.date), ev.time].filter(Boolean).join(" · "),
            venue: ev.venue,
            deadline: fmtDate(ev.deadline),
            capacity: ev.capacity,
            fee: ev.feeDisplay,
            remaining: ev.remainingSeats,
            reason: ev.moderationReason === "-" ? "" : ev.moderationReason
        };
        for (const [key, value] of Object.entries(fields)) {
            const field = review.querySelector('[data-review="' + key + '"]');
            field.textContent = value ?? "";
            if (key === "reason") field.hidden = !value;
        }
        const status = review.querySelector('[data-review="status"]');
        status.replaceChildren(statusBadge(ev.status));
        status.className = "";
        byId("review-actions").hidden = ev.status !== "PENDING";
        review.showModal();
    }

    function openDecision(ev, dialog) {
        selected = ev;
        if (dialog === reject) reason.value = "";
        if (review.open) review.close();
        dialog.showModal();
    }

    function submitDecision(dialog, status, button) {
        const comment = reason.value.trim();
        if (status === "REJECTED" && !comment) {
            reason.value = "";
            reason.reportValidity();
            return;
        }
        const eventId = selected.id;
        run(async () => {
            await api.put("/api/admin/events/" + encodeURIComponent(eventId),
                status === "REJECTED" ? { status, reason: comment } : { status });
            dialog.close();
            showToast(status === "APPROVED"
                ? "Student request approved and published to the student feed."
                : "Request rejected and feedback sent to student organizer.");
            await load();
        }, button);
    }

    function showToast(message) {
        const toastEl = document.getElementById("status-toast");
        document.getElementById("status-toast-msg").textContent = message;
        toastEl.classList.remove("hidden");
        toastEl.classList.add("flex");
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => { toastEl.classList.add("hidden"); toastEl.classList.remove("flex"); }, 5000);
    }

    async function load(openRequested = false) {
        try {
            const [all, students] = await Promise.all([api.adminEvents({}), api.adminUsers({ role: "STUDENT" })]);
            const byStudent = new Map(students.map((student) => [student.id, student]));
            events = all.filter((ev) => ev.submitterId && ev.submitterId !== "-" && ev.club === "INDEPENDENT");
            for (const event of events) {
                const student = byStudent.get(event.submitterId);
                event.faculty = student?.faculty || "";
                event.submittedBy = student?.name || event.submitterId;
            }
            const faculty = byId("filter-faculty");
            const currentFaculty = faculty.value;
            const available = [...new Set(events.map((event) => event.faculty).filter(Boolean))].sort();
            faculty.replaceChildren(new Option("All faculties", "all"),
                ...available.map((name) => new Option(name, name)));
            faculty.value = available.includes(currentFaculty) ? currentFaculty : "all";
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
        if (openRequested && wanted) {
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
        byId("filter-type").add(new Option("Free", "FREE"));
        byId("filter-type").add(new Option("Paid", "PAID"));
        byId("filter-type").add(new Option("Competition", "COMPETITION"));
        byId("filter-type").addEventListener("change", filterRows);
        byId("filter-faculty").addEventListener("change", filterRows);
        document.getElementById("reset-filters").addEventListener("click", () => {
            document.getElementById("approval-search").value = "";
            document.getElementById("filter-cat").value = "all";
            byId("filter-type").value = "all";
            byId("filter-faculty").value = "all";
            filterRows();
        });
        byId("close-review").onclick = () => review.close();
        byId("cancel-approve").onclick = () => approve.close();
        byId("cancel-reject").onclick = () => reject.close();
        byId("review-approve-btn").onclick = () => openDecision(selected, approve);
        byId("review-reject-btn").onclick = () => openDecision(selected, reject);
        byId("confirm-approve").onclick = (event) => submitDecision(approve, "APPROVED", event.currentTarget);
        byId("confirm-reject").onclick = (event) => submitDecision(reject, "REJECTED", event.currentTarget);
        for (const dialog of [review, approve, reject]) {
            dialog.addEventListener("click", (event) => {
                if (event.target === dialog) dialog.close();
            });
        }
        load(true);
    });
})();
