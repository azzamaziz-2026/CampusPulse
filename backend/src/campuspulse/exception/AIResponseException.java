package campuspulse.exception;

/** Thrown when the AI reply is not in the expected format
 *  (e.g. the announcement extractor reply does not have the
 *  9 required fields). Callers fall back to the keyword
 *  fallback. */
public class AIResponseException extends CampusPulseException {

    public AIResponseException(String message) {
        super(message);
    }

    public AIResponseException() {
        this("AI reply was not in the expected format");
    }
}