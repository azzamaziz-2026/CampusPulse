package campuspulse.model;

/** Account preferences and the club's public profile fields. */
public class ClubPreferences {
    private String description = "";
    private String contact = "";
    private String faculty = "";
    private String language = "en";
    private String theme = "light";
    private String backgroundMode = "gradient";
    private boolean registrations = true;
    private boolean reminders = true;
    private final StudentPreferences noticeState = new StudentPreferences();

    public void load(String[] fields) {
        if (fields.length < 13) return;
        description = fields[6];
        contact = fields[7];
        faculty = fields[8];
        language = fields[9];
        theme = fields[10];
        registrations = Boolean.parseBoolean(fields[11]);
        reminders = Boolean.parseBoolean(fields[12]);
        if (fields.length > 13) {
            readIds = fields[13];
            for (String id : fields[13].split(",")) {
                if (!id.isEmpty()) noticeState.mark(id, false);
            }
        }
        if (fields.length > 14 && AdminPreferences.isBackgroundMode(fields[14])) {
            backgroundMode = fields[14];
        }
    }

    private String readIds = "";

    public void read(String id) {
        if (noticeState.isRead(id)) return;
        noticeState.mark(id, false);
        readIds += (readIds.isEmpty() ? "" : ",") + id;
    }

    public boolean isRead(String id) { return noticeState.isRead(id); }
    public String getDescription() { return description; }
    public String getContact() { return contact; }
    public String getFaculty() { return faculty; }
    public String getLanguage() { return language; }
    public String getTheme() { return theme; }
    public String getBackgroundMode() { return backgroundMode; }
    public boolean hasRegistrations() { return registrations; }
    public boolean hasReminders() { return reminders; }

    public void setFaculty(String value) { faculty = value; }

    public void setProfile(String description, String contact) {
        this.description = description;
        this.contact = contact;
    }

    public void setSettings(String language, String theme, boolean registrations, boolean reminders, String backgroundMode) {
        this.language = language;
        this.theme = theme;
        this.backgroundMode = backgroundMode;
        this.registrations = registrations;
        this.reminders = reminders;
    }

    public String fileFields() {
        return "|" + description + "|" + contact + "|" + faculty + "|" + language + "|" + theme
                + "|" + registrations + "|" + reminders + "|" + readIds + "|" + backgroundMode;
    }
}
