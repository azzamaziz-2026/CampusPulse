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
        const highlight = q("#highlight-event-dates-btn", main);
        const summary = section("Total upcoming events");
        highlight.onclick = () => {
            all('[data-has-event="true"]', grid).forEach((cell, index) => {
                cell.classList.remove("animate-event-date-pop");
                void cell.offsetWidth;
                cell.style.animationDelay = index * 75 + "ms";
                cell.classList.add("animate-event-date-pop");
            });
        };
        grid.addEventListener("animationend", (event) => {
            if (!event.animationName.startsWith("event-date-pop")) return;
            event.target.classList.remove("animate-event-date-pop");
            event.target.style.animationDelay = "";
        });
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
                if (key === S.today()) {
                    cell.dataset.today = "";
                    cell.append(node("span", "Today", "block text-[10px] text-on-gold"));
                }
                const dayEvents = events.filter((event) => event.date === key);
                if (key >= S.today() && dayEvents.length) cell.dataset.hasEvent = "true";
                dayEvents.slice(0, 2).forEach((event) => cell.append(node("span", event.title, markerStyle)));
                cell.onclick = () => { selected = key; month = key.slice(0, 7); draw(); q('[aria-pressed="true"]', grid)?.focus(); };
                grid.append(cell);
            }
            const upcoming = events.filter((event) => event.date >= S.today() && event.date.startsWith(month));
            set(summary, "[data-calendar-count]", upcoming.length);
            set(summary, "p", "In " + monthSelect.textContent);
            const schedule = events.filter((event) => event.date === selected);
            set(agenda, "h2", date(selected, { dateStyle: "full" }));
            set(agenda, "p", schedule.length + " " + S.state.profile.club + " events scheduled");
            all(":scope > div:not(:first-child)", agenda).forEach((item) => item.remove());
            highlight.disabled = !q('[data-has-event="true"]', grid);
            for (const event of schedule) {
                const card = agendaCard.cloneNode(true);
                set(card, "span", event.category);
                set(card, "h3", event.title);
                fill(all("dd", card), [date(event.date), clock(event.time), event.venue]);
                set(card, "p", event.registrations + " / " + event.capacity + " registered");
                card.tabIndex = 0;
                const [open, registration] = all("a", card);
                open.href = view(event);
                registration.href = regs(event);
                agenda.append(card);
            }
            S.repeat(upcomingHost, upcoming, (event) => {
                const item = upcomingRow.cloneNode(true);
                set(item, "strong", event.title);
                set(item, "span", date(event.date, { day: "numeric", month: "short" }));
                fill(all("dd", item), [date(event.date), clock(event.time), event.venue]);
                set(item, "dl + div span", event.registrations + " / " + event.capacity + " registered");
                item.tabIndex = 0;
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
        S.action(main.firstElementChild, "Export .ics", () => S.download("ics", "club-calendar.ics"));
        draw();
    }

    async function analytics() {
        const { stats, events, profile } = S.state;
        fill(all("[data-analytics-metric]", main), [stats.total, stats.registrations]);
        const caption = q("article > div > span", main);
        text(caption, "Total Events (" + profile.club + ")");
        const chart = q("[data-analytics-breakdown]", main);
        const chartHost = chart.lastElementChild;
        const sample = chartHost.firstElementChild;
        function bars(host, rows, total) {
            S.repeat(host, rows, (row, i) => {
                const item = sample.cloneNode(true);
                const percent = total ? Math.round(100 * row.count / total) : 0;
                fill(all("span, strong", item), [row.category, row.count + " events (" + percent + "%)"]);
                const bar = item.lastElementChild.firstElementChild;
                bar.style.width = percent + "%";
                bar.style.setProperty("--bar-start", (i * 200) + "ms");
                bar.dataset.chartSeries = String(i % 4);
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
        const months = new Map();
        for (const event of events) {
            const month = event.date.slice(0, 7);
            months.set(month, (months.get(month) || 0) + 1);
        }
        const monthly = [...months].sort(([a], [b]) => a.localeCompare(b)).slice(-6)
            .map(([month, count]) => ({ date: month + "-01", count }));
        wireChartButton(q('[data-graph-modal="events"]', main), "Total Events by Month", monthly, "var(--theme-link, #183178)");
        wireChartButton(q('[data-graph-modal="registrations"]', main), "Registrations over the Last 30 Days",
            stats.trend, "var(--success-green, #147A4B)");
        S.action(main.firstElementChild, "Export CSV", () => S.download("analytics", "club-analytics.csv"));
    }

    function wireChartButton(trigger, title, rows, stroke) {
        trigger.setAttribute("aria-label", title);
        trigger.setAttribute("aria-haspopup", "dialog");
        trigger.onclick = () => {
            const content = rows.length ? analyticsChart(title, rows, stroke)
                : node("p", "No events recorded.", "font-body text-body-sm");
            S.customDialog(title, content, []);
        };
    }

    function analyticsChart(title, rows, stroke) {
        const chart = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        chart.setAttribute("viewBox", "0 0 440 240");
        chart.setAttribute("class", "club-analytics-chart");
        chart.setAttribute("role", "img");
        chart.setAttribute("aria-label", title);

        function shape(name, attributes, label, parent = chart) {
            const element = document.createElementNS(chart.namespaceURI, name);
            for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
            if (label !== undefined) element.textContent = label;
            parent.append(element);
            return element;
        }

        const ceiling = Math.max(5, Math.ceil(Math.max(...rows.map(row => row.count)) / 5) * 5);
        for (let tick = 0; tick <= 5; tick++) {
            const y = 202 - tick * 36;
            shape("line", { x1: 48, x2: 412, y1: y, y2: y, class: "chart-grid-line" });
            shape("text", { x: 40, y: y + 4, "text-anchor": "end" }, ceiling * tick / 5);
        }

        const points = rows.map((row, index) => ({
            x: 48 + (index + .5) * 364 / rows.length,
            y: 202 - row.count * 180 / ceiling,
            date: row.date,
            count: row.count
        }));
        points.forEach(({ x, date: value }, index) => {
            if (rows.length > 8 && index % 5 !== 0 && index !== rows.length - 1) return;
            shape("line", { x1: x, x2: x, y1: 22, y2: 202, class: "chart-grid-line" });
            const dateFormat = rows.length > 8 ? { month: "short", day: "numeric", timeZone: "UTC" }
                : { month: "short", timeZone: "UTC" };
            const label = new Date(value + "T00:00:00Z").toLocaleDateString(undefined, dateFormat);
            shape("text", { x, y: 220, "text-anchor": "middle" }, label);
        });
        shape("path", { d: "M48 10V202H426", class: "chart-axis", fill: "none" });
        shape("polyline", { points: points.map(({ x, y }) => x + "," + y).join(" "),
            pathLength: 100, fill: "none", stroke, "stroke-width": 3.5, "stroke-linecap": "round",
            "stroke-linejoin": "round", class: "animate-graph-line" });

        points.forEach(({ x, y, date: value, count }, index) => {
            const point = shape("g", { class: "animate-graph-point" });
            point.style.animationDelay = Math.round(1850 * index / Math.max(1, points.length - 1)) + "ms";
            shape("title", {}, value + ": " + count, point);
            shape("circle", { cx: x, cy: y, r: rows.length > 8 ? 3 : 5.5, stroke,
                "stroke-width": 3.5, class: "chart-point" }, undefined, point);
            if (rows.length <= 8) shape("text", { x, y: y - 10, "text-anchor": "middle" }, count, point);
        });
        return chart;
    }

    async function ask() {
        const conversation = section("Conversation");
        const log = q("#club-eva-log", conversation);
        const [questionSample, answerSample] = q("#club-eva-bubbles", conversation).content.children;
        const cardsSample = answerSample.querySelector("a").parentElement;
        const composer = q("form", conversation);
        const input = q("input", composer);
        const send = q("button", composer);
        const clear = q("#club-eva-new-chat");
        const history = await call("eva");
        log.replaceChildren();
        log.setAttribute("role", "log");
        log.setAttribute("aria-live", "polite");
        set(clear.closest("section"), "p",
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
        let filter = "all";
        const host = q("#notif-list");
        const samples = new Map(all("article", host).map((row) => [row.dataset.category, row]));
        const tabs = all("#notif-filters button");
        const modal = q("#reason-modal");
        const allRead = q("#mark-all-read-btn");
        const normalStyle = tabs[1].className;
        const activeStyle = tabs[0].className;
        const revokedStyle = tabs.at(-1).className;

        async function mark(id) {
            items = await call("notifications", "PUT", { id });
            draw();
        }

        function category(item) {
            if (item.type === "MODERATION") return "revoked";
            return item.type === "REMINDER" ? "reminders" : "registrations";
        }

        function draw() {
            const unread = items.filter((item) => !item.read).length;
            text(tabs[0], "All (" + items.length + ")");
            text(tabs[1], "Unread (" + unread + ")");
            text(tabs.at(-1), "Revoked Announcements (" + items.filter((item) => item.type === "MODERATION").length + ")");
            CampusPulseHeader.setUnread(document, "#nav-notification-dot", unread);
            allRead.disabled = unread === 0;
            for (const tab of tabs) {
                const active = tab.dataset.filter === filter;
                tab.className = active ? activeStyle : tab.dataset.filter === "revoked" ? revokedStyle : normalStyle;
                tab.setAttribute("aria-pressed", String(active));
            }
            const visible = items.filter((item) => filter === "all" || (filter === "unread" && !item.read)
                || category(item) === filter).sort((a, b) => b.date.localeCompare(a.date));
            S.repeat(host, visible, (item) => {
                const kind = category(item);
                const row = samples.get(kind).cloneNode(true);
                const event = S.state.events.find((event) => event.id === item.eventId);
                row.dataset.unread = String(!item.read);
                set(row, "h2", item.title);
                set(row, "p", kind === "revoked" ? (event?.title || item.eventId) + " was removed from the event feed." : item.message);
                set(row, "[data-status-text]", join(date(item.date), item.read ? "Read" : "Unread"));
                const read = q("[data-mark-read]", row);
                read.disabled = item.read;
                text(read.firstElementChild, item.read ? "done_all" : "done");
                text(read.lastElementChild, item.read ? "Read" : "Mark as Read");
                read.onclick = () => run(() => mark(item.id), read);
                if (kind === "revoked") {
                    q("[data-view-reason]", row).onclick = () => {
                        set(modal, "[data-removal-event]", event?.title || item.eventId);
                        set(modal, "[data-removal-reason]", item.message || "No reason was recorded.");
                        S.modal(modal, true);
                    };
                } else {
                    const link = q("a", row);
                    link.href = kind === "reminders" ? S.path("club-calendar", { date: item.date.slice(0, 10) })
                        : S.path("registrations", { eventId: item.eventId });
                    link.onclick = (click) => {
                        if (item.read) return;
                        click.preventDefault();
                        run(async () => { await mark(item.id); location.assign(link.href); });
                    };
                }
                return row;
            }, "No notifications to show.");
        }

        tabs.forEach((tab) => { tab.onclick = () => { filter = tab.dataset.filter; draw(); }; });
        allRead.onclick = () => run(() => mark("all"), allRead);
        for (const close of all("#close-reason-modal, #close-reason-modal-btn")) {
            close.onclick = () => S.modal(modal, false);
        }
        draw();
    }

    async function profile() {
        const [, personal, summary, rows] = main.children;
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
                fill(all("strong, span", item), [member.name, member.id + " · Club Admin"]);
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
        const [, personal, preferences] = main.children;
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
