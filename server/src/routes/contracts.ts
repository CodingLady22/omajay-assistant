import { Router } from "express";
import type { Request, Response } from "express";
import { z } from "zod";
import {
  ContractConflictError,
  contractTermsSchema,
  draftContract,
  generateContractPdf,
  getContractPdf,
  getStoredContracts,
  setContractStatus,
  updateContractTerms,
} from "@/agents/contracts-agent";
import { logger } from "@/lib/logger";
import { sendRouteError } from "@/lib/routeErrors";
import { objectIdSchema, parseRequest } from "@/lib/validation";

const router = Router();

const draftSchema = z.object({
  brand: z.string().min(1),
  dealSummary: z.string().min(1),
});

const idParamSchema = z.object({ id: objectIdSchema });
const statusBodySchema = z.object({ status: z.enum(["draft", "sent"]) });
// `version` is the one the caller was looking at (0 for a contract that has
// none) — a write against any other version is refused.
const versionSchema = z.number().int().min(0);
const saveTermsSchema = z.object({ version: versionSchema, terms: contractTermsSchema });
const pdfBodySchema = z.object({ version: versionSchema });

// A version conflict is a 409; everything else follows the shared rules.
function sendError(res: Response, error: unknown, logMessage: string, fallback: string): Response {
  if (error instanceof ContractConflictError) {
    return res.status(409).json({ success: false, error: error.message });
  }
  return sendRouteError(res, error, "routes/contracts", logMessage, fallback);
}

router.post("/draft", async (req: Request, res: Response) => {
  try {
    const { brand, dealSummary } = parseRequest(draftSchema, req.body);
    const result = await draftContract(brand, dealSummary);

    if (result.status === "index_missing") {
      return res
        .status(503)
        .json({ success: false, error: "Document index unavailable — run `db:setup-search-index`." });
    }
    if (result.status === "empty") {
      return res.status(404).json({ success: false, error: `No rate card or past contract info on file for ${brand}.` });
    }
    return res.json({ success: true, data: result.contract });
  } catch (error) {
    return sendError(res, error, "Failed to draft contract", "Failed to draft contract");
  }
});

router.get("/", async (_req: Request, res: Response) => {
  try {
    const contracts = await getStoredContracts();
    return res.json({ success: true, data: contracts });
  } catch (error) {
    logger.error("routes/contracts", "Failed to fetch contracts", error);
    return res.status(500).json({ success: false, error: "Failed to fetch contracts" });
  }
});

router.post("/:id/status", async (req: Request, res: Response) => {
  try {
    const { id } = parseRequest(idParamSchema, req.params);
    const { status } = parseRequest(statusBodySchema, req.body);
    const contract = await setContractStatus(id, status);
    if (!contract) {
      return res.status(404).json({ success: false, error: "Contract not found" });
    }
    return res.json({ success: true, data: contract });
  } catch (error) {
    return sendError(res, error, "Failed to update contract status", "Failed to update contract status");
  }
});

// Terms only — never renders a PDF (that's the separate POST /:id/pdf below).
router.put("/:id", async (req: Request, res: Response) => {
  try {
    const { id } = parseRequest(idParamSchema, req.params);
    const { version, terms } = parseRequest(saveTermsSchema, req.body);
    const contract = await updateContractTerms(id, terms, version);
    if (!contract) {
      return res.status(404).json({ success: false, error: "Contract not found" });
    }
    return res.json({ success: true, data: contract });
  } catch (error) {
    return sendError(res, error, "Failed to save contract terms", "Failed to save contract");
  }
});

router.post("/:id/pdf", async (req: Request, res: Response) => {
  try {
    const { id } = parseRequest(idParamSchema, req.params);
    const { version } = parseRequest(pdfBodySchema, req.body);
    const contract = await generateContractPdf(id, version);
    if (!contract) {
      return res.status(404).json({ success: false, error: "Contract not found" });
    }
    return res.json({ success: true, data: contract });
  } catch (error) {
    return sendError(res, error, "Failed to generate contract PDF", "Couldn't generate the PDF — try again in a moment.");
  }
});

router.get("/:id/pdf", async (req: Request, res: Response) => {
  try {
    const { id } = parseRequest(idParamSchema, req.params);
    const pdf = await getContractPdf(id);
    if (!pdf) {
      return res.status(404).json({ success: false, error: "No PDF available for this contract" });
    }
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${pdf.filename}"`);
    return res.send(pdf.buffer);
  } catch (error) {
    return sendError(res, error, "Failed to fetch contract PDF", "Failed to fetch contract PDF");
  }
});

export default router;
