package campuspulse.model;

import campuspulse.exception.InvalidEventDataException;

/** Optional account columns appended to the original student record. */
public class StudentPreferences {
    public static final String[] KEYS = { "major", "faculty", "matric", "language", "theme",
        "reminder", "eventReminders", "registrationUpdates", "eventUpdates", "backgroundMode" };
    private final String[] values = { "", "", "", "en", "light", "1D", "true", "true", "true", "gradient" };
    private final String[] seen = new String[6000];
    private int seenCount;
    public static final String NOT_STARTED = "NOT_STARTED";
    public static final String COMPLETED = "COMPLETED";
    public static final String SKIPPED = "SKIPPED";
    private String onboardingStatus = NOT_STARTED;
    private String appExperience = "";

    public String getOnboardingStatus() { return onboardingStatus; }
    public String getAppExperience() { return appExperience; }

    public void setOnboarding(String status, String experience) {
        onboardingStatus = status;
        appExperience = experience;
    }

    public static String suggestedMatric(String email) {
        if (email == null || !email.matches("(?i)[US][0-9]{7}@siswa\\.um\\.edu\\.my")) return "";
        return email.substring(0, 8).toUpperCase(java.util.Locale.ROOT);
    }

    public static boolean validMatric(String value) {
        // Admit other cohort formats entered by hand, including numeric IDs.
        return value != null && value.trim().matches("(?i)[A-Z]{0,4}[0-9]{6,12}");
    }

    public static String[] academicErrors(String faculty, String major, String matric) {
        return new String[] {
            academicError(faculty, "Faculty"),
            academicError(major, "Major or academic programme"),
            validMatric(matric) ? "" : "Enter a valid Universiti Malaya matric number (e.g. U2104821)."
        };
    }

    private static String academicError(String value, String label) {
        if (value == null || value.isBlank()) return label + " cannot be blank.";
        if (value.length() > 120 || value.matches("(?s).*[\\r\\n].*")) {
            return label + " must be a single line of at most 120 characters.";
        }
        return "";
    }

    public String getTheme() { return values[4]; }

    public String get(int index) { return values[index]; }

    public void load(String[] fields) {
        // values[] now holds 10 entries, but backgroundMode is stored
        // at the END of the line (after app experience) so older
        // files keep their exact field positions. Load the original
        // nine from their historical positions, then backgroundMode.
        for (int i = 0; i < 9 && i + 6 < fields.length; i++) values[i] = fields[i + 6];
        // backgroundMode: field 18 ("solid"/"gradient"); empty means
        // gradient (the V3 default appearance)
        if (fields.length > 18) {
            if (fields[18].equals("solid")) values[9] = "solid";
            else if (fields[18].equals("gradient") || fields[18].isEmpty()) values[9] = "gradient";
        }
        if (fields.length > 16 && (COMPLETED.equals(fields[16]) || SKIPPED.equals(fields[16]))) {
            onboardingStatus = fields[16];
        }
        if (fields.length > 17 && ("NEW".equals(fields[17]) || "RETURNING".equals(fields[17]))) {
            appExperience = fields[17];
        }
        if (fields.length > 15) {
            for (String entry : fields[15].split(",")) {
                if (entry.length() > 1) mark(entry.substring(1), entry.startsWith("D"));
            }
        }
    }

    public String fileFields() {
        StringBuilder result = new StringBuilder("|");
        for (int i = 0; i < 9; i++) {
            if (i > 0) result.append('|');
            result.append(values[i]);
        }
        result.append('|');
        for (int i = 0; i < seenCount; i++) {
            if (i > 0) result.append(',');
            result.append(seen[i]);
        }
        return result.append("|").append(onboardingStatus).append("|")
                .append(appExperience).append("|")
                .append(values[9].isEmpty() ? "gradient" : values[9]).toString();
    }

    public void update(String[] changes) throws InvalidEventDataException {
        for (int i = 0; i < changes.length; i++) {
            String value = changes[i];
            if (value == null) continue;
            boolean valid = switch (i) {
                case 3 -> value.equals("en") || value.equals("ms");
                case 4 -> value.equals("light") || value.equals("dark");
                case 5 -> Registration.isValidReminder(value);
                case 6, 7, 8 -> value.equals("true") || value.equals("false");
                case 9 -> value.equals("solid") || value.equals("gradient");
                default -> value.length() <= 120 && !value.matches("(?s).*[\r\n].*");
            };
            if (!valid) throw new InvalidEventDataException("Invalid value for " + KEYS[i]);
        }
        for (int i = 0; i < changes.length; i++) {
            if (changes[i] != null) values[i] = changes[i].trim().replace('|', '/');
        }
    }

    private int indexOf(String id) {
        for (int i = 0; i < seenCount; i++) {
            if (seen[i].substring(1).equals(id)) return i;
        }
        return -1;
    }

    public boolean isRead(String id) { return indexOf(id) >= 0; }

    public boolean isDismissed(String id) {
        int index = indexOf(id);
        return index >= 0 && seen[index].startsWith("D");
    }

    public void mark(String id, boolean dismiss) {
        int index = indexOf(id);
        if (index >= 0) {
            if (dismiss) seen[index] = "D" + id;
            return;
        }
        if (seenCount == seen.length) {
            for (int i = 1; i < seenCount; i++) seen[i - 1] = seen[i];
            seenCount--;
        }
        seen[seenCount++] = (dismiss ? "D" : "R") + id;
    }
}
