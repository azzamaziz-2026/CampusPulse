/* Shared Student and Club Admin Ask EVA interface. */
const CampusPulseEva = (() => {
    const api = CampusPulseApi;
    const statusPath = "/api/ai/ask";
    const malayQuestions = [
        "Apakah acara minggu ini?", "Apakah acara esok?", "Acara manakah akan menutup pendaftaran tidak lama lagi?",
        "Adakah acara hujung minggu?", "Adakah acara petang atau malam?", "Apakah acara bulan depan?",
        "Adakah bengkel percuma?", "Apakah pertandingan yang tersedia?", "Hackathon teknologi manakah dibuka untuk pendaftaran?",
        "Adakah acara sukan?", "Apakah acara yang sepadan dengan minat saya?", "Adakah peluang sukarelawan?",
        "Apakah ceramah kerjaya akan datang?", "Adakah festival budaya atau seni?",
        "Acara manakah masih mempunyai tempat?", "Acara manakah mengenakan yuran pendaftaran?",
        "Lokasi kampus manakah menganjurkan acara minggu ini?", "Adakah acara dalam talian atau hibrid?",
        "Acara manakah menyediakan makanan atau minuman percuma?", "Acara manakah menawarkan mata merit atau e-sijil?",
        "Kelab pelajar manakah akan menganjurkan acara?", "Bagaimana saya membatalkan pendaftaran acara?",
        "Bagaimana saya menyemak acara yang telah saya daftar?", "Bolehkah saya mendaftar untuk dua acara bertindih?",
        "Bagaimana saya menyertai kelab pelajar melalui CampusPulse?", "Siapakah yang harus saya hubungi jika acara ditunda?"
    ];
    const clubQuestions = {
        10: ["Which of my events are open for registration?", "Acara saya yang manakah dibuka untuk pendaftaran?"],
        20: ["Which of my club events are happening soon?", "Acara kelab saya yang manakah akan berlangsung tidak lama lagi?"],
        21: ["How do I remove a participant from my event?", "Bagaimana saya mengeluarkan peserta daripada acara saya?"],
        22: ["How do I view registrations for my events?", "Bagaimana saya melihat pendaftaran acara saya?"]
    };
    const malayCopy = {
        "How can I help you today?": "Bagaimana saya boleh membantu anda hari ini?",
        "AI Connected": "AI Disambungkan",
        "AI Disconnected": "AI Terputus",
        "New Chat": "Sembang Baharu",
        "Send": "Hantar",
        "Try asking (or type any custom question below)": "Cuba tanya (atau taip soalan sendiri di bawah)",
        "Preselected Questions by Category": "Soalan Pratetap Mengikut Kategori",
        "Preset-only mode": "Mod Soalan Pratetap",
        "Schedule & Deadlines": "Jadual & Tarikh Tutup",
        "Events & Interests": "Acara & Minat",
        "Fees, Seats & Venues": "Yuran, Tempat & Lokasi",
        "Clubs & Registration": "Kelab & Pendaftaran",
        "Only preselected questions above are accepted while AI is disconnected.": "Hanya soalan pratetap di atas diterima apabila AI terputus.",
        "Live AI is currently disconnected. Select a preselected question below — custom prompts outside this list will be rejected.": "AI terputus. Pilih soalan pratetap di bawah. Soalan di luar senarai ini akan ditolak.",
        "Request Rejected — AI Disconnected": "Permintaan Ditolak — AI Terputus",
        "EVA is not connected to a live AI right now. Custom questions outside the preselected options cannot be answered—please tap one of the preselected questions above.": "EVA tidak disambungkan kepada AI. Sila pilih satu soalan pratetap di atas."
    };

    async function mount(main, config) {
        main.className = "flex-1 p-gutter-lg sm:p-page-pad flex flex-col gap-gutter-lg max-w-5xl w-full mx-auto";
        const ms = config.language === "ms";
        const copy = (english, malay) => ms ? malay : english;
        const localize = (root) => {
            if (!ms) return;
            const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
            while (walker.nextNode()) {
                const node = walker.currentNode;
                const key = node.textContent.trim();
                if (malayCopy[key]) node.textContent = node.textContent.replace(key, malayCopy[key]);
            }
        };
        const response = await fetch("/assets/eva-templates.html");
        if (!response.ok) throw new Error(copy("Could not load Ask EVA.", "Ask EVA gagal dimuatkan."));
        const templates = document.createElement("template");
        templates.innerHTML = await response.text();
        const template = (name) => templates.content.querySelector("#eva-" + name).content.cloneNode(true);
        const presets = Array.from(templates.content.querySelector("#eva-disconnected").content
            .querySelectorAll("[data-question]"), (button) => button.dataset.question);
        const label = (question) => {
            const index = presets.indexOf(question);
            if (config.club && clubQuestions[index]) return clubQuestions[index][ms ? 1 : 0];
            if (ms && index >= 0) return malayQuestions[index];
            if (question === "What events are organised by PEKOM?") {
                if (config.club) return copy("What events is my club organising?", "Apakah acara yang dianjurkan oleh kelab saya?");
                return copy(question, "Apakah acara yang dianjurkan oleh PEKOM?");
            }
            return question;
        };
        const canonical = (question) => presets.find((preset) =>
            [preset, label(preset)].some((entry) => entry.toLowerCase() === question.toLowerCase())) || question;
        const history = await api.request("GET", config.history);
        let connected;
        let busy = false;
        let checking = false;
        const log = document.createElement("div");
        log.id = "chat-messages";
        log.className = "flex flex-col gap-gutter-md";
        log.setAttribute("role", "log");
        const dateFormat = new Intl.DateTimeFormat(ms ? "ms-MY" : "en-MY",
            { month: "short", day: "numeric", timeZone: "Asia/Kuala_Lumpur" });
        const timeFormat = new Intl.DateTimeFormat(ms ? "ms-MY" : "en-MY",
            { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kuala_Lumpur" });
        const date = (value) => value && value !== "null" ? dateFormat.format(new Date(value + "T00:00:00+08:00")) : "";
        const time = (value) => value ? timeFormat.format(new Date("2000-01-01T" + value + "+08:00")) : "";
        const scroll = (element) => element.scrollIntoView({ block: "nearest", behavior:
            matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
        const userBubble = (question) => {
            const bubble = template("user").firstElementChild;
            bubble.textContent = question;
            log.append(bubble);
            return bubble;
        };
        function replyBubble(reply) {
            if (reply.rejected) {
                const rejected = template("rejected").firstElementChild;
                localize(rejected);
                log.append(rejected);
                return rejected;
            }
            const bubble = template("assistant").firstElementChild;
            bubble.firstElementChild.textContent = reply.answer;
            if (reply.fromFallback) {
                const source = document.createElement("span");
                source.className = "font-label text-label-sm text-light-on-surface-variant";
                source.textContent = copy("Preset answer", "Jawapan pratetap");
                bubble.prepend(source);
            }
            const grid = bubble.lastElementChild;
            for (const event of reply.events || []) {
                const card = template("card").firstElementChild;
                const [category, title, details, booking] = card.firstElementChild.children;
                category.textContent = event.category;
                title.textContent = event.title;
                details.textContent = [event.club, date(event.date), time(event.time), event.venue].filter(Boolean).join(" · ");
                const fee = event.registrationPrice === 0 ? copy("Free", "Percuma") : event.feeDisplay;
                booking.textContent = [fee, event.remainingSeats + copy(" seats left", " tempat lagi"),
                    event.deadline && copy("Closes ", "Tutup ") + date(event.deadline)].filter(Boolean).join(" · ");
                card.lastElementChild.href = config.eventUrl(event);
                card.lastElementChild.textContent = copy("View Event", "Lihat Acara");
                grid.append(card);
            }
            if (!grid.childElementCount) grid.remove();
            else {
                const help = document.createElement("p");
                help.className = "font-body text-body-sm text-light-on-surface-variant";
                help.append(copy("Click ", "Tekan "));
                const linkLabel = document.createElement("strong");
                linkLabel.textContent = copy("View Event", "Lihat Acara");
                help.append(linkLabel, config.club ? copy(" to open full details and schedule information.", " untuk membuka butiran dan jadual.")
                    : copy(" to open full details and complete registration.", " untuk membuka butiran dan melengkapkan pendaftaran."));
                bubble.append(help);
            }
            log.append(bubble);
            return bubble;
        }

        for (const reply of history) {
            userBubble(label(reply.question));
            replyBubble(reply);
        }
        const q = (selector) => main.querySelector(selector);
        const banner = (show) => q("#eva-reject-banner")?.classList.toggle("hidden", !show);
        const setBusy = (value) => {
            busy = value;
            main.querySelectorAll("#eva-chat-form button, #new-chat-btn, #suggested-questions button, .preset-q-item")
                .forEach((button) => { button.disabled = value; });
            log.setAttribute("aria-busy", String(value));
        };
        const setDropdown = (wrap, open) => {
            const trigger = wrap.querySelector(".cat-dropdown-trigger");
            const menu = wrap.querySelector(".cat-dropdown-menu");
            menu.classList.toggle("hidden", !open);
            menu.classList.toggle("cp-domino-open", open);
            trigger.setAttribute("aria-expanded", String(open));
            wrap.querySelector(".cat-chevron").classList.toggle("rotate-180", open);
        };
        const closeMenus = () => main.querySelectorAll("[data-cat-dropdown]").forEach((wrap) => setDropdown(wrap, false));
        function setMode(next) {
            if (connected === next) return;
            const draft = q("#eva-chat-input")?.value || "";
            const hadFocus = document.activeElement === q("#eva-chat-input");
            connected = next;
            main.replaceChildren(template(next ? "connected" : "disconnected"));
            q("#chat-messages").replaceWith(log);
            localize(main);
            const input = q("#eva-chat-input");
            input.value = draft;
            input.setAttribute("aria-label", copy("Ask EVA message", "Mesej Ask EVA"));
            if (ms) input.placeholder = next ? "Tanya EVA tentang acara kampus..." : "AI terputus. Hanya soalan pratetap diterima.";
            if (config.club && next) {
                q("h2 + p").textContent = copy("I'm EVA, your Event Virtual Assistant. I answer using your club's event data.",
                    "Saya EVA, Pembantu Acara Maya anda. Saya menjawab berdasarkan data acara kelab anda.");
            } else if (ms && next) {
                q("h2 + p").textContent = "Saya EVA, Pembantu Acara Maya anda. Saya menggunakan data acara CampusPulse yang telah diluluskan.";
            }
            if (hadFocus) input.focus({ preventScroll: true });
            for (const item of main.querySelectorAll(".preset-q-item, #suggested-questions button")) {
                const original = item.dataset.question || item.textContent.trim();
                item.textContent = label(original);
                item.addEventListener("click", () => {
                    closeMenus();
                    ask(config.club && original === "What events are organised by PEKOM?"
                        ? item.textContent : original, item.textContent);
                });
            }
            for (const wrap of main.querySelectorAll("[data-cat-dropdown]")) {
                wrap.querySelector(".cat-dropdown-trigger").addEventListener("click", () => {
                    const open = wrap.querySelector(".cat-dropdown-menu").classList.contains("hidden");
                    closeMenus();
                    setDropdown(wrap, open);
                });
            }
            q("#eva-chat-form").addEventListener("submit", (event) => {
                event.preventDefault();
                const value = input.value.trim();
                if (!value || busy) return;
                input.value = "";
                ask(canonical(value), value);
            });
            q("#new-chat-btn").addEventListener("click", async () => {
                closeMenus();
                setBusy(true);
                try {
                    await api.request("DELETE", config.history);
                    log.replaceChildren();
                    banner(false);
                    input.value = "";
                    input.focus();
                } catch (error) {
                    replyBubble({ answer: error.message });
                } finally {
                    setBusy(false);
                }
            });
            setBusy(busy);
        }
        async function ask(question, display) {
            if (busy) return;
            setBusy(true);
            banner(false);
            const user = userBubble(display);
            const loading = replyBubble({ answer: copy("EVA is thinking…", "EVA sedang berfikir…") });
            scroll(loading);
            try {
                const reply = await api.request("POST", statusPath, { question }, 110000);
                setMode(reply.connected);
                banner(reply.rejected);
                const assistant = replyBubble(reply);
                scroll(reply.rejected || assistant.offsetHeight > innerHeight ? user : assistant);
            } catch (error) {
                scroll(replyBubble({ answer: error.message }));
                refreshStatus();
            } finally {
                loading.remove();
                setBusy(false);
            }
        }
        async function refreshStatus() {
            if (checking || busy) return;
            checking = true;
            try {
                const status = await api.request("GET", statusPath);
                if (!busy) setMode(status.connected);
            } catch {
                if (!busy && connected === undefined) setMode(false);
            } finally {
                checking = false;
            }
        }
        document.addEventListener("click", (event) => {
            if (!event.target.closest("[data-cat-dropdown]")) closeMenus();
        });
        document.addEventListener("keydown", (event) => {
            if (event.key !== "Escape") return;
            const menu = event.target.closest("[data-cat-dropdown]");
            closeMenus();
            menu?.querySelector(".cat-dropdown-trigger").focus();
        });
        await refreshStatus();
        const last = history.at(-1);
        if (last) banner(last.rejected);
        const prompt = new URLSearchParams(location.search).get("q")?.trim();
        if (prompt) q("#eva-chat-input").value = prompt.slice(0, 500);
        setInterval(() => { if (!document.hidden) refreshStatus(); }, 10000);
        document.addEventListener("visibilitychange", () => { if (!document.hidden) refreshStatus(); });
    }

    return { mount };
})();
