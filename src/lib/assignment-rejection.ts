import type { ZodError } from "zod";

/**
 * An answer that broke a recorded rule. The message is always this app's own
 * wording, so it can be stored and shown. It never quotes the answer.
 */
export class AssignmentRejectedError extends Error {
  override readonly name = "AssignmentRejectedError";
}

function jsonProblem(text: string): string {
  if (text.startsWith("```"))
    return text.endsWith("```")
      ? "the code block does not hold one valid JSON value"
      : "the code block is not closed or has text after it";
  if (/^[{[]/.test(text))
    return text.endsWith("}")
      ? "the JSON is malformed"
      : "the JSON is cut off or has text after it";
  return text.includes("{")
    ? "text appears before the JSON"
    : "there is no JSON object";
}

/** Accepts bare JSON or a single JSON code block. Commentary is not accepted. */
export function parseReviewJson(output: string): unknown {
  const trimmed = output.trim();
  const match = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/);
  try {
    return JSON.parse(match ? match[1] : trimmed);
  } catch {
    // The parser's own message quotes the answer, so it is not kept.
    throw new AssignmentRejectedError(
      `The verdict is not valid JSON: ${jsonProblem(trimmed)} (${trimmed.length} characters).`,
    );
  }
}

/** Field positions and rule codes only. Received values are left out. */
export function reviewFormatError(error: ZodError): AssignmentRejectedError {
  const places = error.issues
    .slice(0, 3)
    .map((issue) => `${issue.path.join(".") || "the reply"} (${issue.code})`);
  const more = error.issues.length - places.length;
  return new AssignmentRejectedError(
    `The verdict does not match the required format at ${places.join(", ")}${more > 0 ? ` and ${more} more` : ""}.`,
  );
}

/** A storable reason for a failure that is not already a RuntimeError. */
export function failureSummary(error: unknown): string {
  if (error instanceof AssignmentRejectedError)
    return `The assignment output was not accepted. ${error.message} No fallback was attempted.`;
  // An unexpected error may quote content or paths. Keep only its type and code.
  const { name, code } = (error ?? {}) as { name?: unknown; code?: unknown };
  const label = [name, code]
    .filter((v) => typeof v === "string" && /^[A-Za-z]\w{0,60}$/.test(v))
    .join(", ");
  return `The local worker could not complete or validate the assignment output${label ? ` (${label})` : ""}. No fallback was attempted.`;
}
