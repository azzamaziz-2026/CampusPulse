package campuspulse.server;

import java.security.SecureRandom;

import campuspulse.model.User;

/**
 * Server-side session management for the Phase 6A web API.
 *
 * A login creates a session with an unpredictable token (128 random
 * bits from SecureRandom, hex-encoded). The browser only ever sees
 * the token inside an HttpOnly cookie - JavaScript cannot read it.
 * Sessions expire automatically after SESSION_LIFETIME_MINUTES and
 * are kept in a PLAIN ARRAY with a counter (FOP rule: no HashMap,
 * no ArrayList). Sessions do NOT survive a server restart, which is
 * acceptable for this project (documented in PHASE_6A_REPORT.md).
 */
public class SessionManager {

    /** How long a session stays valid after login / last use. */
    public static final int SESSION_LIFETIME_MINUTES = 60;

    /** Maximum simultaneous sessions (matches backend array limits). */
    public static final int MAX_SESSIONS = 500;

    /** Chat history cap per session (same as AIAssistant). */
    public static final int MAX_CHAT_HISTORY = 10;

    private String[] tokens = new String[MAX_SESSIONS];
    private User[] users = new User[MAX_SESSIONS];
    private long[] lastUsedMillis = new long[MAX_SESSIONS];
    private int sessionCount = 0;

    // chat history per session (parallel plain arrays + counters)
    private String[][] chatHistoryUser = new String[MAX_SESSIONS][];
    private String[][] chatHistoryAssistant = new String[MAX_SESSIONS][];
    private String[][] chatHistoryDisplay = new String[MAX_SESSIONS][];
    private int[] chatHistoryCount = new int[MAX_SESSIONS];

    private final SecureRandom random = new SecureRandom();

    /**
     * Creates a session for the logged-in user and returns the new
     * session token. Returns null if the session array is full.
     */
    public String createSession(User user) {
        if (sessionCount >= MAX_SESSIONS) {
            // reclaim expired slots first, then give up
            removeExpired();
        }
        if (sessionCount >= MAX_SESSIONS) {
            return null;
        }
        byte[] bytes = new byte[16];   // 128 random bits
        random.nextBytes(bytes);
        String token = toHex(bytes);
        tokens[sessionCount] = token;
        users[sessionCount] = user;
        lastUsedMillis[sessionCount] = System.currentTimeMillis();
        sessionCount++;
        return token;
    }

    /**
     * Returns the logged-in user for this token, or null when the
     * token is unknown, already logged out, or expired.
     */
    public User getUser(String token) {
        if (token == null || token.isEmpty()) {
            return null;
        }
        removeExpired();
        for (int i = 0; i < sessionCount; i++) {
            if (tokens[i].equals(token)) {
                lastUsedMillis[i] = System.currentTimeMillis();
                return users[i];
            }
        }
        return null;
    }

    /** Invalidates the session with this token (logout). */
    public void removeSession(String token) {
        if (token == null) {
            return;
        }
        for (int i = 0; i < sessionCount; i++) {
            if (tokens[i].equals(token)) {
                for (int j = i; j < sessionCount - 1; j++) {
                    tokens[j] = tokens[j + 1];
                    users[j] = users[j + 1];
                    lastUsedMillis[j] = lastUsedMillis[j + 1];
                    chatHistoryUser[j] = chatHistoryUser[j + 1];
                    chatHistoryAssistant[j] = chatHistoryAssistant[j + 1];
                    chatHistoryDisplay[j] = chatHistoryDisplay[j + 1];
                    chatHistoryCount[j] = chatHistoryCount[j + 1];
                }
                tokens[sessionCount - 1] = null;
                users[sessionCount - 1] = null;
                chatHistoryUser[sessionCount - 1] = null;
                chatHistoryAssistant[sessionCount - 1] = null;
                chatHistoryDisplay[sessionCount - 1] = null;
                chatHistoryCount[sessionCount - 1] = 0;
                sessionCount--;
                return;
            }
        }
    }

    /** Number of currently valid sessions (for tests/monitoring). */
    public int getSessionCount() {
        removeExpired();
        return sessionCount;
    }

    /**
     * TEST-ONLY helper (used by Phase6ATest): pretends that every
     * existing session was last used 'minutes' minutes ago, so
     * expiration can be tested without waiting in real time.
     */
    void ageAllSessions(long minutes) {
        long shift = minutes * 60L * 1000L;
        for (int i = 0; i < sessionCount; i++) {
            lastUsedMillis[i] -= shift;
        }
    }

    // ----- chat history (Ask CampusPulse, Phase 6B) -----

    /** The session's user-side chat history (exact size, may be empty). */
    public void clearChatHistory(String token) {
        int index = indexOf(token);
        if (index < 0) return;
        chatHistoryCount[index] = 0;
        chatHistoryUser[index] = null;
        chatHistoryAssistant[index] = null;
        chatHistoryDisplay[index] = null;
    }

    public String[] getChatHistoryUser(String token) {
        int i = indexOf(token);
        if (i < 0) {
            return new String[0];
        }
        String[] out = new String[chatHistoryCount[i]];
        int count = 0;
        for (int j = 0; j < chatHistoryCount[i]; j++) {
            if (chatHistoryAssistant[i][j] != null) out[count++] = chatHistoryUser[i][j];
        }
        return java.util.Arrays.copyOf(out, count);
    }

    /** The session's assistant-side chat history (exact size). */
    public String[] getChatHistoryAssistant(String token) {
        int i = indexOf(token);
        if (i < 0) {
            return new String[0];
        }
        String[] out = new String[chatHistoryCount[i]];
        int count = 0;
        for (int j = 0; j < chatHistoryCount[i]; j++) {
            if (chatHistoryAssistant[i][j] != null) out[count++] = chatHistoryAssistant[i][j];
        }
        return java.util.Arrays.copyOf(out, count);
    }

    /**
     * Stores one question/answer exchange for this session, capped at
     * MAX_CHAT_HISTORY (oldest dropped when full). Plain arrays only.
     */
    public String[] getChatHistoryDisplay(String token) {
        int i = indexOf(token);
        if (i < 0 || chatHistoryCount[i] == 0) return new String[0];
        return java.util.Arrays.copyOf(chatHistoryDisplay[i], chatHistoryCount[i]);
    }

    public void appendChatHistory(String token, String question, String answer, String display) {
        int i = indexOf(token);
        if (i < 0) {
            return;   // no session (e.g. expired meanwhile): just skip
        }
        if (chatHistoryUser[i] == null) {
            chatHistoryUser[i] = new String[MAX_CHAT_HISTORY];
            chatHistoryAssistant[i] = new String[MAX_CHAT_HISTORY];
            chatHistoryDisplay[i] = new String[MAX_CHAT_HISTORY];
        }
        int n = chatHistoryCount[i];
        if (n >= MAX_CHAT_HISTORY) {
            // shift left (drop the oldest exchange)
            for (int j = 1; j < MAX_CHAT_HISTORY; j++) {
                chatHistoryUser[i][j - 1] = chatHistoryUser[i][j];
                chatHistoryAssistant[i][j - 1] = chatHistoryAssistant[i][j];
                chatHistoryDisplay[i][j - 1] = chatHistoryDisplay[i][j];
            }
            n = MAX_CHAT_HISTORY - 1;
        }
        chatHistoryUser[i][n] = question;
        chatHistoryAssistant[i][n] = answer;
        chatHistoryDisplay[i][n] = display;
        chatHistoryCount[i] = n + 1;
    }

    /** Index of the session with this token, or -1. */
    private int indexOf(String token) {
        if (token == null || token.isEmpty()) {
            return -1;
        }
        for (int i = 0; i < sessionCount; i++) {
            if (tokens[i].equals(token)) {
                return i;
            }
        }
        return -1;
    }

    /** Deletes every session whose lifetime has passed. */
    private void removeExpired() {
        long cutoff = System.currentTimeMillis()
                - SESSION_LIFETIME_MINUTES * 60L * 1000L;
        for (int i = 0; i < sessionCount; i++) {
            if (lastUsedMillis[i] < cutoff) {
                for (int j = i; j < sessionCount - 1; j++) {
                    tokens[j] = tokens[j + 1];
                    users[j] = users[j + 1];
                    lastUsedMillis[j] = lastUsedMillis[j + 1];
                    chatHistoryUser[j] = chatHistoryUser[j + 1];
                    chatHistoryAssistant[j] = chatHistoryAssistant[j + 1];
                    chatHistoryDisplay[j] = chatHistoryDisplay[j + 1];
                    chatHistoryCount[j] = chatHistoryCount[j + 1];
                }
                tokens[sessionCount - 1] = null;
                users[sessionCount - 1] = null;
                chatHistoryUser[sessionCount - 1] = null;
                chatHistoryAssistant[sessionCount - 1] = null;
                chatHistoryDisplay[sessionCount - 1] = null;
                chatHistoryCount[sessionCount - 1] = 0;
                sessionCount--;
                i--;   // re-check this slot after the shift
            }
        }
    }

    /** Lowercase hex encoding of random bytes (first-year simple). */
    private static String toHex(byte[] bytes) {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < bytes.length; i++) {
            int value = bytes[i] & 0xFF;
            sb.append(Character.forDigit(value >>> 4, 16));
            sb.append(Character.forDigit(value & 0xF, 16));
        }
        return sb.toString();
    }
}
