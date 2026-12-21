import { randomUUID } from "node:crypto";
import { Router } from "express";
import type { Request, Response } from "express";
import { z } from "zod";
import { app } from "@/agents/graph";
import { sendRouteError } from "@/lib/routeErrors";
import { parseRequest } from "@/lib/validation";

const router = Router();

const chatSchema = z.object({
  text: z.string().min(1),
});

router.post("/", async (req: Request, res: Response) => {
  try {
    const body = parseRequest(chatSchema, req.body);
    const runId = randomUUID();
    const result = await app.invoke({ input: body.text, channel: "web", runId });
    return res.json({ success: true, data: { response: result.response } });
  } catch (error) {
    return sendRouteError(res, error, "routes/chat", "Failed to process chat message", "Failed to process message");
  }
});

export default router;
