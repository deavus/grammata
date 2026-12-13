export type ErrorCode =
  | "INVALID_ARGUMENT" | "UNKNOWN_BOOK" | "CHAPTER_OUT_OF_RANGE" | "VERSE_OUT_OF_RANGE" | "INVALID_REFERENCE"
  | "INVALID_TRANSLATION" | "INVALID_STRONGS" | "UNKNOWN_SENSE" | "UNKNOWN_STRONGS" | "UNKNOWN_TOPIC" | "UNKNOWN_TERM" | "UNKNOWN_WORK" | "INVALID_QUERY" | "INVALID_CURSOR"
  | "INTERNAL";

/** A specific, user-facing error. Never vague, never rate-limit-like. */
export class ToolError extends Error {
  constructor(public code: ErrorCode, message: string, public suggestions: string[] = []) { super(message); }
  toJSON() {
    return { error: { code: this.code, message: this.message, ...(this.suggestions.length ? { suggestions: this.suggestions } : {}) } };
  }
}
