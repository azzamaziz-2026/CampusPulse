/* Live audit records, filtering and export for the reference log layout. */
"use strict";

(() => {
    const { t, node, toast, friendly, onPageReady } = window.AdminUI;
    const api = window.CampusPulseApi;
    let page = 1;
    let totalPages = 1;
    let requestId = 0;
    let reloadTimer;

    const byId = (id) => document.getElementById(id);
    const dialog = byId("log-detail-modal");
    const search = byId("log-search");
    const exportLink = byId("export-log-btn");
    const previous = byId("prev-page");
    const next = byId("next-page");
    const categories = [...document.querySelectorAll(".log-cat-btn")];
    const categoryNames = {
        MODERATION: "Moderation",
        USERS: "Users & Roles",
        CLUBS: "Clubs",
        SECURITY: "Security",
        PROFILE: "Profile"
    };

    function formatTimestamp(value) {
        const date = new Date(value);
        if (Number.isNaN(date.getTime())) return value || "";
        return date.toLocaleDateString("en-MY", { month: "short", day: "2-digit", year: "numeric" })
            + " · " + date.toLocaleTimeString("en-MY", { hour: "2-digit", minute: "2-digit", hour12: false });
    }

    function actor(entry) {
        return entry.actorName + " (" + entry.actorId + ")";
    }

    function target(entry) {
        return entry.targetType + " " + entry.targetId;
    }

    function openDetails(entry) {
        byId("detail-log-id").textContent = entry.logId;
        byId("detail-timestamp").textContent = formatTimestamp(entry.timestamp);
        byId("detail-actor").textContent = actor(entry);
        byId("detail-target").textContent = target(entry);
        byId("detail-outcome").textContent = entry.outcome;
        byId("detail-note").textContent = [entry.description, entry.reason].filter(Boolean).join(" · ") || "—";
        dialog.showModal();
    }

    function renderRow(entry) {
        const row = node("tr", null, "log-row transition-colors");
        const cell = "py-3.5 pr-4 whitespace-nowrap";
        row.append(
            node("td", formatTimestamp(entry.timestamp), cell + " text-light-on-surface-variant"),
            node("td", entry.logId, cell + " font-label text-label-sm"),
            node("td", actor(entry), cell)
        );
        const action = node("td", null, cell);
        const label = entry.action.toLowerCase().replaceAll("_", " ");
        action.append(node("span", label, "log-action rounded-full px-2.5 py-0.5 font-label text-label-sm "
            + (entry.outcome === "SUCCESS" ? "bg-success-bg text-success-green" : "bg-hibiscus-bg text-hibiscus-red")));
        const summary = node("td", null, "py-3.5 pr-4");
        summary.append(node("div", target(entry), "font-label text-label-md"));
        if (entry.description) summary.append(node("div", entry.description, "text-light-on-surface-variant"));
        const details = node("td", null, "py-3.5 text-right whitespace-nowrap");
        const inspect = node("button", t("action.inspect"), "font-label text-label-sm text-navy-brand hover:underline");
        inspect.type = "button";
        inspect.addEventListener("click", () => openDetails(entry));
        details.append(inspect);
        row.append(action, summary,
            node("td", categoryNames[entry.category] || entry.category, cell + " text-light-on-surface-variant"),
            details);
        return row;
    }

    function render(data) {
        page = data.page;
        totalPages = data.totalPages;
        const number = new Intl.NumberFormat(document.documentElement.lang);
        for (const metric of document.querySelectorAll("[data-log-metric]")) {
            metric.textContent = number.format(data.summary[metric.dataset.logMetric]);
        }
        byId("log-table-body").replaceChildren(...data.entries.map(renderRow));
        byId("log-empty-state").hidden = data.entries.length > 0;
        byId("log-count-label").textContent = t("log.showing") + " "
            + number.format(data.entries.length) + " / " + number.format(data.total);
        previous.disabled = page <= 1;
        next.disabled = page >= totalPages;
    }

    function query() {
        const params = new URLSearchParams();
        const category = categories.find((button) => button.getAttribute("aria-pressed") === "true");
        if (category.dataset.category !== "all") params.set("category", category.dataset.category.toUpperCase());
        if (search.value.trim()) params.set("q", search.value.trim());
        return params;
    }

    function reload(delay = 0) {
        clearTimeout(reloadTimer);
        const id = ++requestId;
        const params = query();
        exportLink.href = "/api/admin/audit/export" + (params.size ? "?" + params : "");
        params.set("page", page);
        reloadTimer = setTimeout(async () => {
            try {
                const data = await api.get("/api/admin/audit?" + params);
                if (requestId === id) render(data);
            } catch (error) {
                if (requestId === id) toast(friendly(error), "error");
            }
        }, delay);
    }

    onPageReady(() => {
        for (const category of categories) {
            category.addEventListener("click", () => {
                for (const button of categories) button.setAttribute("aria-pressed", String(button === category));
                page = 1;
                reload();
            });
        }
        search.addEventListener("input", () => {
            page = 1;
            reload(300);
        });
        previous.addEventListener("click", () => {
            if (page <= 1) return;
            page--;
            reload();
        });
        next.addEventListener("click", () => {
            if (page >= totalPages) return;
            page++;
            reload();
        });
        byId("log-detail-close").addEventListener("click", () => dialog.close());
        byId("log-detail-done").addEventListener("click", () => dialog.close());
        dialog.addEventListener("click", (event) => {
            if (event.target === dialog) dialog.close();
        });
        reload();
    });
})();
