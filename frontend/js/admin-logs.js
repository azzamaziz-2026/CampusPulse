/**
 * System Audit Log page logic (frontend/js/admin-logs.js).
 * Reads the persisted, append-only audit trail from the Java
 * backend. Pagination and filtering run server-side; the CSV
 * export downloads the entries matching the CURRENT filters.
 */
"use strict";

(() => {
    const { t, node, toast, friendly, run, modal, onPageReady } = window.AdminUI;
    const api = window.CampusPulseApi;

    let page = 1;
    let totalPages = 1;
    let total = 0;
    let reloadTimer = null;

    function fmtTimestamp(value) {
        if (!value) return "";
        try {
            const d = new Date(value);
            return d.toLocaleString("en-MY", { dateStyle: "medium", timeStyle: "short" });
        } catch (e) {
            return value;
        }
    }

    function categoryBadge(category) {
        const map = {
            MODERATION: "badge-pending", USERS: "badge-role-club",
            CLUBS: "badge-role-student", SECURITY: "badge-rejected", PROFILE: "badge-neutral"
        };
        return node("span", category, "badge " + (map[category] || "badge-neutral"));
    }

    function drawRows(data) {
        total = data.total;
        totalPages = data.totalPages;
        page = data.page;
        const tbody = document.getElementById("audit-tbody");
        tbody.replaceChildren();
        if (!data.entries.length) {
            const tr = node("tr");
            const td = node("td", t("empty.none"), "py-3 text-light-on-surface-variant");
            td.colSpan = 8;
            tr.appendChild(td);
            tbody.appendChild(tr);
        } else {
            for (const entry of data.entries) drawRow(entry, tbody);
        }
        document.getElementById("page-info").textContent =
            (t("log.showing") || "Showing") + " " + data.entries.length + " / " + total
            + " · " + (t("log.page") || "Page") + " " + page + " / " + totalPages;
        document.getElementById("prev-page").disabled = page <= 1;
        document.getElementById("next-page").disabled = page >= totalPages;
    }

    function drawRow(entry, tbody) {
        const tr = node("tr");
        tr.appendChild(node("td", entry.logId, "text-light-on-surface-variant tabular-nums"));
        tr.appendChild(node("td", fmtTimestamp(entry.timestamp), "tabular-nums"));
        tr.appendChild(node("td", entry.actorName + " (" + entry.actorId + ")", "text-light-on-surface-variant"));
        tr.appendChild(node("td", entry.action, "font-label text-label-sm"));
        tr.appendChild(node("td", entry.targetType + " " + entry.targetId, "text-light-on-surface-variant"));
        const cat = node("td");
        cat.appendChild(categoryBadge(entry.category));
        tr.appendChild(cat);
        tr.appendChild(node("td", entry.outcome, entry.outcome === "SUCCESS" ? "text-success-green" : "text-hibiscus-red"));
        const actions = node("td", null, "text-right");
        const inspect = node("button", t("action.inspect"), "rounded-lg border border-light-outline-variant bg-light-surface-card px-2.5 py-1 font-label text-label-sm text-navy-brand hover:bg-light-surface-subtle");
        inspect.type = "button";
        inspect.addEventListener("click", () => openInspect(entry));
        actions.appendChild(inspect);
        tr.appendChild(actions);
        tbody.appendChild(tr);
    }

    function openInspect(entry) {
        const m = modal(entry.logId + " — " + entry.action, { size: "lg" });
        const info = node("div", null, "grid grid-cols-1 sm:grid-cols-2 gap-gutter-lg font-body text-body-sm");
        const rows = [
            ["Log ID", entry.logId],
            ["Timestamp", fmtTimestamp(entry.timestamp)],
            ["Actor", entry.actorName + " (" + entry.actorId + ")"],
            ["Actor Role", entry.actorRole],
            ["Action", entry.action],
            ["Target", entry.targetType + " " + entry.targetId],
            ["Category", entry.category],
            ["Outcome", entry.outcome]
        ];
        for (const [label, value] of rows) {
            const div = node("div", null, "flex flex-col gap-gutter-xs");
            div.appendChild(node("span", label, "font-label text-label-sm text-light-on-surface-variant"));
            div.appendChild(node("span", value, "font-body text-body-md text-light-on-surface"));
            info.appendChild(div);
        }
        m.body.appendChild(info);
        if (entry.description) {
            m.body.appendChild(node("p", entry.description, "font-body text-body-sm text-light-on-surface-variant"));
        }
        if (entry.reason) {
            m.body.appendChild(node("p", "Reason: " + entry.reason, "font-body text-body-sm text-hibiscus-red"));
        }
    }

    function currentQuery() {
        const params = new URLSearchParams();
        const q = document.getElementById("audit-search").value.trim();
        if (q) params.set("q", q);
        const cat = document.getElementById("filter-category").value;
        if (cat && cat !== "ALL") params.set("category", cat);
        params.set("page", String(page));
        return params;
    }

    function syncExportLink() {
        // the CSV export downloads entries matching the CURRENT filters
        const params = currentQuery();
        params.delete("page");
        const link = document.getElementById("export-csv");
        link.href = "/api/admin/audit/export" + (params.toString() ? "?" + params.toString() : "");
    }

    async function load() {
        try {
            const data = await api.get("/api/admin/audit?" + currentQuery().toString());
            drawRows(data);
            syncExportLink();
        } catch (err) {
            toast(friendly(err), "error");
        }
    }

    function scheduleReload() {
        clearTimeout(reloadTimer);
        reloadTimer = setTimeout(() => { page = 1; load(); }, 300);
    }

    onPageReady(() => {
        document.getElementById("audit-search").addEventListener("input", () => { page = 1; scheduleReload(); });
        document.getElementById("filter-category").addEventListener("change", () => { page = 1; load(); });
        document.getElementById("reset-filters").addEventListener("click", () => {
            document.getElementById("audit-search").value = "";
            document.getElementById("filter-category").value = "ALL";
            page = 1;
            load();
        });
        document.getElementById("prev-page").addEventListener("click", () => {
            if (page > 1) { page--; load(); }
        });
        document.getElementById("next-page").addEventListener("click", () => {
            if (page < totalPages) { page++; load(); }
        });
        load();
    });
})();
