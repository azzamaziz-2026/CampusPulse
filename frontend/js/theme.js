/* Loaded in the head so the document has its theme before the first paint. */
const CampusPulseTheme = (() => {
    const root = document.documentElement;
    const guestKey = "campuspulse-guest-theme";
    const normalize = (theme) => theme === "dark" ? "dark" : "light";

    function guestTheme() {
        try { return localStorage.getItem(guestKey); }
        catch { return null; }
    }

    let saved = normalize(root.dataset.accountTheme || guestTheme());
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

    function chooseGuest(theme) {
        restore(theme);
        try { localStorage.setItem(guestKey, normalize(theme)); }
        catch { /* The current tab still updates when storage is unavailable. */ }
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

    apply(saved);
    return { get current() { return current; },
        opposite: () => current === "dark" ? "light" : "dark",
        whenSaved: () => queue, restore, chooseGuest, save };
})();
