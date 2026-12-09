package campuspulse.model;

/**
 * A System Admin. Approves or rejects pending events, manages
 * users and clubs, and views overall statistics.
 */
public class SystemAdmin extends User {

    private final AdminPreferences preferences = new AdminPreferences();

    public SystemAdmin(String id, String name, String password) {
        super(id, name, password);
    }

    public AdminPreferences getPreferences() { return preferences; }

    @Override
    public String getRole() {
        return "SYSTEM_ADMIN";
    }

    @Override
    public String getRoleDescription() {
        return "System Admin - approve events and manage users";
    }

    @Override
    public String[] getMenuItems() {
        return new String[] {
            "Admin Panel",
            "User List",
            "Event Feed",
            "Dashboard Stats"
        };
    }

    @Override
    public boolean canApproveEvents() {
        return true;
    }

    @Override
    public boolean canManageUsers() {
        return true;
    }
}
