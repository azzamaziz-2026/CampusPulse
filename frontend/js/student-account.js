/* global StudentUI */
"use strict";

const StudentAccount = (() => {
    const S = StudentUI;
    const { api, main, q, all, section, set, fill, text, node, date, clock, join,
        eventUrl, url, repeat, run, options } = S;

    function passwordDialog() {
        S.formDialog("Change Password", [
            { name: "current", label: "Current Password", type: "password", required: true },
            { name: "next", label: "New Password", type: "password", required: true },
            { name: "confirm", label: "Confirm New Password", type: "password", required: true }
        ], async (fields) => {
            if (fields.next.value !== fields.confirm.value) throw new Error("The new passwords do not match.");
            await S.save({ currentPassword: fields.current.value, newPassword: fields.next.value });
            S.say("Password changed.");
        });
    }

    async function profile() {
        const list = await api.request("GET", "/api/me/student-registrations");
        const [personal, interests, stats] = all(":scope > section", main);
        const active = list.filter((registration) => !registration.cancelledOn);
        const past = active.filter((registration) => registration.eventDate < S.today());
        const tallies = S.categories.map((category) => active.filter((row) => row.category === category).length);
        const best = Math.max(...tallies);
        fill(all("article p", stats), [active.length, active.length - past.length, past.length,
            best ? S.categories[tallies.indexOf(best)] : "—"]);
        function drawPersonal() {
            const pref = S.preferences;
            set(personal, "h2", pref.name);
            const avatar = q("h2", personal).parentElement.parentElement.previousElementSibling;
            text(avatar, pref.name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase());
            set(personal, "p", join(pref.matric && "Matric: " + pref.matric, pref.faculty) || "Student Account");
            fill(all("strong", personal), [pref.name, pref.major || "—", pref.matric || "—", pref.faculty || "—"]);
        }
        drawPersonal();
        q("#redo-quick-setup", personal).onclick = () => {
            location.assign(url("onboarding") + "?redo=1");
        };
        S.action(personal, "Edit Profile", () => {
            const pref = S.preferences;
            S.formDialog("Edit Profile", [
                { name: "name", label: "Full Name", value: pref.name, required: true },
                { name: "major", label: "Academic Programme", value: pref.major,
                    datalist: CampusPulseAcademics.programmes() },
                { name: "matric", label: "Matric Number", value: pref.matric },
                { name: "faculty", label: "Faculty", value: pref.faculty,
                    datalist: CampusPulseAcademics.faculties }
            ], async (fields) => {
                await S.save({ name: fields.name.value, major: fields.major.value,
                    matric: fields.matric.value, faculty: fields.faculty.value });
                location.reload();
            });
        });
        const chips = all(":scope > div:last-child button", interests);
        const additional = chips[0].cloneNode(true);
        chips[0].parentElement.append(additional);
        chips.push(additional);
        const activeClass = chips[1].className;
        const inactiveClass = chips[0].className;
        const selected = new Set(S.preferences.interests.split(","));
        function styleInterest(button, category) {
            const pressed = selected.has(category);
            button.className = pressed ? activeClass : inactiveClass;
            button.setAttribute("aria-pressed", String(pressed));
            text(button, category + (pressed ? " ✓" : ""));
        }
        chips.forEach((button, index) => {
            const category = S.categories[index];
            styleInterest(button, category);
            button.onclick = () => {
                if (selected.has(category)) selected.delete(category);
                else selected.add(category);
                styleInterest(button, category);
            };
        });
        const save = S.action(interests, "Save Changes", () => run(async () => {
            await S.save({ interests: S.categories.filter((category) => selected.has(category)).join(",") });
            S.say("Interests saved.");
        }, save));
        const [history, security] = main.lastElementChild.children;
        const host = history.lastElementChild;
        const template = host.firstElementChild;
        repeat(host, past.sort((a, b) => b.eventDate.localeCompare(a.eventDate)), (row) => {
            const item = template.cloneNode(true);
            set(item, "strong", row.title);
            set(item, "span", " · " + join(row.club, row.category, date(row.eventDate)));
            q("a", item).href = eventUrl(row.eventId);
            return item;
        }, "Your past registrations will appear here.");
        S.action(security, "Change Password", passwordDialog);
        if (new URLSearchParams(location.search).get("change-password") === "1") passwordDialog();
    }

    async function settings() {
        const [language, appearance, defaultReminder, switches] = q("main section").children;
        const languageButtons = all("button", language);
        const themeButtons = all("button", appearance);
        const styles = themeButtons.map((item) => item.className);
        const reminder = q("select", defaultReminder);
        const checkboxes = all("input[type=checkbox]", switches);
        const keys = ["eventReminders", "registrationUpdates", "eventUpdates"];
        options(reminder, Object.entries(S.reminders));
        function draw() {
            const pref = S.preferences;
            for (const [buttons, active] of [[themeButtons, pref.theme === "dark" ? 1 : 0],
                [languageButtons, pref.language === "ms" ? 1 : 0]]) {
                buttons.forEach((button, index) => {
                    button.className = styles[index === active ? 0 : 1];
                    button.setAttribute("aria-pressed", String(index === active));
                });
            }
            reminder.value = pref.reminder;
            checkboxes.forEach((input, index) => { input.checked = pref[keys[index]]; });
            S.updateBadge(pref.unreadCount);
        }
        const update = (values, reload = false) => run(async () => {
            try {
                await S.save(values);
                if (reload) location.reload();
                else S.say("Settings saved.");
            } finally {
                draw();
            }
        });
        languageButtons.forEach((button, index) => { button.onclick = () => update({ language: index ? "ms" : "en" }, true); });
        themeButtons.forEach((button, index) => { button.onclick = () => update({ theme: index ? "dark" : "light" }); });
        reminder.onchange = () => update({ reminder: reminder.value });
        checkboxes.forEach((input, index) => { input.onchange = () => update({ [keys[index]]: String(input.checked) }); });
        document.addEventListener("student-theme-changed", draw);
        draw();
    }

    async function notifications() {
        const path = "/api/me/notifications";
        let rows = await api.request("GET", path);
        let tab = 0;
        const host = section("Notification list");
        const templates = all("article", host);
        const buttons = all('[role="tablist"] button', main);
        const types = ["REMINDER", "REGISTRATION", "EVENT", "REQUEST"];
        const change = (action, id, button) => run(async () => {
            rows = await api.request("PUT", path, { action, id });
            draw();
        }, button);
        function draw() {
            const unread = rows.filter((row) => !row.read).length;
            S.updateBadge(unread);
            text(buttons[1], "Unread (" + unread + ")");
            const visible = rows.filter((row) => tab === 0 || (tab === 1 ? !row.read : row.type === types[tab - 2]));
            visible.sort((a, b) => b.date.localeCompare(a.date));
            repeat(host, visible, (row) => {
                const index = ({ REMINDER: 0, REGISTRATION: 1, REQUEST: 2, EVENT: 3 })[row.type];
                const card = templates[index].cloneNode(true);
                set(card, "h2", row.title);
                set(card, "p", row.message);
                text(all("p + span", card)[0], row.date ? date(row.date.slice(0, 10)) : "");
                const dot = q("h2 + span", card);
                if (dot) dot.hidden = row.read;
                const link = q("a", card);
                link.hidden = row.type !== "REQUEST" && !row.eventId;
                link.href = row.type === "REQUEST" ? url("submit-event-request") : eventUrl(row.eventId);
                const button = q("button", card);
                text(button, row.read ? "Dismiss" : "Mark as Read");
                button.onclick = () => change(row.read ? "dismiss" : "read", row.id, button);
                if (row.read) card.classList.add("notification-read");
                return card;
            }, "No notifications to show.");
        }
        S.tabs(buttons, 0, (index) => { tab = index; draw(); });
        const read = S.action(q("header"), "Mark All as Read", () => change("readAll", "", read));
        S.action(q("header"), "Clear Notifications", () => {
            if (rows.length && confirm("Clear all current notifications?")) change("clear", "");
        });
    }

    async function submitRequest() {
        const form = q("#request-form");
        const [title, category, capacity, startDate, startTime, endTime, venue, organizer, email, description] =
            all("input,select,textarea", form);
        for (const field of [title, category, capacity, startDate, startTime, endTime, venue, organizer, email, description]) {
            field.required = true;
        }
        for (const option of category.options) option.value = option.textContent;
        startDate.min = S.today();
        for (const input of [startDate, startTime, endTime]) input.defaultValue = "";
        organizer.defaultValue = S.user.name;
        email.defaultValue = S.user.email || "";
        form.reset();
        const panel = section("My submitted requests");
        const host = panel.lastElementChild;
        const templates = all("article", host);
        const confirmation = q("#submit-confirmation");
        function draw(rows) {
            text(q("h2", panel).parentElement.nextElementSibling, rows.length + " total");
            repeat(host, rows.slice().reverse(), (row) => {
                const card = templates[row.status === "PENDING" ? 0 : 1].cloneNode(true);
                fill(all("span", card), [({ PENDING: "Pending Review", APPROVED: "Approved", REJECTED: "Rejected" })[row.status],
                    row.submittedOn ? date(row.submittedOn) : ""]);
                set(card, "h3", row.title);
                set(card, "p", join(row.category, date(row.date), clock(row.time)));
                if (row.status === "APPROVED") {
                    const link = node("a", "View Event", "text-label-sm text-navy-brand underline");
                    link.href = eventUrl(row.id);
                    card.append(link);
                }
                return card;
            }, "You have not submitted any event requests.");
        }
        draw(await api.myRequests());
        form.addEventListener("reset", () => confirmation.classList.add("hidden"));
        const submit = q("#submit-btn");
        form.onsubmit = (event) => {
            event.preventDefault();
            run(async () => {
                if (endTime.value <= startTime.value) throw new Error("End time must be after the start time.");
                await api.submitRequest({ title: title.value, category: category.value, capacity: Number(capacity.value),
                    date: startDate.value, time: startTime.value, endTime: endTime.value, venue: venue.value,
                    organizer: organizer.value, contactEmail: email.value, description: description.value });
                form.reset();
                confirmation.classList.remove("hidden");
                confirmation.classList.add("flex");
                draw(await api.myRequests());
            }, submit);
        };
    }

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
        "Ask EVA anything about campus events...": "Tanya EVA tentang acara kampus…",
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

    return { "my-profile": profile, settings, notifications, "submit-event-request": submitRequest,
        translateInterface, passwordDialog };
})();
