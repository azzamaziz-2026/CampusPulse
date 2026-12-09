package campuspulse.storage;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;

import campuspulse.exception.InvalidEventDataException;
import campuspulse.exception.InvalidFileFormatException;
import campuspulse.exception.StorageFullException;
import campuspulse.manager.EventManager;
import campuspulse.manager.RegistrationManager;
import campuspulse.manager.UserManager;
import campuspulse.model.ClubAdmin;
import campuspulse.model.CompetitionEvent;
import campuspulse.model.Event;
import campuspulse.model.FreeEvent;
import campuspulse.model.PaidEvent;
import campuspulse.model.Registration;
import campuspulse.model.Student;
import campuspulse.model.SystemAdmin;
import campuspulse.model.User;

/**
 * Saves and loads all CampusPulse data as text files with
 * |-separated fields. The FIRST field of each line tells us which
 * subclass to create (STU/CLUB/SYS for users, FREE/PAID/COMP for
 * events) - this links file I/O to polymorphism.
 *
 * Broken lines are NEVER silently skipped: each one is collected
 * in a load report the caller can show, and the rest of the file
 * still loads.
 */
public class FileManager {

    private final String usersFile;

    public Path noticeFile() {
        return Path.of(usersFile).resolveSibling("notices.txt");
    }
    private final String eventsFile;
    private final String registrationsFile;

    /** Lines skipped while loading (broken lines), for reporting. */
    private String[] loadReport = new String[50];
    private int loadReportCount = 0;

    public FileManager(String dataFolder) {
        this.usersFile = dataFolder + "/users.txt";
        this.eventsFile = dataFolder + "/events.txt";
        this.registrationsFile = dataFolder + "/registrations.txt";
    }

    // =================================================================
    // LOADING
    // =================================================================

    /**
     * Loads all three files into the managers. Missing or empty
     * files are fine (a fresh start); broken lines are reported.
     */
    public void loadAll(UserManager um, EventManager em, RegistrationManager rm)
            throws IOException {
        loadReport = new String[50];
        loadReportCount = 0;
        loadUsers(um);
        loadEvents(em);
        loadRegistrations(rm, um, em);
    }

    /** True if at least one broken line was skipped while loading. */
    public boolean hasLoadReport() {
        return loadReportCount > 0;
    }

    /** The report of skipped lines (exact size). */
    public String[] getLoadReport() {
        String[] result = new String[loadReportCount];
        for (int i = 0; i < loadReportCount; i++) {
            result[i] = loadReport[i];
        }
        return result;
    }

    private void report(String message) {
        if (loadReportCount < loadReport.length) {
            loadReport[loadReportCount] = message;
            loadReportCount++;
        }
    }

    // ----- users.txt: TYPE|ID|Name|Password|Extra|Email -----
    // The email field (Phase 7 web registration) is optional when
    // loading, so old 5-field files keep working unchanged.

    private void loadUsers(UserManager um) throws IOException {
        String[] lines = readLines(usersFile);
        for (int i = 0; i < lines.length; i++) {
            String line = lines[i];
            if (line.trim().isEmpty()) {
                continue;   // blank line - harmless
            }
            try {
                String[] f = line.split("\\|", -1);
                if (f.length < 5) {
                    throw new InvalidFileFormatException(
                            "users.txt line " + (i + 1) + ": expected 5 fields, got "
                            + f.length);
                }
                String type = f[0].trim();
                String id = f[1].trim();
                String name = f[2];
                String password = f[3];
                String extra = f[4];
                String email = (f.length > 5) ? f[5].trim() : "";
                if (email.equals("-")) {
                    email = "";   // saved placeholder for "no email"
                }

                User user;
                if (type.equals("STU")) {
                    Student student = new Student(id, name, password, extra);
                    student.getPreferences().load(f);
                    user = student;
                } else if (type.equals("CLUB")) {
                    ClubAdmin admin = new ClubAdmin(id, name, password, extra);
                    admin.getPreferences().load(f);
                    user = admin;
                } else if (type.equals("SYS")) {
                    campuspulse.model.SystemAdmin sysAdmin =
                            new campuspulse.model.SystemAdmin(id, name, password);
                    sysAdmin.getPreferences().load(f);
                    user = sysAdmin;
                } else {
                    throw new InvalidFileFormatException(
                            "users.txt line " + (i + 1) + ": unknown type " + type);
                }
                // optional account security flags (System Admin module v2).
                // Position depends on the role's own extra fields; for
                // STU/CLUB they follow the preferences block, for SYS they
                // follow the AdminPreferences block.
                int flagBase;
                if (type.equals("STU")) {
                    // 6 base + 9 prefs + read ids + onboarding + experience
                    // (+ optional backgroundMode, field 18) + security flags.
                    // When the line carries the V3 background column the
                    // flags start one field later; detect it by value.
                    flagBase = 18;
                    if (f.length > 18 && (f[18].isEmpty() || f[18].equals("solid")
                            || f[18].equals("gradient"))) {
                        flagBase = 19;
                    }
                } else if (type.equals("CLUB")) {
                    flagBase = 14;
                    if (f.length > 14 && campuspulse.model.AdminPreferences.isBackgroundMode(f[14])) {
                        flagBase++;
                    }
                } else {
                    flagBase = 15;
                    if (f.length > 15 && campuspulse.model.AdminPreferences.isBackgroundMode(f[15])) {
                        flagBase++;
                    }
                }
                if (f.length > flagBase + 3) {
                    // flag columns always written as a complete group
                    if (f[flagBase].equals("true")) {
                        user.suspend(f[flagBase + 1], f[flagBase + 2]);
                    }
                    if (f[flagBase + 3].equals("true")) {
                        user.setMustChangePassword(true);
                    }
                }
                user.setEmail(email);
                um.addLoadedUser(user);
            } catch (InvalidFileFormatException | InvalidEventDataException
                    | StorageFullException e) {
                report("users.txt: " + e.getMessage());
            }
        }
    }

    // ----- events.txt: TYPE|ID|Title|Club|Date|Time|Venue|Category|
    //                    Capacity|Deadline|Status|Extra|Description -----

    private void loadEvents(EventManager em) throws IOException {
        String[] lines = readLines(eventsFile);
        for (int i = 0; i < lines.length; i++) {
            String line = lines[i];
            if (line.trim().isEmpty()) {
                continue;
            }
            try {
                Event e = parseEventLine(line, i + 1);
                em.addLoadedEvent(e);
            } catch (InvalidFileFormatException | InvalidEventDataException
                    | StorageFullException e) {
                report("events.txt: " + e.getMessage());
            }
        }
    }

    /** Builds the right Event subclass from one line. */
    private Event parseEventLine(String line, int lineNumber)
            throws InvalidFileFormatException, InvalidEventDataException {
        String[] f = line.split("\\|", -1);
        if (f.length < 13) {
            throw new InvalidFileFormatException(
                    "events.txt line " + lineNumber + ": expected 13 fields, got "
                    + f.length);
        }
        String type = f[0].trim();
        try {
            LocalDate date = LocalDate.parse(f[4].trim());
            java.time.LocalTime time = java.time.LocalTime.parse(f[5].trim());
            LocalDate deadline = LocalDate.parse(f[9].trim());
            int capacity = Integer.parseInt(f[8].trim());
            String id = f[1].trim();
            String title = f[2];
            String club = f[3];
            String venue = f[6];
            String category = f[7];
            String status = f[10].trim();
            String extra = f[11];
            String description = (f.length > 12) ? f[12] : "";
            if (f.length > 20 && f[20].equals("escaped")) description = decodeDescription(description);

            Event event;
            if (type.equals("FREE")) {
                event = new FreeEvent(id, title, club, venue, category, date, time,
                        capacity, deadline, status, description);
            } else if (type.equals("PAID")) {
                // extra field: "PAID: 15.00"
                double fee = parsePaidFee(extra, lineNumber);
                event = new PaidEvent(id, title, club, venue, category, date, time,
                        capacity, deadline, status, description, fee);
            } else if (type.equals("COMP")) {
                // extra field: "COMP: 2;4;RM500"
                int[] range = parseTeamRange(extra, lineNumber);
                event = new CompetitionEvent(id, title, club, venue, category, date,
                        time, capacity, deadline, status, description,
                        range[0], range[1], parsePrize(extra, lineNumber));
            } else {
                throw new InvalidFileFormatException(
                        "events.txt line " + lineNumber + ": unknown type " + type);
            }

            // optional Phase 8 fields (old files keep working):
            // f[13] = end time (HH:mm or "-"), f[14] = submitterId
            if (f.length > 13) {
                String end = f[13].trim();
                if (!end.isEmpty() && !end.equals("-")) {
                    event.setEndTime(java.time.LocalTime.parse(end));
                }
            }
            if (f.length > 14) {
                String submitter = f[14].trim();
                if (!submitter.isEmpty() && !submitter.equals("-")) {
                    event.setSubmitterId(submitter);
                }
            }
            if (f.length > 17) {
                event.setRequestContact(f[15].equals("-") ? "" : f[15],
                        f[16].equals("-") ? "" : f[16], f[17]);
            }
            if (f.length > 18) event.setRevisedOn(f[18]);
            if (event instanceof CompetitionEvent competition && f.length > 19 && !f[19].isBlank()) {
                competition.setTeamFee(Double.parseDouble(f[19]));
            }
            if (f.length > 21) event.setPaymentInstructions(f[21]);
            if (f.length > 22 && !f[22].isBlank()) event.setModerationReason(f[22]);
            if (f.length > 23 && !f[23].isBlank()) event.setModeratedBy(f[23]);
            return event;
        } catch (java.time.format.DateTimeParseException e) {
            throw new InvalidFileFormatException("events.txt line " + lineNumber
                    + ": invalid date or time value");
        } catch (NumberFormatException e) {
            throw new InvalidFileFormatException("events.txt line " + lineNumber
                    + ": invalid number");
        }
    }

    private double parsePaidFee(String extra, int lineNumber)
            throws InvalidFileFormatException {
        try {
            // "PAID: 15.00" -> take everything after the colon
            String number = extra.substring(extra.indexOf(':') + 1).trim();
            return Double.parseDouble(number);
        } catch (Exception e) {
            throw new InvalidFileFormatException("events.txt line " + lineNumber
                    + ": cannot read fee from '" + extra + "'");
        }
    }

    private int[] parseTeamRange(String extra, int lineNumber)
            throws InvalidFileFormatException {
        try {
            String numbers = extra.substring(extra.indexOf(':') + 1).trim();
            String[] parts = numbers.split(";");   // "2;4;RM500"
            int min = Integer.parseInt(parts[0].trim());
            int max = Integer.parseInt(parts[1].trim());
            return new int[] { min, max };
        } catch (Exception e) {
            throw new InvalidFileFormatException("events.txt line " + lineNumber
                    + ": cannot read team range from '" + extra + "'");
        }
    }

    private String parsePrize(String extra, int lineNumber)
            throws InvalidFileFormatException {
        try {
            String numbers = extra.substring(extra.indexOf(':') + 1).trim();
            String[] parts = numbers.split(";");
            return parts[2].trim();
        } catch (Exception e) {
            throw new InvalidFileFormatException("events.txt line " + lineNumber
                    + ": cannot read prize from '" + extra + "'");
        }
    }

    // ----- registrations.txt: RegID|StudentID|EventID|Date|Extra -----

    private void loadRegistrations(RegistrationManager rm, UserManager um,
            EventManager em) throws IOException {
        String[] lines = readLines(registrationsFile);
        for (int i = 0; i < lines.length; i++) {
            String line = lines[i];
            if (line.trim().isEmpty()) {
                continue;
            }
            try {
                String[] f = line.split("\\|", -1);
                if (f.length < 5) {
                    throw new InvalidFileFormatException(
                            "registrations.txt line " + (i + 1) + ": expected 5 fields, got "
                            + f.length);
                }
                LocalDate date;
                try {
                    date = LocalDate.parse(f[3].trim());
                } catch (java.time.format.DateTimeParseException e) {
                    throw new InvalidFileFormatException(
                            "registrations.txt line " + (i + 1) + ": invalid date");
                }
                // Extra = reminder;paymentRef;teamName;teamSize
                String[] extra = f[4].split(";");
                String reminder = extra[0].trim();
                String paymentRef = extra.length > 1 ? extra[1] : "-";
                String teamName = extra.length > 2 ? extra[2] : "-";
                int teamSize = 0;
                if (extra.length > 3) {
                    try {
                        teamSize = Integer.parseInt(extra[3].trim());
                    } catch (NumberFormatException e) {
                        teamSize = 0;
                    }
                }
                Registration r = new Registration(f[0].trim(), f[1].trim(),
                        f[2].trim(), date, reminder, paymentRef, teamName, teamSize);
                if (f.length > 5 && !f[5].isBlank()) {
                    try {
                        r.setCancelledOn(LocalDate.parse(f[5]));
                    } catch (java.time.format.DateTimeParseException e) {
                        throw new InvalidFileFormatException("Invalid cancellation date");
                    }
                }
                if (f.length > 6) r.setCancellationReason(f[6]);
                if (f.length > 7) r.setManuallyAdded(Boolean.parseBoolean(f[7]));
                if (f.length > 9) r.setConflict(f[8], f[9]);
                rm.addLoadedRegistration(r, um, em);
            } catch (InvalidFileFormatException | InvalidEventDataException
                    | StorageFullException e) {
                report("registrations.txt: " + e.getMessage());
            }
        }
    }

    // =================================================================
    // SAVING
    // =================================================================

    /**
     * Rewrites all three files from the managers' arrays. Called
     * after every successful change, so data always survives a
     * restart. Failed operations never reach this method.
     */
    public void saveAll(UserManager um, EventManager em,
            RegistrationManager rm) throws IOException {
        saveUsers(um);

        // events.txt
        StringBuilder eventsText = new StringBuilder();
        for (int i = 0; i < em.getEventCount(); i++) {
            eventsText.append(eventFileLine(em.getEvents()[i]))
                    .append(System.lineSeparator());
        }
        Files.writeString(Path.of(eventsFile), eventsText.toString());

        // registrations.txt
        StringBuilder regsText = new StringBuilder();
        for (int i = 0; i < rm.getRegistrationCount(); i++) {
            regsText.append(rm.getRegistrations()[i].getFileLine())
                    .append(System.lineSeparator());
        }
        for (Registration registration : rm.getCancelledRegistrations()) {
            regsText.append(registration.getFileLine()).append(System.lineSeparator());
        }
        Files.writeString(Path.of(registrationsFile), regsText.toString());
    }

    public void saveUsers(UserManager um) throws IOException {
        // users.txt
        StringBuilder usersText = new StringBuilder();
        for (int i = 0; i < um.getUserCount(); i++) {
            User u = um.getUsers()[i];
            usersText.append(userFileLine(u)).append(System.lineSeparator());
        }
        Path target = Path.of(usersFile).toAbsolutePath();
        Path temporary = Files.createTempFile(target.getParent(), "users-", ".tmp");
        try {
            Files.writeString(temporary, usersText.toString());
            Files.move(temporary, target, java.nio.file.StandardCopyOption.ATOMIC_MOVE,
                    java.nio.file.StandardCopyOption.REPLACE_EXISTING);
        } finally {
            Files.deleteIfExists(temporary);
        }
    }

    /** Builds one users.txt line for any User subclass. */
    private String userFileLine(User u) {
        String type;
        String extra;
        if (u instanceof Student) {
            type = "STU";
            extra = ((Student) u).getInterests();
        } else if (u instanceof ClubAdmin) {
            type = "CLUB";
            extra = ((ClubAdmin) u).getClub();
        } else {
            type = "SYS";
            extra = "-";
        }
        String accountFlags = "";
        if (u.isSuspended() || u.mustChangePassword()) {
            // security flags appended after the role-specific fields:
            // |suspended|reason|date|mustChangePassword
            accountFlags = "|" + (u.isSuspended() ? "true" : "false")
                    + "|" + sanitize(u.getSuspensionReason())
                    + "|" + sanitize(u.getSuspendedOn())
                    + "|" + (u.mustChangePassword() ? "true" : "false");
        }
        return type + "|" + sanitize(u.getId()) + "|" + sanitize(u.getName()) + "|"
                + sanitize(u.getPassword()) + "|" + sanitize(extra) + "|"
                + sanitize(u.getEmail()) + (u instanceof Student student
                        ? student.getPreferences().fileFields() : u instanceof ClubAdmin admin
                                ? admin.getPreferences().fileFields() : "")
                + (u instanceof campuspulse.model.SystemAdmin sysAdmin
                        ? sysAdmin.getPreferences().fileFields() : "")
                + accountFlags;
    }

    /** Builds one events.txt line for any Event subclass. */
    private String eventFileLine(Event e) {
        String type;
        if (e instanceof FreeEvent) {
            type = "FREE";
        } else if (e instanceof PaidEvent) {
            type = "PAID";
        } else {
            type = "COMP";
        }
        String end = (e.getEndTime() == null) ? "-" : String.valueOf(e.getEndTime());
        String submitter = e.getSubmitterId().isEmpty() ? "-" : e.getSubmitterId();
        return type + "|" + sanitize(e.getId()) + "|" + sanitize(e.getTitle()) + "|"
                + sanitize(e.getClub()) + "|" + e.getDate() + "|" + e.getTime() + "|"
                + sanitize(e.getVenue()) + "|" + sanitize(e.getCategory()) + "|"
                + e.getCapacity() + "|" + e.getDeadline() + "|" + e.getStatus()
                + "|" + sanitize(e.getExtraFileField()) + "|"
                + encodeDescription(e.getDescription()) + "|" + end + "|" + submitter
                + "|" + sanitize(e.getRequestOrganizer()) + "|" + sanitize(e.getRequestEmail())
                + "|" + e.getSubmittedOn() + "|" + e.getRevisedOn()
                + "|" + (e instanceof CompetitionEvent ? e.getRegistrationPrice() : "") + "|escaped|" + e.getPaymentInstructions()
                + "|" + sanitize(e.getModerationReason()) + "|" + sanitize(e.getModeratedBy());
    }

    // =================================================================
    // CALENDAR EXPORT (.ics)
    // =================================================================

    /**
     * Writes the student's joined events to an iCalendar (.ics)
     * file that Google Calendar, Outlook and phone calendars can
     * import. Plain text output - ordinary Java file writing.
     */
    public void exportICS(String studentId, String filePath, EventManager em,
            RegistrationManager rm) throws IOException {
        DateTimeFormatter stamp = DateTimeFormatter.ofPattern("yyyyMMdd'T'HHmmss");
        StringBuilder text = new StringBuilder();
        text.append("BEGIN:VCALENDAR\r\n");
        text.append("VERSION:2.0\r\n");
        text.append("PRODID:-//CampusPulse//EN\r\n");

        Registration[] regs = rm.getByStudent(studentId);
        for (int i = 0; i < regs.length; i++) {
            Event e = em.findById(regs[i].getEventId());
            if (e == null) {
                continue;
            }
            LocalDateTime start = LocalDateTime.of(e.getDate(), e.getTime());
            LocalDateTime end = start.plusMinutes(e.durationMinutes());
            text.append("BEGIN:VEVENT\r\n");
            text.append("UID:").append(regs[i].getRegId()).append("@campuspulse\r\n");
            text.append("SUMMARY:").append(escapeIcsText(e.getTitle())).append("\r\n");
            text.append("DTSTART:").append(stamp.format(start)).append("\r\n");
            text.append("DTEND:").append(stamp.format(end)).append("\r\n");
            text.append("LOCATION:").append(escapeIcsText(e.getVenue())).append("\r\n");
            text.append("DESCRIPTION:").append(escapeIcsText(e.getDescription()))
                    .append("\r\n");
            text.append("END:VEVENT\r\n");
        }
        text.append("END:VCALENDAR\r\n");
        Files.writeString(Path.of(filePath), text.toString());
    }

    private String escapeIcsText(String s) {
        if (s == null) {
            return "";
        }
        return s.replace("\\", "\\\\").replace(";", "\\;").replace(",", "\\,")
                .replace("|", "/");
    }

    // =================================================================
    // helpers
    // =================================================================

    /**
     * Any | typed by a user is replaced with / before saving, so
     * it can never break the file format (AGENTS.md rule).
     */
    private String sanitize(String s) {
        if (s == null) {
            return "-";
        }
        String value = s.replace('|', '/').replace('\r', ' ').replace('\n', ' ');
        return value.trim().isEmpty() ? "-" : value;
    }

    /** Encodes description line breaks without changing how older rows are read. */
    private String encodeDescription(String description) {
        if (description == null) return "";
        return description.replace("|", "/").replace("\\", "\\\\")
                .replace("\r", "\\r").replace("\n", "\\n");
    }

    private String decodeDescription(String description) {
        StringBuilder text = new StringBuilder();
        for (int i = 0; i < description.length(); i++) {
            char current = description.charAt(i);
            if (current == '\\' && i + 1 < description.length()) {
                char escaped = description.charAt(++i);
                if (escaped == 'r') text.append('\r');
                else if (escaped == 'n') text.append('\n');
                else text.append(escaped);
            } else {
                text.append(current);
            }
        }
        return text.toString();
    }

    /**
     * Reads a file into an array of lines. A MISSING file returns
     * an empty array (fresh start, not an error); a reading error
     * is thrown to the caller.
     */
    private String[] readLines(String fileName) throws IOException {
        Path path = Path.of(fileName);
        if (!Files.exists(path)) {
            return new String[0];
        }
        String content = Files.readString(path);
        if (content.trim().isEmpty()) {
            return new String[0];   // empty file - also a fresh start
        }
        return content.split("\r?\n");
    }
}
