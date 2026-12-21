import { z } from "zod";

// A 24-hex-char Mongo id. Checked at the route so a malformed one is a 400
// instead of `new ObjectId()` throwing into a 500.
export const objectIdSchema = z.string().regex(/^[a-f\d]{24}$/i, "not a valid id");

// The caller sent something wrong. Distinct from a bare ZodError on purpose:
// agents zod-parse LLM output too, and that failing is a 500, not a 400.
export class RequestValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RequestValidationError";
  }
}

// One readable line from a zod failure, e.g.
// "Invalid request — deliverables: Invalid input: expected array, received string"
function validationMessage(error: z.ZodError): string {
  const details = error.issues.map((issue) => `${issue.path.join(".") || "body"}: ${issue.message}`);
  return `Invalid request — ${details.join("; ")}`;
}

// Every route parses its params/body through this.
export function parseRequest<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) throw new RequestValidationError(validationMessage(result.error));
  return result.data;
}
