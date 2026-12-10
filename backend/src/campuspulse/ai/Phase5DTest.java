package campuspulse.ai;

import java.io.IOException;
import java.net.http.HttpTimeoutException;
import java.time.LocalDate;
import java.time.LocalTime;

import campuspulse.exception.AIServiceException;
import campuspulse.exception.AIResponseException;
import campuspulse.exception.CampusPulseException;
import campuspulse.manager.EventManager;
import campuspulse.manager.RegistrationManager;
import campuspulse.manager.UserManager;
import campuspulse.model.Event;
import campuspulse.model.FreeEvent;
import campuspulse.model.User;
import campuspulse.storage.FileManager;

/**
 * Phase 5D tests: AI error handling, offline fallbacks and reliability
 * (temporary - removed before submission).
 *
 * All AI failures are SIMULATED - no real API call ever fails here, no
 * credits are used, no environment variables or network settings are
 * touched. FakeAI subclasses override askAI to throw the exact
 * exception each scenario needs.
 *
 * Scenario numbering follows the Phase 5D request:
 *  1 successful response, 2 missing config, 3 invalid credentials,
 *  4 network failure, 5 timeout, 6 rate limit, 7 malformed response,
 *  8 incomplete extraction, 9 empty input, 10 no matching events,
 *  11 fallback activation, 12 non-AI features keep working.
 */
public class Phase5DTest {

    private static int passed = 0;
    private static int failed = 0;

    /** Behaviour injected into askAI for one test. */
    static class FakeAI extends AIAssistant {
        interface Behaviour {
            String run(AIAssistant ai) throws Exception;
        }
        Behaviour behaviour;

        FakeAI(Behaviour behaviour) {
            super();
            this.behaviour = behaviour;
        }

        @Override
        String askAI(String system, String userPrompt,
                     String[] historyUser, String[] historyAssistant)
                throws AIServiceException, AIResponseException {
            try {
                return behaviour.run(this);
            } catch (AIServiceException | AIResponseException e) {
                throw e;
            } catch (Exception e) {
                throw new AIResponseException("simulated: " + e);
            }
        }
    }

    // ------- reusable behaviours -------

    static final String SAMPLE = "Salam semua!! Jom join Coding Night 2.0 "
            + "this Fri 12/12 8pm kat DK1 FSKTM. Free food!! Limited 60 pax "
            + "je, daftar sebelum Wed ya";

    static String ok(String reply) {
        return reply;   // helper for readability
    }

    public static void main(String[] args) throws Exception {
        System.out.println("CampusPulse Phase 5D error handling + fallback tests");
        System.out.println("=====================================================");
        System.out.println("Mode: SIMULATED failures only (no credits used)");
        scenario1Success();
        scenario2MissingConfig();
        scenario3InvalidCredentials();
        scenario4NetworkFailure();
        scenario5Timeout();
        scenario6RateLimit();
        scenario7Malformed();
        scenario8IncompleteExtraction();
        scenario9EmptyInput();
        scenario10NoMatch();
        scenario11Fallbacks();
        scenario12NonAiReliability();
        System.out.println("=====================================================");
        System.out.println("PASSED: " + passed + "   FAILED: " + failed);
        if (failed > 0) {
            System.out.println("PHASE 5D TESTS FAILED");
        } else {
            System.out.println("ALL PHASE 5D TESTS PASSED");
        }
    }

    // ------- scenarios -------

    static void scenario1Success() {
        System.out.println("--- Scenario 1: successful AI response ---");
        FakeAI ai = new FakeAI((a) -> ok("Coding Night 2.0|12/12/2026|20:00|"
                + "DK1 FSKTM|Workshop|0|60|10/12/2026|Free food"));
        try {
            AIResult r = ai.extractAnnouncementWithFallback(SAMPLE);
            check("AI path used (not fallback)", !r.isFromFallback());
            check("AI draft title", r.getTitle().equals("Coding Night 2.0"));
        } catch (Exception e) {
            check("scenario 1 unexpected: " + e, false);
        }
    }

    static void scenario2MissingConfig() {
        System.out.println("--- Scenario 2: missing API configuration ---");
        // a normal constructor with NO key found: simulate by clearing
        // (cannot touch real env vars - instead verify askAI's disabled
        // message directly via a subclass that forces enabled=false)
        FakeAI ai = new FakeAI((a) -> {
            throw new AIServiceException("AI is not configured - set the "
                    + "ILMU_API_KEY environment variable or create config/config.txt");
        });
        try {
            ai.askAI("hello");
            check("missing config throws", false);
        } catch (AIResponseException e2) {
            check("missing config throws", false);
        } catch (AIServiceException e) {
            check("missing config -> AIServiceException with guide message",
                    e.getMessage().contains("ILMU_API_KEY"));
        }
        // and the app-level wrappers still work:
        AIResult r = ai.extractAnnouncementWithFallback(SAMPLE);
        check("missing config -> fallback draft, fromFallback=true",
                r.isFromFallback() && r.getDate().equals("12/12"));
        String s = ai.weeklySummaryWithFallback(new Event[0]);
        check("missing config -> summary fallback (fixed message, no crash)",
                s.contains("No events"));
    }

    static void scenario3InvalidCredentials() {
        System.out.println("--- Scenario 3: invalid credentials (401) ---");
        FakeAI ai = new FakeAI((a) -> {
            throw new AIServiceException("AI authentication failed - the API "
                    + "key is invalid or missing. Fix ILMU_API_KEY or "
                    + "config.txt");
        });
        AIResult r = ai.extractAnnouncementWithFallback(SAMPLE);
        check("invalid key -> fallback, note mentions the key",
                r.isFromFallback() && r.getFallbackNote().contains("API key"));
        check("invalid key -> keyword extraction still fills the date",
                r.getDate().equals("12/12"));
    }

    static void scenario4NetworkFailure() {
        System.out.println("--- Scenario 4: network failure ---");
        // verify the real mapping: any IOException in send() becomes the
        // friendly "Cannot reach the AI service" message (the askAI catch
        // block); simulated here with the same message the real code uses
        FakeAI ai = new FakeAI((a) -> {
            throw new AIServiceException("Cannot reach the AI service - "
                    + "check your internet connection");
        });
        AIResult r = ai.extractAnnouncementWithFallback(SAMPLE);
        check("network failure -> fallback draft still produced",
                r.isFromFallback() && r.getCapacity().equals("60"));
        String t = ai.translateWithFallback("Join Coding Night", "Malay");
        check("network failure -> translation shows original + notice",
                t.contains("[Translation is temporarily unavailable")
                && t.contains("Join Coding Night"));
    }

    static void scenario5Timeout() {
        System.out.println("--- Scenario 5: request timeout ---");
        // verify HttpTimeoutException is recognised (class check only)
        check("HttpTimeoutException is an IOException subclass",
                IOException.class.isAssignableFrom(HttpTimeoutException.class));
        FakeAI ai = new FakeAI((a) -> {
            throw new AIServiceException("The AI service is responding too "
                    + "slowly (timeout after 100 s). Try again in a moment");
        });
        AIResult r = ai.extractAnnouncementWithFallback(SAMPLE);
        check("timeout -> fallback used, note mentions slowness",
                r.isFromFallback() && r.getFallbackNote().contains("slowly"));
    }

    static void scenario6RateLimit() {
        System.out.println("--- Scenario 6: rate limit (429) ---");
        FakeAI ai = new FakeAI((a) -> {
            throw new AIServiceException("AI rate limit reached - too many "
                    + "requests too fast. Wait a moment and try again");
        });
        AIResult r = ai.extractAnnouncementWithFallback(SAMPLE);
        check("rate limit -> fallback, note mentions rate limit",
                r.isFromFallback() && r.getFallbackNote().contains("rate limit"));
        String answer = ai.askCampusPulseWithFallback("coding", events(), null, null);
        check("rate limit -> chatbot keyword search fallback",
                answer.contains("AI chatbot is temporarily unavailable"));
    }

    static void scenario7Malformed() {
        System.out.println("--- Scenario 7: malformed AI response ---");
        FakeAI ai = new FakeAI((a) -> ok("not|enough|fields"));
        try {
            ai.extractAnnouncement(SAMPLE);
            check("malformed reply -> AIResponseException", false);
        } catch (AIResponseException e) {
            check("malformed reply -> AIResponseException", true);
        } catch (Exception e) {
            check("malformed wrong exception: " + e, false);
        }
        // wrapper handles it:
        AIResult r = ai.extractAnnouncementWithFallback(SAMPLE);
        check("malformed reply -> wrapper falls back, note kept",
                r.isFromFallback() && r.getFallbackNote().contains("fields"));
        // empty reply is also malformed:
        FakeAI empty = new FakeAI((a) -> ok("   "));
        try {
            empty.extractAnnouncement(SAMPLE);
            check("empty reply -> AIResponseException", false);
        } catch (AIResponseException e) {
            check("empty reply -> AIResponseException (empty)", true);
        } catch (Exception e) {
            check("empty reply wrong exception: " + e, false);
        }
    }

    static void scenario8IncompleteExtraction() {
        System.out.println("--- Scenario 8: incomplete announcement ---");
        // AI says "-" for missing fields
        FakeAI ai = new FakeAI((a) -> ok("Talk|-|-|BK1|Academic Talk|-|-|-|Good"));
        try {
            AIResult r = ai.extractAnnouncement("talk next week kat BK1");
            check("incomplete: unknown fields blank", r.getDate().isEmpty()
                    && r.getCapacity().isEmpty() && r.getFee().isEmpty());
            check("incomplete: known fields kept", r.getVenue().equals("BK1"));
        } catch (Exception e) {
            check("scenario 8 unexpected: " + e, false);
        }
        // fallback on a vague announcement leaves unknown fields empty
        AIResult r2 = AIFallback.extractAnnouncement("there will be a talk soon");
        check("vague announcement -> all unknown fields empty, no invention",
                r2.isFromFallback() && r2.getDate().isEmpty()
                && r2.getTime().isEmpty() && r2.getCapacity().isEmpty());
    }

    static void scenario9EmptyInput() {
        System.out.println("--- Scenario 9: empty user input ---");
        FakeAI ai = new FakeAI((a) -> ok("|-|-|-|-|-|-|-|-"));
        try {
            AIResult r = ai.extractAnnouncement("");
            check("empty announcement -> blank draft (no crash)",
                    r.getTitle().isEmpty());
        } catch (Exception e) {
            check("empty announcement unexpected: " + e, false);
        }
        AIResult r2 = AIFallback.extractAnnouncement("");
        check("empty announcement -> fallback returns empty draft",
                r2.isFromFallback() && r2.getTitle().isEmpty());
        // empty chatbot question
        String answer = ai.askCampusPulseWithFallback("", events(), null, null);
        check("empty chatbot question answered without crash",
                answer != null && !answer.trim().isEmpty());
    }

    static void scenario10NoMatch() {
        System.out.println("--- Scenario 10: no matching events ---");
        FakeAI ai = new FakeAI((a) -> ok("not a real list"));
        String answer = AIFallback.searchAnswer("chess", events());
        check("no match -> 'No matching events' message",
                answer.contains("No matching events"));
        // empty event list
        String answer2 = AIFallback.searchAnswer("coding", new Event[0]);
        check("empty list -> 'No matching events' message",
                answer2.contains("No matching events"));
        // weekly summary with no events: fixed message, no API call
        FakeAI sum = new FakeAI((a) -> ok("unused"));
        String s = sum.weeklySummaryWithFallback(new Event[0]);
        check("weekly summary empty -> fixed message (no call)",
                s.equals("No events in the next 7 days."));
    }

    static void scenario11Fallbacks() {
        System.out.println("--- Scenario 11: fallback quality ---");
        // the plan's sample announcement through the pure keyword fallback
        AIResult r = AIFallback.extractAnnouncement(SAMPLE);
        check("fallback: date found (12/12)", r.getDate().equals("12/12"));
        check("fallback: time found (20:00 from 8pm)", r.getTime().equals("20:00"));
        check("fallback: venue found (DK1 FSKTM)", r.getVenue().equals("DK1 FSKTM"));
        check("fallback: category Workshop", r.getCategory().equals("Workshop"));
        check("fallback: capacity 60", r.getCapacity().equals("60"));
        check("fallback: fee 0 (free)", r.getFee().equals("0"));
        check("fallback: deadline empty when only 'sebelum Wed' (no date given)",
                r.getDeadline().isEmpty());
        check("fallback: flagged fromFallback", r.isFromFallback());

        // Malay announcement
        AIResult ms = AIFallback.extractAnnouncement(
                "Bengkel Python pada 15/3/2027 jam 9 pagi di DK5, "
                + "terhad kepada 40 orang, percuma!");
        check("fallback Malay: date 15/3/2027", ms.getDate().equals("15/3/2027"));
        check("fallback Malay: time 09:00 (9 pagi)", ms.getTime().equals("09:00"));
        check("fallback Malay: category Workshop (bengkel)",
                ms.getCategory().equals("Workshop"));
        check("fallback Malay: capacity 40", ms.getCapacity().equals("40"));
        check("fallback Malay: fee 0 (percuma)", ms.getFee().equals("0"));

        // deadline marker with a real date after it
        AIResult dl = AIFallback.extractAnnouncement(
                "Career talk 20/3/2027 kat BK1, daftar sebelum 15/3/2027 ya");
        check("fallback: deadline date found after 'sebelum'",
                dl.getDeadline().equals("15/3/2027"));

        // chatbot fallback finds by keyword
        String answer = AIFallback.searchAnswer("any coding events?", events());
        check("chatbot fallback: finds Coding Night by keyword",
                answer.contains("Coding Night 2.0"));
        check("chatbot fallback: shows the unavailable notice",
                answer.contains("AI chatbot is temporarily unavailable"));

        // weekly summary fallback lists real events
        String s = AIFallback.weeklySummary(events());
        check("summary fallback: count + real event listed",
                s.contains("2 events") && s.contains("Coding Night 2.0"));
    }

    static void scenario12NonAiReliability() throws Exception {
        System.out.println("--- Scenario 12: non-AI features keep working ---");
        // Build the whole backend WITHOUT any AI object, in a temp folder,
        // and run the critical flows (login, create, approve, register,
        // cancel, save, reload) - proving AI is never required.
        java.nio.file.Path dir = java.nio.file.Files.createTempDirectory(
                "campuspulse-5d-");
        String folder = dir.toString();
        UserManager um = new UserManager();
        EventManager em = new EventManager();
        RegistrationManager rm = new RegistrationManager();
        seed(um, em);

        // login works with AI entirely absent
        User student = um.login("S001", "pass123");
        check("login works without AI", student != null);
        User admin = um.login("C001", "club456");
        User sys = um.login("A001", "admin789");

        // manual event creation (no extractor involved)
        Event e = em.createEvent(admin, new FreeEvent(em.generateEventId(),
                "Manual Event", null, "DK3", "Workshop",
                LocalDate.of(2027, 1, 20), LocalTime.of(14, 0), 40,
                LocalDate.of(2027, 1, 15), Event.STATUS_PENDING, "typed by hand"));
        check("manual event creation works without AI", e != null);

        // approval flow
        em.setStatus(sys, e.getId(), Event.STATUS_APPROVED);
        check("approval works without AI",
                em.findById(e.getId()).getStatus().equals(Event.STATUS_APPROVED));

        // registration + cancellation
        rm.register(student, em, e.getId(), Registration0(), "-", "-", 0);
        check("registration works without AI",
                rm.getByStudent("S001").length == 1);
        rm.cancel(student, e.getId());
        check("cancellation works without AI",
                rm.getByStudent("S001").length == 0);

        // browsing/searching
        check("search works without AI",
                em.searchByKeyword("Manual").length == 1);
        check("approved filter works without AI",
                em.getApprovedEvents().length >= 1);

        // save + reload (restart)
        FileManager fm = new FileManager(folder);
        fm.saveAll(um, em, rm);
        UserManager um2 = new UserManager();
        EventManager em2 = new EventManager();
        RegistrationManager rm2 = new RegistrationManager();
        try {
            fm.loadAll(um2, em2, rm2);
            check("save + reload works without AI",
                    um2.getUserCount() == um.getUserCount()
                    && em2.getEventCount() == em.getEventCount());
        } catch (IOException io) {
            check("save + reload works without AI (io error: " + io + ")", false);
        }

        // failed AI cannot bypass business rules: an AI-extracted draft
        // with invalid data must fail normal validation when saved
        AIResult badDraft = AIFallback.extractAnnouncement(
                "old event on 1/1/2020 kat DK1, free");
        try {
            em.createEvent(admin, new FreeEvent(em.generateEventId(),
                    badDraft.getTitle().isEmpty() ? "X" : badDraft.getTitle(),
                    null, badDraft.getVenue().isEmpty() ? "DK1" : badDraft.getVenue(),
                    badDraft.getCategory().isEmpty() ? "Workshop" : badDraft.getCategory(),
                    LocalDate.of(2020, 1, 1),   // past date on purpose
                    LocalTime.of(12, 0), 10,
                    LocalDate.of(2019, 12, 1), Event.STATUS_PENDING, "-"));
            check("AI draft with invalid data REJECTED by normal rules", false);
        } catch (CampusPulseException e2) {
            check("AI draft with invalid data REJECTED by normal rules",
                    e2 instanceof campuspulse.exception.InvalidEventDataException);
        }
    }

    /** helper for rm.register signature without model import noise. */
    static String Registration0() {
        return campuspulse.model.Registration.REMINDER_NONE;
    }

    static void seed(UserManager um, EventManager em) throws Exception {
        um.addUser(new campuspulse.model.Student("S001", "Adam", "pass123",
                "coding"));
        um.addUser(new campuspulse.model.ClubAdmin("C001", "PEKOM Admin",
                "club456", "PEKOM"));
        um.addUser(new campuspulse.model.SystemAdmin("A001", "Sys", "admin789"));
    }

    static Event[] events() {
        Event[] events = new Event[2];
        events[0] = new FreeEvent("E001", "Coding Night 2.0", "PEKOM",
                "DK1 FSKTM", "Workshop", LocalDate.of(2026, 12, 12),
                LocalTime.of(20, 0), 60, LocalDate.of(2026, 12, 10),
                Event.STATUS_APPROVED, "Free food provided");
        events[1] = new FreeEvent("E002", "Futsal Friendly", "SC",
                "Court A", "Sports", LocalDate.of(2026, 12, 14),
                LocalTime.of(17, 0), 30, LocalDate.of(2026, 12, 12),
                Event.STATUS_APPROVED, "Friendly match");
        return events;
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

