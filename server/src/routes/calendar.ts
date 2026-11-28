import { Router } from "express";
import type { Request, Response } from "express";
import { z } from "zod";
import { confirmProposedEvent, discardProposedEvent, getCalendarView } from "@/agents/calendar-agent";
import { logger } from "@/lib/logger";
import { sendRouteError } from "@/lib/routeErrors";
import { objectIdSchema, parseRequest } from "@/lib/validation";

const router = Router();

const eventIdSchema = z.object({ eventId: objectIdSchema });

router.get("/", async (_req: Request, res: Response) => {
  try {
    const events = await getCalendarView();
    return res.json({ success: true, data: events });
  } catch (error) {
    logger.error("routes/calendar", "Failed to fetch calendar events", error);
    return res.status(500).json({ success: false, error: "Failed to fetch calendar events" });
  }
});

router.post("/confirm", async (req: Request, res: Response) => {
  try {
    const { eventId } = parseRequest(eventIdSchema, req.body);
    const event = await confirmProposedEvent(eventId);
    return res.json({ success: true, data: event });
  } catch (error) {
    return sendRouteError(res, error, "routes/calendar", "Failed to confirm proposed event", "Failed to confirm event");
  }
});

router.post("/discard", async (req: Request, res: Response) => {
  try {
    const { eventId } = parseRequest(eventIdSchema, req.body);
    await discardProposedEvent(eventId);
    return res.json({ success: true, data: null });
  } catch (error) {
    return sendRouteError(res, error, "routes/calendar", "Failed to discard proposed event", "Failed to discard event");
  }
});

export default router;
