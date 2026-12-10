/* Loaded in the head so the document has its theme before the first paint. */
const CampusPulseTheme = (() => {
    const root = document.documentElement;
    const guestKey = "campuspulse-entry-appearance";
    const normalize = (theme) => theme === "dark" ? "dark" : "light";

    function readEntryAppearance() {
        try {
            const values = JSON.parse(sessionStorage.getItem(guestKey)) || {};
            const appearance = {};
            if (values.theme === "light" || values.theme === "dark") appearance.theme = values.theme;
            if (values.language === "en" || values.language === "ms") appearance.language = values.language;
            return appearance;
        } catch {
            return {};
        }
    }

    let entry = readEntryAppearance();
    let saved = normalize(root.dataset.accountTheme || entry.theme);
    let current;
    let pending = 0;
    let queue = Promise.resolve();

    function apply(theme) {
        if (theme === current) return;
        current = theme;
        root.classList.toggle("dark", theme === "dark");
        document.dispatchEvent(new Event("campuspulse-theme"));
    }

    function restore(theme) {
        if (pending === 0) {
            saved = normalize(theme);
            apply(saved);
        }
    }

    function chooseEntry(appearance) {
        entry = { ...entry, ...appearance };
        if (appearance.theme) restore(appearance.theme);
        try { sessionStorage.setItem(guestKey, JSON.stringify(entry)); }
        catch { /* The current tab still updates when storage is unavailable. */ }
    }

    function clearEntry() {
        entry = {};
        try { sessionStorage.removeItem(guestKey); }
        catch { /* The in-memory entry choices have already been discarded. */ }
    }

    /** Keeps the last applied appearance so the login page reflects it after logout. */
    function retainEntry() {
        entry = { theme: current, language: root.lang === "ms" ? "ms" : "en" };
        try { sessionStorage.setItem(guestKey, JSON.stringify(entry)); }
        catch { /* The next document then starts from its own defaults. */ }
    }

    function save(theme, write) {
        pending++;
        apply(normalize(theme));
        const result = queue.then(async () => {
            try {
                const response = await write();
                saved = normalize(response.profile?.theme ?? response.theme);
                return response;
            } finally {
                pending--;
                if (pending === 0) apply(saved);
            }
        });
        queue = result.catch(() => {});
        return result;
    }

    /** The six mist layers and sheen shared by the workspace references. */
    function createBackdrop() {
        const backdrop = document.createElement("div");
        backdrop.id = "cp-ambient-backdrop";
        backdrop.setAttribute("aria-hidden", "true");
        for (const drift of [4, 2, 1, 3, 2, 3]) {
            const mist = document.createElement("div");
            mist.className = "cp-ambient-mist animate-mist-" + drift;
            backdrop.append(mist);
        }
        const sheen = document.createElement("div");
        sheen.id = "cp-ambient-sheen";
        backdrop.append(sheen);
        return backdrop;
    }

    apply(saved);
    root.lang = root.dataset.accountLanguage || entry.language || "en";
    return { get current() { return current; },
        entryAppearance: () => ({ ...entry }), chooseEntry, clearEntry,
        createBackdrop, opposite: () => current === "dark" ? "light" : "dark",
        whenSaved: () => queue, restore, save, retainEntry };
})();
