package campuspulse.model;

/**
 * One immutable audit-trail entry (System Admin module v2).
 * Records who did what to which record, when, and why.
 * Stored in data/audit_logs.txt by FileManager.
 */
public class AuditLog {

    // categories used by the System Audit Log page filters
    public static final String[] CATEGORIES = {
        "MODERATION", "USERS", "CLUBS", "SECURITY", "PROFILE"
    };

    private final String logId;      // e.g. L001
    private final String timestamp;  // ISO local date-time string
    private final String actorId;    // e.g. A001
    private final String actorName;  // display name at action time
    private final String actorRole;  // SYSTEM_ADMIN
    private final String action;     // e.g. EVENT_APPROVED
    private final String targetType; // EVENT / USER / CLUB / SETTING
    private final String targetId;   // e.g. E005
    private final String category;   // one of CATEGORIES
    private final String outcome;    // SUCCESS / FAILURE
    private final String description;
    private final String reason;     // moderation reason ("" otherwise)

    public AuditLog(String logId, String timestamp, String actorId,
            String actorName, String actorRole, String action,
            String targetType, String targetId, String category,
            String outcome, String description, String reason) {
        this.logId = logId;
        this.timestamp = timestamp;
        this.actorId = actorId;
        this.actorName = actorName;
        this.actorRole = actorRole;
        this.action = action;
        this.targetType = targetType;
        this.targetId = targetId;
        this.category = category;
        this.outcome = outcome;
        this.description = description;
        this.reason = reason == null ? "" : reason;
    }

    public String getLogId() { return logId; }
    public String getTimestamp() { return timestamp; }
    public String getActorId() { return actorId; }
    public String getActorName() { return actorName; }
    public String getActorRole() { return actorRole; }
    public String getAction() { return action; }
    public String getTargetType() { return targetType; }
    public String getTargetId() { return targetId; }
    public String getCategory() { return category; }
    public String getOutcome() { return outcome; }
    public String getDescription() { return description; }
    public String getReason() { return reason; }

    /** The audit_logs.txt line: 12 '|'-separated fields. */
    public String getFileLine() {
        return logId + "|" + safe(timestamp) + "|" + safe(actorId) + "|"
                + safe(actorName) + "|" + safe(actorRole) + "|" + safe(action)
                + "|" + safe(targetType) + "|" + safe(targetId) + "|"
                + safe(category) + "|" + safe(outcome) + "|"
                + safe(description) + "|" + safe(reason);
    }

    private static String safe(String value) {
        return value == null ? "" : value.replace('|', '/').replace('\r', ' ').replace('\n', ' ');
    }
}
