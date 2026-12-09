/* ===================================================================
   CampusPulse Student Account V3 â€” controllers for My
   Registrations, My Calendar, Ask EVA, Notifications, My Profile,
   Settings and Submit Event Request.
   =================================================================== */
/* global StudentV3, CampusPulseApi, CampusPulseAcademics, StudentAccount */
"use strict";

(() => {
    const S = StudentV3;
    const { api, q, all, el, run, url, eventUrl, date, clock, join, countdown, shortDate, today,
        days, reminders, categories, categoryPill, say, updateBadge } = S;
    const registrations = () => api.request("GET", "/api/me/student-registrations");

    const tabs = (host, buttons, current, switched) => {
        const active = "rounded-md bg-navy-brand text-on-navy px-3 py-1.5 font-label text-label-sm";
        const idle = "rounded-md px-3 py-1.5 font-label text-label-sm text-light-on-surface-variant hover:text-navy-brand";
        const select = (index) => {
            buttons.forEach((button, i) => {
                button.className = i === index ? active : idle;
                button.setAttribute("aria-selected", String(i === index));
            });
            switched(index);
        };
        buttons.forEach((button, index) => button.addEventListener("click", () => select(index)));
        select(current);
    };
    const pillTabs = (buttons, current, switched) => {
        const active = "rounded-full bg-navy-brand text-on-navy px-3.5 py-1.5 font-label text-label-sm";
        const idle = "rounded-full bg-light-surface-card border border-light-outline-variant"
            + " shadow-[0_2px_10px_rgba(16,33,84,0.04)] px-3.5 py-1.5 font-label text-label-sm";
        const select = (index) => {
            buttons.forEach((button, i) => {
                button.className = i === index ? active : idle;
                button.setAttribute("aria-selected", String(i === index));
            });
            switched(index);
        };
        buttons.forEach((button, index) => button.addEventListener("click", () => select(index)));
        select(current);
    };
    const modal = (dialog, show) => {
        if (show) {
            dialog.previousFocus = document.activeElement;
            dialog.showModal();
        } else {
            dialog.close();
        }
    };

    // =================================================================
    // MY REGISTRATIONS
    // =================================================================
    S.page("my-registrations", async ({ main }) => {
        let records = await registrations();
        let tab = 0;
        const current = (row) => row.eventDate >= today();

        const controls = el("div", "flex flex-wrap items-center justify-between gap-gutter-md");
        const tabBox = el("div", "inline-flex rounded-lg bg-light-surface-card border border-light-outline-variant"
            + " shadow-[0_2px_10px_rgba(16,33,84,0.04)] p-1 gap-1");
        tabBox.setAttribute("role", "tablist");
        const tabButtons = ["All Registrations", "Upcoming", "Past", "Cancelled"].map((label) => {
            const button = el("button", null, label);
            button.type = "button";
            tabBox.append(button);
            return button;
        });
        const searchBox = el("div", "flex flex-wrap items-center gap-gutter-sm");
        const search = el("input");
        search.type = "search";
        search.placeholder = "Search event name...";
        search.className = "cp-registration-search rounded-lg border border-light-outline-variant px-3 py-1.5 font-body text-body-sm";
        const category = el("select", "rounded-lg border border-light-outline-variant bg-light-surface-card px-3 py-1.5 font-label text-label-sm");
        for (const [value, label] of [["", "All Categories"], ...S.categories.map((item) => [item, item])]) {
            const option = el("option", null, label);
            option.value = value;
            category.append(option);
        }
        const sort = el("select", "rounded-lg border border-light-outline-variant bg-light-surface-card px-3 py-1.5 font-label text-label-sm");
        for (const [value, label] of [["event", "Sort: Event Date"], ["registered", "Sort: Registration Date"]]) {
            const option = el("option", null, label);
            option.value = value;
            sort.append(option);
        }
        searchBox.append(search, category, sort);
        controls.append(tabBox, searchBox);
        main.append(controls);

        const list = el("section", "flex flex-col gap-gutter-md");
        list.setAttribute("aria-label", "Registered events list");

        const cancelDialog = el("dialog", "cp-modal");
        cancelDialog.id = "cancel-modal";
        cancelDialog.setAttribute("aria-labelledby", "cancel-title");
        const cancelCard = el("div", "w-full max-w-md p-card-pad flex flex-col gap-gutter-md");
        const cancelTitle = el("h2", "font-headline text-headline-md text-light-on-surface",
            "Are you sure you want to cancel your registration for this event?");
        cancelTitle.id = "cancel-title";
        const cancelList = el("ul", "list-disc pl-5 font-body text-body-sm text-light-on-surface-variant flex flex-col gap-1");
        for (const item of [
            "Your registration will be cancelled and removed from My Calendar.",
            "Your reserved capacity will become available to another student.",
            "Re-registration depends on availability and registration deadlines."
        ]) {
            cancelList.append(el("li", null, item));
        }
        const cancelButtons = el("div", "flex justify-end gap-gutter-md pt-gutter-sm border-t border-light-outline-variant");
        const keep = el("button", "rounded-lg border border-light-outline-variant px-4 py-2 font-label text-label-sm", "Keep Registration");
        keep.type = "button";
        keep.id = "keep-reg-btn";
        const confirm = el("button", "rounded-lg bg-hibiscus-red text-on-navy px-4 py-2 font-label text-label-sm", "Confirm Cancellation");
        confirm.type = "button";
        confirm.id = "confirm-cancel-btn";
        cancelButtons.append(keep, confirm);
        cancelCard.append(cancelTitle, cancelList, cancelButtons);
        cancelDialog.append(cancelCard);
        document.body.append(cancelDialog);

        let selection;
        function rowCard(row) {
            const type = row.type === "COMPETITION" ? 2 : row.type === "PAID"
                || (!row.type && row.paymentRef && row.paymentRef !== "-") ? 1 : 0;
            const article = el("article", "rounded-xl bg-light-surface-card border border-light-outline-variant"
                + " shadow-[0_2px_10px_rgba(16,33,84,0.04)] p-card-pad flex flex-col lg:flex-row lg:items-center"
                + " justify-between gap-gutter-lg");
            const text = el("div", "flex flex-col gap-gutter-xs");
            const pills = el("div", "flex flex-wrap items-center gap-2");
            categoryPill(pills, row.category || "Event");
            pills.append(el("span", "rounded-full " + (row.cancelledOn
                ? "bg-hibiscus-bg text-hibiscus-red" : "bg-success-bg text-success-green")
                + " px-2.5 py-0.5 font-label text-label-sm", row.cancelledOn ? "Cancelled" : "Confirmed"));
            pills.append(el("span", "font-label text-label-sm text-light-on-surface-variant tabular-nums",
                join("ID: " + row.regId, row.registeredOn ? "Registered " + shortDate(row.registeredOn) : "")));
            text.append(pills);
            text.append(el("h2", "font-body text-title-md text-light-on-surface", row.title || row.eventId));
            const lines = el("div", "font-body text-body-sm text-light-on-surface-variant flex flex-col gap-0.5");
            for (const line of [row.club, date(row.eventDate), clock(row.eventTime), row.venue]) {
                lines.append(el("p", null, line));
            }
            text.append(lines);
            const badges = el("div", "flex flex-wrap items-center gap-2 mt-1 font-label text-label-sm tabular-nums");
            badges.append(el("span", "rounded-full bg-light-surface-subtle text-navy-brand px-2.5 py-0.5",
                row.cancelledOn ? "Cancelled " + date(row.cancelledOn) : countdown(row.eventDate)));
            const remind = el("span", "text-success-green", "Reminder: " + reminders[row.reminder]);
            if (type === 2) {
                badges.append(el("span", "text-navy-brand", "Team: " + row.teamName + " (" + row.teamSize + " members)"), remind);
            } else if (type === 1) {
                badges.append(el("span", "text-navy-brand", join("Fee: " + (row.registrationPrice > 0
                    ? "RM " + row.registrationPrice.toFixed(2) : "Free"), row.paymentRef !== "-" ? "Ref: " + row.paymentRef : "")), remind);
            } else {
                badges.append(el("span", "text-light-on-surface-variant", "Fee: " + (row.registrationPrice > 0
                    ? "RM " + row.registrationPrice.toFixed(2) : "Free")), remind);
            }
            text.append(badges);
            const actions = el("div", "flex flex-wrap items-center gap-2 shrink-0");
            const view = el("button", "rounded-lg bg-navy-brand text-on-navy px-3.5 py-2 font-label text-label-sm hover:bg-navy-hover", "View Details");
            view.type = "button";
            view.hidden = !row.eventDate;
            view.addEventListener("click", () => location.assign(eventUrl(row.eventId)));
            const cancel = el("button", "rounded-lg border border-hibiscus-red text-hibiscus-red px-3.5 py-2"
                + " font-label text-label-sm hover:bg-hibiscus-bg", "Cancel Registration");
            cancel.type = "button";
            cancel.dataset.openCancel = "";
            cancel.hidden = Boolean(row.cancelledOn) || !current(row);
            cancel.addEventListener("click", () => {
                selection = row;
                modal(cancelDialog, true);
            });
            actions.append(view, cancel);
            article.append(text, actions);
            return article;
        }

        function draw() {
            const rows = records.filter((row) => (tab === 3 ? row.cancelledOn
                : !row.cancelledOn && (tab === 0 || (tab === 1 ? current(row) : !current(row))))
                && (!category.value || row.category === category.value)
                && (row.title || row.eventId).toLowerCase().includes(search.value.trim().toLowerCase()));
            rows.sort((a, b) => sort.value === "registered"
                ? (b.registeredOn || "").localeCompare(a.registeredOn || "")
                : (a.eventDate || "").localeCompare(b.eventDate || ""));
            list.replaceChildren();
            if (rows.length) {
                rows.forEach((row) => list.append(rowCard(row)));
            } else {
                list.append(el("p", "p-gutter-md font-body text-body-sm text-light-on-surface-variant",
                    "No registrations match this view."));
            }
        }
        tabs(null, tabButtons, 0, (index) => { tab = index; draw(); });
        search.addEventListener("input", draw);
        category.addEventListener("change", draw);
        sort.addEventListener("change", draw);
        keep.addEventListener("click", () => modal(cancelDialog, false));
        confirm.addEventListener("click", () => run(async () => {
            await api.cancelRegistration(selection.eventId);
            modal(cancelDialog, false);
            records = await registrations();
            draw();
            updateBadge((await api.request("GET", "/api/me/student-account")).unreadCount);
            say("Registration cancelled.");
        }, confirm));
        main.append(list);
        draw();
    });

    // =================================================================
    // MY CALENDAR
    // =================================================================
    S.page("my-calendar", async ({ main }) => {
        let calendar = await api.calendar();
        let selected = today();
        let month = selected.slice(0, 7);
        const order = (a, b) => a.eventDate.localeCompare(b.eventDate) || a.eventTime.localeCompare(b.eventTime);
        const campusClock = new Intl.DateTimeFormat("en-GB", {
            timeZone: S.timeZone, hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23"
        });
        function upcomingThisMonth() {
            const date = today();
            const time = campusClock.format(new Date());
            return calendar.upcoming.filter((row) => row.eventDate.startsWith(month)
                && (row.eventDate > date || (row.eventDate === date && row.eventTime.padEnd(8, ":00") >= time)));
        }

        const monthRow = el("div", "flex flex-wrap items-center justify-between gap-gutter-md");
        const monthNav = el("div", "flex items-center gap-2");
        const prev = el("button", "w-8 h-8 rounded-lg border border-light-outline-variant bg-light-surface-card"
            + " inline-flex items-center justify-center hover:bg-light-surface-subtle");
        prev.type = "button";
        prev.setAttribute("aria-label", "Previous Month");
        prev.append(el("span", "material-symbols-outlined text-[18px]", "chevron_left"));
        const monthLabel = el("span", "font-headline text-headline-md text-light-on-surface px-2");
        const next = prev.cloneNode(true);
        next.setAttribute("aria-label", "Next Month");
        next.replaceChildren(el("span", "material-symbols-outlined text-[18px]", "chevron_right"));
        monthNav.append(prev, monthLabel, next);
        monthRow.append(monthNav);
        main.append(monthRow);

        const grid = el("div", "grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-stretch");
        const calendarSection = el("section", "lg:col-span-8 h-full flex flex-col rounded-xl bg-light-surface-card"
            + " border border-light-outline-variant shadow-[0_2px_10px_rgba(16,33,84,0.04)] p-card-pad");
        calendarSection.setAttribute("aria-label", "Monthly calendar");
        const weekdayRow = el("div", "grid grid-cols-7 text-center font-label text-label-sm text-light-on-surface-variant"
            + " pb-gutter-sm border-b border-light-outline-variant");
        for (const day of ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]) {
            weekdayRow.append(el("span", null, day));
        }
        calendarSection.append(weekdayRow);
        const dateGrid = el("div", "calendar-date-grid flex-1 grid grid-cols-7 auto-rows-fr gap-1 pt-gutter-sm"
            + " font-body text-body-sm tabular-nums");
        calendarSection.append(dateGrid);
        grid.append(calendarSection);

        const side = el("div", "lg:col-span-4 flex flex-col gap-gutter-xl");
        const totalSection = el("section", "rounded-xl bg-light-surface-card border border-light-outline-variant"
            + " shadow-[0_2px_10px_rgba(16,33,84,0.04)] p-card-pad flex items-center justify-between gap-gutter-md");
        totalSection.setAttribute("aria-label", "Total upcoming events");
        const totalText = el("div", "flex flex-col gap-1");
        totalText.append(el("span", "font-label text-label-sm text-light-on-surface-variant", "Total Upcoming Events"));
        const totalRow = el("div", "flex items-baseline gap-2.5");
        const totalNumber = el("span", "font-headline text-[34px] leading-none font-bold text-navy-brand tabular-nums", "0");
        totalRow.append(totalNumber, el("span", "rounded-full bg-success-bg text-success-green px-2.5 py-0.5 font-label text-label-sm", "Registered"));
        totalText.append(totalRow);
        const totalNote = el("p", "font-body text-body-sm text-light-on-surface-variant", "");
        totalText.append(totalNote);
        const highlight = el("button", "w-12 h-12 rounded-xl bg-navy-brand/10 border border-navy-brand/15 text-navy-brand"
            + " inline-flex items-center justify-center shrink-0 cursor-pointer hover:bg-navy-brand/15");
        highlight.type = "button";
        highlight.id = "highlight-event-dates-btn";
        highlight.setAttribute("aria-label", "Highlight upcoming event dates");
        highlight.title = "Highlight upcoming event dates";
        highlight.append(el("span", "material-symbols-outlined text-[24px]", "event_upcoming"));
        totalSection.append(totalText, highlight);
        side.append(totalSection);

        const agenda = el("aside", "rounded-xl bg-light-surface-card border border-light-outline-variant"
            + " shadow-[0_2px_10px_rgba(16,33,84,0.04)] p-card-pad flex flex-col gap-gutter-md");
        agenda.setAttribute("aria-label", "Daily agenda");
        const agendaHead = el("div");
        agendaHead.append(el("span", "font-label text-label-sm text-light-on-surface-variant", "Selected Date"));
        const agendaTitle = el("h2", "font-headline text-headline-md text-light-on-surface");
        const agendaCount = el("p", "font-body text-body-sm text-light-on-surface-variant");
        agendaHead.append(agendaTitle, agendaCount);
        agenda.append(agendaHead);
        side.append(agenda);
        grid.append(side);
        main.append(grid);

        const upcoming = el("section", "rounded-xl bg-light-surface-card border border-light-outline-variant"
            + " shadow-[0_2px_10px_rgba(16,33,84,0.04)] p-card-pad flex flex-col gap-gutter-md");
        upcoming.setAttribute("aria-label", "Upcoming registered events");
        upcoming.append(el("h2", "font-headline text-headline-md text-light-on-surface", "Upcoming Events This Month"));
        const upcomingList = el("div", "flex flex-col divide-y divide-light-outline-variant font-body text-body-sm");
        upcoming.append(upcomingList);
        main.append(upcoming);

        const exportDialog = el("dialog", "cp-modal");
        exportDialog.id = "export-modal";
        exportDialog.setAttribute("aria-labelledby", "export-title");
        const exportCard = el("div", "w-full max-w-md p-card-pad flex flex-col gap-gutter-md");
        const exportTitle = el("h2", "font-headline text-headline-md text-light-on-surface", "Export Calendar (.ics)");
        exportTitle.id = "export-title";
        const exportText = el("p", "font-body text-body-sm text-light-on-surface-variant",
            "Download your registered events as an .ics file. You can import this file manually into Google Calendar,"
            + " Microsoft Outlook, Apple Calendar, or other compatible calendar apps.");
        const exportButtons = el("div", "flex justify-end gap-gutter-md pt-gutter-sm border-t border-light-outline-variant");
        const exportCancel = el("button", "rounded-lg border border-light-outline-variant px-4 py-2 font-label text-label-sm", "Cancel");
        exportCancel.type = "button";
        const exportConfirm = el("button", "rounded-lg bg-gold-accent text-on-gold px-4 py-2 font-label text-label-sm", "Export Calendar");
        exportConfirm.type = "button";
        exportButtons.append(exportCancel, exportConfirm);
        exportCard.append(exportTitle, exportText, exportButtons);
        exportDialog.append(exportCard);
        document.body.append(exportDialog);

        function draw() {
            monthLabel.textContent = date(month + "-01", { month: "long", year: "numeric" });
            const first = new Date(month + "-01T12:00:00Z");
            const offset = (first.getUTCDay() + 6) % 7;
            const length = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
            const count = Math.ceil((offset + length) / 7) * 7;
            dateGrid.replaceChildren();
            const monthEvents = calendar.registrations.filter((row) => row.eventDate.startsWith(month));
            for (let i = 0; i < count; i++) {
                const day = new Date(first.getTime() + (i - offset) * 86400000);
                const key = day.toISOString().slice(0, 10);
                const cell = el("div", "min-h-[64px] rounded-lg p-1.5");
                cell.dataset.date = key;
                cell.setAttribute("role", "button");
                cell.setAttribute("tabindex", "0");
                cell.setAttribute("aria-label", date(key, { dateStyle: "full" }));
                cell.setAttribute("aria-pressed", String(key === selected));
                const number = el("span", null, String(day.getUTCDate()));
                cell.append(number);
                if (!key.startsWith(month)) cell.classList.add("text-light-on-surface-variant");
                if (key === today()) {
                    const badge = el("span", "block text-[10px] text-on-gold bg-gold-soft", "Today");
                    cell.className += " bg-gold-soft/50 border border-gold-accent font-label";
                    cell.append(badge);
                }
                const dayEvents = calendar.registrations.filter((row) => row.eventDate === key).sort(order);
                if (dayEvents.length) {
                    cell.className += " bg-light-surface-subtle" + (key === selected ? " border border-navy-brand" : "");
                    dayEvents.slice(0, 2).forEach((row) => {
                        const style = S.categoryStyle[row.category] || ["bg-gold-soft", "text-on-gold"];
                        cell.append(el("span", "mt-1 block rounded bg-purple-100 text-purple-800 px-1 py-0.5 text-[10px] truncate", row.title));
                    });
                }
                if (key === selected && !dayEvents.length) cell.className += " border border-navy-brand";
                const activate = () => {
                    selected = key;
                    month = key.slice(0, 7);
                    draw();
                };
                cell.addEventListener("click", activate);
                cell.addEventListener("keydown", (event) => {
                    if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        activate();
                    }
                });
                dateGrid.append(cell);
            }

            // side totals
            const monthUpcoming = upcomingThisMonth();
            totalNumber.textContent = String(monthUpcoming.length);
            const next = monthUpcoming.slice().sort(order)[0];
            totalNote.textContent = "In " + date(month + "-01", { month: "long", year: "numeric" })
                + (next ? " \u00b7 Next in " + Math.max(0, days(next.eventDate)) + " day(s)" : "");

            // agenda
            agendaTitle.textContent = date(selected, { dateStyle: "full" });
            all(":scope > :not(:first-child)", agenda).forEach((item) => item.remove());
            const dayEvents = calendar.registrations.filter((row) => row.eventDate === selected).sort(order);
            agendaCount.textContent = dayEvents.length + " scheduled " + (dayEvents.length === 1 ? "event" : "events");
            if (!dayEvents.length) {
                agenda.append(el("p", "font-body text-body-sm text-light-on-surface-variant", "No events on this date."));
            }
            for (const row of dayEvents) {
                const card = el("div", "rounded-lg bg-light-surface-subtle p-gutter-md flex flex-col gap-gutter-xs");
                const pill = el("span", "w-fit rounded-full bg-purple-50 text-purple-700 px-2.5 py-0.5 font-label text-label-sm", row.category);
                card.append(pill);
                card.append(el("h3", "font-label text-label-md text-light-on-surface", row.title));
                card.append(el("p", "font-body text-body-sm text-light-on-surface-variant", join(clock(row.eventTime), row.venue)));
                card.append(el("p", "font-label text-label-sm text-success-green", "Reminder: " + reminders[row.reminder]));
                const actions = el("div", "flex gap-2 mt-2");
                const view = el("a", "rounded-lg bg-navy-brand text-on-navy px-3 py-1.5 font-label text-label-sm", "View Details");
                view.href = eventUrl(row.eventId);
                const edit = el("button", "rounded-lg border border-light-outline-variant bg-light-surface-card px-3 py-1.5"
                    + " font-label text-label-sm text-navy-brand", "Edit Reminder");
                edit.type = "button";
                edit.hidden = row.eventDate < today();
                edit.addEventListener("click", () => run(async () => {
                    const dialog = formDialog("Edit Reminder", [
                        { name: "reminder", label: "Event Reminder", options: Object.entries(reminders), value: row.reminder }
                    ], async (fields) => {
                        await api.setReminder(row.eventId, fields.reminder.value);
                        calendar = await api.calendar();
                        draw();
                        say("Reminder updated.");
                    });
                }));
                actions.append(view, edit);
                card.append(actions);
                agenda.append(card);
            }

            // upcoming list
            upcomingList.replaceChildren();
            const rows = monthUpcoming.sort(order);
            if (!rows.length) {
                upcomingList.append(el("p", "py-2.5 font-body text-body-sm text-light-on-surface-variant",
                    "No upcoming registered events this month."));
            }
            rows.forEach((row) => {
                const item = el("div", "py-2.5 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-2");
                const text = el("div");
                const strong = el("strong", null, shortDate(row.eventDate) + " Â· " + row.title);
                const detail = el("span", "text-light-on-surface-variant", " Â· " + join(clock(row.eventTime), row.venue,
                    countdown(row.eventDate), "Reminder: " + reminders[row.reminder]));
                text.append(strong, detail);
                const link = el("a", "font-label text-label-sm text-navy-brand hover:underline", "View Details");
                link.href = eventUrl(row.eventId);
                item.append(text, link);
                upcomingList.append(item);
            });
        }

        prev.addEventListener("click", () => {
            const first = new Date(month + "-01T12:00:00Z");
            first.setUTCMonth(first.getUTCMonth() - 1);
            selected = first.toISOString().slice(0, 10);
            month = selected.slice(0, 7);
            draw();
        });
        next.addEventListener("click", () => {
            const first = new Date(month + "-01T12:00:00Z");
            first.setUTCMonth(first.getUTCMonth() + 1);
            selected = first.toISOString().slice(0, 10);
            month = selected.slice(0, 7);
            draw();
        });

        // highlight animation button (reference behaviour)
        highlight.addEventListener("click", () => {
            const dates = new Set(upcomingThisMonth().map((row) => row.eventDate));
            const cells = all("[data-date]", dateGrid).filter((cell) => dates.has(cell.dataset.date));
            if (!cells.length) {
                say("No upcoming registered events this month.");
                return;
            }
            cells.forEach((cell, index) => {
                cell.classList.remove("animate-event-date-pop");
                cell.style.animationDelay = "";
                void cell.offsetWidth;
                cell.style.animationDelay = (index * 75) + "ms";
                cell.classList.add("animate-event-date-pop");
            });
        });

        exportCancel.addEventListener("click", () => modal(exportDialog, false));
        q("#open-export-modal")?.addEventListener("click", () => modal(exportDialog, true));
        exportConfirm.addEventListener("click", () => {
            const link = el("a");
            link.href = "/api/calendar/export.ics";
            link.download = "campuspulse-calendar.ics";
            link.click();
            modal(exportDialog, false);
        });
        draw();
    });

    // shared small form dialog (native <dialog>)
    function formDialog(title, fields, submit) {
        const dialog = el("dialog", "cp-modal");
        const form = el("form", "p-card-pad flex flex-col gap-gutter-md");
        form.append(el("h2", "font-headline text-headline-md text-light-on-surface", title));
        const controls = {};
        for (const field of fields) {
            const label = el("label", "grid gap-gutter-xs font-label text-label-md");
            label.append(el("span", null, field.label));
            const control = field.options ? el("select") : el("input");
            if (field.options) {
                for (const [value, text] of field.options) {
                    const option = el("option", null, text);
                    option.value = value;
                    control.append(option);
                }
            } else {
                control.type = field.type || "text";
            }
            control.className = "w-full rounded-lg border border-light-outline-variant bg-light-surface-card px-3 py-2 font-body text-body-md";
            control.required = Boolean(field.required);
            control.value = field.value ?? "";
            if (field.datalist) {
                const list = el("datalist");
                list.id = "v3-options-" + field.name;
                control.setAttribute("list", list.id);
                field.datalist.forEach((value) => {
                    const option = el("option");
                    option.value = value;
                    list.append(option);
                });
                label.append(list);
            }
            controls[field.name] = control;
            label.append(control);
            form.append(label);
        }
        const buttons = el("div", "flex justify-end gap-gutter-sm");
        const cancel = el("button", "rounded-lg border border-light-outline-variant px-4 py-2 font-label text-label-sm text-navy-brand"
            + " hover:bg-light-surface-subtle", "Cancel");
        cancel.type = "button";
        const save = el("button", "rounded-lg bg-gold-accent text-on-gold px-4 py-2 font-label text-label-sm", "Save");
        buttons.append(cancel, save);
        form.append(buttons);
        dialog.append(form);
        document.body.append(dialog);
        cancel.addEventListener("click", () => dialog.close());
        dialog.addEventListener("close", () => dialog.remove());
        form.addEventListener("submit", (event) => {
            event.preventDefault();
            run(async () => {
                await submit(controls);
                dialog.close();
            }, save);
        });
        dialog.showModal();
        return dialog;
    }

    // =================================================================
    // ASK EVA
    // =================================================================
    S.page("ask-eva", async ({ main }) => {
        main.className = S.mainClass("max-w-5xl gap-gutter-lg");

        const welcome = el("section", "rounded-xl bg-light-surface-card border border-light-outline-variant"
            + " shadow-[0_2px_10px_rgba(16,33,84,0.04)] p-card-pad flex flex-col sm:flex-row sm:items-center"
            + " justify-between gap-gutter-md cp-anim-card");
        const welcomeLeft = el("div", "flex items-center gap-gutter-md");
        const welcomeIcon = el("span", "w-12 h-12 rounded-xl bg-gold-soft text-on-gold inline-flex items-center justify-center shrink-0");
        welcomeIcon.append(el("span", "material-symbols-outlined text-[26px]", "auto_awesome"));
        const welcomeText = el("div");
        welcomeText.append(el("h2", "font-headline text-headline-md text-light-on-surface", "How can I help you today?"));
        welcomeText.append(el("p", "font-body text-body-sm text-light-on-surface-variant",
            "I'm EVA, your Event Virtual Assistant. I answer using approved CampusPulse event data only."));
        welcomeLeft.append(welcomeIcon, welcomeText);
        const newChat = el("button", "inline-flex items-center gap-1.5 rounded-lg border border-light-outline-variant"
            + " bg-light-surface-card px-3.5 py-2 font-label text-label-sm text-navy-brand hover:bg-light-surface-subtle"
            + " shrink-0 self-start sm:self-center");
        newChat.type = "button";
        newChat.append(el("span", "material-symbols-outlined text-[16px]", "add"), el("span", null, "New Chat"));
        welcome.append(welcomeLeft, newChat);
        main.append(welcome);

        const suggestions = el("section", "flex flex-col gap-gutter-sm");
        suggestions.setAttribute("aria-label", "Suggested questions");
        suggestions.append(el("span", "font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant", "Try asking"));
        const chipBox = el("div", "flex flex-wrap gap-2");
        const prompts = [
            "What events are happening this week?",
            "Are there any free workshops?",
            "What competitions are available?",
            "Which events are closing registration soon?",
            "Are there any sports events?",
            "What events are organised by PEKOM?",
            "Which events still have available seats?"
        ];
        for (const prompt of prompts) {
            const chip = el("button", "rounded-full bg-light-surface-card border border-light-outline-variant"
                + " shadow-[0_2px_10px_rgba(16,33,84,0.04)] px-3.5 py-1.5 font-label text-label-sm text-navy-brand"
                + " hover:bg-light-surface-subtle", prompt);
            chip.type = "button";
            chipBox.append(chip);
        }
        suggestions.append(chipBox);
        main.append(suggestions);

        const conversation = el("section", "rounded-xl bg-light-surface-card border border-light-outline-variant"
            + " shadow-[0_2px_10px_rgba(16,33,84,0.04)] p-card-pad flex flex-col gap-gutter-lg cp-anim-card");
        conversation.setAttribute("aria-label", "Conversation");
        const log = el("div", "flex flex-col gap-gutter-md");
        log.setAttribute("role", "log");
        log.setAttribute("aria-live", "polite");
        conversation.append(log);

        const form = el("form", "flex items-center gap-gutter-sm pt-gutter-md border-t border-light-outline-variant");
        const input = el("input", "flex-1 min-w-0 rounded-lg border border-light-outline-variant"
            + " px-4 py-2.5"
            + " font-body text-body-md focus:border-navy-brand focus:ring-2 focus:ring-gold-accent/40 focus:outline-none");
        input.type = "text";
        input.id = "eva-message";
        input.placeholder = "Ask EVA anything about campus events...";
        input.setAttribute("aria-label", "Ask EVA message");
        const send = el("button", "inline-flex items-center gap-1.5 rounded-lg bg-gold-accent text-on-gold px-4 py-2.5"
            + " font-label text-label-md hover:bg-gold-hover");
        send.type = "submit";
        send.append(el("span", null, "Send"), el("span", "material-symbols-outlined text-[18px]", "send"));
        form.append(input, send);
        conversation.append(form);
        main.append(conversation);

        function userBubble(question) {
            return el("div", "self-end max-w-lg rounded-xl bg-navy-brand text-on-navy px-4 py-3 font-body text-body-md",
                question);
        }
        function recommendationCard(event) {
            const card = el("article", "rounded-lg bg-light-surface-card border border-light-outline-variant"
                + " shadow-[0_2px_10px_rgba(16,33,84,0.04)] p-gutter-md flex flex-col justify-between gap-2");
            const pill = el("span", "rounded-full bg-purple-50 text-purple-700 px-2 py-0.5 font-label text-label-sm", event.category);
            card.append(pill);
            card.append(el("h3", "font-label text-label-md text-light-on-surface mt-1", event.title));
            card.append(el("p", "font-body text-body-sm text-light-on-surface-variant",
                join(event.club, shortDate(event.date), clock(event.time), event.venue)));
            card.append(el("p", "font-label text-label-sm text-success-green mt-1 tabular-nums",
                join(event.feeDisplay, event.remainingSeats + " seats left", "Closes " + shortDate(event.deadline))));
            const link = el("a", "w-fit rounded-lg bg-navy-brand text-on-navy px-3 py-1.5 font-label text-label-sm", "View Event");
            link.href = eventUrl(event.id);
            card.append(link);
            return card;
        }
        function answerBubble(question, reply) {
            const isGreeting = /^(hi|hello|hey|hai|helo|salam|assalamualaikum)([ ,]+eva)?[.!? ]*$/i.test(question.trim());
            const bubble = el("div", "self-start max-w-2xl rounded-xl bg-light-surface-subtle border"
                + " border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md");
            const text = el("p", "cp-eva-answer font-body text-body-md text-light-on-surface");
            text.dataset.userContent = "";
            text.textContent = isGreeting ? "Hello! I'm EVA. How can I help you with campus events?" : reply.answer;
            bubble.append(text);
            if (!isGreeting && reply.recommendationsRequested === true && reply.events?.length) {
                const cards = el("section", "grid grid-cols-1 sm:grid-cols-2 gap-gutter-md");
                cards.setAttribute("aria-label", "Matching events");
                reply.events.forEach((event) => cards.append(recommendationCard(event)));
                bubble.append(cards);
                bubble.append(el("p", "font-body text-body-sm text-light-on-surface-variant",
                    'Click View Event to open full details and complete registration.'));
            }
            log.append(bubble);
            log.scrollTop = log.scrollHeight;
        }

        const history = await api.request("GET", "/api/me/eva-chat");
        for (const pair of history) {
            log.append(userBubble(pair.question));
            answerBubble(pair.question, pair);
        }

        async function submit(question) {
            if (!question.trim() || send.disabled) return;
            log.append(userBubble(question));
            const waiting = el("p", "self-start inline-flex items-center gap-2 text-body-sm text-light-on-surface-variant");
            waiting.setAttribute("role", "status");
            const dots = el("span", "cp-typing");
            dots.setAttribute("aria-hidden", "true");
            dots.append(el("span"), el("span"), el("span"));
            waiting.append(dots, el("span", null, "EVA is preparing an answer."));
            log.append(waiting);
            log.scrollTop = log.scrollHeight;
            newChat.disabled = true;
            await run(async () => {
                try {
                    const result = await api.ask(question);
                    answerBubble(question, result);
                } catch (error) {
                    waiting.remove();
                    input.value = question;
                    throw error;
                } finally {
                    waiting.remove();
                    newChat.disabled = false;
                }
            }, send);
        }
        form.addEventListener("submit", (event) => {
            event.preventDefault();
            const question = input.value.trim();
            if (!question || send.disabled) return;
            input.value = "";
            submit(question);
        });
        chipBox.querySelectorAll("button").forEach((button) => {
            button.addEventListener("click", () => submit(button.textContent.trim()));
        });
        newChat.addEventListener("click", () => run(async () => {
            await api.request("DELETE", "/api/me/eva-chat");
            log.replaceChildren();
            input.value = "";
            input.focus();
        }, newChat));
        const prefill = new URLSearchParams(location.search).get("q");
        if (prefill) input.value = prefill;
    });

    // =================================================================
    // NOTIFICATIONS
    // =================================================================
    S.page("notifications", async ({ main }) => {
        main.className = S.mainClass("max-w-5xl gap-gutter-lg");
        let rows = await api.request("GET", "/api/me/notifications");
        let tab = 0;

        const tabBox = el("div", "flex flex-wrap gap-1.5");
        tabBox.setAttribute("role", "tablist");
        const tabLabels = ["All", "Unread", "Event Reminders", "Registration Updates", "Event Updates", "Requested Events"];
        const tabButtons = tabLabels.map((label) => {
            const button = el("button", null, label);
            button.type = "button";
            tabBox.append(button);
            return button;
        });
        main.append(tabBox);

        const list = el("section", "flex flex-col gap-gutter-md");
        list.setAttribute("aria-label", "Notification list");
        main.append(list);

        const typeFilters = [null, null, "REMINDER", "REGISTRATION", "EVENT", "REQUEST"];
        const icons = { REMINDER: "notifications_active", REGISTRATION: "check_circle", EVENT: "location_on", REQUEST: "post_add" };
        const iconStyle = { REMINDER: "bg-gold-soft text-on-gold", REGISTRATION: "bg-success-bg text-success-green",
            EVENT: "bg-light-surface-subtle text-navy-brand", REQUEST: "bg-gold-soft text-on-gold" };

        const change = (action, id, button) => run(async () => {
            rows = await api.request("PUT", "/api/me/notifications", { action, id });
            draw();
        }, button);

        function draw() {
            const unread = rows.filter((row) => !row.read).length;
            updateBadge(unread);
            tabButtons[1].textContent = "Unread (" + unread + ")";
            const visible = rows.filter((row) => tab === 0 || (tab === 1 ? !row.read : row.type === typeFilters[tab]));
            visible.sort((a, b) => (b.date || "").localeCompare(a.date || ""));
            list.replaceChildren();
            if (!visible.length) {
                list.append(el("p", "p-gutter-md font-body text-body-sm text-light-on-surface-variant", "No notifications to show."));
                return;
            }
            for (const row of visible) {
                const article = el("article", "rounded-xl bg-light-surface-card border p-gutter-lg"
                    + (row.read ? " border-light-outline-variant shadow-[0_2px_10px_rgba(16,33,84,0.04)]"
                        : " border-navy-brand/30 shadow-[0_4px_16px_rgba(24,49,120,0.04)]")
                    + " flex flex-wrap items-center justify-between gap-gutter-md");
                const left = el("div", "flex items-start gap-gutter-md");
                const iconBox = el("span", "w-10 h-10 rounded-lg " + (iconStyle[row.type] || iconStyle.EVENT)
                    + " inline-flex items-center justify-center shrink-0");
                iconBox.append(el("span", "material-symbols-outlined text-[20px]", icons[row.type] || "info"));
                const text = el("div");
                const titleRow = el("div", "flex items-center gap-2");
                titleRow.append(el("h2", "font-label text-label-md text-light-on-surface", row.title));
                if (!row.read) {
                    const dot = el("span", "w-2 h-2 rounded-full bg-navy-brand");
                    dot.setAttribute("aria-label", "Unread");
                    titleRow.append(dot);
                }
                text.append(titleRow);
                text.append(el("p", "font-body text-body-sm text-light-on-surface-variant", row.message));
                text.append(el("span", "font-label text-label-sm text-light-on-surface-variant",
                    row.date ? date(row.date.slice(0, 10)) : ""));
                left.append(iconBox, text);
                const actions = el("div", "flex items-center gap-2");
                const link = el("a", row.read
                    ? "rounded-lg border border-light-outline-variant px-3 py-1.5 font-label text-label-sm text-navy-brand"
                    : "rounded-lg bg-navy-brand text-on-navy px-3 py-1.5 font-label text-label-sm",
                    row.type === "REQUEST" ? "View Request" : "View Event");
                link.hidden = row.type !== "REQUEST" && !row.eventId;
                link.href = row.type === "REQUEST" ? url("submit-event-request") : eventUrl(row.eventId);
                const action = el("button", "rounded-lg border border-light-outline-variant px-3 py-1.5 font-label text-label-sm"
                    + (row.read ? " text-light-on-surface-variant" : ""), row.read ? "Dismiss" : "Mark as Read");
                action.type = "button";
                action.addEventListener("click", () => change(row.read ? "dismiss" : "read", row.id, action));
                actions.append(link, action);
                article.append(left, actions);
                list.append(article);
            }
        }
        pillTabs(tabButtons, 0, (index) => { tab = index; draw(); });
        q("#mark-all-read")?.addEventListener("click", () => change("readAll", "", q("#mark-all-read")));
        q("#clear-notifications")?.addEventListener("click", () => {
            if (rows.length) change("clear", "", q("#clear-notifications"));
        });
        draw();
    });

    // =================================================================
    // MY PROFILE
    // =================================================================
    S.page("my-profile", async ({ main }) => {
        main.className = S.mainClass("max-w-5xl");
        const records = await registrations();
        const active = records.filter((row) => !row.cancelledOn);
        const past = active.filter((row) => row.eventDate < today()).sort((a, b) => b.eventDate.localeCompare(a.eventDate));

        // profile header + personal information
        const head = el("section", "rounded-xl bg-light-surface-card border border-light-outline-variant"
            + " shadow-[0_2px_10px_rgba(16,33,84,0.04)] p-card-pad flex flex-col gap-gutter-lg cp-anim-card");
        const headTop = el("div", "flex flex-wrap items-center justify-between gap-gutter-md pb-gutter-md border-b border-light-outline-variant");
        const headLeft = el("div", "flex items-center gap-gutter-md");
        const avatar = el("span", "w-14 h-14 rounded-full bg-navy-brand text-on-navy inline-flex items-center"
            + " justify-center font-headline text-headline-md", S.initialsOf(S.preferences.name));
        const headText = el("div");
        const nameRow = el("div", "flex items-center gap-2");
        const name = el("h2", "font-headline text-headline-md text-light-on-surface", S.preferences.name);
        nameRow.append(name, el("span", "rounded-full bg-gold-soft text-on-gold px-2.5 py-0.5 font-label text-label-sm", "Student"));
        headText.append(nameRow);
        const subtitle = el("p", "font-body text-body-sm text-light-on-surface-variant",
            join(S.preferences.matric && "Matric: " + S.preferences.matric, S.preferences.faculty) || "Student Account");
        headText.append(subtitle);
        headLeft.append(avatar, headText);
        const headButtons = el("div", "flex flex-wrap items-center gap-gutter-sm");
        const redo = el("button", "inline-flex items-center gap-1.5 rounded-lg border border-light-outline-variant"
            + " px-4 py-2 font-label text-label-sm text-navy-brand hover:bg-light-surface-subtle");
        redo.type = "button";
        redo.append(el("span", "material-symbols-outlined text-[16px]", "refresh"), el("span", null, "Redo Quick Setup"));
        redo.addEventListener("click", () => location.assign(url("onboarding") + "?redo=1"));
        const edit = el("button", "rounded-lg border border-light-outline-variant px-4 py-2 font-label text-label-sm"
            + " text-navy-brand hover:bg-light-surface-subtle", "Edit Profile");
        edit.type = "button";
        edit.addEventListener("click", () => {
            formDialog("Edit Profile", [
                { name: "name", label: "Full Name", value: S.preferences.name, required: true },
                { name: "major", label: "Academic Programme", value: S.preferences.major,
                    datalist: window.CampusPulseAcademics ? CampusPulseAcademics.programmes() : [] },
                { name: "matric", label: "Matric Number", value: S.preferences.matric },
                { name: "faculty", label: "Faculty", value: S.preferences.faculty,
                    datalist: window.CampusPulseAcademics ? CampusPulseAcademics.faculties : [] }
            ], async (fields) => {
                await S.persistPreferences({ name: fields.name.value, major: fields.major.value,
                    matric: fields.matric.value, faculty: fields.faculty.value });
                location.reload();
            });
        });
        headButtons.append(redo, edit);
        headTop.append(headLeft, headButtons);
        head.append(headTop);

        const infoGrid = el("div", "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md font-body text-body-sm");
        const infoCell = (label, value) => {
            const cell = el("div", "rounded-lg bg-light-surface-subtle p-gutter-md");
            cell.append(el("span", "block text-light-on-surface-variant", label));
            cell.append(el("strong", null, value || "â€”"));
            return cell;
        };
        const personal = [S.preferences.name, S.preferences.major, S.preferences.matric, S.preferences.faculty];
        ["Full Name", "Major", "Matric Number", "Faculty"].forEach((label, index) => {
            infoGrid.append(infoCell(label, personal[index]));
        });
        head.append(infoGrid);
        main.append(head);

        // interests
        const interests = el("section", "rounded-xl bg-light-surface-card border border-light-outline-variant"
            + " shadow-[0_2px_10px_rgba(16,33,84,0.04)] p-card-pad flex flex-col gap-gutter-md cp-anim-card");
        const interestsHead = el("div", "flex flex-wrap items-center justify-between gap-gutter-sm");
        const interestsText = el("div");
        interestsText.append(el("h2", "font-headline text-headline-md text-light-on-surface", "My Interests"));
        interestsText.append(el("p", "font-body text-body-sm text-light-on-surface-variant",
            "Used to highlight relevant campus events on your Home feed."));
        const interestsControls = el("div", "flex flex-wrap items-center gap-2");
        const countLabel = el("span", "font-label text-label-sm text-navy-brand mr-1 tabular-nums", "");
        countLabel.id = "profile-interest-count";
        const selectAll = el("button", "rounded-lg border border-light-outline-variant px-2.5 py-1.5 font-label"
            + " text-label-sm text-navy-brand hover:bg-light-surface-subtle", "Select All");
        selectAll.type = "button";
        selectAll.id = "profile-select-all";
        const clearAll = el("button", "rounded-lg border border-light-outline-variant px-2.5 py-1.5 font-label"
            + " text-label-sm text-light-on-surface-variant hover:bg-light-surface-subtle", "Clear All");
        clearAll.type = "button";
        clearAll.id = "profile-clear-all";
        const saveInterests = el("button", "rounded-lg bg-navy-brand text-on-navy px-4 py-1.5 font-label"
            + " text-label-sm hover:bg-navy-hover", "Save Changes");
        saveInterests.type = "button";
        interestsControls.append(countLabel, selectAll, clearAll, saveInterests);
        interestsHead.append(interestsText, interestsControls);
        interests.append(interestsHead);

        const interestCards = el("div", "grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-gutter-md");
        const interestMeta = {
            "Academic Talk": ["bg-blue-50", "border-blue-600", "bg-blue-600", "school"],
            "Workshop": ["bg-purple-50", "border-purple-600", "bg-purple-600", "laptop_mac"],
            "Competition": ["bg-orange-50", "border-orange-600", "bg-orange-600", "emoji_events"],
            "Sports": ["bg-success-bg", "border-success-green", "bg-success-green", "sports_soccer"],
            "Club Activity": ["bg-pink-50", "border-pink-600", "bg-pink-600", "groups"],
            "Career": ["bg-teal-50", "border-teal-600", "bg-teal-600", "work"],
            "Volunteering": ["bg-gold-soft", "border-gold-hover", "bg-gold-hover", "volunteer_activism"],
            "Community / Social": ["bg-blue-50", "border-blue-600", "bg-blue-600", "groups"]
        };
        const selected = new Set(S.preferences.interests.split(",").filter(Boolean));
        const cards = [];
        function updateCount() {
            const count = selected.size;
            countLabel.textContent = count === 0 ? "No interests selected"
                : count === 1 ? "1 interest selected" : count + " interests selected";
        }
        function styleCard(card, category) {
            const meta = interestMeta[category];
            const pressed = selected.has(category);
            const iconBox = card.querySelector(".card-icon");
            const checkBox = card.querySelector(".card-check");
            const checkIcon = checkBox.firstElementChild;
            card.dataset.selected = String(pressed);
            if (pressed) {
                card.className = "profile-interest-card text-left rounded-xl border-2 " + meta[1] + " " + meta[0]
                    + " p-gutter-md flex items-center justify-between gap-2 cursor-pointer transition-colors";
                iconBox.className = "card-icon w-9 h-9 rounded-lg bg-light-surface-card text-" + (category === "Career" ? "teal-700" : category === "Workshop" ? "purple-700" : category === "Competition" ? "orange-700" : category === "Club Activity" ? "pink-700" : category === "Academic Talk" ? "blue-700" : category === "Sports" ? "success-green" : "on-gold") + " inline-flex items-center justify-center shrink-0";
                checkBox.className = "card-check w-5 h-5 rounded-full " + meta[2] + " text-on-navy inline-flex items-center justify-center shrink-0";
                checkIcon.classList.remove("hidden");
            } else {
                card.className = "profile-interest-card text-left rounded-xl border border-light-outline-variant"
                    + " bg-light-surface-card p-gutter-md flex items-center justify-between gap-2 hover:border-"
                    + (category === "Career" ? "teal-600" : category === "Workshop" ? "purple-600" : category === "Competition" ? "orange-600" : category === "Club Activity" ? "pink-400" : category === "Academic Talk" ? "blue-400" : category === "Sports" ? "success-green" : "gold-hover")
                    + " cursor-pointer transition-colors";
                iconBox.className = "card-icon w-9 h-9 rounded-lg " + meta[0] + " inline-flex items-center justify-center shrink-0";
                checkBox.className = "card-check w-5 h-5 rounded-full border-2 border-light-outline-variant inline-flex items-center justify-center shrink-0";
                checkIcon.classList.add("hidden");
            }
            card.setAttribute("aria-pressed", String(pressed));
        }
        for (const category of S.categories) {
            const meta = interestMeta[category];
            const card = el("button");
            card.type = "button";
            card.dataset.activeBg = meta[0];
            card.dataset.activeBorder = meta[1];
            card.dataset.checkBg = meta[2];
            const row = el("div", "flex items-center gap-2.5");
            const iconBox = el("span", "card-icon w-9 h-9 rounded-lg inline-flex items-center justify-center shrink-0");
            iconBox.append(el("span", "material-symbols-outlined text-[18px]", meta[3]));
            row.append(iconBox, el("span", "font-label text-label-md text-light-on-surface", category));
            const checkBox = el("span", "card-check w-5 h-5 rounded-full border-2 border-light-outline-variant"
                + " inline-flex items-center justify-center shrink-0");
            const checkIcon = el("span", "material-symbols-outlined text-[14px] hidden", "check");
            checkBox.append(checkIcon);
            card.append(row, checkBox);
            styleCard(card, category);
            card.addEventListener("click", () => {
                if (selected.has(category)) selected.delete(category);
                else selected.add(category);
                styleCard(card, category);
                updateCount();
            });
            interestCards.append(card);
            cards.push([card, category]);
        }
        interests.append(interestCards);
        main.append(interests);
        updateCount();
        selectAll.addEventListener("click", () => {
            S.categories.forEach((category) => selected.add(category));
            cards.forEach(([card, category]) => styleCard(card, category));
            updateCount();
        });
        clearAll.addEventListener("click", () => {
            selected.clear();
            cards.forEach(([card, category]) => styleCard(card, category));
            updateCount();
        });
        saveInterests.addEventListener("click", () => run(async () => {
            await S.persistPreferences({ interests: S.categories.filter((category) => selected.has(category)).join(",") });
            say("Interests saved.");
        }, saveInterests));

        // participation history + account security
        const bottom = el("div", "grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-stretch");
        const history = el("section", "lg:col-span-8 rounded-xl bg-light-surface-card border border-light-outline-variant"
            + " shadow-[0_2px_10px_rgba(16,33,84,0.04)] p-card-pad flex flex-col gap-gutter-md");
        history.append(el("h2", "font-headline text-headline-md text-light-on-surface", "Event Participation History"));
        const historyList = el("div", "flex-1 max-h-[112px] overflow-y-auto pr-2 flex flex-col divide-y"
            + " divide-light-outline-variant font-body text-body-sm");
        if (past.length) {
            past.forEach((row) => {
                const item = el("div", "py-2.5 first:pt-0 flex items-center justify-between gap-2");
                const text = el("div");
                text.append(el("strong", null, row.title));
                text.append(el("span", "text-light-on-surface-variant", " Â· " + join(row.club, row.category, date(row.eventDate))));
                const link = el("a", "font-label text-label-sm text-navy-brand shrink-0", "View Details");
                link.href = eventUrl(row.eventId);
                item.append(text, link);
                historyList.append(item);
            });
        } else {
            historyList.append(el("p", "py-2.5 font-body text-body-sm text-light-on-surface-variant",
                "Your past registrations will appear here."));
        }
        history.append(historyList);
        bottom.append(history);

        const security = el("section", "lg:col-span-4 rounded-xl bg-light-surface-card border border-light-outline-variant"
            + " shadow-[0_2px_10px_rgba(16,33,84,0.04)] p-card-pad flex flex-col gap-gutter-md");
        security.append(el("h2", "font-headline text-headline-md text-light-on-surface", "Account Security"));
        security.append(el("p", "font-body text-body-sm text-light-on-surface-variant", "Role: Student Account"));
        const change = el("button", "w-full rounded-lg bg-navy-brand text-on-navy px-4 py-2 font-label text-label-sm",
            "Change Password");
        change.type = "button";
        change.addEventListener("click", () => StudentAccount.passwordDialog());
        const logout = el("button", "w-full rounded-lg border border-hibiscus-red text-hibiscus-red px-4 py-2"
            + " font-label text-label-sm", "Log Out");
        logout.type = "button";
        logout.addEventListener("click", () => run(async () => {
            await api.logout();
            location.replace("/#/login");
        }));
        security.append(change, logout);
        bottom.append(security);
        main.append(bottom);
    });

    // =================================================================
    // SETTINGS
    // =================================================================
    S.page("settings", async ({ main }) => {
        main.className = S.mainClass("max-w-4xl");
        const section = el("section", "rounded-xl bg-light-surface-card border border-light-outline-variant"
            + " shadow-[0_2px_10px_rgba(16,33,84,0.04)] p-card-pad flex flex-col divide-y divide-light-outline-variant cp-anim-card");

        const update = (values, reload = false) => run(async () => {
            try {
                await S.persistPreferences(values);
                if (reload) location.reload();
                else say("Settings saved.");
            } catch (error) {
                draw();
                throw error;
            }
        });

        function row(labelText, description, control) {
            const wrap = el("div", "cp-settings-row flex flex-wrap items-center justify-between gap-gutter-md");
            const text = el("div");
            text.append(el("h2", "font-label text-label-lg text-light-on-surface", labelText));
            text.append(el("p", "font-body text-body-sm text-light-on-surface-variant", description));
            wrap.append(text, control);
            return wrap;
        }

        // language
        const langBox = el("div", "flex flex-wrap gap-1.5");
        const langButtons = ["English", "Bahasa Melayu"].map((label, index) => {
            const button = el("button", null, label);
            button.type = "button";
            button.dataset.value = index ? "ms" : "en";
            langBox.append(button);
            return button;
        });
        const languageRow = row("Language Preferences", "Interface language (separate from AI event translation)", langBox);
        languageRow.className = "pb-gutter-lg flex flex-wrap items-center justify-between gap-gutter-md";
        section.append(languageRow);

        // appearance
        const appearanceBox = el("div", "flex gap-1.5");
        const themeButtons = ["Light Mode", "Dark Mode"].map((label) => {
            const button = el("button", null, label);
            button.type = "button";
            appearanceBox.append(button);
            return button;
        });
        section.append(row("Appearance", "Choose Light Mode or Dark Mode", appearanceBox));

        // background mode
        const backgroundBox = el("div", "flex gap-1.5");
        const bgButtons = ["Classic Solid", "Ambient Gradient"].map((label) => {
            const button = el("button", null, label);
            button.type = "button";
            backgroundBox.append(button);
            return button;
        });
        section.append(row("Backdrop", "Choose Classic Solid or the animated Ambient Gradient", backgroundBox));

        // default reminder
        const reminder = el("select", "rounded-lg border border-light-outline-variant px-3 py-1.5 font-label text-label-sm");
        for (const [value, label] of Object.entries(reminders)) {
            const option = el("option", null, label);
            option.value = value;
            reminder.append(option);
        }
        reminder.addEventListener("change", () => update({ reminder: reminder.value }));
        section.append(row("Default Event Reminder", "Applied automatically when registering for new events", reminder));

        // toggles
        const toggleRow = (label) => {
            const wrap = el("label", "flex items-center justify-between gap-gutter-md cursor-pointer");
            wrap.append(el("span", "font-body text-body-sm", label));
            const input = el("input", "sr-only peer");
            input.type = "checkbox";
            const track = el("span", "toggle-track");
            wrap.append(input, track);
            return [wrap, input];
        };
        const switches = el("div", "pt-gutter-lg flex flex-col gap-gutter-md font-body text-body-sm");
        const keys = ["eventReminders", "registrationUpdates", "eventUpdates"];
        const labels = ["Enable event reminders", "Registration update notifications", "Event update notifications"];
        const checkboxes = [];
        labels.forEach((label, index) => {
            const [wrap, input] = toggleRow(label);
            input.addEventListener("change", () => update({ [keys[index]]: String(input.checked) }));
            switches.append(wrap);
            checkboxes.push(input);
        });
        section.append(switches);
        main.append(section);

        function draw() {
            const pref = S.preferences;
            const stylePair = (buttons, activeIndex) => {
                buttons.forEach((button, index) => {
                    button.className = index === activeIndex
                        ? "rounded-lg bg-navy-brand text-on-navy px-3 py-1.5 font-label text-label-sm"
                        : "rounded-lg border border-light-outline-variant px-3 py-1.5 font-label text-label-sm";
                    button.setAttribute("aria-pressed", String(index === activeIndex));
                });
            };
            stylePair(langButtons, pref.language === "ms" ? 1 : 0);
            stylePair(themeButtons, CampusPulseTheme.current === "dark" ? 1 : 0);
            stylePair(bgButtons, pref.backgroundMode === "solid" ? 0 : 1);
            reminder.value = pref.reminder in reminders ? pref.reminder : "1D";
            checkboxes.forEach((input, index) => { input.checked = pref[keys[index]] === true || pref[keys[index]] === "true"; });
        }
        langButtons.forEach((button) => {
            button.addEventListener("click", () => update({ language: button.dataset.value }, true));
        });
        themeButtons.forEach((button, index) => {
            button.addEventListener("click", () => update({ theme: index ? "dark" : "light" }));
        });
        bgButtons.forEach((button, index) => {
            button.addEventListener("click", () => update({ backgroundMode: index ? "gradient" : "solid" }));
        });
        document.addEventListener("student-preferences-saved", draw);
        document.addEventListener("campuspulse-theme", draw);
        draw();
    });

    // =================================================================
    // SUBMIT EVENT REQUEST
    // =================================================================
    S.page("submit-event-request", async ({ main }) => {
        main.className = "flex-1 p-gutter-lg sm:p-page-pad max-w-6xl w-full mx-auto grid grid-cols-1"
            + " lg:grid-cols-12 gap-gutter-xl items-start";

        const formSection = el("section", "lg:col-span-7 rounded-xl bg-light-surface-card border border-light-outline-variant"
            + " shadow-[0_2px_10px_rgba(16,33,84,0.04)] p-card-pad flex flex-col gap-gutter-lg cp-anim-card");
        formSection.setAttribute("aria-label", "Event request form");
        const banner = el("div", "rounded-lg bg-light-surface-subtle border border-light-outline-variant p-gutter-md"
            + " flex items-start gap-gutter-md");
        banner.append(el("span", "material-symbols-outlined text-[20px] text-navy-brand shrink-0 mt-0.5", "info"));
        const bannerText = el("div", "flex flex-col gap-gutter-xs");
        bannerText.append(el("span", "font-label text-label-md text-light-on-surface", "Independent Student Event"));
        bannerText.append(el("p", "font-body text-body-sm text-light-on-surface-variant text-pretty",
            "Not part of a registered club? Submit your proposal here for System Admin review before it appears on the UM Event Feed."));
        banner.append(bannerText);
        formSection.append(banner);

        const form = el("form", "flex flex-col gap-gutter-md");
        form.id = "request-form";
        const field = (label, control, wrapClass = "") => {
            const wrap = el("label", "flex flex-col gap-gutter-xs w-full " + wrapClass);
            wrap.append(el("span", "font-label text-label-md text-light-on-surface", label));
            control.className = "w-full rounded-lg border border-light-outline-variant"
                + " px-3.5 py-2.5 font-body text-body-md text-light-on-surface placeholder:text-light-outline"
                + " focus:border-navy-brand focus:ring-2 focus:ring-gold-accent/30 focus:outline-none";
            control.required = true;
            wrap.append(control);
            return wrap;
        };
        const title = el("input");
        title.type = "text";
        title.id = "event-title-input";
        title.placeholder = "e.g. UM Indie Study Jam & Peer Coding Night";
        form.append(field("Event Title", title));

        const pair = el("div", "grid grid-cols-1 sm:grid-cols-2 gap-gutter-md");
        const category = el("select");
        for (const item of ["Academic Talk", "Workshop", "Competition", "Sports", "Club Activity", "Career", "Volunteering", "Community / Social"]) {
            const option = el("option", null, item);
            option.value = item;
            category.append(option);
        }
        category.value = "Workshop";
        const capacity = el("input");
        capacity.type = "number";
        capacity.min = "5";
        capacity.max = "500";
        capacity.placeholder = "e.g. 40";
        pair.append(field("Category", category), field("Expected Attendance", capacity));
        form.append(pair);

        const triple = el("div", "grid grid-cols-1 sm:grid-cols-3 gap-gutter-md");
        const startDate = el("input");
        startDate.type = "date";
        startDate.min = today();
        const startTime = el("input");
        startTime.type = "time";
        const endTime = el("input");
        endTime.type = "time";
        triple.append(field("Date", startDate), field("Start Time", startTime), field("End Time", endTime));
        form.append(triple);

        const venue = el("input");
        venue.type = "text";
        venue.placeholder = "e.g. Perdanasiswa Courtyard or DK2, FCSIT";
        form.append(field("Proposed Venue", venue));

        const pair2 = el("div", "grid grid-cols-1 sm:grid-cols-2 gap-gutter-md");
        const organizer = el("input");
        organizer.type = "text";
        const email = el("input");
        email.type = "email";
        pair2.append(field("Lead Organizer", organizer), field("UM Contact Email", email));
        form.append(pair2);

        const description = el("textarea");
        description.rows = 3;
        description.placeholder = "Briefly describe what students will do, who can join, and why this event benefits the UM community.";
        form.append(field("Event Description & Purpose", description));

        const confirmation = el("div", "rounded-lg bg-success-bg border border-success-green/30 p-gutter-md"
            + " flex items-center gap-gutter-sm text-success-green");
        confirmation.id = "submit-confirmation";
        confirmation.hidden = true;
        confirmation.setAttribute("role", "status");
        confirmation.append(el("span", "material-symbols-outlined text-[18px]", "check_circle"));
        confirmation.append(el("span", "font-body text-body-sm",
            "Your event request has been sent to System Admin for review."));
        form.append(confirmation);

        const formButtons = el("div", "flex flex-wrap items-center justify-end gap-gutter-md pt-gutter-xs");
        const clear = el("button", "rounded-lg border border-light-outline-variant bg-light-surface-card"
            + " text-light-on-surface px-4 py-2.5 font-label text-label-md hover:bg-light-surface-subtle", "Clear Form");
        clear.type = "reset";
        const submit = el("button", "inline-flex items-center gap-2 rounded-lg bg-gold-accent text-on-gold px-5 py-2.5"
            + " font-label text-label-lg hover:bg-gold-hover focus-visible:outline-none focus-visible:ring-2"
            + " focus-visible:ring-navy-brand");
        submit.type = "submit";
        submit.id = "submit-btn";
        submit.append(el("span", "material-symbols-outlined text-[18px]", "send"), el("span", null, "Submit Event Request"));
        formButtons.append(clear, submit);
        form.append(formButtons);
        formSection.append(form);
        main.append(formSection);

        const aside = el("aside", "lg:col-span-5 flex flex-col gap-gutter-lg");
        const panel = el("section", "rounded-xl bg-light-surface-card border border-light-outline-variant"
            + " shadow-[0_2px_10px_rgba(16,33,84,0.04)] p-card-pad flex flex-col gap-gutter-lg cp-anim-card");
        panel.setAttribute("aria-label", "My submitted requests");
        const panelHead = el("div", "flex items-center justify-between gap-gutter-md pb-gutter-md border-b border-light-outline-variant");
        const panelText = el("div", "flex flex-col gap-gutter-xs");
        panelText.append(el("h2", "font-headline text-headline-md text-light-on-surface", "My Requests"));
        panelText.append(el("p", "font-body text-body-sm text-light-on-surface-variant", "Track independent proposals you submitted"));
        const totalBadge = el("span", "rounded-full bg-light-surface-subtle text-navy-brand px-2.5 py-1 font-label"
            + " text-label-sm tabular-nums shrink-0", "0 total");
        panelHead.append(panelText, totalBadge);
        panel.append(panelHead);
        const requestList = el("div", "flex flex-col gap-gutter-md");
        panel.append(requestList);
        aside.append(panel);

        const guidelines = el("section", "rounded-xl bg-light-surface-card border border-light-outline-variant"
            + " shadow-[0_2px_10px_rgba(16,33,84,0.04)] p-card-pad flex flex-col gap-gutter-md");
        guidelines.setAttribute("aria-label", "Submission guidelines");
        guidelines.append(el("h2", "font-headline text-headline-md text-light-on-surface", "Approval Guidelines"));
        const guidelineItems = [
            ["check_circle", "Events must be open to Universiti Malaya students and hosted safely on or near campus."],
            ["check_circle", "Commercial promotions or external paid ticket sales are not eligible."],
            ["schedule", "System Admins typically review independent requests within 2â€“3 working days."]
        ];
        for (const [icon, text] of guidelineItems) {
            const item = el("li", "flex items-start gap-gutter-sm");
            item.append(el("span", "material-symbols-outlined text-[18px] text-navy-brand shrink-0 mt-0.5", icon),
                el("span", "font-body text-body-sm text-light-on-surface-variant", text));
            guidelines.append(item);
        }
        aside.append(guidelines);
        main.append(aside);

        function draw(rows) {
            totalBadge.textContent = rows.length + " total";
            requestList.replaceChildren();
            if (!rows.length) {
                requestList.append(el("p", "font-body text-body-sm text-light-on-surface-variant",
                    "You have not submitted any event requests."));
                return;
            }
            rows.slice().reverse().forEach((row) => {
                const card = el("article", "rounded-lg border border-light-outline-variant bg-light-surface-card"
                    + " p-gutter-md flex flex-col gap-gutter-sm");
                const statusRow = el("div", "flex items-center justify-between gap-gutter-sm");
                const status = ({ PENDING: "Pending Review", APPROVED: "Approved", REJECTED: "Rejected" })[row.status];
                statusRow.append(el("span", "rounded-full " + (row.status === "APPROVED"
                    ? "bg-success-bg text-success-green" : row.status === "REJECTED"
                        ? "bg-hibiscus-bg text-hibiscus-red" : "bg-gold-soft text-on-gold")
                    + " px-2.5 py-0.5 font-label text-label-sm", status));
                statusRow.append(el("span", "font-label text-label-sm text-light-on-surface-variant tabular-nums",
                    row.submittedOn ? date(row.submittedOn) : ""));
                card.append(statusRow);
                card.append(el("h3", "font-label text-title-md text-light-on-surface", row.title));
                card.append(el("p", "font-body text-body-sm text-light-on-surface-variant",
                    join(row.category, shortDate(row.date), clock(row.time))));
                if (row.status === "APPROVED") {
                    const link = el("a", "font-label text-label-sm text-navy-brand underline", "View Event");
                    link.href = eventUrl(row.id);
                    card.append(link);
                }
                requestList.append(card);
            });
        }
        draw(await api.myRequests());

        form.addEventListener("reset", () => { confirmation.hidden = true; });
        form.addEventListener("input", () => { confirmation.hidden = true; });
        form.addEventListener("submit", (event) => {
            event.preventDefault();
            confirmation.hidden = true;
            run(async () => {
                if (endTime.value <= startTime.value) throw new Error("End time must be after the start time.");
                await api.submitRequest({
                    title: title.value, category: category.value, capacity: Number(capacity.value),
                    date: startDate.value, time: startTime.value, endTime: endTime.value, venue: venue.value,
                    organizer: organizer.value, contactEmail: email.value, description: description.value
                });
                form.reset();
                confirmation.hidden = false;
                draw(await api.myRequests());
            }, submit);
        });
    });
const malay = {
        Home: "Laman Utama", Student: "Pelajar", Main: "Utama", Events: "Acara", Discover: "Terokai", Account: "Akaun",
        "Explore Events": "Terokai Acara", "Event Details": "Butiran Acara", "My Registrations": "Pendaftaran Saya",
        "My Calendar": "Kalendar Saya", "Ask EVA": "Tanya EVA", "Submit Event Request": "Hantar Permohonan Acara",
        Notifications: "Pemberitahuan", "My Profile": "Profil Saya", Settings: "Tetapan", "Log Out": "Log Keluar",
        "Language Preferences": "Pilihan Bahasa", "Interface language (separate from AI event translation)": "Bahasa antara muka (berasingan daripada terjemahan acara AI)",
        Appearance: "Penampilan", "Choose Light Mode or Dark Mode": "Pilih Mod Cerah atau Mod Gelap",
        "Light Mode": "Mod Cerah", "Dark Mode": "Mod Gelap", English: "Bahasa Inggeris",
        "Default Event Reminder": "Peringatan Acara Lalai", "Applied automatically when registering for new events": "Digunakan secara automatik semasa mendaftar acara baharu",
        "Enable event reminders": "Aktifkan peringatan acara", "Registration update notifications": "Pemberitahuan kemas kini pendaftaran",
        "Event update notifications": "Pemberitahuan kemas kini acara", "1 Day Before": "1 Hari Sebelum",
        "1 Hour Before": "1 Jam Sebelum", "3 Days Before": "3 Hari Sebelum", "No reminder": "Tiada peringatan",
        "View Details": "Lihat Butiran", "View Event": "Lihat Acara", "View My Calendar": "Lihat Kalendar Saya",
        "View My Registrations": "Lihat Pendaftaran Saya", "View All Events": "Lihat Semua Acara",
        "This Week on Campus": "Minggu Ini di Kampus", "AI Summary": "Ringkasan AI",
        "Refresh Summary": "Muat Semula Ringkasan", "Recommended for You": "Disyorkan untuk Anda",
        "Your Upcoming Events": "Acara Akan Datang Anda", "Register Soon!": "Daftar Segera!",
        "Approaching Deadlines": "Tarikh Tutup Semakin Hampir", "Need help finding an event?": "Perlu bantuan mencari acara?",
        "Discover what's happening around your campus.": "Ketahui apa yang berlaku di kampus anda.",
        "Apply Filters": "Guna Penapis", "Reset Filters": "Tetapkan Semula Penapis", "All Categories": "Semua Kategori",
        "Academic Talk": "Ceramah Akademik", Workshop: "Bengkel", Competition: "Pertandingan", Sports: "Sukan",
        "Club Activity": "Aktiviti Kelab", Career: "Kerjaya", Volunteering: "Sukarelawan", "Community / Social": "Komuniti / Sosial",
        "All Types": "Semua Jenis", "Free Event": "Acara Percuma", "Paid Event": "Acara Berbayar",
        "Competition Event": "Acara Pertandingan", "Event Type": "Jenis Acara", Date: "Tarikh",
        Availability: "Ketersediaan", "Organising Club": "Kelab Penganjur", "Registration Fee": "Yuran Pendaftaran",
        "All Availability": "Semua Ketersediaan", "Registration Open": "Pendaftaran Dibuka",
        "Seats Available": "Tempat Tersedia", "Fully Booked": "Penuh", "Registration Closed": "Pendaftaran Ditutup",
        "Closing Soon": "Hampir Ditutup", "Already Registered": "Sudah Berdaftar",
        "All Clubs": "Semua Kelab", "All Prices": "Semua Harga", Free: "Percuma", Paid: "Berbayar",
        "All Upcoming": "Semua Akan Datang", Today: "Hari Ini", Tomorrow: "Esok", "This Week": "Minggu Ini",
        "This Month": "Bulan Ini", "Custom Date Range": "Julat Tarikh Tersuai", From: "Dari", Through: "Hingga", Clear: "Kosongkan",
        "About This Event": "Tentang Acara Ini", "Translate Event:": "Terjemah Acara:", "Date & Time": "Tarikh dan Masa",
        Location: "Lokasi", Organiser: "Penganjur", "Competition Info": "Maklumat Pertandingan",
        Registration: "Pendaftaran", Deadline: "Tarikh Tutup", "Total Capacity": "Jumlah Kapasiti",
        "Remaining Seats": "Baki Tempat", "Register Now": "Daftar Sekarang", "Register Now (Competition)": "Daftar Sekarang (Pertandingan)",
        "Confirm Registration": "Sahkan Pendaftaran", "Registration Successful!": "Pendaftaran Berjaya!",
        "Continue Exploring": "Terus Terokai", "Event Reminder": "Peringatan Acara", "Edit Reminder": "Ubah Peringatan",
        "Total Registrations": "Jumlah Pendaftaran", "Upcoming Events": "Acara Akan Datang", "Past Events": "Acara Lepas",
        "All Registrations": "Semua Pendaftaran", Upcoming: "Akan Datang", Past: "Lepas", Cancelled: "Dibatalkan",
        Confirmed: "Disahkan", "Cancel Registration": "Batalkan Pendaftaran", "Keep Registration": "Kekalkan Pendaftaran",
        "Confirm Cancellation": "Sahkan Pembatalan", "Export Calendar": "Eksport Kalendar",
        "Export Calendar (.ics)": "Eksport Kalendar (.ics)", "Selected Date": "Tarikh Dipilih",
        "Upcoming Events This Month": "Acara Akan Datang Bulan Ini", "How can I help you today?": "Bagaimana saya boleh membantu anda hari ini?",
        "New Chat": "Sembang Baharu", "Try asking": "Cuba tanya", Send: "Hantar",
        "Ask EVA anything about campus events...": "Tanya EVA tentang acara kampusâ€¦",
        "Event Title": "Tajuk Acara", Category: "Kategori", "Expected Attendance": "Jangkaan Kehadiran",
        "Start Time": "Waktu Mula", "End Time": "Waktu Tamat", "Proposed Venue": "Lokasi Cadangan",
        "Lead Organizer": "Ketua Penganjur", "UM Contact Email": "E-mel Hubungan UM",
        "Event Description & Purpose": "Penerangan dan Tujuan Acara", "Clear Form": "Kosongkan Borang",
        "My Requests": "Permohonan Saya", "Approval Guidelines": "Panduan Kelulusan", "Pending Review": "Menunggu Semakan",
        Approved: "Diluluskan", Rejected: "Ditolak", "Independent Student Event": "Acara Pelajar Bebas",
        All: "Semua", "Event Reminders": "Peringatan Acara", "Registration Updates": "Kemas Kini Pendaftaran",
        "Event Updates": "Kemas Kini Acara", "Requested Events": "Acara Dimohon", "Mark as Read": "Tanda Sudah Dibaca",
        "Mark All as Read": "Tanda Semua Sudah Dibaca", "Clear Notifications": "Kosongkan Pemberitahuan", Dismiss: "Tutup",
        "View Request": "Lihat Permohonan", "Full Name": "Nama Penuh", Major: "Bidang Pengajian", Faculty: "Fakulti",
        "Matric Number": "Nombor Matrik", "Edit Profile": "Ubah Profil", "My Interests": "Minat Saya",
        "Save Changes": "Simpan Perubahan", "Total Registered": "Jumlah Berdaftar",
        "Upcoming Registered": "Pendaftaran Akan Datang", "Past Registered": "Pendaftaran Lepas", "Top Category": "Kategori Utama",
        "Event Participation History": "Sejarah Penyertaan Acara", "Account Security": "Keselamatan Akaun",
        "Change Password": "Tukar Kata Laluan", "Current Password": "Kata Laluan Semasa", "New Password": "Kata Laluan Baharu",
        "Confirm New Password": "Sahkan Kata Laluan Baharu", Cancel: "Batal", Save: "Simpan", "Student Account": "Akaun Pelajar",
        "Discover activities, workshops, competitions and opportunities around campus.": "Terokai aktiviti, bengkel, pertandingan dan peluang di kampus.",
        "Search events, clubs, venues or keywords...": "Cari acara, kelab, lokasi atau kata kunci?",
        "Event Date: Earliest First": "Tarikh Acara: Paling Awal", "Event Date: Latest First": "Tarikh Acara: Paling Lewat",
        "Registration Deadline": "Tarikh Tutup Pendaftaran", "Price: Lowest First": "Harga: Paling Rendah",
        "Price: Highest First": "Harga: Paling Tinggi", "Event Name: A?Z": "Nama Acara: A?Z",
        "No approved events match your search and filters.": "Tiada acara diluluskan yang sepadan dengan carian dan penapis anda.",
        "Back to Explore": "Kembali ke Terokai", "View My Registration": "Lihat Pendaftaran Saya",
        "Original (English)": "Asal (Bahasa Inggeris)", Chinese: "Bahasa Cina", Tamil: "Bahasa Tamil",
        "Free Registration": "Pendaftaran Percuma", "Paid Registration": "Pendaftaran Berbayar",
        "Competition Registration": "Pendaftaran Pertandingan", "Payment Reference *": "Rujukan Bayaran *",
        "Enter your payment reference": "Masukkan rujukan bayaran anda", "Team Name *": "Nama Pasukan *",
        "Manage your registered events and upcoming activities.": "Urus pendaftaran dan aktiviti akan datang anda.",
        "Search event name...": "Cari nama acara?", "Sort: Event Date": "Susun: Tarikh Acara",
        "Sort: Registration Date": "Susun: Tarikh Pendaftaran", "No registrations match this view.": "Tiada pendaftaran dalam paparan ini.",
        "Are you sure you want to cancel your registration for this event?": "Adakah anda pasti mahu membatalkan pendaftaran acara ini?",
        "Your registration will be cancelled and removed from My Calendar.": "Pendaftaran anda akan dibatalkan dan dikeluarkan daripada Kalendar Saya.",
        "Your reserved capacity will become available to another student.": "Tempat yang ditempah akan tersedia kepada pelajar lain.",
        "Re-registration depends on availability and registration deadlines.": "Pendaftaran semula tertakluk pada kekosongan dan tarikh tutup.",
        "Keep track of your upcoming campus activities.": "Jejaki aktiviti kampus anda yang akan datang.",
        "No upcoming registered events this month.": "Tiada acara berdaftar yang akan datang bulan ini.",
        "What events are happening this week?": "Apakah acara yang berlangsung minggu ini?",
        "Are there any free workshops?": "Adakah bengkel percuma?",
        "What competitions are available?": "Apakah pertandingan yang tersedia?",
        "Which events are closing registration soon?": "Acara manakah yang hampir menutup pendaftaran?",
        "Are there any sports events?": "Adakah acara sukan?",
        "What events are organised by PEKOM?": "Apakah acara yang dianjurkan oleh PEKOM?",
        "Which events still have available seats?": "Acara manakah yang masih mempunyai kekosongan?",
        "Which events are suitable for my interests?": "Acara manakah yang sesuai dengan minat saya?",
        "I'm EVA, your Event Virtual Assistant. I answer using approved CampusPulse event data only.": "Saya EVA, Pembantu Maya Acara anda. Jawapan saya menggunakan data acara yang diluluskan dalam CampusPulse.",
        "Propose an independent student-led UM event not affiliated with any club": "Cadangkan acara bebas anjuran pelajar UM tanpa gabungan kelab",
        "Track independent proposals you submitted": "Jejaki cadangan acara bebas yang anda hantar",
        "You have not submitted any event requests.": "Anda belum menghantar sebarang permohonan acara.",
        "Your event request has been sent to System Admin for review.": "Permohonan acara anda telah dihantar kepada Pentadbir Sistem untuk semakan.",
        "Events must be open to Universiti Malaya students and hosted safely on or near campus.": "Acara mesti terbuka kepada pelajar Universiti Malaya dan dijalankan dengan selamat di dalam atau berhampiran kampus.",
        "Commercial promotions or external paid ticket sales are not eligible.": "Promosi komersial atau jualan tiket berbayar melalui pihak luar tidak layak.",
        "Stay updated with your campus activities.": "Ikuti perkembangan aktiviti kampus anda.",
        "No notifications to show.": "Tiada pemberitahuan untuk dipaparkan.",
        "Used to highlight relevant campus events on your Home feed.": "Digunakan untuk menyerlahkan acara kampus yang berkaitan di Laman Utama.",
        "Your past registrations will appear here.": "Pendaftaran lepas anda akan dipaparkan di sini.",
        "Role: Student Account": "Peranan: Akaun Pelajar", "Settings saved.": "Tetapan disimpan.",
        "Interests saved.": "Minat disimpan.", "Password changed.": "Kata laluan ditukar.",
        "Reminder updated.": "Peringatan dikemas kini.", "Registration cancelled.": "Pendaftaran dibatalkan.",
        "No matching upcoming events.": "Tiada acara akan datang yang sepadan.",
        "Choose interests in My Profile to get recommendations.": "Pilih minat di Profil Saya untuk mendapatkan cadangan.",
        "Your upcoming registrations will appear here.": "Pendaftaran akan datang anda akan dipaparkan di sini.",
        "No registration deadlines in the next three days.": "Tiada tarikh tutup pendaftaran dalam tiga hari akan datang."
    };

    function translateInterface() {
        document.documentElement.lang = "ms";
        const localize = (root) => {
            const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
            const nodes = [];
            while (walker.nextNode()) nodes.push(walker.currentNode);
            if (root.nodeType === Node.TEXT_NODE) nodes.push(root);
            for (const item of nodes) {
                if (item.parentElement?.closest(".material-symbols-outlined, [data-user-content]")) continue;
                const value = item.nodeValue.trim();
                const unread = value.match(/^Unread \((\d+)\)$/);
                let replacement = malay[value];
                if (unread) replacement = "Belum Dibaca (" + unread[1] + ")";
                if (value.startsWith("Welcome back, ")) replacement = value.replace("Welcome back, ", "Selamat kembali, ");
                if (!replacement && value.endsWith(" ?") && malay[value.slice(0, -2)]) {
                    replacement = malay[value.slice(0, -2)] + " ?";
                }
                if (replacement) item.nodeValue = item.nodeValue.replace(value, replacement);
            }
            if (root.nodeType === Node.ELEMENT_NODE) {
                for (const control of [root, ...all("[placeholder]", root)]) {
                    const placeholder = control.getAttribute("placeholder");
                    if (malay[placeholder]) control.setAttribute("placeholder", malay[placeholder]);
                }
            }
        };
        localize(document.body);
        new MutationObserver((entries) => {
            for (const entry of entries) {
                if (entry.type === "characterData") localize(entry.target);
                else entry.addedNodes.forEach(localize);
            }
        }).observe(document.body, { childList: true, subtree: true, characterData: true });
    }

    

    // =================================================================
    // shared V3 utilities: password dialog + interface translation
    // (carried over from the V2 StudentAccount module so the V3
    // pages stay self-contained; the backend still validates)
    // =================================================================
    function passwordDialog() {
        formDialog("Change Password", [
            { name: "current", label: "Current Password", type: "password", required: true },
            { name: "next", label: "New Password", type: "password", required: true },
            { name: "confirm", label: "Confirm New Password", type: "password", required: true }
        ], async (fields) => {
            if (fields.next.value !== fields.confirm.value) throw new Error("The new passwords do not match.");
            await S.persistPreferences({ currentPassword: fields.current.value, newPassword: fields.next.value });
            say("Password changed.");
        });
    }

    window.StudentAccount = { passwordDialog, translateInterface };
})();
