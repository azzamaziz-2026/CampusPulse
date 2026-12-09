package campuspulse.model;

/**
 * Parent class for all users of CampusPulse (abstract - you can
 * never create a "plain" User, only a Student, ClubAdmin or
 * SystemAdmin).
 *
 * The subclasses override getRole(), getRoleDescription() and
 * getMenuItems() - that is our INHERITANCE + POLYMORPHISM
 * requirement from the FOP brief.
 */
public abstract class User {

    private String id;        // e.g. S001, C001, A001
    private String name;      // full name
    private String password;  // login password (plain text per the project plan)
    private String email;     // e.g. user@siswa.um.edu.my ("" when not set)
    // ---- System Admin module v2 account security flags ----
    // suspended accounts cannot log in or continue any operation
    private boolean suspended = false;
    private String suspensionReason = "";
    private String suspendedOn = "";
    // set by an admin password reset: the user MUST pick a new
    // password at the next login before using normal features
    private boolean mustChangePassword = false;

    public User(String id, String name, String password) {
        this(id, name, password, "");
    }

    /** Full constructor used by the web registration feature. */
    public User(String id, String name, String password, String email) {
        this.id = id;
        this.name = name;
        this.password = password;
        this.email = email == null ? "" : email.trim().toLowerCase();
    }

    // ----- simple getters and setters -----

    public String getId() {
        return id;
    }

    public void setId(String id) {
        this.id = id;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public String getPassword() {
        return password;
    }

    public void setPassword(String password) {
        this.password = password;
    }

    /** The user's UM email, or "" when the account has no email. */
    public String getEmail() {
        return email;
    }

    public void setEmail(String email) {
        this.email = email == null ? "" : email.trim().toLowerCase();
    }

    // ----- account security (System Admin module v2) -----

    public boolean isSuspended() { return suspended; }
    public String getSuspensionReason() { return suspensionReason; }
    public String getSuspendedOn() { return suspendedOn; }

    public void suspend(String reason, String date) {
        this.suspended = true;
        this.suspensionReason = reason == null ? "" : reason;
        this.suspendedOn = date == null ? "" : date;
    }

    public void reactivate() {
        this.suspended = false;
        this.suspensionReason = "";
        this.suspendedOn = "";
    }

    public boolean mustChangePassword() { return mustChangePassword; }
    public void setMustChangePassword(boolean value) {
        this.mustChangePassword = value;
    }

    /**
     * True when the login text matches this user's email.
     * An account without an email never matches (rule BR-11.4).
     */
    public boolean matchesEmail(String loginText) {
        if (email == null || email.isEmpty()
                || loginText == null || loginText.trim().isEmpty()) {
            return false;
        }
        return email.equals(loginText.trim().toLowerCase());
    }

    // ----- abstract methods: every subclass must provide these -----

    /** "STUDENT", "CLUB_ADMIN" or "SYSTEM_ADMIN". */
    public abstract String getRole();

    /** A human-readable description shown in menus and reports. */
    public abstract String getRoleDescription();

    /** The menu items this user sees after login (polymorphism:
     *  the same call gives a different menu for each role). */
    public abstract String[] getMenuItems();

    // ----- permission checks (overridden only where true) -----

    /** True only for Club Admins. */
    public boolean canCreateEvents() {
        return false;
    }

    /** True only for System Admins. */
    public boolean canApproveEvents() {
        return false;
    }

    /** True only for System Admins. */
    public boolean canManageUsers() {
        return false;
    }

    /** True if this user can see the student view of events. */
    public boolean canViewEvents() {
        return true;   // all three roles can view events
    }
}
