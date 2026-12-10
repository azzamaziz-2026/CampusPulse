/**
 * CampusPulse central API client (Phase 6A).
 *
 * The ONLY place in the frontend that talks to the Java server.
 * Every screen uses CampusPulseApi.request() - no fetch calls are
 * duplicated anywhere else.
 *
 * - Session authentication rides in the HttpOnly CPSESSION cookie
 *   (the browser sends it automatically; JS never reads it).
 * - X-Requested-With is always sent: it marks our own requests and
 *   blocks cross-site form posts (CSRF defence, enforced by Java).
 * - No passwords or keys are ever stored in JS or browser storage;
 *   the login password lives only inside the login request.
 * - Responses use the CampusPulse envelope:
 *       { success: true|false, message, data? , errorCode? }
 */

/* global window, fetch, AbortController, setTimeout, clearTimeout */

const CampusPulseApi = (() => {
    "use strict";

    const TIMEOUT_MS = 15000;   // 15 s: generous for local requests

    // ----- public helpers -----

    /** True when a failure looks like the server is unreachable. */
    function isNetworkError(err) {
        return Boolean(err && err.network);
    }

    /** Error code (e.g. "AUTH_REQUIRED") or null. */
    function errorCode(err) {
        return err && err.errorCode ? err.errorCode : null;
    }

    /**
     * Performs a JSON request against the Java backend.
     *
     * @param {string} method - GET / POST / PUT / DELETE
     * @param {string} path   - e.g. "/api/auth/login"
     * @param {Object|null} body - sent as JSON (may be null)
     * @returns {Promise<Object>} resolved with response.data when
     *          success is true; rejected with an Error carrying
     *          { network, status, errorCode, message } otherwise.
     */
    async function request(method, path, body, timeout = TIMEOUT_MS) {
        const isPath = path.startsWith("/");
        const isAbsoluteUrl = /^https?:\/\//i.test(path);
        if (!isPath && !isAbsoluteUrl) {
            throw clientError("INVALID_PATH", "Bad request path");
        }

        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeout);

        let response;
        try {
            response = await fetch(path, {
                method,
                headers: {
                    "Accept": "application/json",
                    "X-Requested-With": "XMLHttpRequest"
                },
                body: body == null ? undefined : JSON.stringify(body),
                credentials: "same-origin",
                signal: controller.signal
            });
        } catch (fetchErr) {
            clearTimeout(timer);
            if (fetchErr && fetchErr.name === "AbortError") {
                throw clientError("TIMEOUT",
                    "The server took too long to respond. Please try again.",
                    { network: true });
            }
            // fetch only rejects for network-level problems
            throw clientError("NETWORK_ERROR",
                "Could not reach the CampusPulse server. Is it running?",
                { network: true });
        }
        clearTimeout(timer);

        // ---- parse the response ----
        let payload;
        try {
            const text = await response.text();
            payload = text ? JSON.parse(text) : null;
        } catch (parseErr) {
            throw clientError("BAD_RESPONSE",
                "The server sent an unreadable response.", { status: response.status });
        }

        if (payload == null || typeof payload !== "object"
                || typeof payload.success !== "boolean") {
            throw clientError("BAD_RESPONSE",
                "The server sent an unexpected response format.",
                { status: response.status });
        }

        if (!payload.success) {
            const err = clientError(payload.errorCode || "UNKNOWN",
                payload.message || "The request failed.",
                { status: response.status });
            throw err;
        }
        return payload.data;
    }

    const get    = (path)         => request("GET", path, null);
    const post   = (path, body)   => request("POST", path, body);
    const put    = (path, body)   => request("PUT", path, body);
    const del    = (path, body)   => request("DELETE", path, body);

    // login helper: body shape { id, password } - the 'id' may be a
    // user ID (S001) or a UM email (aiman@siswa.um.edu.my)
    const login  = (id, password, appearance = {}) => post("/api/auth/login", { ...appearance, id, password });
    // create a new account (login page Create Account tab):
    // body shape { name, email, password, role: "STUDENT"|"CLUB_ADMIN" }
    const registerAccount = (name, email, password, role, appearance = {}) =>
        post("/api/auth/register", { ...appearance, name, email, password, role });
    async function logout() {
        await CampusPulseTheme.whenSaved();
        CampusPulseTheme.retainEntry();
        const result = await post("/api/auth/logout", {});
        return result;
    }
    const me     = ()             => get("/api/auth/me");
    const health = ()             => get("/api/health");

    // ---- Phase 6B: events ----
    const events = (filters) => {
        const parts = [];
        if (filters) {
            const keys = Object.keys(filters);
            for (let i = 0; i < keys.length; i++) {
                const v = filters[keys[i]];
                if (v !== undefined && v !== null && v !== "") {
                    parts.push(encodeURIComponent(keys[i]) + "="
                        + encodeURIComponent(v));
                }
            }
        }
        const qs = parts.length ? "?" + parts.join("&") : "";
        return get("/api/events" + qs);
    };
    const eventDetails = (id) => get("/api/events/" + encodeURIComponent(id));

    // ---- Phase 6B: registrations ----
    const register = (eventId, options) => {
        const body = { eventId: eventId };
        if (options) {
            if (options.reminder)  { body.reminder = options.reminder; }
            if (options.paymentRef){ body.paymentRef = options.paymentRef; }
            if (options.teamName)  { body.teamName = options.teamName; }
            if (options.teamSize !== undefined) { body.teamSize = options.teamSize; }
        }
        return post("/api/registrations", body);
    };
    const cancelRegistration = (eventId) =>
        request("DELETE", "/api/registrations/" + encodeURIComponent(eventId), null);

    // ---- Phase 6B: calendar ----
    const calendar = ()          => get("/api/calendar");
    const setReminder = (eventId, reminder) =>
        put("/api/calendar/reminder", { eventId: eventId, reminder: reminder });
    const exportCalendar = ()    => get("/api/calendar/export.ics");

    // ---- Phase 6B: profile / dashboard ----
    const profile   = () => get("/api/me/profile");
    const dashboard = () => get("/api/me/dashboard");

    // ---- Phase 8: student event requests ----
    // body: { title, category, capacity, date, time, endTime?, venue,
    //         description, deadline? }
    const submitRequest = (body) => post("/api/me/requests", body);
    const myRequests = () => get("/api/me/requests");

    // ---- Phase 6B: AI ----
    const translate = (eventId, language) =>
        post("/api/ai/translate", { eventId: eventId, language: language });
    const ask       = (question) => post("/api/ai/ask", { question: question });
    const weeklySummary = () => get("/api/ai/weekly-summary");

    // ---- Phase 6C: club admin ----
    const clubDashboard = () => get("/api/club/dashboard");
    const clubEvents = (filters) => {
        const parts = [];
        if (filters) {
            const keys = Object.keys(filters);
            for (let i = 0; i < keys.length; i++) {
                const v = filters[keys[i]];
                if (v !== undefined && v !== null && v !== "") {
                    parts.push(encodeURIComponent(keys[i]) + "="
                        + encodeURIComponent(v));
                }
            }
        }
        const qs = parts.length ? "?" + parts.join("&") : "";
        return get("/api/club/events" + qs);
    };
    const clubEvent = (id) => get("/api/club/events/" + encodeURIComponent(id));
    const createEvent = (event) => post("/api/club/create-event", event);
    const updateEvent = (id, event) =>
        put("/api/club/events/" + encodeURIComponent(id), event);
    const deleteEvent = (id) =>
        request("DELETE", "/api/club/events/" + encodeURIComponent(id), null);
    const clubRegistrations = (eventId) =>
        get("/api/club/events/registrations?eventId="
            + encodeURIComponent(eventId));
    const aiExtract = (announcement) =>
        post("/api/ai/extract", { announcement: announcement });
    const aiCategorise = (text) => post("/api/ai/categorise", { text: text });

    // ---- Phase 6D: system admin ----
    const adminDashboard = () => get("/api/admin/dashboard");
    const adminPending = () => get("/api/admin/pending");
    const adminEvents = (filters) => {
        const parts = [];
        if (filters) {
            const keys = Object.keys(filters);
            for (let i = 0; i < keys.length; i++) {
                const v = filters[keys[i]];
                if (v !== undefined && v !== null && v !== "") {
                    parts.push(encodeURIComponent(keys[i]) + "="
                        + encodeURIComponent(v));
                }
            }
        }
        const qs = parts.length ? "?" + parts.join("&") : "";
        return get("/api/admin/events" + qs);
    };
    const adminEvent = (id) =>
        get("/api/admin/events/" + encodeURIComponent(id));
    const setEventStatus = (id, status) =>
        put("/api/admin/events/" + encodeURIComponent(id), { status: status });
    const adminUsers = (filters) => {
        const parts = [];
        if (filters) {
            const keys = Object.keys(filters);
            for (let i = 0; i < keys.length; i++) {
                const v = filters[keys[i]];
                if (v !== undefined && v !== null && v !== "") {
                    parts.push(encodeURIComponent(keys[i]) + "="
                        + encodeURIComponent(v));
                }
            }
        }
        const qs = parts.length ? "?" + parts.join("&") : "";
        return get("/api/admin/users" + qs);
    };
    const adminDeleteUser = (id) =>
        request("DELETE", "/api/admin/users/" + encodeURIComponent(id), null);
    const adminClubs = () => get("/api/admin/clubs");
    const adminStats = () => get("/api/admin/stats");

    function clientError(code, message, extra) {
        const err = new Error(message);
        err.errorCode = code;
        err.network = false;
        if (extra) {
            if (extra.status !== undefined) err.status = extra.status;
            if (extra.network !== undefined) err.network = extra.network;
        }
        return err;
    }

    return {
        request, get, post, put, del,
        login, registerAccount, logout, me, health,
        events, eventDetails, register, cancelRegistration,
        calendar, setReminder, exportCalendar,
        profile, dashboard,
        submitRequest, myRequests,
        translate, ask, weeklySummary,
        clubDashboard, clubEvents, clubEvent, createEvent,
        updateEvent, deleteEvent, clubRegistrations,
        aiExtract, aiCategorise,
        adminDashboard, adminPending, adminEvents, adminEvent,
        setEventStatus, adminUsers, adminDeleteUser, adminClubs, adminStats,
        isNetworkError, errorCode
    };
})();

/* Expose as a global for non-module pages (Phase 6A uses plain scripts). */
window.CampusPulseApi = CampusPulseApi;
