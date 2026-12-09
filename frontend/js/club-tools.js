/* global ClubUI */
"use strict";

const ClubTools = (() => {
    const S = ClubUI;
    const { q, all, node, text, set, fill, main, section, run, call, date, clock, join, view, regs } = S;
    const order = (a, b) => (a.date + a.time).localeCompare(b.date + b.time);

    async function calendar() {
        const monthSelect = q('[aria-label="Previous Month"]').nextElementSibling;
        const category = q("main select");
        const grid = section("Monthly calendar").lastElementChild;
        const dayStyle = grid.children[1].className;
        const markerStyle = q("span.truncate", grid)?.className || "mt-1 block rounded bg-gold-soft text-on-gold px-1 text-[10px] truncate";
        const agenda = section("Daily agenda");
        const agendaCard = agenda.lastElementChild;
        agendaCard.remove();
        const upcomingHost = section("Upcoming club events").lastElementChild;
        const upcomingRow = upcomingHost.firstElementChild;
        let selected = S.query.get("date") || S.today();
        if (!/^\d{4}-\d{2}-\d{2}$/.test(selected) || Number.isNaN(Date.parse(selected))) selected = S.today();
        let month = selected.slice(0, 7);
        S.options(category, [["", "All Categories"], ...S.categories.map((item) => [item, item])]);
        function draw() {
            text(monthSelect, date(month + "-01", { month: "long", year: "numeric" }));
            const first = new Date(month + "-01T12:00:00Z");
            const shift = (first.getUTCDay() + 6) % 7;
            const count = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
            const events = S.state.events.filter((event) => S.live(event)
                && (!category.value || event.category === category.value)).sort(order);
            grid.replaceChildren();
            for (let i = 0; i < Math.ceil((shift + count) / 7) * 7; i++) {
                const day = new Date(first.getTime() + (i - shift) * 86400000);
                const key = day.toISOString().slice(0, 10);
                const cell = node("button", day.getUTCDate(), dayStyle + " w-full text-left overflow-hidden hover:bg-light-surface-subtle");
                cell.type = "button";
                cell.setAttribute("aria-label", date(key, { dateStyle: "full" }));
                cell.setAttribute("aria-pressed", String(key === selected));
                if (!key.startsWith(month)) cell.classList.add("text-light-on-surface-variant");
                if (key === selected) cell.classList.add("border", "border-navy-brand", "bg-light-surface-subtle");
                if (key === S.today()) cell.append(node("span", "Today", "block text-[10px] text-on-gold"));
                events.filter((event) => event.date === key).slice(0, 2).forEach((event) => cell.append(node("span", event.title, markerStyle)));
                cell.onclick = () => { selected = key; month = key.slice(0, 7); draw(); q('[aria-pressed="true"]', grid)?.focus(); };
                grid.append(cell);
            }
            const schedule = events.filter((event) => event.date === selected);
            set(agenda, "h2", date(selected, { dateStyle: "full" }));
            set(agenda, "p", schedule.length + " " + S.state.profile.club + " events scheduled");
            all(":scope > div:not(:first-child)", agenda).forEach((item) => item.remove());
            for (const event of schedule) {
                const card = agendaCard.cloneNode(true);
                set(card, "span", event.category);
                set(card, "h3", event.title);
                fill(all("p", card), [join(clock(event.time), event.venue), event.registrations + " / " + event.capacity + " registered"]);
                const [open, registration] = all("a", card);
                open.href = view(event);
                registration.href = regs(event);
                agenda.append(card);
            }
            S.repeat(upcomingHost, events.filter((event) => event.date >= S.today() && event.date.startsWith(month)), (event) => {
                const item = upcomingRow.cloneNode(true);
                set(item, "strong", join(date(event.date, { day: "numeric", month: "short" }), event.title));
                set(item, "span", " · " + join(clock(event.time), event.venue, event.registrations + " / " + event.capacity + " registered"));
                q("a", item).href = view(event);
                return item;
            }, "No upcoming club events this month.");
        }
        category.onchange = draw;
        for (const [label, direction] of [["Previous Month", -1], ["Next Month", 1]]) {
            q('[aria-label="' + label + '"]').onclick = () => {
                const start = new Date(month + "-01T12:00:00Z");
                start.setUTCMonth(start.getUTCMonth() + direction);
                selected = start.toISOString().slice(0, 10);
                month = selected.slice(0, 7);
                draw();
            };
        }
        S.action(q("header"), "Export .ics", () => S.download("ics", "club-calendar.ics"));
        draw();
    }

    async function analytics() {
        const { stats, events, profile } = S.state;
        fill(all("article p", main.firstElementChild), [stats.total, stats.registrations, stats.unique, stats.utilisation + "%"]);
        const caption = main.firstElementChild.firstElementChild.firstElementChild;
        text(caption, "Total Events (" + profile.club + ")");
        const chart = main.children[1];
        const chartHost = chart.lastElementChild;
        const sample = chartHost.firstElementChild;
        function bars(host, rows, total) {
            S.repeat(host, rows, (row) => {
                const item = sample.cloneNode(true);
                const percent = total ? Math.round(100 * row.count / total) : 0;
                fill(all("span", item), [row.category, row.count + " events (" + percent + "%)"]);
                item.lastElementChild.firstElementChild.style.width = percent + "%";
                return item;
            }, "No events recorded.");
        }
        bars(chartHost, stats.categories.filter((item) => item.count), stats.total);
        const types = node("div", null, chartHost.className);
        chart.append(types);
        bars(types, stats.types.map((count, i) => ({ count, category: ["Free Event", "Paid Event", "Competition Event"][i] })), stats.total);
        const popular = q("tbody", main);
        const sampleRow = popular.firstElementChild;
        S.repeat(popular, events.slice().sort((a, b) => b.registrations - a.registrations).slice(0, 10), (event, i) => {
            const item = sampleRow.cloneNode(true);
            fill(all("td", item), ["#" + (i + 1), event.title, event.category, event.registrations, event.capacity, S.percent(event) + "%"]);
            return item;
        }, "No club events recorded.", 6);
        const trend = node("section", null, chart.className);
        trend.append(node("h2", "Registrations over the last 30 days", q("h2", chart).className));
        const graph = node("div", null, "club-trend");
        graph.setAttribute("role", "list");
        const max = Math.max(1, ...stats.trend.map((row) => row.count));
        for (const row of stats.trend) {
            const column = node("span");
            const label = date(row.date) + ": " + row.count + " registrations";
            column.setAttribute("role", "listitem");
            column.setAttribute("aria-label", label);
            column.title = label;
            column.style.height = Math.max(2, 100 * row.count / max) + "%";
            graph.append(column);
        }
        trend.append(graph, node("p", join(date(stats.trend[0].date), date(stats.trend.at(-1).date)), "font-body text-body-sm"));
        main.append(trend);
        S.action(q("header"), "Export CSV", () => S.download("analytics", "club-analytics.csv"));
    }

    async function ask() {
        const conversation = section("Conversation");
        const log = conversation.firstElementChild;
        const [questionSample, answerSample] = log.children;
        const cardsSample = answerSample.querySelector("a").parentElement;
        const composer = q("form", conversation);
        const input = q("input", composer);
        const send = q("button", composer);
        const clear = q("main > section:first-child button");
        const history = await call("eva");
        log.replaceChildren();
        log.setAttribute("role", "log");
        log.setAttribute("aria-live", "polite");
        set(q("main > section:first-child"), "p",
            "I’m EVA, your Event Virtual Assistant. Ask about published campus events and your club’s events, registrations and analytics.");
        const prompts = all("button", section("Suggested questions"));
        text(prompts[4], "What events are organised by " + S.state.profile.club + "?");
        function question(value) {
            const box = questionSample.cloneNode(true);
            text(box, value);
            log.append(box);
            return box;
        }
        function answer(value, events = []) {
            const box = answerSample.cloneNode(true);
            set(box, "p", value);
            const cards = q("a", box).parentElement.parentElement;
            cards.replaceChildren();
            box.lastElementChild.hidden = !events.length;
            for (const event of events) {
                const card = cardsSample.cloneNode(true);
                set(card, "span", event.category);
                set(card, "h3", event.title);
                fill(all("p", card), [join(event.club, date(event.date), clock(event.time), event.venue),
                    join(S.fee(event), event.remainingSeats + " seats left", "Closes " + date(event.deadline))]);
                const link = q("a", card);
                link.href = event.club === S.state.profile.club ? view(event) : "/student/event-details.html?id=" + encodeURIComponent(event.id);
                if (event.club !== S.state.profile.club) {
                    link.href = "#";
                    link.onclick = (click) => {
                        click.preventDefault();
                        S.customDialog(event.title, node("p", join(date(event.date), clock(event.time), event.venue, S.fee(event))), []);
                    };
                }
                cards.append(card);
            }
            log.append(box);
            log.scrollTop = log.scrollHeight;
        }
        history.forEach((pair) => { question(pair.question); answer(pair.answer); });
        function sendQuestion(value) {
            if (!value.trim() || send.disabled) return;
            const bubble = question(value);
            clear.disabled = true;
            const waiting = node("p", "EVA is preparing an answer…", "text-body-sm");
            log.append(waiting);
            run(async () => {
                try {
                    const reply = await call("eva", "POST", { question: value });
                    answer(reply.answer, reply.events);
                } catch (error) {
                    bubble.remove();
                    input.value = value;
                    throw error;
                } finally {
                    waiting.remove();
                    clear.disabled = false;
                }
            }, send);
        }
        composer.onsubmit = (event) => {
            event.preventDefault();
            const value = input.value.trim();
            if (value && !send.disabled) { input.value = ""; sendQuestion(value); }
        };
        prompts.forEach((prompt) => { prompt.onclick = () => sendQuestion(prompt.textContent); });
        clear.onclick = () => run(async () => {
            await call("eva", "DELETE");
            log.replaceChildren();
            input.value = "";
            input.focus();
        }, clear);
    }

    async function notifications() {
        let items = S.state.notifications;
        let filter = 0;
        const host = q("main > section");
        const samples = all("article", host);
        const tabs = all("main > div:first-child button");
        const styles = tabs.map((tab) => tab.className);
        async function mark(id) {
            items = await call("notifications", "PUT", { id });
            draw();
        }
        function draw() {
            const unread = items.filter((item) => !item.read).length;
            text(tabs[0], "All (" + items.length + ")");
            text(tabs[1], "Unread (" + unread + ")");
            const bell = q('header [aria-label="Notifications"]');
            if (bell?.children[1]) bell.children[1].hidden = unread === 0;
            const badge = all('aside a[href="/club/notifications.html"] span').find((span) => /^\d+$/.test(span.textContent.trim()));
            if (badge) { text(badge, unread); badge.hidden = !unread; }
            tabs.forEach((tab, i) => {
                tab.className = styles[i === filter ? 0 : 1];
                tab.setAttribute("aria-pressed", String(i === filter));
            });
            const visible = items.filter((item) => filter === 0 || (filter === 1 && !item.read)
                || (filter === 2 && item.type === "REGISTRATION") || (filter === 3 && item.type === "REMINDER"))
                .sort((a, b) => b.date.localeCompare(a.date));
            S.repeat(host, visible, (item) => {
                const row = samples[item.type === "REMINDER" ? 1 : 0].cloneNode(true);
                set(row, "h2", item.title);
                fill(all("p", row), [item.message, join(date(item.date), item.read ? "Read" : "Unread")]);
                const link = q("a", row);
                link.href = item.type === "REMINDER" ? S.path("club-calendar", { date: item.date.slice(0, 10) })
                    : S.path("registrations", { eventId: item.eventId });
                link.onclick = (event) => {
                    if (item.read) return;
                    event.preventDefault();
                    run(async () => { await mark(item.id); location.assign(link.href); });
                };
                if (!item.read) {
                    const read = node("button", "Mark as Read", S.btn);
                    read.onclick = () => run(() => mark(item.id), read);
                    row.append(read);
                }
                return row;
            }, "No notifications to show.");
        }
        tabs.forEach((tab, i) => { tab.onclick = () => { filter = i; draw(); }; });
        S.action(q("header"), "Mark All as Read", (control) => run(() => mark("all"), control));
        draw();
    }

    async function profile() {
        const [personal, summary, rows] = main.children;
        const dialog = q("#edit-club-modal");
        const [eventPanel, admins] = rows.children;
        const eventsHost = eventPanel.lastElementChild;
        const example = eventsHost.firstElementChild;
        const adminHost = admins.lastElementChild;
        const adminExample = adminHost.firstElementChild;
        const tabs = all("button", eventPanel);
        const styles = tabs.map((tab) => tab.className);
        let past = false;
        function draw() {
            const { profile, account, events, stats, administrators } = S.state;
            set(personal, "#club-name-display", profile.club);
            set(personal.firstElementChild, "p", profile.faculty || "Faculty managed by System Admin");
            text(q(":scope > div:nth-child(2) > :last-child", personal), profile.description || "No club description yet.");
            fill(all(":scope > div:last-child strong", personal), [join(account.name, account.id), profile.contact || "—", profile.faculty || "—"]);
            fill(all("article p", summary), [stats.total, stats.upcoming]);
            tabs.forEach((tab, i) => {
                tab.className = styles[i === Number(past) ? 0 : 1];
                tab.setAttribute("aria-pressed", String(i === Number(past)));
            });
            const eventList = events.filter((event) => past ? event.date < S.today() : S.upcoming(event)).sort(order);
            S.repeat(eventsHost, eventList, (event) => {
                const item = example.cloneNode(true);
                set(item, "strong", event.title);
                const p = q("strong", item).parentElement;
                const spans = all("span", p);
                if (spans.length) text(spans.at(-1), " · " + join(event.category, date(event.date), event.registrations + "/" + event.capacity + " reg"));
                const link = node("a", "View Details", "text-label-sm text-navy-brand underline");
                link.href = view(event);
                item.append(link);
                return item;
            }, "No events to show.");
            S.repeat(adminHost, administrators, (member) => {
                const item = adminExample.cloneNode(true);
                fill(all("p, strong", item), [member.name, member.id + " · Club Admin"]);
                return item;
            }, "No administrators are assigned.");
        }
        tabs.forEach((tab, i) => { tab.onclick = () => { past = Boolean(i); draw(); }; });
        q("#edit-club-info-btn").onclick = () => {
            const { profile } = S.state;
            for (const [id, value] of [["name", profile.club], ["desc", profile.description], ["email", profile.contact], ["faculty", profile.faculty]]) {
                q("#edit-club-" + id).value = value;
            }
            q("#edit-club-name").readOnly = q("#edit-club-faculty").readOnly = true;
            S.modal(dialog, true);
        };
        q("#edit-club-close").onclick = () => S.modal(dialog, false);
        q("#edit-club-cancel").onclick = () => S.modal(dialog, false);
        const form = q("form", dialog);
        form.onsubmit = (event) => {
            event.preventDefault();
            run(async () => {
                await S.save({ description: q("#edit-club-desc").value, contact: q("#edit-club-email").value });
                draw();
                S.modal(dialog, false);
                S.message("Club information saved.");
            }, q('button[type="submit"]', form));
        };
        draw();
    }

    async function settings() {
        const [personal, preferences] = main.children;
        const languages = all(":scope > div:first-child button", preferences);
        const themes = all(":scope > div:nth-child(2) button", preferences);
        const checks = all("input[type=checkbox]", preferences);
        const style = themes.map((button) => button.className);
        function draw() {
            const { profile, account } = S.state;
            fill(all("strong", personal), [account.name + " (" + account.id + ")", profile.club, "Club Admin"]);
            for (const [buttons, active] of [[languages, profile.language === "ms" ? 1 : 0], [themes, CampusPulseTheme.current === "dark" ? 1 : 0]]) {
                buttons.forEach((button, i) => {
                    button.className = style[i === active ? 0 : 1];
                    button.setAttribute("aria-pressed", String(i === active));
                });
            }
            checks[0].checked = profile.registrationNotices;
            checks[1].checked = profile.eventReminders;
        }
        function update(values, reload = false) {
            return run(async () => {
                try {
                    await S.save(values);
                    if (reload) location.reload();
                    else S.message("Settings saved.");
                } finally {
                    draw();
                }
            });
        }
        languages.forEach((button, i) => { button.onclick = () => update({ language: i ? "ms" : "en" }, true); });
        themes.forEach((button, i) => { button.onclick = () => update({ theme: i ? "dark" : "light" }); });
        checks[0].onchange = () => update({ registrations: String(checks[0].checked) });
        checks[1].onchange = () => update({ reminders: String(checks[1].checked) });
        S.action(personal, "Edit Personal Info", () => S.form("Edit Personal Info", [
            { name: "name", label: "Administrator Name", value: S.state.account.name, required: true },
            { name: "email", label: "UM Email", type: "email", value: S.state.account.email, required: true }
        ], async (fields) => { await S.save(fields); location.reload(); }));
        const change = () => S.form("Change Password", [
            { name: "currentPassword", label: "Current Password", type: "password", required: true },
            { name: "newPassword", label: "New Password", type: "password", required: true },
            { name: "confirm", label: "Confirm Password", type: "password", required: true }
        ], async (fields) => {
            if (fields.newPassword !== fields.confirm) throw new Error("The new passwords do not match.");
            await S.save({ currentPassword: fields.currentPassword, newPassword: fields.newPassword });
            S.message("Password changed.");
        });
        S.action(personal, "Change Password", change);
        if (S.query.get("password") === "1") change();
        document.addEventListener("campuspulse-theme", draw);
        draw();
    }

    const malay = {
        Dashboard: "Papan Pemuka", "Club Admin": "Pentadbir Kelab", "Event Management": "Pengurusan Acara",
        "Create Event": "Cipta Acara", "My Events": "Acara Saya", Registrations: "Pendaftaran",
        "Club Calendar": "Kalendar Kelab", Discover: "Terokai", "Ask EVA": "Tanya EVA",
        Administration: "Pentadbiran", "Club Analytics": "Analitik Kelab", Notifications: "Pemberitahuan",
        "Club Profile": "Profil Kelab", Settings: "Tetapan", "Log Out": "Log Keluar", "My Profile": "Profil Saya",
        "Change Password": "Tukar Kata Laluan", "Edit Personal Info": "Ubah Maklumat Peribadi",
        "Language Preferences": "Pilihan Bahasa", English: "Bahasa Inggeris", Appearance: "Penampilan",
        "Light Mode": "Mod Cerah", "Dark Mode": "Mod Gelap", "Registration notifications": "Pemberitahuan pendaftaran",
        "Registration deadline & upcoming event reminders": "Peringatan tarikh tutup dan acara akan datang",
        "Total Events": "Jumlah Acara", "Total Registrations": "Jumlah Pendaftaran", "Upcoming Events": "Acara Akan Datang",
        "View Details": "Lihat Butiran", View: "Lihat", "Edit Event": "Ubah Acara", Delete: "Padam",
        "Publish Event": "Terbitkan Acara", "Confirm & Publish": "Sahkan dan Terbitkan",
        "Preview Event": "Pratonton Acara", "Save Changes": "Simpan Perubahan", Cancel: "Batal",
        "Close": "Tutup", "Mark All as Read": "Tanda Semua Sudah Dibaca", "Mark as Read": "Tanda Sudah Dibaca",
        "Export CSV": "Eksport CSV", "Add Participant": "Tambah Peserta", "Remove Participant": "Buang Peserta",
        "Edit Club Info": "Ubah Maklumat Kelab", "Contact Email": "E-mel Hubungan", Description: "Penerangan",
        Faculty: "Fakulti", "Club Administrators": "Pentadbir Kelab", "Club Events": "Acara Kelab",
        "New Chat": "Sembang Baharu", Send: "Hantar", Upcoming: "Akan Datang", Past: "Lepas"
    };

    function localize() {
        document.documentElement.lang = "ms";
        const translate = (root) => {
            const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
            const texts = [];
            if (root.nodeType === Node.TEXT_NODE) texts.push(root);
            while (walker.nextNode()) texts.push(walker.currentNode);
            for (const item of texts) {
                if (item.parentElement?.closest(".material-symbols-outlined")) continue;
                const value = item.nodeValue.trim();
                if (malay[value]) item.nodeValue = item.nodeValue.replace(value, malay[value]);
            }
        };
        translate(document.body);
        new MutationObserver((entries) => {
            for (const entry of entries) {
                if (entry.type === "characterData") translate(entry.target);
                else entry.addedNodes.forEach(translate);
            }
        }).observe(document.body, { childList: true, subtree: true, characterData: true });
    }

    return { "club-calendar": calendar, analytics, "ask-eva": ask, notifications,
        "club-profile": profile, settings, localize };
})();
