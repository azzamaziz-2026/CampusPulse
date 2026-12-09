/**
 * System Admin dashboard page logic (frontend/js/admin-dashboard.js).
 * All statistics, the pending queue, the chart buckets and the
 * recent-activity list come from the Java backend (/api/admin/*).
 */
"use strict";

(() => {
    const { t, node, icon, toast, friendly, run, reasonModal, onPageReady } = window.AdminUI;
    const api = window.CampusPulseApi;

    function kpiCard(label, value, iconName, iconClasses, textClasses) {
        const card = node("article", null,
            "h-full rounded-xl bg-light-surface-card border border-light-outline-variant p-card-pad shadow-card flex flex-col justify-between gap-gutter-sm");
        const head = node("div", null, "flex items-center justify-between gap-2");
        head.appendChild(node("span", label, "font-label text-label-sm text-light-on-surface-variant"));
        const badge = node("span", null,
            "w-8 h-8 rounded-lg inline-flex items-center justify-center shrink-0 " + (iconClasses || "bg-light-surface-subtle text-navy-brand"));
        badge.appendChild(icon(iconName, "text-[18px]"));
        head.appendChild(badge);
        const valueEl = node("p", String(value), "font-body font-bold text-headline-lg " + (textClasses || "text-navy-brand"));
        card.append(head, valueEl);
        return card;
    }

    function fmtDate(value) {
        if (!value) return "";
        try { return new Date(value + "T12:00:00Z").toLocaleDateString("en-MY", { dateStyle: "medium", timeZone: "UTC" }); }
        catch (e) { return value; }
    }

    function drawPending(rows) {
        const tbody = document.getElementById("pending-tbody");
        tbody.replaceChildren();
        if (!rows.length) {
            const tr = node("tr");
            const td = node("td", t("empty.none"), "py-3 text-light-on-surface-variant");
            td.colSpan = 6;
            tr.appendChild(td);
            tbody.appendChild(tr);
            return;
        }
        for (const ev of rows) {
            const tr = node("tr");
            tr.appendChild(node("td", ev.title, "pr-4 font-label text-label-md text-light-on-surface"));
            tr.appendChild(node("td", ev.submittedBy || ev.submitterId, "text-light-on-surface-variant"));
            const cat = node("td");
            cat.appendChild(node("span", ev.category, "rounded-full bg-light-surface-subtle text-navy-brand px-2.5 py-0.5 font-label text-label-sm"));
            tr.appendChild(cat);
            tr.appendChild(node("td", fmtDate(ev.date), "text-light-on-surface-variant tabular-nums"));
            tr.appendChild(node("td", ev.submittedOn ? fmtDate(ev.submittedOn.substring(0, 10)) : "—", "text-light-on-surface-variant tabular-nums"));
            const actions = node("td", null, "text-right");
            const group = node("div", null, "inline-flex items-center justify-end gap-gutter-sm");
            const reject = node("button", t("action.reject"), "inline-flex items-center rounded-lg border border-hibiscus-red bg-light-surface-card text-hibiscus-red px-3 py-1.5 font-label text-label-sm hover:bg-hibiscus-bg transition-colors");
            reject.type = "button";
            reject.addEventListener("click", () => rejectEvent(ev, reject));
            const review = node("a", t("action.viewDetails"), "inline-flex items-center rounded-lg bg-navy-brand text-on-navy px-3 py-1.5 font-label text-label-sm hover:bg-navy-hover transition-colors");
            review.href = "/admin/event-approvals.html?id=" + encodeURIComponent(ev.id);
            group.append(reject, review);
            actions.appendChild(group);
            tr.appendChild(actions);
            tbody.appendChild(tr);
        }
    }

    async function rejectEvent(ev, button) {
        const reason = await reasonModal(t("action.reject"), ev.title, t("action.reject"));
        if (reason == null) return;
        await run(async () => {
            await api.put("/api/admin/events/" + encodeURIComponent(ev.id), { status: "REJECTED", reason });
            toast("Event rejected", "success");
            load();
        }, button);
    }

    function drawChart(buckets) {
        const max = Math.max(1, ...buckets.map((b) => b.registrations));
        const niceMax = niceCeiling(max);
        const yaxis = document.getElementById("chart-yaxis");
        yaxis.replaceChildren();
        for (let i = 4; i >= 0; i--) {
            yaxis.appendChild(node("span", String(Math.round(niceMax * i / 4))));
        }
        const bars = document.getElementById("chart-bars");
        bars.replaceChildren();
        const xaxis = document.getElementById("chart-xaxis");
        xaxis.replaceChildren();
        buckets.forEach((b, i) => {
            const col = node("div", null, "flex flex-col items-center justify-end h-full");
            col.appendChild(node("span", String(b.registrations), "font-label text-label-sm text-light-on-surface-variant tabular-nums mb-1"));
            const height = Math.max(4, Math.round(b.registrations * 232 / niceMax));
            const bar = node("div", null, null);
            bar.className = "chart-bar" + (b.registrations === 0 ? " muted" : "") + (i === buckets.length - 1 ? " current" : "");
            bar.style.height = height + "px";
            bar.setAttribute("role", "img");
            bar.setAttribute("aria-label", b.label + ": " + b.registrations);
            col.appendChild(bar);
            bars.appendChild(col);
            xaxis.appendChild(node("span", b.label, i === buckets.length - 1 ? "text-navy-brand font-semibold" : "text-light-on-surface-variant"));
        });
    }

    function niceCeiling(value) {
        if (value <= 5) return 5;
        const magnitude = Math.pow(10, Math.floor(Math.log10(value)));
        return Math.ceil(value / (magnitude / 2)) * (magnitude / 2);
    }

    function drawActivity(entries) {
        const list = document.getElementById("activity-list");
        list.replaceChildren();
        if (!entries.length) {
            const li = node("li", t("empty.none"), "py-3 font-body text-body-sm text-light-on-surface-variant");
            list.appendChild(li);
            return;
        }
        for (const entry of entries) {
            const li = node("li", null, "py-3 flex items-start justify-between gap-gutter-sm");
            const left = node("div", null, "flex items-start gap-gutter-md min-w-0");
            const ico = node("span", null, "w-8 h-8 rounded-lg inline-flex items-center justify-center shrink-0 mt-0.5 " + activityStyle(entry.action));
            ico.appendChild(icon(activityIcon(entry.action), "text-[16px]"));
            left.appendChild(ico);
            const text = node("span", null, "font-body text-body-sm text-light-on-surface text-pretty");
            text.textContent = activityText(entry);
            left.appendChild(text);
            li.appendChild(left);
            li.appendChild(node("span", entry.timestamp, "font-label text-label-sm text-light-on-surface-variant tabular-nums shrink-0"));
            list.appendChild(li);
        }
    }

    function activityStyle(action) {
        if (action.indexOf("REJECT") >= 0 || action.indexOf("REVOKE") >= 0 || action.indexOf("DELETE") >= 0) return "bg-hibiscus-bg text-hibiscus-red";
        if (action.indexOf("APPROVE") >= 0) return "bg-success-bg text-success-green";
        if (action.indexOf("SUSPEND") >= 0 || action.indexOf("PASSWORD") >= 0) return "bg-gold-soft text-on-gold";
        return "bg-light-surface-subtle text-navy-brand";
    }

    function activityIcon(action) {
        if (action.indexOf("APPROVE") >= 0) return "check_circle";
        if (action.indexOf("REJECT") >= 0) return "cancel";
        if (action.indexOf("REVOKE") >= 0) return "undo";
        if (action.indexOf("DELETE") >= 0) return "delete";
        if (action.indexOf("CREATE") >= 0) return "add_circle";
        if (action.indexOf("SUSPEND") >= 0) return "block";
        if (action.indexOf("REACTIV") >= 0) return "restart_alt";
        if (action.indexOf("PASSWORD") >= 0) return "lock";
        return "info";
    }

    function activityText(entry) {
        return entry.description + " — " + entry.actorName;
    }

    async function load() {
        let data;
        try {
            data = await api.adminDashboard();
        } catch (err) {
            toast(friendly(err), "error");
            return;
        }
        const kpis = document.getElementById("kpi-row");
        kpis.replaceChildren(
            kpiCard(t("dash.pendingTitle").replace(" Event", ""), data.pendingEvents, "fact_check", "bg-gold-soft text-on-gold", "text-navy-brand"),
            kpiCard("Total Users", data.totalUsers, "group"),
            kpiCard("Upcoming Events", data.upcomingEvents, "event_available"),
            kpiCard(t("status.rejected") + " Events", data.rejectedEvents, "event_busy", "bg-hibiscus-bg text-hibiscus-red", "text-hibiscus-red")
        );
        try {
            const pending = await api.adminPending();
            drawPending(pending);
        } catch (err) {
            toast(friendly(err), "error");
        }
        drawChart(data.registrationChart || []);
        drawActivity(data.recentActivity || []);
    }

    onPageReady(load);
})();
