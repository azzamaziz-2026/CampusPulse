package campuspulse.server;

import campuspulse.manager.EventManager;
import campuspulse.manager.RegistrationManager;
import campuspulse.model.CompetitionEvent;
import campuspulse.model.Event;
import campuspulse.model.Registration;
import campuspulse.model.Student;
import campuspulse.model.User;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.Arrays;
import java.util.Locale;

/** Answers the reference's offline questions from authorised records. */
final class EvaPresets {
    private static final String[] QUESTIONS = {
        "What events are happening this week?",
        "What events are happening tomorrow?",
        "Which events are closing registration soon?",
        "Are there any weekend events?",
        "Are there any evening or night events?",
        "What events are scheduled for next month?",
        "Are there any free workshops?",
        "What competitions are available?",
        "Which tech hackathons are open for sign-up?",
        "Are there any sports events?",
        "What events match my selected interests?",
        "Are there any volunteering opportunities?",
        "What career talks are coming up?",
        "Are there any cultural or arts festivals?",
        "Which events still have available seats?",
        "Which events have a registration fee?",
        "Which campus venues are hosting events this week?",
        "Are there any online or hybrid events?",
        "Which events include free food or refreshments?",
        "Which events offer merit points or e-certificates?",
        "Which student clubs are hosting events soon?",
        "How do I cancel an event registration?",
        "How do I check my registered events?",
        "Can I register for two overlapping events?",
        "How do I join a student club on CampusPulse?",
        "Who do I contact if an event is postponed?"
    };

    record Reply(String answer, Event[] events) { }

    private final EventManager events;
    private final RegistrationManager registrations;

    EvaPresets(EventManager events, RegistrationManager registrations) {
        this.events = events;
        this.registrations = registrations;
    }

    static int indexOf(String question) {
        for (int i = 0; i < QUESTIONS.length; i++) {
            if (QUESTIONS[i].equalsIgnoreCase(question)) return i;
        }
        return -1;
    }

    Reply answer(int preset, User user, Event[] allowed, LocalDate today, boolean malay) {
        boolean club = !(user instanceof Student);
        if (preset >= 21) {
            return switch (preset) {
                case 21 -> club
                        ? reply(malay, "Open Registrations, select your event and remove the participant there.",
                            "Buka Pendaftaran, pilih acara kelab anda dan keluarkan peserta di situ.")
                        : reply(malay, "Open My Registrations, choose the event and select Cancel Registration.",
                            "Buka Pendaftaran Saya, pilih acara dan tekan Batalkan Pendaftaran.");
                case 22 -> club
                        ? reply(malay, "Open Registrations and select an event to see its participants.",
                            "Buka Pendaftaran dan pilih acara untuk melihat pesertanya.")
                        : myRegistrations(user, malay);
                case 23 -> reply(malay,
                        "CampusPulse blocks student registrations that overlap with an existing registration.",
                        "CampusPulse menyekat pendaftaran pelajar yang bertindih dengan pendaftaran sedia ada.");
                case 24 -> reply(malay,
                        "CampusPulse handles event registrations. Contact the club directly for membership.",
                        "CampusPulse mengurus pendaftaran acara. Hubungi kelab secara langsung untuk keahlian.");
                default -> reply(malay,
                        "Contact the event organiser listed on the event details page for the latest arrangements.",
                        "Hubungi penganjur yang disenaraikan dalam butiran acara untuk maklumat terkini.");
            };
        }

        Event[] matching = new Event[allowed.length];
        int count = 0;
        LocalDate weekEnd = today.plusDays(7 - today.getDayOfWeek().getValue());
        for (Event event : allowed) {
            if (!Event.STATUS_APPROVED.equals(event.getStatus()) || event.isPast(today)) continue;
            boolean open = !today.isAfter(event.getDeadline()) && registrations.seatsLeft(events, event) > 0;
            LocalDate date = event.getDate();
            boolean thisWeek = !date.isAfter(weekEnd);
            String content = (event.getTitle() + " " + event.getDescription()).toLowerCase(Locale.ROOT);
            String category = event.getCategory();
            boolean match = switch (preset) {
                case 0 -> thisWeek;
                case 1 -> date.equals(today.plusDays(1));
                case 2 -> open && !event.getDeadline().isAfter(today.plusDays(7));
                case 3 -> (date.getDayOfWeek() == DayOfWeek.SATURDAY || date.getDayOfWeek() == DayOfWeek.SUNDAY);
                case 4 -> !event.getTime().isBefore(LocalTime.of(18, 0));
                case 5 -> java.time.YearMonth.from(date).equals(java.time.YearMonth.from(today).plusMonths(1));
                case 6 -> open && event.getRegistrationPrice() == 0
                        && (category.equalsIgnoreCase("Workshop") || contains(content, "workshop", "bengkel"));
                case 7 -> event instanceof CompetitionEvent || category.equalsIgnoreCase("Competition");
                case 8 -> open && contains(content, "hackathon", "hackaton");
                case 9 -> category.equalsIgnoreCase("Sports") || contains(content, "tournament", "sukan");
                case 10 -> user instanceof Student student ? student.highlightEvent(event) : open;
                case 11 -> category.equalsIgnoreCase("Volunteering") || contains(content, "volunteer", "community service", "sukarelawan");
                case 12 -> category.equalsIgnoreCase("Career") || contains(content, "career", "industry talk", "kerjaya");
                case 13 -> contains(content, "cultur", "arts",
                        "festival", "kebudayaan", "kesenian");
                case 14 -> open;
                case 15 -> event.getRegistrationPrice() > 0;
                case 16 -> thisWeek && !event.getVenue().isBlank()
                        && !contains(event.getVenue().toLowerCase(Locale.ROOT), "online", "zoom", "google meet");
                case 17 -> contains(content + " " + event.getVenue().toLowerCase(Locale.ROOT),
                        "online", "hybrid", "zoom", "google meet", "dalam talian", "hibrid");
                case 18 -> contains(content, "free food", "free meal", "free refreshments",
                        "refreshments provided", "refreshments included", "meal provided", "jamuan", "makanan percuma");
                case 19 -> contains(content, "merit", "e-cert", "e cert", "certificate", "sijil");
                case 20 -> !event.isIndependentRequest() && !date.isAfter(today.plusDays(14));
                default -> false;
            };
            if (match) matching[count++] = event;
        }
        Event[] result = Arrays.copyOf(matching, count);
        if (count == 0) return reply(malay, "No upcoming events match this question.",
                "Tiada acara akan datang yang sepadan dengan soalan ini.");
        String answer = malay ? "Acara yang sepadan: " + count + "." : "Matching events: " + count + ".";
        if (preset == 16 || preset == 20) {
            String[] names = new String[count];
            int used = 0;
            for (Event event : result) {
                String name = preset == 16 ? event.getVenue() : event.getClub();
                boolean duplicate = false;
                for (int i = 0; i < used; i++) {
                    if (names[i].equalsIgnoreCase(name)) duplicate = true;
                }
                if (!duplicate && !name.isBlank()) names[used++] = name;
            }
            String label = preset == 16 ? (malay ? "Lokasi: " : "Venues: ")
                    : (malay ? "Penganjur: " : "Organisers: ");
            if (used > 0) answer = label + String.join(", ", Arrays.copyOf(names, used)) + ".";
        }
        return new Reply(answer, result);
    }

    private Reply myRegistrations(User user, boolean malay) {
        Registration[] active = registrations.getByStudent(user.getId());
        Event[] registered = new Event[active.length];
        int count = 0;
        for (Registration entry : active) {
            Event event = events.findById(entry.getEventId());
            if (event != null && Event.STATUS_APPROVED.equals(event.getStatus())) registered[count++] = event;
        }
        if (count == 0) return reply(malay, "You have no active event registrations.",
                "Anda tiada pendaftaran acara yang aktif.");
        return new Reply(malay ? "Pendaftaran aktif anda: " + count + "." : "Your active registrations: " + count + ".",
                Arrays.copyOf(registered, count));
    }

    private static Reply reply(boolean malay, String english, String bahasa) {
        return new Reply(malay ? bahasa : english, new Event[0]);
    }

    private static boolean contains(String content, String... terms) {
        for (String term : terms) {
            if (content.contains(term)) return true;
        }
        return false;
    }
}
