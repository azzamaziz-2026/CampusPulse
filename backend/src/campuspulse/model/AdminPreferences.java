package campuspulse.model;

import campuspulse.exception.InvalidEventDataException;

/**
 * Per-administrator settings for the System Admin module:
 * language, theme, reduce-motion and notification preferences.
 * Stored as extra "|" fields on the SYS line in users.txt.
 */
public class AdminPreferences {

    public static final String[] KEYS = {
        "language", "theme", "reduceMotion",
        "notifySubmissions", "notifyPendingReminders", "notifyUsers", "backgroundMode"
    };

    // Language, theme, motion and notification flags, then background mode.
    private final String[] values = { "en", "light", "false", "true", "true", "false", "gradient" };
    // read/dismissed admin notification IDs ("R"+id / "D"+id)
    private final String[] seen = new String[6000];
    private int seenCount;
    // profile fields shown on the Admin Profile page
    private String department = "";
    private String bio = "";

    public String get(int index) { return values[index]; }
    public String getLanguage() { return values[0]; }
    public String getTheme() { return values[1]; }
    public boolean hasReduceMotion() { return Boolean.parseBoolean(values[2]); }
    public boolean hasNotifySubmissions() { return Boolean.parseBoolean(values[3]); }
    public boolean hasNotifyPendingReminders() { return Boolean.parseBoolean(values[4]); }
    public boolean hasNotifyUsers() { return Boolean.parseBoolean(values[5]); }

    public static boolean isBackgroundMode(String value) {
        return "gradient".equals(value) || "solid".equals(value);
    }

    public String getDepartment() { return department; }
    public void setDepartment(String value) { department = value == null ? "" : value; }
    public String getBio() { return bio; }
    public void setBio(String value) { bio = value == null ? "" : value; }

    /** Validates and applies changed settings (null = unchanged). */
    public void update(String[] changes) throws InvalidEventDataException {
        for (int i = 0; i < changes.length && i < KEYS.length; i++) {
            String value = changes[i];
            if (value == null) continue;
            boolean valid = switch (i) {
                case 0 -> value.equals("en") || value.equals("ms");
                case 1 -> value.equals("light") || value.equals("dark");
                case 6 -> isBackgroundMode(value);
                default -> value.equals("true") || value.equals("false");
            };
            if (!valid) {
                throw new InvalidEventDataException("Invalid value for " + KEYS[i]);
            }
        }
        for (int i = 0; i < changes.length && i < values.length; i++) {
            if (changes[i] != null) values[i] = changes[i];
        }
    }

    // ----- notification read/dismiss state (same pattern as
    //       StudentPreferences, plain arrays only) -----

    private int indexOf(String id) {
        for (int i = 0; i < seenCount; i++) {
            if (seen[i].substring(1).equals(id)) return i;
        }
        return -1;
    }

    public boolean isRead(String id) { return indexOf(id) >= 0; }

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

    /** The extra users.txt fields (settings + read state + profile). */
    public String fileFields() {
        StringBuilder result = new StringBuilder();
        for (int i = 0; i < 6; i++) result.append("|").append(values[i]);
        result.append("|");
        for (int i = 0; i < seenCount; i++) {
            if (i > 0) result.append(',');
            result.append(seen[i]);
        }
        return result.append("|").append(department.replace('|', '/'))
                .append("|").append(bio.replace('|', '/'))
                .append("|").append(values[6]).toString();
    }

    /** Parses the extra users.txt fields (old 6-field lines keep defaults). */
    public void load(String[] fields) {
        if (fields.length < 8) return;
        for (int i = 0; i < 6 && i + 6 < fields.length; i++) {
            String value = fields[i + 6];
            if (value != null && !value.isEmpty()) values[i] = value;
        }
        if (fields.length > 12) {
            String state = fields[12];
            if (state != null) {
                for (String entry : state.split(",")) {
                    if (entry.length() > 1) mark(entry.substring(1), entry.startsWith("D"));
                }
            }
        }
        if (fields.length > 13) department = fields[13];
        if (fields.length > 14) bio = fields[14];
        if (fields.length > 15 && isBackgroundMode(fields[15])) values[6] = fields[15];
    }
}
