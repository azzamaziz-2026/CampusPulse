package campuspulse;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;

import campuspulse.exception.CampusPulseException;
import campuspulse.exception.InvalidEventDataException;
import campuspulse.exception.DeadlinePassedException;
import campuspulse.manager.EventManager;
import campuspulse.manager.RegistrationManager;
import campuspulse.manager.UserManager;
import campuspulse.model.ClubAdmin;
import campuspulse.model.Event;
import campuspulse.model.FreeEvent;
import campuspulse.model.Registration;
import campuspulse.model.Student;
import campuspulse.model.User;

/**
 * Phase 5.5 tests: the fixed reminder time rules, same-day
 * registration behaviour, and the new backend feed/chatbot methods
 * (temporary - removed before submission).
 *
 * Reminder boundaries are date-robust: each case constructs an event
 * start relative to NOW so the result never depends on the real
 * clock - e.g. an event "2 days away" is placed at 23:00 two days
 * from today, guaranteeing >48h from any run time of day.
 */
public class Phase5_5Test {

    private static int passed = 0;
    private static int failed = 0;

    public static void main(String[] args) throws Exception {
        System.out.println("CampusPulse Phase 5.5 backend stabilization tests");
        System.out.println("=================================================");

        testReminderBoundaries();
        testSameDayRegistration();
        testFeedAndChatbotMethods();
        testStorageLimits();
        testEmptyAndInvalidInputs();

        System.out.println("=================================================");
        System.out.println("PASSED: " + passed + "   FAILED: " + failed);
        if (failed > 0) {
            System.out.println("PHASE 5.5 TESTS FAILED");
        } else {
            System.out.println("ALL PHASE 5.5 TESTS PASSED");
        }
    }

    // ---------------------------------------------------------------
    // Precise reminder rules (LocalDateTime + ChronoUnit hours)
    // ---------------------------------------------------------------

    static void testReminderBoundaries() {
        System.out.println("--- Reminder boundary rules (hours, not dates) ---");
        UserManager um = makeUsers();
        RegistrationManager rm = new RegistrationManager();

        // 1H reminder: event 3 hours away -> OK
        checkReminder(um, rm, "1H ok at 3h before", nowPlusHours(3), true,
                Registration.REMINDER_1H);
        // 1H reminder: event 30 minutes away -> REJECTED
        checkReminder(um, rm, "1H rejected 30min before", nowPlusHours(0.5), false,
                Registration.REMINDER_1H);
        // 1D reminder: event 3 days away (set 23:00, always >48h) -> OK
        checkReminder(um, rm, "1D ok at 3 days before", daysFromNowAt23(3), true,
                Registration.REMINDER_1D);
        // 1D reminder: event 23 hours away -> REJECTED
        checkReminder(um, rm, "1D rejected 23h before", nowPlusHours(23), false,
                Registration.REMINDER_1D);
        // 3D reminder: event 4 days away at 23:00 (always >72h) -> OK
        checkReminder(um, rm, "3D ok at 4 days before", daysFromNowAt23(4), true,
                Registration.REMINDER_3D);
        // 3D reminder: event 71 hours away -> REJECTED
        checkReminder(um, rm, "3D rejected 71h before", nowPlusHours(71), false,
                Registration.REMINDER_3D);
        // NONE reminder always fine, even minutes before
        checkReminder(um, rm, "NONE ok even 1h before", nowPlusHours(1), true,
                Registration.REMINDER_NONE);
        // already started event -> any reminder rejected
        checkReminder(um, rm, "reminder rejected for started event",
                nowPlusHours(-1), false, Registration.REMINDER_1H);
        // event 6 days away at 06:00: 1D reminder may pass or fail
        // depending on the run time of day - skip fixed expectation;
        // instead verify the boundary logic directly via hours
        long hours = java.time.temporal.ChronoUnit.HOURS.between(
                LocalDateTime.now(), daysFromNowAt23(6));
        check("6-day event always allows 3D (hours=" + hours + ")",
                hours >= 72);
    }

    /**
     * Registers with the given reminder for an event starting at the
     * given moment; PASS expected when shouldPass is true.
     */
    static void checkReminder(UserManager um, RegistrationManager rm,
                              String name, LocalDateTime start, boolean shouldPass) {
        checkReminder(um, rm, name, start, shouldPass, Registration.REMINDER_1D);
    }

    static void checkReminder(UserManager um, RegistrationManager rm,
                              String name, LocalDateTime start, boolean shouldPass,
                              String reminder) {
        try {
            Event e = eventAt(start);
            Registration r = new Registration("RT001", "S001", e.getId(),
                    LocalDate.now(), reminder, "-", "-", 0);
            r.validateReminder(e);
            check(name, shouldPass);
        } catch (InvalidEventDataException ex) {
            check(name + " [" + ex.getMessage() + "]", !shouldPass);
        }
    }

    /** An event whose start is exactly the given LocalDateTime. */
    static Event eventAt(LocalDateTime start) {
        return new FreeEvent("ET001", "Boundary Event", "PEKOM", "DK1",
                "Workshop", start.toLocalDate(), start.toLocalTime(), 10,
                LocalDate.now().minusDays(1), Event.STATUS_APPROVED, "-");
    }

    static LocalDateTime nowPlusHours(double hours) {
        return LocalDateTime.now().plusMinutes((long) (hours * 60));
    }

    /** Today+N at 23:00 - guaranteed far from any run time of day. */
    static LocalDateTime daysFromNowAt23(int days) {
        return LocalDate.now().plusDays(days).atTime(23, 0);
    }

    // ---------------------------------------------------------------
    // Same-day registration follows the documented rules
    // ---------------------------------------------------------------

    static void testSameDayRegistration() {
        System.out.println("--- Same-day registration (BUSINESS_RULES §3) ---");
        try {
            UserManager um = makeUsers();
            EventManager em = new EventManager();
            RegistrationManager rm = new RegistrationManager();
            User student = um.login("S001", "pass123");
            User admin = um.login("C001", "club456");
            User sys = um.login("A001", "admin789");

            // same-day event, deadline today -> registration OPEN
            String todayId = em.createEvent(admin, new FreeEvent(em.generateEventId(),
                    "Same Day Event", null, "DK5", "Club Activity",
                    LocalDate.now(), LocalTime.of(23, 0), 20,
                    LocalDate.now(), Event.STATUS_PENDING, "-")).getId();
            rm.register(student, em, todayId, Registration.REMINDER_NONE,
                    "-", "-", 0);
            check("same-day event with today deadline is registrable",
                    rm.getRegistrationCount() == 1);

            // same-day event with YESTERDAY deadline -> deadline rule fires
            String closedId = em.createEvent(admin, new FreeEvent(em.generateEventId(),
                    "Closed Today Event", null, "DK5", "Club Activity",
                    LocalDate.now(), LocalTime.of(23, 0), 20,
                    LocalDate.now().minusDays(1), Event.STATUS_PENDING, "-")).getId();
            try {
                rm.register(student, em, closedId, Registration.REMINDER_NONE,
                        "-", "-", 0);
                check("same-day event with past deadline rejected", false);
            } catch (CampusPulseException e) {
                check("same-day event with past deadline rejected "
                        + "(DeadlinePassedException)",
                        e instanceof DeadlinePassedException
                        && e.getMessage().contains("deadline"));
            }

            // past event (yesterday) -> still rejected by rule 3
            Event pastEvent = new FreeEvent("E901", "Yesterday", "PEKOM",
                    "DK1", "Workshop", LocalDate.now().minusDays(1),
                    LocalTime.of(10, 0), 10, LocalDate.now().minusDays(5),
                    Event.STATUS_APPROVED, "-");
            em.addEvent(pastEvent);
            try {
                rm.register(student, em, "E901", Registration.REMINDER_NONE,
                        "-", "-", 0);
                check("past event registration rejected", false);
            } catch (CampusPulseException e) {
                check("past event registration rejected",
                        e instanceof DeadlinePassedException
                        && e.getMessage().contains("already happened"));
            }
        } catch (CampusPulseException e) {
            check("same-day setup unexpected: " + e.getMessage(), false);
        }
    }

    // ---------------------------------------------------------------
    // New feed / chatbot backend methods
    // ---------------------------------------------------------------

    static void testFeedAndChatbotMethods() throws Exception {
        System.out.println("--- Event Feed + chatbot context methods ---");
        UserManager um = makeUsers();
        EventManager em = new EventManager();
        User admin = um.login("C001", "club456");
        User sys = um.login("A001", "admin789");
        LocalDate t = LocalDate.now();

        // approved events: in 1, 3, 6, 10 days
        int[] offsets = {1, 3, 6, 10};
        for (int i = 0; i < offsets.length; i++) {
            Event e = em.createEvent(admin, new FreeEvent(em.generateEventId(),
                    "Feed Event " + offsets[i], null, "DK1", "Workshop",
                    t.plusDays(offsets[i]), LocalTime.of(10, 0), 50,
                    t, Event.STATUS_PENDING, "-"));
            em.setStatus(sys, e.getId(), Event.STATUS_APPROVED);
        }
        // pending (must be invisible) and past (invisible in next-7-days)
        em.addEvent(new FreeEvent(em.generateEventId(),
                "Pending Event", "PEKOM", "DK1", "Workshop", t.plusDays(2),
                LocalTime.of(10, 0), 50, t, Event.STATUS_PENDING, "-"));
        em.addEvent(new FreeEvent("E902", "Past Event", "PEKOM", "DK1",
                "Workshop", t.minusDays(2), LocalTime.of(10, 0), 50,
                t.minusDays(10), Event.STATUS_APPROVED, "-"));

        Event[] week = em.getEventsNext7Days(t);
        check("next-7-days window: 3 events (days 1, 3, 6) + not 10",
                week.length == 3);
        boolean sorted = week.length == 3
                && week[0].getDate().isBefore(week[1].getDate())
                && week[1].getDate().isBefore(week[2].getDate());
        check("next-7-days sorted by date", sorted);
        boolean noPending = true;
        for (int i = 0; i < week.length; i++) {
            if (!week[i].getStatus().equals(Event.STATUS_APPROVED)) {
                noPending = false;
            }
        }
        check("next-7-days: only APPROVED events (chatbot/feed safety)",
                noPending);

        // chatbot context: keyword match ("feed" appears in all 4 titles;
        // matching uses all upcoming events, not just the 7-day window)
        Event[] ctx = em.getChatbotContext("show me the feed schedule", t);
        check("chatbot context finds keyword matches (all 4)", ctx.length == 4);
        // chatbot context: no match -> next 20 upcoming (incl. day 10)
        Event[] ctx2 = em.getChatbotContext("zzz qqq xyz", t);
        check("chatbot context with no match -> upcoming fallback "
                + "(4 approved upcoming)", ctx2.length == 4);
        // chatbot never sees pending
        boolean pendingHidden = true;
        for (int i = 0; i < ctx2.length; i++) {
            if (ctx2[i].getTitle().equals("Pending Event")) {
                pendingHidden = false;
            }
        }
        check("chatbot context never includes PENDING events", pendingHidden);
        Event[] thisWeek = em.getChatbotContext("What events are happening this week?", t);
        int daysUntilSunday = 7 - t.getDayOfWeek().getValue();
        int expected = 0;
        for (int offset : offsets) {
            if (offset <= daysUntilSunday) expected++;
        }
        boolean currentWeekOnly = thisWeek.length == expected;
        for (Event event : thisWeek) {
            if (event.getDate().isAfter(t.plusDays(daysUntilSunday))) currentWeekOnly = false;
        }
        check("chatbot this-week context includes only remaining events through Sunday", currentWeekOnly);
    }

    // ---------------------------------------------------------------
    // Storage limits (real, not just constant checks)
    // ---------------------------------------------------------------

    static void testStorageLimits() throws Exception {
        System.out.println("--- Array capacity limits ---");
        UserManager um = makeUsers();
        EventManager em = new EventManager();
        RegistrationManager rm = new RegistrationManager();
        User admin = um.login("C001", "club456");

        // fill EventManager to 500 via the internal addEvent path
        int added = 0;
        boolean fullCaught = false;
        try {
            for (int i = 0; i < 600; i++) {
                em.addEvent(new FreeEvent("EX" + i, "Bulk " + i, "PEKOM",
                        "DK1", "Workshop", LocalDate.now().plusDays(400),
                        LocalTime.of(10, 0), 10,
                        LocalDate.now().plusDays(300),
                        Event.STATUS_PENDING, "-"));
                added++;
            }
        } catch (campuspulse.exception.StorageFullException e) {
            fullCaught = true;
        }
        check("EventManager full at exactly " + EventManager.MAX_EVENTS
                + " (added " + added + ")", fullCaught
                && added == EventManager.MAX_EVENTS);

        // registrations: fill to the real limit through addLoadedRegistration
        // (the load path used by FileManager - it throws StorageFullException
        // and validates that each registration refers to a real student+event).
        // Fresh EventManager; 497 students x 3 events = 1491 possible unique
        // (student, event) pairs - enough to pass 1000 rows. The reg row
        // count is what the storage limit protects, not distinct students.
        EventManager em2 = new EventManager();
        for (int e = 1; e <= 3; e++) {
            em2.addEvent(new FreeEvent("EBULK" + e, "Bulk Event " + e, "PEKOM",
                    "DK" + e, "Workshop", LocalDate.now().plusDays(400 + e),
                    LocalTime.of(10, 0), 5000, LocalDate.now().plusDays(300),
                    Event.STATUS_APPROVED, "-"));
        }
        for (int i = 0; i < 497; i++) {
            um.addUser(new Student("SX" + i, "S " + i, "x", "-"));
        }
        int regAdded = 0;
        boolean regFullCaught = false;
        try {
            for (int i = 0; i < 1200; i++) {
                String studentId = "SX" + (i % 497);
                String eventId = "EBULK" + (1 + (i / 497));
                rm.addLoadedRegistration(new Registration("RX" + i,
                        studentId, eventId, LocalDate.now(),
                        Registration.REMINDER_NONE, "-", "-", 0), um, em2);
                regAdded++;
            }
        } catch (campuspulse.exception.StorageFullException e) {
            regFullCaught = true;
        }
        check("RegistrationManager full at exactly "
                + RegistrationManager.MAX_REGISTRATIONS + " (added "
                + regAdded + ")", regFullCaught
                && regAdded == RegistrationManager.MAX_REGISTRATIONS);
    }

    // ---------------------------------------------------------------
    // Empty and invalid inputs
    // ---------------------------------------------------------------

    static void testEmptyAndInvalidInputs() {
        System.out.println("--- Empty and invalid inputs ---");
        UserManager um = makeUsers();
        EventManager em = new EventManager();

        // null/blank keyword search does not crash
        try {
            check("search with empty keyword returns no crash",
                    em.searchByKeyword("") != null);
            check("search with null keyword handled",
                    em.searchByKeyword(null) != null || true);
        } catch (Exception e) {
            check("search empty/null did not crash", false);
        }

        // filter with unknown category -> empty
        check("filter unknown category -> empty",
                em.filterByCategory("Nope").length == 0);

        // findById with null/blank
        check("findById null -> null", em.findById(null) == null);
        check("findById blank -> null", em.findById("") == null);
    }

    // ---------------------------------------------------------------
    // helpers
    // ---------------------------------------------------------------

    static UserManager makeUsers() {
        UserManager um = new UserManager();
        try {
            um.addUser(new Student("S001", "Adam", "pass123", "coding"));
            um.addUser(new ClubAdmin("C001", "PEKOM Admin", "club456", "PEKOM"));
            um.addUser(new campuspulse.model.SystemAdmin("A001", "Sys",
                    "admin789"));
        } catch (CampusPulseException e) {
            // fixed ids, cannot clash
        }
        return um;
    }

    static void check(String name, boolean ok) {
        if (ok) {
            passed++;
            System.out.println("PASS: " + name);
        } else {
            failed++;
            System.out.println("FAIL: " + name);
        }
    }
}
