/* ===================================================================
   CampusPulse Student Account V3 — controllers for Home, Explore
   Events (grid + list), Event Details and registration dialogs.
   All data comes from the Java backend; this file only renders.
   =================================================================== */
/* global StudentV3, CampusPulseApi */
"use strict";

(() => {
    const S = StudentV3;
    const { api, q, all, el, run, url, eventUrl, date, clock, join, countdown, shortDate, today,
        days, reminders, categoryPill, say, updateBadge } = S;

    const availability = (event, registered) => {
        if (registered) return "Already Registered";
        if (event.status !== "APPROVED" || event.deadline < today() || event.date < today()) return "Registration Closed";
        if (event.remainingSeats <= 0) return "Fully Booked";
        return days(event.deadline) <= 3 ? "Closing Soon" : "Registration Open";
    };
    const availabilityPill = (status) => ({
        "Registration Open": "bg-success-bg text-success-green",
        "Closing Soon": "bg-gold-soft text-on-gold",
        "Already Registered": "bg-blue-50 text-blue-700",
        "Fully Booked": "bg-hibiscus-bg text-hibiscus-red",
        "Registration Closed": "bg-hibiscus-bg text-hibiscus-red"
    })[status] || "bg-gold-soft text-on-gold";
    const fee = (event) => event.registrationPrice > 0
        ? "RM " + event.registrationPrice.toFixed(2) + (event.type === "COMPETITION" ? " / team" : "")
        : "Free";
    const typeName = (event) => ({ FREE: "Free Event", PAID: "Paid Event", COMPETITION: "Competition Event" })[event.type];
    const stamp = (event) => join(date(event.date || event.eventDate), clock(event.time || event.eventTime));
    const registeredIds = (rows) => new Set(rows.filter((row) => !row.cancelledOn).map((row) => row.eventId));

    function progressBar(event, delayClass) {
        const remaining = Math.max(0, event.remainingSeats ?? event.seatsLeft ?? 0);
        const capacity = event.capacity || 0;
        const filled = Math.max(0, capacity - remaining);
        const percent = capacity ? Math.min(100, Math.round(filled / capacity * 100)) : 0;
        const head = el("div", "flex justify-between font-label text-label-sm text-light-on-surface-variant tabular-nums mb-1");
        const left = el("span", null, filled + " / " + capacity + (event.type === "COMPETITION" ? " teams" : " filled"));
        const right = el("span", null, remaining + (event.type === "COMPETITION" ? " spots left" : " seats left"));
        head.append(left, right);
        const track = el("div", "h-1.5 w-full rounded-full bg-light-surface-subtle overflow-hidden");
        const bar = el("div", "h-full rounded-full cp-bar-fill " + delayClass);
        bar.style.width = percent + "%";
        if (percent >= 100) bar.className += " bg-hibiscus-red";
        else if (percent >= 80) bar.className += " bg-gold-accent";
        else if (event.category === "Sports") bar.className += " bg-success-green";
        else bar.className += " bg-navy-brand";
        track.append(bar);
        const wrap = el("div", "mt-2");
        wrap.append(head, track);
        return wrap;
    }

    // =================================================================
    // HOME
    // =================================================================
    S.page("home", async ({ main }) => {
        const [feed, calendar] = await Promise.all([api.events(), api.calendar()]);
        const events = feed;
        const upcoming = calendar.upcoming.slice().sort((a, b) => a.eventDate.localeCompare(b.eventDate)
            || a.eventTime.localeCompare(b.eventTime));
        const registered = registeredIds(calendar.registrations);
        const interests = S.preferences.interests;

        // Welcome
        const welcome = el("section", "cp-anim-headline flex flex-wrap items-center justify-between gap-gutter-md");
        welcome.setAttribute("aria-label", "Welcome");
        welcome.append(el("h2", "font-headline text-headline-lg text-light-on-surface", "Welcome back, " + S.user.name + "!"));
        main.append(welcome);

        // Recommended for You carousel
        const recommended = events.filter((event) => (!interests || event.highlight) && !registered.has(event.id)).slice(0, 6);
        const recSection = el("section", "cp-anim-card flex flex-col gap-4");
        recSection.setAttribute("aria-label", "Recommended for you");
        const recHead = el("div", "flex flex-wrap items-center justify-between gap-gutter-md");
        const recHeadText = el("div");
        recHeadText.append(
            el("h2", "font-headline text-headline-md text-light-on-surface", "Recommended for You"),
            el("p", "font-body text-body-sm text-light-on-surface-variant",
                interests ? "Matched to your selected interests: " + interests.split(",").join(", ")
                    : "Upcoming campus events you can explore."));
        const recControls = el("div", "flex items-center gap-2 shrink-0");
        const arrows = el("div", "inline-flex items-center gap-1.5 mr-1");
        const prev = el("button", "w-9 h-9 rounded-full border border-light-outline-variant bg-light-surface-card text-navy-brand"
            + " shadow-sm inline-flex items-center justify-center transition-all duration-state-change hover:bg-navy-brand hover:text-on-navy"
            + " focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-accent");
        prev.type = "button";
        prev.id = "rec-prev";
        prev.setAttribute("aria-label", "Previous recommendation");
        prev.append(el("span", "material-symbols-outlined text-[20px]", "chevron_left"));
        const counter = el("span", "px-2 font-label text-label-sm text-light-on-surface-variant tabular-nums");
        counter.id = "rec-counter";
        const next = prev.cloneNode(true);
        next.id = "rec-next";
        next.setAttribute("aria-label", "Next recommendation");
        next.replaceChildren(el("span", "material-symbols-outlined text-[20px]", "chevron_right"));
        arrows.append(prev, counter, next);
        const viewAll = el("a", "rounded-lg border border-light-outline-variant bg-light-surface-card px-4 py-2"
            + " font-label text-label-sm text-navy-brand hover:bg-light-surface-subtle shrink-0", "View All Events");
        viewAll.href = url("explore-events");
        recControls.append(arrows, viewAll);
        recHead.append(recHeadText, recControls);
        recSection.append(recHead);

        const track = el("div", "flex gap-6 overflow-x-auto scroll-smooth snap-x snap-mandatory py-6"
            + " px-[calc(50%-160px)] sm:px-[calc(50%-195px)] lg:px-[calc(50%-210px)]");
        track.id = "rec-track";
        track.style.scrollbarWidth = "none";

        function recCard(event, index) {
            const card = el("article", "w-[320px] sm:w-[390px] lg:w-[420px] flex-shrink-0 snap-center rounded-xl"
                + " bg-light-surface-card border border-light-outline-variant shadow-[0_2px_10px_rgba(16,33,84,0.04)]"
                + " overflow-hidden flex flex-col justify-between scale-[0.92] opacity-75 hover:opacity-95"
                + " transition-all duration-300 ease-out cursor-pointer");
            card.dataset.recCard = "";
            card.dataset.index = index;
            card.setAttribute("aria-current", "false");
            const headBand = el("div", "h-36 p-5 flex items-start justify-between");
            headBand.className += " " + (index % 3 === 1 ? "bg-navy-deep" : index % 3 === 2 ? "bg-navy-hover" : "bg-navy-brand");
            const icon = categoryPill(headBand, event.category);
            headBand.append(el("span", "material-symbols-outlined text-[34px] text-gold-accent", icon));
            const body = el("div", "p-6 flex flex-col gap-1.5");
            body.append(el("h3", "font-body text-[18px] leading-[24px] font-semibold text-light-on-surface", event.title));
            for (const line of [event.club, date(event.date), clock(event.time), event.venue]) {
                body.append(el("p", "font-body text-body-md text-light-on-surface-variant", line));
            }
            const top = el("div");
            top.append(headBand, body);
            const foot = el("div", "px-6 pb-6 pt-4 border-t border-light-outline-variant flex items-center justify-between gap-2");
            const feeLine = el("div", "font-label text-label-md tabular-nums");
            const price = el("span", event.registrationPrice > 0 ? "text-navy-brand" : "text-success-green", fee(event));
            const seats = el("span", "text-light-on-surface-variant", " · " + Math.max(0, event.remainingSeats) + " seats left");
            feeLine.append(price, seats);
            const details = el("a", "rounded-lg bg-navy-brand text-on-navy px-4 py-2 font-label text-label-sm hover:bg-navy-hover", "View Details");
            details.href = eventUrl(event.id);
            foot.append(feeLine, details);
            card.append(top, foot);
            return card;
        }

        if (recommended.length) {
            recommended.forEach((event, index) => track.append(recCard(event, index)));
        } else {
            track.append(el("p", "p-gutter-md text-body-sm text-light-on-surface-variant col-span-full",
                interests ? "No matching upcoming events." : "No upcoming events."));
        }
        recSection.append(track);
        main.append(recSection);

        // carousel behaviour (reference implementation)
        const cards = all("[data-rec-card]", track);
        const activeClasses = ["border-2", "border-gold-accent", "ring-2", "ring-gold-accent/70",
            "shadow-[0_12px_32px_rgba(24,49,120,0.14)]", "scale-[1.06]", "z-10", "opacity-100"];
        const inactiveClasses = ["border", "border-light-outline-variant", "shadow-[0_2px_10px_rgba(16,33,84,0.04)]",
            "scale-[0.92]", "opacity-75"];
        let activeIndex = 0;
        let programmaticTimer = null;
        let isProgrammaticScroll = false;
        let scrollRaf = null;

        function applyHighlight(nextIndex) {
            if (!cards.length) return;
            activeIndex = (nextIndex + cards.length) % cards.length;
            cards.forEach((card, index) => {
                const isActive = index === activeIndex;
                activeClasses.forEach((cls) => card.classList.toggle(cls, isActive));
                inactiveClasses.forEach((cls) => card.classList.toggle(cls, !isActive));
                card.setAttribute("aria-current", String(isActive));
            });
            counter.textContent = (activeIndex + 1) + " / " + cards.length;
        }
        function centerCard(card, smooth) {
            if (!track || !card) return;
            if (smooth) {
                isProgrammaticScroll = true;
                clearTimeout(programmaticTimer);
                programmaticTimer = setTimeout(() => { isProgrammaticScroll = false; }, 450);
            }
            const targetLeft = card.offsetLeft - (track.clientWidth - card.offsetWidth) / 2;
            track.scrollTo({ left: Math.max(0, targetLeft), behavior: smooth ? "smooth" : "auto" });
        }
        function setActiveCard(nextIndex, smooth) {
            applyHighlight(nextIndex);
            centerCard(cards[activeIndex], smooth);
        }
        function syncCenteredCard() {
            if (!cards.length || isProgrammaticScroll) return;
            const viewportCenter = track.scrollLeft + track.clientWidth / 2;
            let closestIndex = activeIndex;
            let minDist = Infinity;
            cards.forEach((card, index) => {
                const cardCenter = card.offsetLeft + card.offsetWidth / 2;
                const dist = Math.abs(cardCenter - viewportCenter);
                if (dist < minDist) { minDist = dist; closestIndex = index; }
            });
            if (closestIndex !== activeIndex) applyHighlight(closestIndex);
        }
        track.addEventListener("scroll", () => {
            if (scrollRaf) return;
            scrollRaf = requestAnimationFrame(() => { scrollRaf = null; syncCenteredCard(); });
        }, { passive: true });
        prev.addEventListener("click", () => setActiveCard(activeIndex - 1, true));
        next.addEventListener("click", () => setActiveCard(activeIndex + 1, true));
        cards.forEach((card, index) => {
            card.addEventListener("click", (event) => {
                if (event.target.closest("a")) return;
                setActiveCard(index, true);
            });
        });
        setActiveCard(0, false);

        // Upcoming + Register Soon grid
        const grid = el("div", "grid grid-cols-1 lg:grid-cols-12 gap-7 items-stretch cp-anim-card");
        const upcomingSection = el("section", "lg:col-span-7 rounded-xl bg-light-surface-card border border-light-outline-variant"
            + " shadow-[0_2px_10px_rgba(16,33,84,0.04)] p-7 flex flex-col gap-5");
        upcomingSection.setAttribute("aria-label", "Your upcoming events");
        const upHead = el("div", "flex items-center justify-between gap-gutter-sm");
        upHead.append(el("h2", "font-headline text-headline-md text-light-on-surface", "Your Upcoming Events"));
        const calendarLink = el("a", "font-label text-label-md text-navy-brand hover:underline", "View My Calendar");
        calendarLink.href = url("my-calendar");
        upHead.append(calendarLink);
        upcomingSection.append(upHead);
        const upcomingList = el("div", "flex flex-col divide-y divide-light-outline-variant flex-1 justify-center");
        if (upcoming.length) {
            upcoming.slice(0, 3).forEach((row) => {
                const item = el("div", "py-5 first:pt-1 last:pb-1 flex flex-wrap items-center justify-between gap-gutter-md");
                const text = el("div");
                text.append(el("h3", "font-body text-[18px] leading-[24px] font-semibold text-light-on-surface", row.title));
                const lines = el("div", "font-body text-body-md text-light-on-surface-variant mt-1 flex flex-col gap-0.5");
                for (const line of [row.club || "", date(row.eventDate), clock(row.eventTime), row.venue]) {
                    if (line) lines.append(el("p", null, line));
                }
                text.append(lines);
                const badges = el("div", "flex flex-wrap items-center gap-2.5 mt-2");
                badges.append(el("span", "rounded-full bg-light-surface-subtle text-navy-brand px-3 py-1 font-label text-label-sm tabular-nums",
                    countdown(row.eventDate)));
                const reminder = el("span", "inline-flex items-center gap-1 font-label text-label-sm text-success-green");
                reminder.append(el("span", "material-symbols-outlined text-[15px]", "notifications_active"), el("span", null, reminders[row.reminder]));
                badges.append(reminder);
                text.append(badges);
                const view = el("a", "rounded-lg border border-light-outline-variant bg-light-surface-card px-4 py-2"
                    + " font-label text-label-sm text-navy-brand hover:bg-light-surface-subtle", "View Details");
                view.href = eventUrl(row.eventId);
                item.append(text, view);
                upcomingList.append(item);
            });
        } else {
            upcomingList.append(el("p", "p-gutter-md font-body text-body-sm text-light-on-surface-variant",
                "Your upcoming registrations will appear here."));
        }
        upcomingSection.append(upcomingList);
        grid.append(upcomingSection);

        const deadlineSection = el("section", "lg:col-span-5 rounded-xl bg-light-surface-card border border-light-outline-variant"
            + " shadow-[0_2px_10px_rgba(16,33,84,0.04)] p-7 flex flex-col gap-5");
        deadlineSection.setAttribute("aria-label", "Register Soon!");
        const dlHead = el("div", "flex items-center justify-between gap-gutter-sm");
        dlHead.append(el("h2", "font-headline text-headline-md text-light-on-surface", "Register Soon!"));
        dlHead.append(el("span", "rounded-full bg-gold-soft text-on-gold px-3 py-1 font-label text-label-sm", "Approaching Deadlines"));
        deadlineSection.append(dlHead);
        const deadlineList = el("div", "flex flex-col gap-4");
        const deadlines = events.filter((event) => !registered.has(event.id)
            && (availability(event) === "Closing Soon" || (days(event.deadline) >= 0 && days(event.deadline) <= 7)))
            .sort((a, b) => a.deadline.localeCompare(b.deadline)).slice(0, 3);
        if (deadlines.length) {
            deadlines.forEach((event) => {
                const row = el("div", "rounded-xl bg-gold-soft/55 border border-gold-accent/45 p-5 flex items-center justify-between gap-gutter-md");
                const text = el("div");
                text.append(el("h3", "font-label text-[16px] leading-[22px] font-semibold text-light-on-surface", event.title));
                text.append(el("p", "font-body text-body-md text-light-on-surface-variant tabular-nums mt-1",
                    join("Closes " + shortDate(event.deadline),
                        Math.max(0, days(event.deadline)) + " days left",
                        event.remainingSeats + " seats", fee(event))));
                const view = el("a", "rounded-lg bg-navy-brand text-on-navy px-4 py-2 font-label text-label-sm shrink-0 hover:bg-navy-hover", "View Details");
                view.href = eventUrl(event.id);
                row.append(text, view);
                deadlineList.append(row);
            });
        } else {
            deadlineList.append(el("p", "p-gutter-md font-body text-body-sm text-light-on-surface-variant",
                "No registration deadlines in the next seven days."));
        }
        deadlineSection.append(deadlineList);
        grid.append(deadlineSection);
        main.append(grid);

        // AI Assistant shortcut (weekly summary integrated here)
        const aiSection = el("section", "rounded-xl bg-light-surface-card border border-light-outline-variant"
            + " shadow-[0_2px_10px_rgba(16,33,84,0.04)] p-card-pad flex flex-col lg:flex-row lg:items-center"
            + " justify-between gap-gutter-lg cp-anim-card");
        aiSection.setAttribute("aria-label", "AI Assistant Shortcut");
        const aiLeft = el("div", "flex items-start gap-gutter-md");
        const aiIcon = el("span", "w-11 h-11 rounded-xl bg-gold-soft text-on-gold inline-flex items-center justify-center shrink-0");
        aiIcon.append(el("span", "material-symbols-outlined text-[24px]", "smart_toy"));
        const aiText = el("div", "flex flex-col gap-gutter-xs");
        aiText.append(el("h2", "font-headline text-headline-md text-light-on-surface", "Need help finding an event?"));
        aiText.append(el("p", "font-body text-body-sm text-light-on-surface-variant",
            "Ask EVA, your Event Virtual Assistant, about upcoming workshops, deadlines, fees, or events matching your interests."));
        const chips = el("div", "flex flex-wrap gap-1.5 mt-1");
        const prompts = ["What events are happening this week?", "Are there any free workshops?", "Which events are suitable for my interests?"];
        for (const prompt of prompts) {
            const chip = el("a", "rounded-full bg-light-surface-subtle border border-light-outline-variant px-3 py-1"
                + " font-label text-label-sm text-navy-brand hover:bg-light-outline-variant/40", prompt);
            chip.href = url("ask-eva") + "?q=" + encodeURIComponent(prompt);
            chips.append(chip);
        }
        aiText.append(chips);
        aiLeft.append(aiIcon, aiText);

        // weekly summary lives inside the AI card (no dedicated V3 section)
        const summaryBox = el("div", "rounded-lg bg-light-surface-subtle border border-light-outline-variant p-gutter-md"
            + " max-w-2xl font-body text-body-sm text-light-on-surface-variant");
        const summaryHead = el("div", "flex items-center justify-between gap-2 mb-1");
        const summaryLabel = el("span", "font-label text-label-sm text-navy-brand", "This Week on Campus (AI Summary)");
        const refresh = el("button", "rounded-lg border border-light-outline-variant px-2.5 py-1 font-label text-label-sm text-navy-brand"
            + " hover:bg-light-surface-card");
        refresh.type = "button";
        refresh.textContent = "Refresh";
        summaryHead.append(summaryLabel, refresh);
        const summaryText = el("p", null, "Loading the weekly summary…");
        summaryBox.append(summaryHead, summaryText);
        const loadSummary = async (force = false) => {
            try {
                const result = await api.request("GET", "/api/ai/weekly-summary" + (force ? "?refresh=true" : ""));
                summaryText.textContent = result.text;
                summaryText.classList.toggle("text-light-on-surface-variant", false);
            } catch (error) {
                summaryText.textContent = "The weekly summary is currently unavailable.";
                say(error.message || "The weekly summary is currently unavailable.", true);
            }
        };
        refresh.addEventListener("click", () => run(() => loadSummary(true), refresh));
        aiLeft.append(summaryBox);
        aiSection.append(aiLeft);
        const askLink = el("a", "inline-flex items-center gap-2 rounded-lg bg-gold-accent text-on-gold px-4 py-2.5"
            + " font-label text-label-md hover:bg-gold-hover shrink-0");
        askLink.href = url("ask-eva");
        askLink.append(el("span", "material-symbols-outlined text-[18px]", "auto_awesome"), el("span", null, "Ask EVA"));
        aiSection.append(askLink);
        main.append(aiSection);

        run(() => loadSummary());
    });

    // =================================================================
    // EXPLORE EVENTS (grid + list in one page)
    // =================================================================
    S.page("explore-events", async ({ main }) => {
        const [feed, records] = await Promise.all([api.events(), api.request("GET", "/api/me/student-registrations")]);
        const mine = registeredIds(records);
        const clubs = Array.from(new Set(feed.map((event) => event.club))).sort();

        // category tabs
        const tabsRow = el("div", "flex flex-wrap items-center gap-gutter-sm");
        tabsRow.setAttribute("role", "tablist");
        tabsRow.setAttribute("aria-label", "Event categories");
        const tabActive = "rounded-full bg-navy-brand text-on-navy px-3.5 py-1.5 font-label text-label-sm";
        const tabIdle = "rounded-full bg-light-surface-card border border-light-outline-variant"
            + " shadow-[0_2px_10px_rgba(16,33,84,0.04)] text-light-on-surface px-3.5 py-1.5 font-label text-label-sm hover:bg-light-surface-subtle";
        const categoryTabs = [];
        for (const category of ["", ...S.categories]) {
            const button = el("button", category ? tabIdle : tabActive, category || "All Categories");
            button.type = "button";
            button.setAttribute("aria-pressed", String(!category));
            tabsRow.append(button);
            categoryTabs.push([button, category]);
        }
        main.append(tabsRow);

        // filter panel
        const filter = el("section", "rounded-xl bg-light-surface-card border border-light-outline-variant"
            + " shadow-[0_2px_10px_rgba(16,33,84,0.04)] p-gutter-lg flex flex-col gap-gutter-md");
        filter.setAttribute("aria-label", "Filter and sort events");
        const filtersGrid = el("div", "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-gutter-md");
        const field = (label, control) => {
            const wrap = el("label", "flex flex-col gap-gutter-xs");
            wrap.append(el("span", "font-label text-label-sm text-light-on-surface-variant", label));
            control.className = "rounded-lg border border-light-outline-variant bg-light-surface-card px-3 py-2"
                + " font-body text-body-sm text-light-on-surface focus:border-navy-brand focus:ring-2 focus:ring-gold-accent/40 focus:outline-none";
            wrap.append(control);
            return wrap;
        };
        const select = (options) => {
            const control = el("select");
            for (const [value, label] of options) {
                const option = el("option", null, label);
                option.value = value;
                control.append(option);
            }
            return control;
        };
        const type = select([["", "All Types"], ["FREE", "Free Event"], ["PAID", "Paid Event"], ["COMPETITION", "Competition Event"]]);
        const when = select([["upcoming", "All Upcoming"], ["today", "Today"], ["tomorrow", "Tomorrow"],
            ["week", "This Week"], ["month", "This Month"], ["custom", "Custom Date Range"]]);
        const available = select([["", "All Availability"], ["open", "Registration Open"], ["seats", "Seats Available"],
            ["full", "Fully Booked"], ["closed", "Registration Closed"]]);
        const club = select([["", "All Clubs"], ...clubs.map((name) => [name, name])]);
        const search = el("input");
        search.type = "search";
        search.id = "event-keyword-input";
        search.placeholder = "Title, club, venue...";
        filtersGrid.append(field("Event Type", type), field("Date", when), field("Availability", available),
            field("Organising Club", club), field("Keyword", search));
        filter.append(filtersGrid);

        const range = el("div", "flex flex-wrap gap-gutter-md");
        range.hidden = true;
        const dateFields = ["From", "Through"].map((label) => {
            const wrap = el("label", "grid gap-gutter-xs font-label text-label-sm");
            wrap.append(el("span", null, label));
            const input = el("input");
            input.type = "date";
            wrap.append(input);
            range.append(wrap);
            return input;
        });
        filter.children[0].after(range);
        when.addEventListener("change", () => { range.hidden = when.value !== "custom"; });

        const actionsRow = el("div", "flex flex-wrap items-center justify-between gap-gutter-md pt-gutter-sm border-t border-light-outline-variant");
        const applyBox = el("div", "flex items-center gap-gutter-sm");
        const apply = el("button", "rounded-lg bg-navy-brand text-on-navy px-4 py-1.5 font-label text-label-sm hover:bg-navy-hover", "Apply Filters");
        apply.type = "button";
        const reset = el("button", "rounded-lg border border-light-outline-variant px-4 py-1.5 font-label text-label-sm text-navy-brand hover:bg-light-surface-subtle", "Reset Filters");
        reset.type = "button";
        applyBox.append(apply, reset);
        const sortBox = el("div", "flex items-center gap-gutter-sm");
        const sort = select([["earliest", "Event Date: Earliest First"], ["latest", "Event Date: Latest First"],
            ["deadline", "Registration Deadline"], ["price-low", "Price: Lowest First"],
            ["price-high", "Price: Highest First"], ["name", "Event Name: A–Z"]]);
        sort.setAttribute("aria-label", "Sort events");
        sort.className = "rounded-lg border border-light-outline-variant bg-light-surface-card px-3 py-1.5 font-label text-label-sm";
        const viewToggle = el("div", "inline-flex rounded-lg border border-light-outline-variant p-0.5 bg-light-surface-subtle");
        const gridBtn = el("button", "rounded-md bg-light-surface-card px-2 py-1 text-navy-brand shadow-sm");
        gridBtn.type = "button";
        gridBtn.setAttribute("aria-label", "Grid view");
        gridBtn.setAttribute("aria-pressed", "true");
        gridBtn.append(el("span", "material-symbols-outlined text-[18px]", "grid_view"));
        const listBtn = el("button", "rounded-md px-2 py-1 text-light-on-surface-variant hover:text-navy-brand");
        listBtn.type = "button";
        listBtn.setAttribute("aria-label", "List view");
        listBtn.setAttribute("aria-pressed", "false");
        listBtn.append(el("span", "material-symbols-outlined text-[18px]", "view_list"));
        viewToggle.append(gridBtn, listBtn);
        sortBox.append(sort, viewToggle);
        actionsRow.append(applyBox, sortBox);
        filter.append(actionsRow);
        main.append(filter);

        // results container (grid or list by body[data-view])
        const results = el("section", "explore-grid grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter-lg items-stretch");
        results.setAttribute("aria-label", "Approved campus events");
        main.append(results);

        function gridCard(event, index) {
            const status = availability(event, mine.has(event.id));
            const article = el("article", "rounded-xl bg-light-surface-card border border-light-outline-variant"
                + " shadow-[0_2px_10px_rgba(16,33,84,0.04)] overflow-hidden flex flex-col justify-between");
            const head = el("div", "h-28 p-gutter-md flex items-start justify-between");
            head.className += " " + (index % 3 === 1 ? "bg-navy-deep" : index % 3 === 2 ? "bg-navy-hover" : "bg-navy-brand");
            categoryPill(head, event.category);
            head.append(el("span", "rounded-full " + availabilityPill(status) + " px-2.5 py-0.5 font-label text-label-sm", status));
            const body = el("div", "p-gutter-lg flex flex-col gap-gutter-xs");
            body.append(el("h2", "font-body text-title-md text-light-on-surface", event.title));
            for (const line of [event.club, date(event.date), clock(event.time), join(event.venue, "Closes " + shortDate(event.deadline))]) {
                body.append(el("p", "font-body text-body-sm text-light-on-surface-variant", line));
            }
            body.append(progressBar(event, "cp-bar-delay-" + ((index % 6) + 1)));
            const foot = el("div", "px-gutter-lg pb-gutter-lg pt-gutter-sm border-t border-light-outline-variant flex items-center justify-between");
            foot.append(el("span", "font-label text-label-md " + (event.registrationPrice > 0 ? "text-navy-brand tabular-nums" : "text-success-green"), fee(event)));
            const view = el("a", "rounded-lg bg-navy-brand text-on-navy px-3.5 py-1.5 font-label text-label-sm hover:bg-navy-hover", "View Details");
            view.href = eventUrl(event.id);
            foot.append(view);
            const top = el("div");
            top.append(head, body);
            article.append(top, foot);
            return article;
        }

        function listRow(event, index) {
            const status = availability(event, mine.has(event.id));
            const article = el("article", "rounded-xl bg-light-surface-card border border-light-outline-variant"
                + " shadow-[0_2px_10px_rgba(16,33,84,0.04)] overflow-hidden flex flex-col md:flex-row items-stretch");
            const head = el("div", "md:w-52 shrink-0 p-5 flex md:flex-col items-start justify-between gap-2");
            head.className += " " + (index % 3 === 1 ? "bg-navy-deep" : index % 3 === 2 ? "bg-navy-hover" : "bg-navy-brand");
            categoryPill(head, event.category);
            head.append(el("span", "rounded-full " + availabilityPill(status) + " px-2.5 py-0.5 font-label text-label-sm", status));
            const body = el("div", "flex-1 p-5 flex flex-col justify-between gap-3");
            const titleBox = el("div", "flex flex-col gap-1");
            titleBox.append(el("h2", "font-body text-[18px] leading-[24px] font-semibold text-light-on-surface", event.title));
            const lines = el("div", "font-body text-body-sm text-light-on-surface-variant flex flex-col gap-0.5");
            for (const line of [event.club, date(event.date), clock(event.time), join(event.venue, "Closes " + shortDate(event.deadline))]) {
                lines.append(el("p", null, line));
            }
            titleBox.append(lines);
            body.append(titleBox, progressBar(event, "cp-bar-delay-" + ((index % 6) + 1)));
            const side = el("div", "md:w-44 shrink-0 px-5 py-4 border-t md:border-t-0 md:border-l border-light-outline-variant"
                + " flex md:flex-col items-center md:items-end justify-between md:justify-center gap-2.5");
            side.append(el("span", "font-label text-[16px] font-semibold " + (event.registrationPrice > 0 ? "text-navy-brand tabular-nums" : "text-success-green"), fee(event)));
            const view = el("a", "rounded-lg bg-navy-brand text-on-navy px-4 py-2 font-label text-label-sm hover:bg-navy-hover whitespace-nowrap", "View Details");
            view.href = eventUrl(event.id);
            side.append(view);
            article.append(head, body, side);
            return article;
        }

        let category = "";
        let requestVersion = 0;
        let timer;
        async function draw() {
            const version = ++requestVersion;
            const rows = await run(() => api.events({
                q: search.value.trim(), category, type: type.value, club: club.value,
                availability: available.value, when: when.value,
                from: dateFields[0].value, through: dateFields[1].value, sort: sort.value
            }));
            if (!rows || version !== requestVersion) return;
            results.replaceChildren();
            const isList = document.body.dataset.view === "list";
            if (!rows.length) {
                results.append(el("p", "p-gutter-md text-body-sm text-light-on-surface-variant col-span-full",
                    "No approved events match your search and filters."));
                return;
            }
            rows.forEach((event, index) => results.append(isList ? listRow(event, index) : gridCard(event, index)));
        }

        let ready = false;
        categoryTabs.forEach(([button, value]) => {
            button.addEventListener("click", () => {
                categoryTabs.forEach(([item, itemValue]) => {
                    item.className = itemValue === value ? tabActive : tabIdle;
                    item.setAttribute("aria-pressed", String(itemValue === value));
                });
                category = value;
                if (ready) draw();
            });
        });
        ready = true;
        await draw();

        apply.addEventListener("click", () => {
            if (when.value === "custom" && (!dateFields[0].value || !dateFields[1].value || dateFields[0].value > dateFields[1].value)) {
                say("Choose a valid start and end date.", true);
                return;
            }
            draw();
        });
        reset.addEventListener("click", () => {
            [type, when, available, club, sort].forEach((control) => { control.selectedIndex = 0; });
            search.value = "";
            range.hidden = true;
            dateFields.forEach((input) => { input.value = ""; });
            categoryTabs[0][0].click();
        });
        search.addEventListener("input", () => {
            clearTimeout(timer);
            timer = setTimeout(draw, 250);
        });
        sort.addEventListener("change", draw);

        function setView(list) {
            document.body.dataset.view = list ? "list" : "grid";
            results.className = list
                ? "explore-grid flex flex-col gap-4"
                : "explore-grid grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter-lg items-stretch";
            const active = "rounded-md bg-light-surface-card px-2 py-1 text-navy-brand shadow-sm";
            const idle = "rounded-md px-2 py-1 text-light-on-surface-variant hover:text-navy-brand";
            gridBtn.className = list ? idle : active;
            listBtn.className = list ? active + " bg-light-surface-subtle" : idle;
            gridBtn.setAttribute("aria-pressed", String(!list));
            listBtn.setAttribute("aria-pressed", String(list));
            draw();
        }
        gridBtn.addEventListener("click", () => setView(false));
        listBtn.addEventListener("click", () => setView(true));
    });

    // =================================================================
    // EVENT DETAILS + REGISTRATION DIALOGS
    // =================================================================
    S.page("event-details", async ({ main }) => {
        const id = new URLSearchParams(location.search).get("id");
        if (!id) {
            main.replaceChildren(el("p", "font-body text-body-md", "Choose an event from Explore Events."));
            return;
        }
        const event = await api.eventDetails(id);
        let registered = Boolean(event.myRegistration);

        // header banner
        const hero = el("section", "rounded-xl bg-navy-brand text-on-navy p-card-pad shadow-[0_8px_24px_rgba(24,49,120,0.12)]"
            + " flex flex-col gap-gutter-md cp-anim-headline");
        hero.setAttribute("aria-label", "Event header");
        const heroTop = el("div", "flex flex-wrap items-center justify-between gap-gutter-sm");
        const pillRow = el("div", "flex flex-wrap items-center gap-2");
        const icon = categoryPill(pillRow, event.category);
        pillRow.append(
            el("span", "rounded-full bg-navy-deep text-gold-accent border border-navy-hover px-3 py-0.5 font-label text-label-sm", typeName(event)),
            el("span", "rounded-full " + availabilityPill(availability(event, registered)) + " px-3 py-0.5 font-label text-label-sm", availability(event, registered)));
        const translateRow = el("div", "flex flex-wrap items-center gap-1.5");
        translateRow.append(el("span", "material-symbols-outlined text-[18px] text-gold-accent", "translate"));
        translateRow.append(el("span", "font-label text-label-sm text-on-navy-muted mr-1", "Translate Event:"));
        const langButtons = [];
        const transActive = "trans-btn rounded-lg bg-gold-accent text-on-gold px-2.5 py-1 font-label text-label-sm";
        const transIdle = "trans-btn rounded-lg bg-navy-deep text-on-navy border border-navy-hover px-2.5 py-1 font-label text-label-sm hover:bg-navy-hover";
        for (const [code, label] of [["en", "English"], ["ms", "Bahasa Melayu"], ["zh", "Chinese"]]) {
            const button = el("button", code === "en" ? transActive : transIdle, label);
            button.type = "button";
            button.dataset.lang = code;
            translateRow.append(button);
            langButtons.push(button);
        }
        heroTop.append(pillRow, translateRow);
        const heroText = el("div");
        heroText.append(el("h2", "font-headline text-headline-lg text-on-navy", event.title));
        heroText.append(el("p", "font-body text-body-md text-on-navy-muted mt-1", "Organised by " + event.club));
        hero.append(heroTop, heroText);
        main.append(hero);

        const columns = el("div", "grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start");

        // left column
        const left = el("div", "lg:col-span-7 flex flex-col gap-gutter-lg");

        const about = el("section", "rounded-xl bg-light-surface-card border border-light-outline-variant"
            + " shadow-[0_2px_10px_rgba(16,33,84,0.04)] p-card-pad flex flex-col gap-gutter-md cp-anim-card");
        const aboutHead = el("div", "flex items-center justify-between");
        aboutHead.append(el("h3", "font-headline text-headline-md text-light-on-surface", "About This Event"));
        const langBadge = el("span", "rounded-full bg-light-surface-subtle text-navy-brand px-2.5 py-0.5 font-label text-label-sm", "Original (English)");
        langBadge.id = "lang-badge";
        aboutHead.append(langBadge);
        const description = el("p", "font-body text-body-md text-light-on-surface-variant leading-relaxed",
            event.description || "No description provided.");
        description.id = "event-desc";
        about.append(aboutHead, description);
        const announcement = el("div", "rounded-lg bg-gold-soft/60 border border-gold-accent/40 p-gutter-md font-body text-body-sm text-light-on-surface");
        const announcementLabel = el("strong", null, "Important Announcement:");
        announcement.append(announcementLabel, el("span", null, " " + (event.paymentInstructions || "")));
        announcement.hidden = !event.paymentInstructions;
        about.append(announcement);
        left.append(about);

        const info = el("section", "rounded-xl bg-light-surface-card border border-light-outline-variant"
            + " shadow-[0_2px_10px_rgba(16,33,84,0.04)] p-card-pad grid grid-cols-1 sm:grid-cols-2 gap-gutter-lg cp-anim-card");
        const infoBlock = (heading, primary, secondary, secondaryClass = "font-body text-body-sm text-light-on-surface-variant") => {
            const block = el("div");
            block.append(el("h4", "font-label text-label-sm text-light-on-surface-variant uppercase tracking-wider", heading));
            block.append(el("p", "font-label text-label-md text-light-on-surface mt-1", primary));
            const second = el("p", secondaryClass, secondary);
            block.append(second);
            return block;
        };
        info.append(
            infoBlock("Date & Time", date(event.date, { dateStyle: "full" }),
                [clock(event.time), clock(event.endTime)].filter(Boolean).join(" – ")),
            infoBlock("Location", event.venue, "University of Malaya"),
            infoBlock("Organiser", event.club, ""),
            infoBlock("Competition Info", "Team Size: " + event.teamMin + " – " + event.teamMax + " members",
                "Prize Pool: " + (event.prize || "—"), "font-body text-body-sm text-success-green"));
        info.lastElementChild.hidden = event.type !== "COMPETITION";
        left.append(info);

        const announcementSection = el("section", "rounded-xl bg-light-surface-card border border-light-outline-variant"
            + " shadow-[0_2px_10px_rgba(16,33,84,0.04)] p-card-pad flex flex-col gap-gutter-sm cp-anim-card");
        announcementSection.setAttribute("aria-label", "Original announcement");
        const annHead = el("div", "flex items-center gap-2");
        annHead.append(el("span", "material-symbols-outlined text-[20px] text-navy-brand", "chat_bubble_outline"));
        annHead.append(el("h3", "font-headline text-headline-md text-light-on-surface", "Original Announcement"));
        const annBody = el("div", "max-h-24 overflow-y-auto rounded-lg bg-light-surface-card border border-light-outline-variant"
            + " p-gutter-md font-body text-body-sm text-light-on-surface leading-relaxed space-y-2");
        const original = event.announcement || "";
        annBody.append(el("p", null, original));
        annBody.hidden = !original;
        announcementSection.append(annHead, annBody);
        if (original) {
            announcementSection.append(el("p", "font-body text-body-sm text-light-on-surface-variant",
                "Unedited message submitted by the organising club for reference."));
        } else {
            announcementSection.append(el("p", "font-body text-body-sm text-light-on-surface-variant",
                "No original announcement is available for this event."));
        }
        left.append(announcementSection);
        columns.append(left);

        // right column: registration aside
        const aside = el("aside", "lg:col-span-5 rounded-xl bg-light-surface-card border border-light-outline-variant"
            + " shadow-[0_2px_10px_rgba(16,33,84,0.04)] p-card-pad flex flex-col gap-gutter-lg cp-anim-card");
        const regHead = el("div", "flex items-center justify-between");
        regHead.append(el("h3", "font-headline text-headline-md text-light-on-surface", "Registration"));
        const statusBadge = el("span", "rounded-full " + availabilityPill(availability(event, registered))
            + " px-2.5 py-0.5 font-label text-label-sm", availability(event, registered));
        regHead.append(statusBadge);
        aside.append(regHead);

        const statGrid = el("div", "grid grid-cols-2 gap-gutter-md font-body text-body-sm tabular-nums");
        const statCell = (label, valueClass, value) => {
            const cell = el("div", "rounded-lg bg-light-surface-subtle p-gutter-md");
            cell.append(el("span", "block text-light-on-surface-variant", label));
            cell.append(el("strong", valueClass, value));
            return cell;
        };
        const feeCell = statCell("Registration Fee", "font-headline text-headline-md text-navy-brand", fee(event));
        const deadlineCell = statCell("Deadline", "font-label text-label-md text-light-on-surface", date(event.deadline));
        const capacityCell = statCell("Total Capacity", "font-label text-label-md text-light-on-surface",
            event.capacity + " participants");
        const seatsCell = statCell("Remaining Seats", "font-label text-label-md text-hibiscus-red",
            Math.max(0, event.seatsLeft) + " seats left");
        statGrid.append(feeCell, deadlineCell, capacityCell, seatsCell);
        aside.append(statGrid);

        const seatsBar = el("div");
        const seatsHead = el("div", "flex justify-between font-label text-label-sm text-light-on-surface-variant tabular-nums mb-1.5");
        const seatsHeadLeft = el("span", null, Math.max(0, event.capacity - event.seatsLeft) + " registered");
        const seatsHeadRight = el("span", null, event.capacity ? Math.round((event.capacity - Math.max(0, event.seatsLeft)) / event.capacity * 100) + "% full" : "0% full");
        seatsHead.append(seatsHeadLeft, seatsHeadRight);
        const seatsTrack = el("div", "h-2 w-full rounded-full bg-light-surface-subtle overflow-hidden");
        const seatsFill = el("div", "h-full rounded-full cp-bar-fill cp-bar-delay-1");
        const percent = event.capacity ? Math.min(100, Math.round((event.capacity - Math.max(0, event.seatsLeft)) / event.capacity * 100)) : 0;
        seatsFill.style.width = percent + "%";
        seatsFill.className += percent >= 100 ? " bg-hibiscus-red" : percent >= 80 ? " bg-gold-accent" : " bg-navy-brand";
        seatsTrack.append(seatsFill);
        seatsBar.append(seatsHead, seatsTrack);
        aside.append(seatsBar);

        const register = el("button", "w-full rounded-lg bg-gold-accent text-on-gold px-4 py-2.5 font-label text-label-md hover:bg-gold-hover");
        register.type = "button";
        register.id = "open-comp-reg";
        aside.append(register);
        columns.append(aside);
        main.append(columns);

        function refresh() {
            const status = availability(event, registered);
            statusBadge.textContent = status;
            statusBadge.className = "rounded-full " + availabilityPill(status) + " px-2.5 py-0.5 font-label text-label-sm";
            seatsCell.lastElementChild.textContent = Math.max(0, event.seatsLeft) + " seats left";
            seatsHeadLeft.textContent = Math.max(0, event.capacity - event.seatsLeft) + " registered";
            const pct = event.capacity ? Math.min(100, Math.round((event.capacity - Math.max(0, event.seatsLeft)) / event.capacity * 100)) : 0;
            seatsHeadRight.textContent = pct + "% full";
            seatsFill.style.width = pct + "%";
            register.textContent = registered ? "View My Registration"
                : status === "Registration Open" || status === "Closing Soon"
                    ? "Register Now" + (event.type === "COMPETITION" ? " (Competition)" : "") : status;
            register.disabled = !registered && status !== "Registration Open" && status !== "Closing Soon";
        }
        refresh();

        // translation buttons (backend AI)
        for (const button of langButtons) {
            button.addEventListener("click", () => run(async () => {
                const lang = button.dataset.lang;
                const translated = lang === "en" ? null : await api.translate(id, lang);
                description.textContent = translated ? translated.text : event.description;
                langBadge.textContent = lang === "en" ? "Original (English)"
                    : button.textContent + (translated && translated.fromFallback ? " · translation unavailable" : "");
                langButtons.forEach((item) => { item.className = item === button ? transActive : transIdle; });
            }, button));
        }

        // registration dialog (native <dialog>)
        const dialog = el("dialog", "cp-modal");
        dialog.id = "comp-reg-modal";
        dialog.setAttribute("aria-labelledby", "comp-reg-title");
        const form = el("form", "w-full max-w-lg p-card-pad flex flex-col gap-gutter-md");
        const title = el("h2", "font-headline text-headline-md text-light-on-surface", typeName(event).replace(" Event", "") + " Registration");
        title.id = "comp-reg-title";
        const summary = el("div", "rounded-lg bg-light-surface-subtle p-gutter-md font-body text-body-sm");
        summary.append(el("p", "font-label text-label-md text-light-on-surface", event.title));
        summary.append(el("p", "text-light-on-surface-variant", join("Student: " + S.user.name,
            S.preferences.matric, event.type === "COMPETITION" ? "Prize: " + event.prize : fee(event))));
        form.append(title, summary);

        const fields = [];
        const inputRow = el("div", "grid grid-cols-1 sm:grid-cols-2 gap-gutter-md font-body text-body-sm");
        const payment = event.type === "PAID";
        const competition = event.type === "COMPETITION";
        const addField = (row, labelText, control, required) => {
            const label = el("label", "flex flex-col gap-1");
            label.append(el("span", "font-label text-label-sm", labelText + (required ? " *" : "")));
            control.className = "rounded-lg border border-light-outline-variant bg-light-surface-card px-3 py-2";
            control.required = required;
            label.append(control);
            row.append(label);
            fields.push(control);
            return label;
        };
        if (competition) {
            const teamName = el("input");
            teamName.type = "text";
            teamName.placeholder = "e.g. UM FinBuilders";
            const teamSize = el("input");
            teamSize.type = "number";
            teamSize.min = event.teamMin ?? 1;
            teamSize.max = event.teamMax ?? 1;
            teamSize.value = event.teamMin ?? 1;
            addField(inputRow, "Team Name", teamName, true);
            addField(inputRow, "Team Size (Min " + teamSize.min + ", Max " + teamSize.max + ")", teamSize, true);
            fields.teamName = teamName;
            fields.teamSize = teamSize;
        }
        const reminderRow = el("label", "sm:col-span-2 flex flex-col gap-1");
        reminderRow.append(el("span", "font-label text-label-sm", "Event Reminder"));
        const reminder = el("select", "rounded-lg border border-light-outline-variant bg-light-surface-card px-3 py-2");
        for (const [value, label] of Object.entries(reminders)) {
            const option = el("option", null, label);
            option.value = value;
            reminder.append(option);
        }
        reminderRow.append(reminder);
        fields.reminder = reminder;
        if (competition) inputRow.append(reminderRow);
        else {
            const single = el("div", "grid grid-cols-1 gap-gutter-md font-body text-body-sm");
            single.append(reminderRow);
            inputRow.append(reminderRow);
        }
        form.append(inputRow);

        if (payment) {
            const payRow = el("div", "grid grid-cols-1 gap-gutter-md font-body text-body-sm");
            const payInput = el("input");
            payInput.type = "text";
            payInput.placeholder = "Enter your payment reference";
            addField(payRow, "Payment Reference", payInput, true);
            fields.paymentRef = payInput;
            if (event.paymentInstructions) {
                payRow.append(el("span", "font-body text-body-sm text-light-on-surface-variant", event.paymentInstructions));
            }
            form.append(payRow);
        }
        // sensible reminder default: the student's saved preference
        if (Object.keys(reminders).includes(S.preferences.reminder)) reminder.value = S.preferences.reminder;

        const buttons = el("div", "flex justify-end gap-gutter-md pt-gutter-sm border-t border-light-outline-variant");
        const cancel = el("button", "rounded-lg border border-light-outline-variant px-4 py-2 font-label text-label-sm", "Cancel");
        cancel.type = "button";
        const confirm = el("button", "rounded-lg bg-gold-accent text-on-gold px-4 py-2 font-label text-label-sm", "Confirm Registration");
        confirm.type = "submit";
        buttons.append(cancel, confirm);
        form.append(buttons);
        dialog.append(form);
        document.body.append(dialog);
        cancel.addEventListener("click", () => dialog.close());

        const success = el("dialog", "cp-modal");
        success.id = "success-reg-modal";
        success.setAttribute("aria-labelledby", "success-reg-title");
        const successCard = el("div", "w-full max-w-md p-card-pad flex flex-col items-center text-center gap-gutter-md");
        const iconCircle = el("span", "w-12 h-12 rounded-full bg-success-bg text-success-green inline-flex items-center justify-center");
        iconCircle.append(el("span", "material-symbols-outlined text-[28px]", "check_circle"));
        const successTitle = el("h2", "font-headline text-headline-md text-light-on-surface", "Registration Successful!");
        successTitle.id = "success-reg-title";
        const successList = el("div", "w-full rounded-lg bg-light-surface-subtle p-gutter-md text-left font-body text-body-sm"
            + " flex flex-col gap-1 tabular-nums");
        const successValues = [event.title, stamp(event), event.venue, "", reminders[reminder.value || "NONE"]];
        for (const value of successValues) {
            successList.append(el("p", null, value));
        }
        const successButtons = el("div", "flex flex-wrap justify-center gap-2 w-full");
        const viewRegs = el("a", "rounded-lg bg-navy-brand text-on-navy px-3.5 py-2 font-label text-label-sm", "View My Registrations");
        viewRegs.href = url("my-registrations");
        const viewCal = el("a", "rounded-lg border border-light-outline-variant px-3.5 py-2 font-label text-label-sm text-navy-brand", "View My Calendar");
        viewCal.href = url("my-calendar");
        const done = el("button", "rounded-lg bg-gold-accent text-on-gold px-3.5 py-2 font-label text-label-sm", "Continue Exploring");
        done.type = "button";
        successButtons.append(viewRegs, viewCal, done);
        successCard.append(iconCircle, successTitle, successList, successButtons);
        success.append(successCard);
        document.body.append(success);
        done.addEventListener("click", () => success.close());

        register.addEventListener("click", () => {
            if (registered) {
                location.assign(url("my-registrations"));
                return;
            }
            dialog.showModal();
        });

        form.addEventListener("submit", (submitEvent) => {
            submitEvent.preventDefault();
            run(async () => {
                if (competition && (!fields.teamName.value.trim() || !fields.teamSize.value || !fields.teamSize.checkValidity())) {
                    throw new Error("Enter a team name and a valid team size.");
                }
                if (payment && !fields.paymentRef.value.trim()) throw new Error("Enter a payment reference.");
                const options = { reminder: reminder.value };
                if (competition) {
                    options.teamName = fields.teamName.value.trim();
                    options.teamSize = Number(fields.teamSize.value);
                }
                if (payment) options.paymentRef = fields.paymentRef.value.trim();
                const row = await api.register(id, options);
                event.seatsLeft = Math.max(0, event.seatsLeft - 1);
                registered = true;
                refresh();
                dialog.close();
                const values = [event.title, stamp(event), event.venue, row.regId, reminders[row.reminder]];
                all("p", successList).forEach((line, index) => {
                    line.textContent = index === 3 ? "Registration ID: " + values[index] : values[index];
                });
                success.showModal();
                updateBadge((await api.request("GET", "/api/me/student-account")).unreadCount);
            }, confirm);
        });
    });
})();
