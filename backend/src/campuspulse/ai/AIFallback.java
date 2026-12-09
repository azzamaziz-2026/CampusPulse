package campuspulse.ai;

/**
 * Rule-based (keyword) fallback for when the AI is unavailable
 * (AIServiceException) or its reply is malformed
 * (AIResponseException). The app keeps working - it just fills
 * what it can with simple keyword matching, and the club admin
 * completes the rest manually (BUSINESS_RULES.md AI rule 5).
 */
public class AIFallback {

    /**
     * Guesses a category from keywords in the text (English, Malay,
     * Manglish). Returns "Workshop" when nothing matches - the admin
     * can always change it in the form.
     */
    public static String guessCategory(String text) {
        String t = " " + text.toLowerCase() + " ";
        if (containsAny(t, "pertandingan", "hackathon", "competition",
                "comp", "tournament", "lawan", "juara", "prize", "hadiah")) {
            return "Competition";
        }
        if (containsAny(t, "workshop", "bengkel", "kelas", "class",
                "tutorial", "learn", "belajar", "coding night")) {
            return "Workshop";
        }
        if (containsAny(t, "talk", "syarahan", "ceramah", "seminar",
                "kuliah", "lecture", "academic", "akademik", "forum")) {
            return "Academic Talk";
        }
        if (containsAny(t, "sports", "sukan", "futsal", "badminton",
                " bola ", "football", "basketball", "netball", "run",
                "marathon", "lari", "jogathon")) {
            return "Sports";
        }
        if (containsAny(t, "career", "kerjaya", "job", "resume", "cv",
                "intern", "internship", "interview", "career fair")) {
            return "Career";
        }
        if (containsAny(t, "volunteer", "volunteering", "sukarela",
                "community", "komuniti", "charity", " CSR ", "gotong-royong")) {
            return "Volunteering";
        }
        // club gatherings and everything else
        return "Club Activity";
    }

    /** True when the text contains any of the keywords. */
    private static boolean containsAny(String text, String... keywords) {
        for (int i = 0; i < keywords.length; i++) {
            if (text.contains(keywords[i])) {
                return true;
            }
        }
        return false;
    }

    /**
     * Rule-based ANNOUNCEMENT EXTRACTOR fallback: used when the ILMU API
     * is unavailable (AIServiceException) or its reply is malformed
     * (AIResponseException). Fills only what the text clearly supports
     * (date, time, venue hint, category, capacity, fee, deadline); every
     * unsupported field stays EMPTY - we never guess. The result is
     * flagged fromFallback=true so the Create Event form can tell the
     * admin that keyword extraction was used and manual completion is
     * needed. As always, this is a DRAFT: nothing is created or approved.
     */
    public static AIResult extractAnnouncement(String announcement) {
        AIResult r = new AIResult();
        r.setFromFallback(true);
        if (announcement == null || announcement.trim().isEmpty()) {
            return r;   // nothing to work with
        }
        String text = announcement.trim();

        // --- date: first dd/mm, d/m, dd/mm/yyyy or d/m/yyyy pattern ---
        r.setDate(findDate(text));

        // --- time: look for an hour mention near "am"/"pm" ---
        r.setTime(findTime(text));

        // --- category: keyword matching over the whole text ---
        r.setCategory(guessCategory(text));

        // --- venue: "kat/at/di/venue: <Place>" up to the next separator ---
        r.setVenue(findAfterKeyword(text, "venue:", "venue ", "kat ", " at ", " di "));

        // --- capacity: number before "pax"/"orang"/"people"/"seats" ---
        r.setCapacity(findNumberBeforeKeyword(text, "pax", " orang",
                " people", " seats", " participants"));

        // --- fee: "free" -> 0, or RM<number> / RM <number> ---
        String lower = " " + text.toLowerCase() + " ";
        if (lower.contains("free") || lower.contains("percuma")) {
            r.setFee("0");
        } else {
            String rm = findRm(text);
            if (!rm.isEmpty()) {
                r.setFee(rm);
            }
        }

        // --- deadline: date after "by"/"sebelum"/"before"/"daftar" ---
        r.setDeadline(findDeadlineDate(text));

        return r;
    }

    /**
     * Finds an hour in the text: "8pm", "8.30pm", "8:30pm", "8 malam",
     * "8 pagi", "20:00". Returns "" when nothing recognisable is found.
     */
    static String findTime(String text) {
        String t = text.toLowerCase();
        for (int i = 0; i < t.length(); i++) {
            if (!Character.isDigit(t.charAt(i))) {
                continue;
            }
            // collect the digits (1 or 2) of the hour
            int hourEnd = i + 1;
            if (hourEnd < t.length() && Character.isDigit(t.charAt(hourEnd))) {
                hourEnd++;
            }
            int hour = Integer.parseInt(t.substring(i, hourEnd));
            // optional :mm or .mm minutes
            String minutes = "00";
            int afterHour = hourEnd;
            if (afterHour + 2 < t.length()
                    && (t.charAt(afterHour) == ':' || t.charAt(afterHour) == '.')
                    && Character.isDigit(t.charAt(afterHour + 1))
                    && Character.isDigit(t.charAt(afterHour + 2))) {
                minutes = t.substring(afterHour + 1, afterHour + 3);
                afterHour = afterHour + 3;
            }
            // what follows decides 12h vs 24h
            String rest = t.substring(afterHour).trim();
            if (rest.startsWith("pm") || rest.startsWith("malam")) {
                int h24 = (hour == 12) ? 12 : hour + 12;
                return pad2(h24) + ":" + minutes;
            }
            if (rest.startsWith("am") || rest.startsWith("pagi")) {
                int h24 = (hour == 12) ? 0 : hour;
                return pad2(h24) + ":" + minutes;
            }
            if (rest.startsWith("petang")) {
                int h24 = (hour == 12) ? 12 : hour + 12;
                return pad2(h24) + ":" + minutes;
            }
            // 24-hour style: two digits followed by ':' and two digits
            if (hourEnd - i == 2 && afterHour < t.length()
                    && t.charAt(afterHour) == ':'
                    && afterHour + 2 < t.length()
                    && Character.isDigit(t.charAt(afterHour + 1))
                    && Character.isDigit(t.charAt(afterHour + 2))
                    && hour >= 0 && hour <= 23) {
                return t.substring(i, afterHour + 3);
            }
        }
        return "";
    }

    /** "7" -> "07" (24-hour display needs two digits). */
    private static String pad2(int h) {
        if (h < 10) {
            return "0" + h;
        }
        return "" + h;
    }

    /**
     * Finds the text after one of the venue keywords ("kat DK1",
     * "at BK1", "di Dewan", "venue: DK5") up to the next separator
     * (comma, full stop, newline, '!!' or the end). Returns "" when no
     * keyword is found. Only reasonably short pieces are accepted as
     * venues, so a keyword followed by a long sentence is ignored.
     */
    static String findAfterKeyword(String text, String... keywords) {
        String trimmed = text.trim();
        String lower = " " + trimmed.toLowerCase() + " ";
        for (int k = 0; k < keywords.length; k++) {
            String keyword = keywords[k].toLowerCase();
            int at = lower.indexOf(keyword);
            if (at < 0) {
                continue;
            }
            // lower has ONE extra leading space, so positions in lower map
            // to positions in trimmed minus... actually lower[i] equals
            // trimmed[i - 1]. Work in lower consistently and convert once.
            int start = at + keyword.length();
            while (start < lower.length() && lower.charAt(start) == ' ') {
                start++;
            }
            int end = start;
            while (end < lower.length()) {
                char c = lower.charAt(end);
                if (c == ',' || c == '.' || c == '!' || c == '\n') {
                    break;
                }
                if (c == ' ' && end + 1 < lower.length()
                        && lower.charAt(end + 1) == '!') {
                    break;   // stop before "!!"
                }
                end++;
            }
            // map lower positions back to trimmed positions (offset 1)
            String piece = trimmed.substring(
                    Math.max(0, Math.min(start - 1, trimmed.length())),
                    Math.max(0, Math.min(end - 1, trimmed.length()))).trim();
            if (!piece.isEmpty() && piece.length() <= 40
                    && !piece.equals("!") && !piece.equals(".")) {
                return piece;
            }
        }
        return "";
    }

    /**
     * Finds a number that appears just before a size keyword
     * ("60 pax", "50 orang", "100 people"). Returns "" when absent.
     */
    static String findNumberBeforeKeyword(String text, String... keywords) {
        String lower = " " + text.toLowerCase() + " ";
        for (int k = 0; k < keywords.length; k++) {
            int at = lower.indexOf(keywords[k]);
            if (at <= 0) {
                continue;
            }
            // walk backwards over spaces
            int end = at - 1;
            while (end >= 0 && lower.charAt(end) == ' ') {
                end--;
            }
            // walk backwards over digits
            int start = end;
            while (start >= 0 && Character.isDigit(lower.charAt(start))) {
                start--;
            }
            if (start < end) {
                return lower.substring(start + 1, end + 1).trim();
            }
        }
        return "";
    }

    /**
     * Finds "RM15", "RM 15", "rm15.50" in the text. Returns just the
     * number (e.g. "15" or "15.50"), or "" when absent.
     */
    static String findRm(String text) {
        String t = text.toLowerCase();
        int at = t.indexOf("rm");
        if (at < 0) {
            return "";
        }
        int i = at + 2;
        while (i < t.length() && t.charAt(i) == ' ') {
            i++;
        }
        int start = i;
        while (i < t.length()
                && (Character.isDigit(t.charAt(i)) || t.charAt(i) == '.')) {
            i++;
        }
        if (i > start) {
            return t.substring(start, i);
        }
        return "";
    }

    /**
     * Finds a registration-deadline date: a date pattern appearing after
     * "by", "sebelum", "before", "daftar" or "register" (scanning the
     * WHOLE rest of the text, because the deadline date can be a few
     * words after the marker, e.g. "daftar sebelum Wed 10/12"). Returns
     * "" when no such date follows those words.
     */
    static String findDeadlineDate(String text) {
        String trimmed = text.trim();
        String lower = " " + trimmed.toLowerCase() + " ";
        String[] markers = {"sebelum", "before", " daftar", " register", " by "};
        // earliest marker position in the text
        int best = -1;
        String bestMarker = "";
        for (int m = 0; m < markers.length; m++) {
            int at = lower.indexOf(markers[m]);
            if (at >= 0 && (best < 0 || at < best)) {
                best = at;
                bestMarker = markers[m];
            }
        }
        if (best < 0) {
            return "";
        }
        // search the rest of the text after the marker for a date
        int from = Math.min(best + bestMarker.length(), trimmed.length());
        String rest = trimmed.substring(from);
        return findDate(rest);
    }

    /**
     * CHATBOT FALLBACK: when GLM is unavailable, answers a question by
     * keyword-searching the given (already authorised) events - the same
     * matching the AI prompt would have used. Returns matching events
     * as plain text lines, prefixed with a clear notice that the AI
     * chatbot is unavailable and basic search results are shown. Never
     * invents events; never sees private data (the caller passes only
     * approved public fields).
     */
    public static String searchAnswer(String question,
                                      campuspulse.model.Event[] contextEvents) {
        return searchAnswer(question, contextEvents, null);
    }

    /**
     * Same as above with optional seats-left data (aligned to the
     * events array) so the basic results can show real availability.
     */
    public static String searchAnswer(String question,
                                      campuspulse.model.Event[] contextEvents,
                                      int[] seatsLeft) {
        StringBuilder out = new StringBuilder();
        out.append("(AI chatbot is temporarily unavailable - showing basic ")
                .append("search results instead)\n");
        // split the question into words (simple split on spaces)
        String[] words = question.toLowerCase().split("\\W+");
        int shown = 0;
        if (contextEvents != null) {
            for (int i = 0; i < contextEvents.length && shown < 5; i++) {
                campuspulse.model.Event e = contextEvents[i];
                if (eventMatches(e, words)) {
                    if (shown > 0) {
                        out.append("\n");
                    }
                    out.append("- ").append(e.getTitle())
                            .append(" (organiser: ").append(e.getClub())
                            .append(", ").append(e.getDate())
                            .append(" ").append(e.getTime())
                            .append(", ").append(e.getVenue())
                            .append(", ").append(e.getCategory())
                            .append(", fee: ").append(e.getFeeDisplay());
                    if (seatsLeft != null && i < seatsLeft.length) {
                        out.append(", seats left: ").append(seatsLeft[i]);
                    }
                    out.append(", register by ").append(e.getDeadline())
                            .append(")");
                    shown++;
                }
            }
        }
        if (shown == 0) {
            out.append("No matching events found in your event list. ");
            out.append("Try other keywords or check the Event Feed.");
        }
        return out.toString();
    }

    /**
     * True when any question word (length >= 3, ignoring tiny words)
     * appears in the event's title, description, venue or category.
     */
    private static boolean eventMatches(campuspulse.model.Event e, String[] words) {
        String hay = (e.getTitle() + " " + e.getDescription() + " "
                + e.getVenue() + " " + e.getCategory()).toLowerCase();
        for (int i = 0; i < words.length; i++) {
            String w = words[i];
            if (w.length() >= 3 && !isStopWord(w) && hay.contains(w)) {
                return true;
            }
        }
        return false;
    }

    /** Tiny words that match everything - not useful for searching. */
    private static boolean isStopWord(String w) {
        return w.equals("the") || w.equals("and") || w.equals("any")
                || w.equals("are") || w.equals("for") || w.equals("this")
                || w.equals("that") || w.equals("when") || w.equals("what")
                || w.equals("where") || w.equals("which") || w.equals("who")
                || w.equals("how") || w.equals("event") || w.equals("events")
                || w.equals("coming") || w.equals("up") || w.equals("there");
    }

    /**
     * WEEKLY SUMMARY FALLBACK: builds the briefing with plain Java from
     * the caller-provided next-7-days approved events (actual stored
     * data, nothing invented). One line per event plus a total count.
     */
    public static String weeklySummary(campuspulse.model.Event[] eventsNext7Days) {
        StringBuilder out = new StringBuilder();
        int n = eventsNext7Days == null ? 0 : eventsNext7Days.length;
        out.append("(AI summary unavailable - basic summary)\n");
        out.append(n).append(n == 1 ? " event" : " events")
                .append(" in the next 7 days:\n");
        int limit = Math.min(n, 10);
        for (int i = 0; i < limit; i++) {
            campuspulse.model.Event e = eventsNext7Days[i];
            out.append("- ").append(e.getTitle())
                    .append(" (").append(e.getDate())
                    .append(" ").append(e.getTime())
                    .append(", ").append(e.getVenue())
                    .append(", ").append(e.getCategory())
                    .append(", register by ").append(e.getDeadline())
                    .append(")\n");
        }
        return out.toString();
    }

    /**
     * Finds a dd/mm, d/m, dd/mm/yyyy or d/m/yyyy date in messy text,
     * using a simple character-by-character scan (first-year friendly,
     * no regex). Returns "" when no date pattern is found.
     */
    public static String findDate(String text) {
        if (text == null) {
            return "";
        }
        for (int i = 0; i < text.length(); i++) {
            // a date starts with 1 or 2 digits followed by '/'
            if (!isDigit(text.charAt(i))) {
                continue;
            }
            int dayEnd = i + 1;
            if (dayEnd < text.length() && isDigit(text.charAt(dayEnd))) {
                dayEnd++;
            }
            if (dayEnd >= text.length() || text.charAt(dayEnd) != '/') {
                continue;
            }
            int day = numberAt(text, i, dayEnd);
            int monthStart = dayEnd + 1;
            if (monthStart >= text.length()
                    || !isDigit(text.charAt(monthStart))) {
                continue;
            }
            int monthEnd = monthStart + 1;
            if (monthEnd < text.length() && isDigit(text.charAt(monthEnd))) {
                monthEnd++;
            }
            int month = numberAt(text, monthStart, monthEnd);
            if (day >= 1 && day <= 31 && month >= 1 && month <= 12) {
                // optionally take a /yyyy (4 digits)
                int yearEnd = monthEnd;
                if (yearEnd < text.length() && text.charAt(yearEnd) == '/'
                        && yearEnd + 1 < text.length()
                        && isDigit(text.charAt(yearEnd + 1))) {
                    yearEnd = yearEnd + 1;
                    while (yearEnd < text.length()
                            && isDigit(text.charAt(yearEnd))
                            && yearEnd < monthEnd + 5) {
                        yearEnd++;
                    }
                }
                return text.substring(i, yearEnd);
            }
        }
        return "";
    }

    private static boolean isDigit(char c) {
        return c >= '0' && c <= '9';
    }

    /** Reads the number between positions start (inclusive) and end. */
    private static int numberAt(String text, int start, int end) {
        int value = 0;
        for (int i = start; i < end; i++) {
            value = value * 10 + (text.charAt(i) - '0');
        }
        return value;
    }
}
