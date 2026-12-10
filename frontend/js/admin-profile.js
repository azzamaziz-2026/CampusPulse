/**
 * Admin Profile page logic (frontend/js/admin-profile.js).
 * Shows the authenticated administrator's real record and lets
 * them edit their profile or change their password through the
 * Java backend (never in frontend JS alone).
 */
"use strict";

(() => {
    const { run, onPageReady } = window.AdminUI;
    const api = window.CampusPulseApi;

    function draw(account) {
        document.getElementById("profile-avatar").textContent =
            String(account.name || "?").trim().split(/\s+/).slice(0, 2)
                .map((p) => p.charAt(0)).join("").toUpperCase();
        document.getElementById("profile-name").textContent = account.name;
        document.getElementById("profile-id").textContent = account.id;
        document.getElementById("admin-email-display").textContent = account.email || "—";
        document.getElementById("admin-dept-display").textContent = account.department || "—";
        document.getElementById("admin-bio-display").textContent = account.bio || "";
    }

    async function drawStatistics() {
        const [events, clubs] = await Promise.allSettled([api.adminEvents({}), api.adminClubs()]);
        if (events.status === "fulfilled") {
            const requests = events.value.filter((event) => event.submitterId && event.submitterId !== "-");
            const reviewed = requests.filter((event) => ["APPROVED", "REJECTED", "REVOKED"].includes(event.status));
            document.querySelector('[data-profile-stat="reviewed"]').textContent = reviewed.length.toLocaleString();
            document.querySelector('[data-profile-stat="pending"]').textContent =
                requests.filter((event) => event.status === "PENDING").length.toLocaleString();
        }
        if (clubs.status === "fulfilled") {
            document.querySelector('[data-profile-stat="clubs"]').textContent = clubs.value.length.toLocaleString();
        }
    }

    const dialog = document.getElementById("edit-profile-modal");
    const form = document.getElementById("edit-profile-form");
    const controls = {
        name: document.getElementById("edit-admin-name"),
        email: document.getElementById("edit-admin-email"),
        department: document.getElementById("edit-admin-dept"),
        bio: document.getElementById("edit-admin-bio")
    };
    const submit = form.querySelector('[type="submit"]');

    function openEdit(account) {
        for (const [name, control] of Object.entries(controls)) control.value = account[name] || "";
        dialog.showModal();
    }

    form.addEventListener("submit", (event) => {
        event.preventDefault();
        run(async () => {
            await api.put("/api/admin/account", {
                name: controls.name.value, email: controls.email.value,
                department: controls.department.value, bio: controls.bio.value
            });
            dialog.close();
            location.reload();
        }, submit);
    });
    for (const id of ["edit-profile-close", "edit-profile-cancel"]) {
        document.getElementById(id).addEventListener("click", () => dialog.close());
    }
    dialog.addEventListener("click", (event) => {
        if (event.target === dialog) dialog.close();
    });

    onPageReady((account) => {
        draw(account);
        document.getElementById("edit-profile-btn").addEventListener("click", () => openEdit(account));
        drawStatistics();
    });
})();
