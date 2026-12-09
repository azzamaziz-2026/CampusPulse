package campuspulse.manager;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.time.LocalDateTime;
import java.util.Arrays;

import campuspulse.exception.StorageFullException;
import campuspulse.model.AuditLog;
import campuspulse.model.User;

/**
 * Stores audit-trail entries in a PLAIN ARRAY with a counter (no
 * Collections - FOP rule) and persists them to data/audit_logs.txt.
 * Entries are append-only: the System Admin interface can never
 * edit or delete them.
 */
public class AuditLogManager {

    public static final int MAX_LOGS = 5000;

    private AuditLog[] logs = new AuditLog[MAX_LOGS];
    private int logCount = 0;
    private Path file;

    public AuditLogManager(Path file) {
        this.file = file;
    }

    /** Loads the persisted entries once (safe on missing file). */
    public void load() throws IOException {
        if (!Files.exists(file)) {
            return;
        }
        String[] lines = Files.readString(file, StandardCharsets.UTF_8)
                .split("\\R");
        for (int i = 0; i < lines.length; i++) {
            String line = lines[i].trim();
            if (line.isEmpty()) {
                continue;
            }
            String[] f = line.split("\\|", -1);
            if (f.length < 12) {
                continue;   // malformed line: skip, keep the rest
            }
            addLoaded(new AuditLog(f[0], f[1], f[2], f[3], f[4], f[5],
                    f[6], f[7], f[8], f[9], f[10], f[11]));
        }
    }

    private void addLoaded(AuditLog entry) {
        if (logCount >= logs.length) {
            return;   // full: keep existing history, drop newest (documented)
        }
        logs[logCount] = entry;
        logCount++;
    }

    /**
     * Records one action by the acting administrator and appends it
     * to audit_logs.txt immediately (write-through, so history
     * survives even if the app stops before the next full save).
     */
    public AuditLog record(User actor, String action, String targetType,
            String targetId, String category, String outcome,
            String description, String reason) throws IOException {
        AuditLog entry = new AuditLog(generateLogId(),
                LocalDateTime.now().withNano(0).toString(),
                actor == null ? "" : actor.getId(),
                actor == null ? "" : actor.getName(),
                actor == null ? "" : actor.getRole(),
                action, targetType, targetId, category, outcome,
                description, reason);
        addLoaded(entry);
        // write the whole file again (simple, safe, small data set)
        persist();
        return entry;
    }

    /** Rewrites audit_logs.txt from the array (atomic temp-file move). */
    public void persist() throws IOException {
        StringBuilder text = new StringBuilder();
        for (int i = 0; i < logCount; i++) {
            text.append(logs[i].getFileLine()).append(System.lineSeparator());
        }
        Path target = file.toAbsolutePath();
        if (target.getParent() != null) {
            Files.createDirectories(target.getParent());
        }
        Path temp = Files.createTempFile(target.getParent(), "audit-", ".tmp");
        try {
            Files.writeString(temp, text.toString(), StandardCharsets.UTF_8);
            Files.move(temp, target, StandardCopyOption.REPLACE_EXISTING,
                    StandardCopyOption.ATOMIC_MOVE);
        } finally {
            Files.deleteIfExists(temp);
        }
    }

    /** Next log ID, e.g. L042. */
    public String generateLogId() {
        int highest = 0;
        for (int i = 0; i < logCount; i++) {
            String id = logs[i].getLogId();
            if (id.length() >= 2 && id.charAt(0) == 'L') {
                try {
                    int value = Integer.parseInt(id.substring(1));
                    if (value > highest) {
                        highest = value;
                    }
                } catch (NumberFormatException e) {
                    // ignore unexpected formats
                }
            }
        }
        return String.format("L%03d", highest + 1);
    }

    public AuditLog[] getLogs() {
        return Arrays.copyOf(logs, logCount);
    }

    public int getLogCount() {
        return logCount;
    }

    /**
     * Newest-first view (the page shows the most recent entries at
     * the top). Returns a copy so callers cannot reorder the store.
     */
    public AuditLog[] getLogsNewestFirst() {
        AuditLog[] result = getLogs();
        for (int i = 0; i < result.length / 2; i++) {
            AuditLog swap = result[i];
            result[i] = result[result.length - 1 - i];
            result[result.length - 1 - i] = swap;
        }
        return result;
    }

    /**
     * CSV export of the entries matching the active filters, with
     * proper quoting and formula-injection protection. Generated in
     * Java so the export always matches the stored audit trail.
     */
    public String exportCsv(AuditLog[] entries) {
        StringBuilder text = new StringBuilder();
        text.append("Log ID,Timestamp,Actor ID,Actor Name,Actor Role,")
                .append("Action,Target Type,Target ID,Category,Outcome,")
                .append("Description,Reason\r\n");
        for (int i = 0; i < entries.length; i++) {
            AuditLog l = entries[i];
            String[] fields = { l.getLogId(), l.getTimestamp(),
                    l.getActorId(), l.getActorName(), l.getActorRole(),
                    l.getAction(), l.getTargetType(), l.getTargetId(),
                    l.getCategory(), l.getOutcome(), l.getDescription(),
                    l.getReason() };
            for (int j = 0; j < fields.length; j++) {
                if (j > 0) {
                    text.append(',');
                }
                text.append(csvCell(fields[j]));
            }
            text.append("\r\n");
        }
        return text.toString();
    }

    /** One CSV cell: quotes, doubled quotes, formula guard. */
    private String csvCell(String value) {
        String safe = value == null ? "" : value;
        if (!safe.isEmpty() && "=@+-".indexOf(safe.charAt(0)) >= 0) {
            safe = "'" + safe;   // spreadsheet formula injection guard
        }
        boolean needsQuotes = safe.indexOf(',') >= 0 || safe.indexOf('"') >= 0
                || safe.indexOf('\n') >= 0 || safe.indexOf('\r') >= 0;
        if (needsQuotes) {
            return '"' + safe.replace("\"", "\"\"") + '"';
        }
        return safe;
    }
}
