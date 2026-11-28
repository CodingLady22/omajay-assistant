import type { NextFunction, Request, Response } from "express";
import { logger } from "@/lib/logger";

function clientStatus(error: unknown): number | null {
  if (typeof error !== "object" || error === null || !("status" in error)) return null;
  const { status } = error;
  return typeof status === "number" && status >= 400 && status < 500 ? status : null;
}

function isMalformedJson(error: unknown): boolean {
  return typeof error === "object" && error !== null && "type" in error && error.type === "entity.parse.failed";
}

// Mounted last in index.ts. Catches whatever fails outside a route's own
// try/catch — mainly express.json() rejecting a body before any route runs —
// so it never reaches Express's default HTML page (which includes a stack
// trace). A client error keeps its own 4xx status (400 bad JSON, 413 too
// large); everything else is a 500 with no internals in the response.
export function errorHandler(error: unknown, req: Request, res: Response, next: NextFunction): void {
  // Express can only abort a response that has already started streaming.
  if (res.headersSent) {
    next(error);
    return;
  }
  const status = clientStatus(error);
  if (status !== null) {
    const message = isMalformedJson(error) ? "Invalid request — the body is not valid JSON" : "Invalid request";
    res.status(status).json({ success: false, error: message });
    return;
  }
  logger.error("middleware/errorHandler", `Unhandled error on ${req.method} ${req.path}`, error);
  res.status(500).json({ success: false, error: "Something went wrong — try again in a moment." });
}
