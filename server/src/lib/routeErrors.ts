import type { Response } from "express";
import { VersionConflictError } from "@/db/versioning";
import { logger } from "@/lib/logger";
import { NotFoundError } from "@/lib/notFound";
import { RequestValidationError } from "@/lib/validation";

// The one catch-block response: a bad request is a 400 with a readable reason,
// a missing record is a 404, a stale or lost write is a 409; anything else is a real server failure, logged
// and answered with `fallback`.
export function sendRouteError(
  res: Response,
  error: unknown,
  context: string,
  logMessage: string,
  fallback: string
): Response {
  if (error instanceof RequestValidationError) {
    return res.status(400).json({ success: false, error: error.message });
  }
  if (error instanceof NotFoundError) {
    return res.status(404).json({ success: false, error: error.message });
  }
  if (error instanceof VersionConflictError) {
    return res.status(409).json({ success: false, error: error.message });
  }
  logger.error(context, logMessage, error);
  return res.status(500).json({ success: false, error: fallback });
}
