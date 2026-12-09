package campuspulse.manager;

import java.time.LocalDate;

import campuspulse.exception.InvalidEventDataException;
import campuspulse.exception.StorageFullException;
import campuspulse.exception.UnauthorizedActionException;
import campuspulse.exception.EventNotFoundException;
import campuspulse.model.ClubAdmin;
import campuspulse.model.Event;
import campuspulse.model.Student;
import campuspulse.model.User;

/**
 * Stores all events in a PLAIN ARRAY with a counter (no Collections)
 * and implements the event rules: creating, editing, deleting,
 * approving/rejecting, searching, filtering and sorting.
 */
public class EventManager {

    public static final int MAX_EVENTS = 500;

    private Event[] events = new Event[MAX_EVENTS];
    private int eventCount = 0;

    // ----- adding / deleting (the plan's example code) -----

    public void addEvent(Event e) throws StorageFullException {
        if (eventCount >= events.length) {
            throw new StorageFullException("Maximum " + MAX_EVENTS + " events reached");
        }
        events[eventCount] = e;
        eventCount++;
    }

    public void deleteEvent(String id) throws EventNotFoundException {
        for (int i = 0; i < eventCount; i++) {
            if (events[i].getId().equals(id)) {
                for (int j = i; j < eventCount - 1; j++) {
                    events[j] = events[j + 1];   // shift left
                }
                events[eventCount - 1] = null;
                eventCount--;
                return;
            }
        }
        throw new EventNotFoundException("No event with ID " + id);
    }

    /**
     * Adds an event created by a user. Enforces: only a Club Admin
     * can create events, only for their own club, the data must be
     * valid, and events are published immediately.
     * Returns the event so the caller can show it.
     */
    public Event createEvent(User actingUser, Event e)
            throws UnauthorizedActionException, InvalidEventDataException,
            StorageFullException {
        if (!(actingUser instanceof ClubAdmin)) {
            throw new UnauthorizedActionException(
                    "Only a Club Admin can create events");
        }
        ClubAdmin admin = (ClubAdmin) actingUser;
        // The club is forced from the admin's profile, not from the form,
        // so an admin can never create an event for another club.
        e.setClub(admin.getClub());
        e.validateCommonData();
        e.setStatus(Event.STATUS_APPROVED);
        addEvent(e);
        return e;
    }

    /**
     * Phase 8: a Student submits an INDEPENDENT event request for
     * System Admin review (BUSINESS_RULES.md 2a). The event is
     * stored as PENDING with club = INDEPENDENT and the student's
     * ID recorded as submitter - visible only to that student and
     * to System Admins until approved.
     */
    public Event submitEventRequest(User actingUser, Event e)
            throws UnauthorizedActionException, InvalidEventDataException,
            StorageFullException {
        if (!(actingUser instanceof Student)) {
            throw new UnauthorizedActionException(
                    "Only a Student can submit independent event requests");
        }
        e.setClub(Event.INDEPENDENT);
        e.setSubmitterId(actingUser.getId());
        e.validateCommonData();
        e.setStatus(Event.STATUS_PENDING);
        addEvent(e);
        return e;
    }

    /**
     * Phase 8: the requests a student submitted (their independent
     * PENDING/REJECTED/APPROVED events), exact-size array.
     */
    public Event[] getRequestsByStudent(String studentId) {
        int count = 0;
        for (int i = 0; i < eventCount; i++) {
            if (events[i].getSubmitterId().equals(studentId)) {
                count++;
            }
        }
        Event[] result = new Event[count];
        int pos = 0;
        for (int i = 0; i < eventCount; i++) {
            if (events[i].getSubmitterId().equals(studentId)) {
                result[pos] = events[i];
                pos++;
            }
        }
        return result;
    }

    /**
     * Edits (replaces) an event. Only the owning Club Admin can edit
     * their own club's event, and the new data must still be valid.
     * Existing publication or moderation status is preserved.
     */
    public void updateEvent(User actingUser, Event updated)
            throws UnauthorizedActionException, InvalidEventDataException,
            EventNotFoundException {
        Event existing = findById(updated.getId());
        if (existing == null) {
            throw new EventNotFoundException("No event with ID " + updated.getId());
        }
        if (!(actingUser instanceof ClubAdmin)
                || !((ClubAdmin) actingUser).ownsEvent(existing)) {
            throw new UnauthorizedActionException(
                    "You can only edit events of your own club");
        }
        updated.setClub(existing.getClub());
        updated.validateCommonData();
        if (Event.STATUS_CANCELLED.equals(existing.getStatus())) {
            throw new InvalidEventDataException("Cancelled events cannot be edited");
        }
        updated.setStatus(existing.getStatus());
        // copy the edited event into the same array slot
        for (int i = 0; i < eventCount; i++) {
            if (events[i].getId().equals(updated.getId())) {
                events[i] = updated;
                return;
            }
        }
    }

    /**
     * Deletes an event. A Club Admin may delete only their own club's
     * event; a System Admin may delete any event.
     */
    public void deleteEvent(User actingUser, String id)
            throws UnauthorizedActionException, EventNotFoundException {
        Event existing = findById(id);
        if (existing == null) {
            throw new EventNotFoundException("No event with ID " + id);
        }
        if (actingUser instanceof ClubAdmin
                && ((ClubAdmin) actingUser).ownsEvent(existing)) {
            deleteEvent(id);   // own club - allowed
        } else if (actingUser.canApproveEvents()) {
            deleteEvent(id);   // System Admin - allowed
        } else {
            throw new UnauthorizedActionException(
                    "You can only delete events of your own club");
        }
    }

    // ----- approval (System Admin only) -----

    public void setStatus(User actingUser, String id, String status)
            throws UnauthorizedActionException, EventNotFoundException {
        if (!actingUser.canApproveEvents()) {
            throw new UnauthorizedActionException(
                    "Only a System Admin can approve or reject events");
        }
        Event e = findById(id);
        if (e == null) {
            throw new EventNotFoundException("No event with ID " + id);
        }
        e.setStatus(status);
    }

    // ----- System Admin moderation (System Admin module v2) -----

    /**
     * Approves a PENDING individual Student event (BUSINESS_RULES:
     * official club events publish immediately and are never queued).
     * Guards: System Admin only, event exists, event is an
     * independent student request, event is still PENDING.
     */
    public void approveStudentEvent(User actingUser, String id)
            throws UnauthorizedActionException, EventNotFoundException,
            InvalidEventDataException {
        requireModerator(actingUser);
        Event e = requireEvent(id);
        if (!e.isIndependentRequest()) {
            throw new InvalidEventDataException(
                    "Official club events do not require approval");
        }
        if (!e.getStatus().equals(Event.STATUS_PENDING)) {
            throw new InvalidEventDataException(
                    "Only PENDING events can be approved (status: "
                    + e.getStatus() + ")");
        }
        e.setStatus(Event.STATUS_APPROVED);
        e.setModeratedBy(actingUser.getId());
        e.setModerationReason("");
    }

    /**
     * Rejects a PENDING individual Student event with a meaningful
     * reason. Club Admin events can NEVER be rejected - the backend
     * refuses even when the frontend button is hidden.
     */
    public void rejectStudentEvent(User actingUser, String id, String reason)
            throws UnauthorizedActionException, EventNotFoundException,
            InvalidEventDataException {
        requireModerator(actingUser);
        Event e = requireEvent(id);
        if (!e.isIndependentRequest()) {
            throw new InvalidEventDataException(
                    "Official club events cannot be rejected");
        }
        if (!e.getStatus().equals(Event.STATUS_PENDING)) {
            throw new InvalidEventDataException(
                    "Only PENDING events can be rejected (status: "
                    + e.getStatus() + ")");
        }
        if (reason == null || reason.trim().isEmpty()) {
            throw new InvalidEventDataException(
                    "A rejection reason is required");
        }
        e.setStatus(Event.STATUS_REJECTED);
        e.setModerationReason(reason.trim());
        e.setModeratedBy(actingUser.getId());
    }

    /**
     * Revokes a published event (club or student) so it disappears
     * from public listings and accepts no new registrations, while
     * all existing registration records are preserved.
     */
    public void revokeEvent(User actingUser, String id, String reason)
            throws UnauthorizedActionException, EventNotFoundException,
            InvalidEventDataException {
        requireModerator(actingUser);
        Event e = requireEvent(id);
        if (!e.getStatus().equals(Event.STATUS_APPROVED)) {
            throw new InvalidEventDataException(
                    "Only published events can be revoked (status: "
                    + e.getStatus() + ")");
        }
        if (reason == null || reason.trim().isEmpty()) {
            throw new InvalidEventDataException(
                    "A revocation reason is required");
        }
        e.setStatus(Event.STATUS_REVOKED);
        e.setModerationReason(reason.trim());
        e.setModeratedBy(actingUser.getId());
    }

    /**
     * Soft-deletes any event. The record and its registration
     * history stay intact (status DELETED); it just never appears
     * in active listings again.
     */
    public void softDeleteEvent(User actingUser, String id, String reason)
            throws UnauthorizedActionException, EventNotFoundException,
            InvalidEventDataException {
        requireModerator(actingUser);
        Event e = requireEvent(id);
        if (e.getStatus().equals(Event.STATUS_DELETED)) {
            throw new InvalidEventDataException(
                    "The event is already deleted");
        }
        if (reason == null || reason.trim().isEmpty()) {
            throw new InvalidEventDataException(
                    "A deletion reason is required");
        }
        e.setStatus(Event.STATUS_DELETED);
        e.setModerationReason(reason.trim());
        e.setModeratedBy(actingUser.getId());
    }

    private void requireModerator(User actingUser)
            throws UnauthorizedActionException {
        if (!actingUser.canApproveEvents()) {
            throw new UnauthorizedActionException(
                    "Only a System Admin can moderate events");
        }
    }

    private Event requireEvent(String id) throws EventNotFoundException {
        Event e = findById(id);
        if (e == null) {
            throw new EventNotFoundException("No event with ID " + id);
        }
        return e;
    }


    // ----- searching and filtering -----

    public Event findById(String id) {
        for (int i = 0; i < eventCount; i++) {
            if (events[i].getId().equals(id)) {
                return events[i];
            }
        }
        return null;
    }

    // ----- loading support (used by FileManager) -----

    /**
     * Adds an event loaded from a file WITHOUT permission checks and
     * WITHOUT resetting its status (the file already tells us the
     * status). Duplicate IDs are rejected so data can never be
     * silently duplicated.
     */
    public void addLoadedEvent(Event e)
            throws StorageFullException, InvalidEventDataException {
        if (e == null) {
            throw new InvalidEventDataException("Event cannot be null");
        }
        if (findById(e.getId()) != null) {
            throw new InvalidEventDataException("Duplicate event ID "
                    + e.getId() + " in data file");
        }
        addEvent(e);
    }

    /**
     * Searches by keyword in title, description, venue and category.
     * Case does not matter. Exact-size result array. A null or blank
     * keyword safely returns an empty array (no crash).
     */
    public Event[] searchByKeyword(String keyword) {
        if (keyword == null || keyword.trim().isEmpty()) {
            return new Event[0];
        }
        String lower = keyword.toLowerCase();
        int count = 0;
        for (int i = 0; i < eventCount; i++) {
            if (matches(events[i], lower)) {
                count++;
            }
        }
        Event[] result = new Event[count];
        int pos = 0;
        for (int i = 0; i < eventCount; i++) {
            if (matches(events[i], lower)) {
                result[pos] = events[i];
                pos++;
            }
        }
        return result;
    }

    private boolean matches(Event e, String lowerKeyword) {
        return e.getTitle().toLowerCase().contains(lowerKeyword)
                || e.getClub().toLowerCase().contains(lowerKeyword)
                || e.getDescription().toLowerCase().contains(lowerKeyword)
                || e.getVenue().toLowerCase().contains(lowerKeyword)
                || e.getCategory().toLowerCase().contains(lowerKeyword);
    }

    /** Filters by one of the 7 categories. Exact-size result array. */
    public Event[] filterByCategory(String category) {
        int count = 0;
        for (int i = 0; i < eventCount; i++) {
            if (events[i].getCategory().equalsIgnoreCase(category)) {
                count++;
            }
        }
        Event[] result = new Event[count];
        int pos = 0;
        for (int i = 0; i < eventCount; i++) {
            if (events[i].getCategory().equalsIgnoreCase(category)) {
                result[pos] = events[i];
                pos++;
            }
        }
        return result;
    }

    /** All APPROVED events (the only ones students can see). */
    public Event[] getApprovedEvents() {
        return filterByStatus(Event.STATUS_APPROVED);
    }

    /** All PENDING events (waiting for a System Admin). */
    public Event[] getPendingEvents() {
        return filterByStatus(Event.STATUS_PENDING);
    }

    /**
     * PENDING events submitted by individual Students only - the
     * System Admin approval queue. Club Admin events publish
     * immediately and never appear here.
     */
    public Event[] getPendingStudentEvents() {
        int count = 0;
        for (int i = 0; i < eventCount; i++) {
            if (events[i].getStatus().equals(Event.STATUS_PENDING)
                    && events[i].isIndependentRequest()) {
                count++;
            }
        }
        Event[] result = new Event[count];
        int pos = 0;
        for (int i = 0; i < eventCount; i++) {
            if (events[i].getStatus().equals(Event.STATUS_PENDING)
                    && events[i].isIndependentRequest()) {
                result[pos] = events[i];
                pos++;
            }
        }
        return result;
    }


    private Event[] filterByStatus(String status) {
        int count = 0;
        for (int i = 0; i < eventCount; i++) {
            if (events[i].getStatus().equals(status)) {
                count++;
            }
        }
        Event[] result = new Event[count];
        int pos = 0;
        for (int i = 0; i < eventCount; i++) {
            if (events[i].getStatus().equals(status)) {
                result[pos] = events[i];
                pos++;
            }
        }
        return result;
    }

    /**
     * APPROVED events whose date is today or later (upcoming).
     * Sorted by date, then time (simple bubble sort on a copy).
     */
    public Event[] getUpcomingEvents(LocalDate today) {
        Event[] approved = getApprovedEvents();
        int count = 0;
        for (int i = 0; i < approved.length; i++) {
            if (!approved[i].isPast(today)) {
                count++;
            }
        }
        Event[] result = new Event[count];
        int pos = 0;
        for (int i = 0; i < approved.length; i++) {
            if (!approved[i].isPast(today)) {
                result[pos] = approved[i];
                pos++;
            }
        }
        sortByDateTime(result);
        return result;
    }

    /** APPROVED events whose date is before today (Past Events). */
    public Event[] getPastEvents(LocalDate today) {
        Event[] approved = getApprovedEvents();
        int count = 0;
        for (int i = 0; i < approved.length; i++) {
            if (approved[i].isPast(today)) {
                count++;
            }
        }
        Event[] result = new Event[count];
        int pos = 0;
        for (int i = 0; i < approved.length; i++) {
            if (approved[i].isPast(today)) {
                result[pos] = approved[i];
                pos++;
            }
        }
        sortByDateTime(result);
        return result;
    }

    /** Simple bubble sort by date, then time (first-year friendly). */
    private void sortByDateTime(Event[] list) {
        for (int i = 0; i < list.length; i++) {
            for (int j = 0; j < list.length - 1 - i; j++) {
                boolean later = list[j].getDate().isAfter(list[j + 1].getDate());
                boolean sameDateAndLaterTime = list[j].getDate().isEqual(list[j + 1].getDate())
                        && list[j].getTime().isAfter(list[j + 1].getTime());
                if (later || sameDateAndLaterTime) {
                    Event temp = list[j];
                    list[j] = list[j + 1];
                    list[j + 1] = temp;
                }
            }
        }
    }

    // ----- AI / feed support (Phase 5.5) -----

    /**
     * APPROVED events happening in the next 7 days (today included),
     * date+time sorted. Feeds the weekly summary (R-AI5) and the
     * Event Feed's "This Week" section. Plain loops, no Collections.
     */
    public Event[] getEventsNext7Days(LocalDate today) {
        LocalDate lastDay = today.plusDays(6);   // today + 6 = 7 days window
        Event[] approved = getApprovedEvents();
        int count = 0;
        for (int i = 0; i < approved.length; i++) {
            LocalDate d = approved[i].getDate();
            if (!d.isBefore(today) && !d.isAfter(lastDay)) {
                count++;
            }
        }
        Event[] result = new Event[count];
        int pos = 0;
        for (int i = 0; i < approved.length; i++) {
            LocalDate d = approved[i].getDate();
            if (!d.isBefore(today) && !d.isAfter(lastDay)) {
                result[pos] = approved[i];
                pos++;
            }
        }
        sortByDateTime(result);
        return result;
    }

    /**
     * The events the Ask CampusPulse chatbot may use for a question:
     * keyword matches first; if there are none, the next 20 upcoming
     * APPROVED events (so the AI can say "not there" honestly).
     * Selection stays in the backend so students can never see
     * PENDING/REJECTED events through the chatbot (BUSINESS_RULES §2).
     */
    public Event[] getChatbotContext(String question, LocalDate today) {
        Event[] upcoming = getUpcomingEvents(today);
        if (question.toLowerCase(java.util.Locale.ROOT).matches("(?s).*\\b(this week|minggu ini)\\b.*")) {
            LocalDate sunday = today.plusDays(7 - today.getDayOfWeek().getValue());
            int count = 0;
            while (count < upcoming.length && !upcoming[count].getDate().isAfter(sunday)) {
                count++;
            }
            upcoming = java.util.Arrays.copyOf(upcoming, count);
            if ("this week".equalsIgnoreCase(question.trim())) return upcoming;
        }
        // count keyword matches among upcoming events
        int matches = 0;
        for (int i = 0; i < upcoming.length; i++) {
            if (chatbotMatches(upcoming[i], question)) {
                matches++;
            }
        }
        if (matches > 0) {
            Event[] result = new Event[matches];
            int pos = 0;
            for (int i = 0; i < upcoming.length; i++) {
                if (chatbotMatches(upcoming[i], question)) {
                    result[pos] = upcoming[i];
                    pos++;
                }
            }
            return result;
        }
        // no keyword match: next 20 upcoming, capped
        int n = Math.min(upcoming.length, 20);
        Event[] result = new Event[n];
        for (int i = 0; i < n; i++) {
            result[i] = upcoming[i];
        }
        return result;
    }

    /**
     * True when any word of the question (length >= 3, common words
     * ignored) appears in the event's title, description, venue or
     * category - same matching logic as the AIFallback chatbot.
     */
    private boolean chatbotMatches(Event e, String question) {
        String[] words = question.toLowerCase().split("\\W+");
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

    /** Tiny common words that would match everything. */
    private static boolean isStopWord(String w) {
        return w.equals("the") || w.equals("and") || w.equals("any")
                || w.equals("are") || w.equals("for") || w.equals("this")
                || w.equals("that") || w.equals("when") || w.equals("what")
                || w.equals("where") || w.equals("which") || w.equals("who")
                || w.equals("how") || w.equals("event") || w.equals("events")
                || w.equals("coming") || w.equals("up") || w.equals("there");
    }

    // ----- ID generation -----

    /** Stats helper (Dashboard, Phase 7): count of APPROVED events per category. */
    public int[] countByCategory() {
        Event[] approved = getApprovedEvents();
        int[] counts = new int[Event.CATEGORIES.length];
        for (int i = 0; i < approved.length; i++) {
            for (int c = 0; c < Event.CATEGORIES.length; c++) {
                if (approved[i].getCategory().equalsIgnoreCase(Event.CATEGORIES[c])) {
                    counts[c]++;
                }
            }
        }
        return counts;
    }

    /** Stats helper (Dashboard): titles of the clubs hosting APPROVED events. */
    public String[] getActiveClubs() {
        Event[] approved = getApprovedEvents();
        int count = 0;
        String[] found = new String[approved.length];
        for (int i = 0; i < approved.length; i++) {
            boolean seen = false;
            for (int j = 0; j < count; j++) {
                if (found[j].equalsIgnoreCase(approved[i].getClub())) {
                    seen = true;
                }
            }
            if (!seen) {
                found[count] = approved[i].getClub();
                count++;
            }
        }
        String[] result = new String[count];
        for (int i = 0; i < count; i++) {
            result[i] = found[i];
        }
        return result;
    }

    // ----- real ID generation -----

    /** Next free event ID, e.g. "E007" if E001-E006 exist. */
    public String generateEventId() {
        int highest = 0;
        for (int i = 0; i < eventCount; i++) {
            String num = events[i].getId().substring(1);   // cut off the "E"
            int value = Integer.parseInt(num);
            if (value > highest) {
                highest = value;
            }
        }
        return String.format("E%03d", highest + 1);
    }

    // ----- access for display and FileManager -----

    public Event[] getEvents() {
        return events;
    }

    public int getEventCount() {
        return eventCount;
    }
}
