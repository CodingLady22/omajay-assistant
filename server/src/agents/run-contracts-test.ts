import {
  draftContract,
  generateContractPdf,
  getContractPdf,
  getStoredContracts,
  setContractStatus,
  updateContractTerms,
} from "@/agents/contracts-agent";
import { downloadPdf, deletePdf } from "@/db/gridfs";
import { collections } from "@/db/collections";
import { closeDatabaseConnection, connectToDatabase } from "@/db/client";
import { logger } from "@/lib/logger";

// Proves grounding is actually CORRECT, not just present — a mis-prompted
// LLM could produce plausible-sounding-but-wrong numbers and still pass a
// shallow "some rate exists" check. This asserts the drafted terms match the
// real fixture figures verbatim (contract-velour.md: $6,200 total, 50%/Net 15
// payment, organic-only usage, no exclusivity, 3-week timeline) — same bar
// feature 18 used for its topically-correct-chunk check, one level deeper.
// Cleans up the created Mongo row + GridFS file either way.

function assertContains(label: string, value: string | null, expected: string): void {
  if (!value || !value.toLowerCase().includes(expected.toLowerCase())) {
    throw new Error(`Grounding check FAILED for "${label}": expected to contain "${expected}", got "${value ?? "null"}"`);
  }
  logger.info("agents/run-contracts-test", `Grounding check PASSED for "${label}": "${value}"`);
}

async function testGroundedDraft(): Promise<void> {
  const result = await draftContract(
    "Velour Cosmetics",
    "Summer Glow Collection Launch — 2 Instagram Reels, 1 Instagram Feed Post, 4-frame Instagram Story Set"
  );

  if (result.status !== "ok") {
    throw new Error(`Expected a successful draft, got status "${result.status}"`);
  }

  const { terms, sources, pdf_path, _id } = result.contract;

  try {
    if (pdf_path !== null || (result.contract.edited_fields ?? []).length !== 0) {
      throw new Error("Expected a fresh draft to have pdf_path null and no edited_fields (feature 28)");
    }
    logger.info("agents/run-contracts-test", "VERIFIED: a fresh draft has no PDF and no edited fields");

    if (!sources.includes("contract-velour.md")) {
      throw new Error(`Expected retrieval sources to include "contract-velour.md", got ${JSON.stringify(sources)}`);
    }
    logger.info("agents/run-contracts-test", "VERIFIED: retrieval grounded in contract-velour.md", { sources });

    assertContains("totalFee", terms.totalFee, "$6,200");
    assertContains("paymentTerms", terms.paymentTerms, "Net 15");
    assertContains("usageRights", terms.usageRights, "Organic");
    assertContains("exclusivity", terms.exclusivity, "None");
    assertContains("timeline", terms.timeline, "3 weeks");

    if (!_id) throw new Error("Drafted contract has no _id");
    const id = _id.toString();

    const stored = await getStoredContracts();
    if (!stored.some((contract) => contract._id?.toString() === id)) {
      throw new Error("Drafted contract not found via getStoredContracts()");
    }
    logger.info("agents/run-contracts-test", "VERIFIED: contract readable back via getStoredContracts()");

    if ((await getContractPdf(id)) !== null) {
      throw new Error("Expected getContractPdf to return null while no PDF exists");
    }

    // --- Save as PDF renders from the stored terms ---
    const withPdf = await generateContractPdf(id);
    if (!withPdf?.pdf_path) throw new Error("generateContractPdf did not set pdf_path");
    const firstPdfId = withPdf.pdf_path;
    const pdfBuffer = await downloadPdf(firstPdfId);
    if (pdfBuffer.subarray(0, 5).toString("ascii") !== "%PDF-") {
      throw new Error("Stored GridFS file is not a valid PDF (missing %PDF- header)");
    }
    logger.info("agents/run-contracts-test", `VERIFIED: Save as PDF stored a valid PDF, ${pdfBuffer.length} bytes`);

    // --- An unchanged re-save keeps the PDF and marks nothing edited ---
    const unchanged = await updateContractTerms(id, terms);
    if (unchanged?.pdf_path !== firstPdfId || (unchanged.edited_fields ?? []).length !== 0) {
      throw new Error("An unchanged terms save must keep the PDF and mark nothing edited");
    }
    logger.info("agents/run-contracts-test", "VERIFIED: unchanged re-save keeps the PDF, edited_fields stays empty");

    // --- A real edit invalidates the PDF, marks only that field, leaves status alone ---
    await setContractStatus(id, "sent");
    const edited = await updateContractTerms(id, { ...terms, totalFee: "  $7,000  " });
    if (!edited) throw new Error("updateContractTerms returned null for an existing contract");
    if (edited.pdf_path !== null) throw new Error("Editing terms must clear pdf_path");
    if (edited.terms.totalFee !== "$7,000") throw new Error(`Expected trimmed totalFee, got "${edited.terms.totalFee}"`);
    if (JSON.stringify(edited.edited_fields) !== JSON.stringify(["totalFee"])) {
      throw new Error(`Expected edited_fields ["totalFee"], got ${JSON.stringify(edited.edited_fields)}`);
    }
    if (edited.status !== "sent") throw new Error("Editing terms must not reset status");
    if ((await getContractPdf(id)) !== null) throw new Error("A stale PDF is still downloadable after an edit");
    const staleFileGone = await downloadPdf(firstPdfId).then(
      () => false,
      () => true
    );
    if (!staleFileGone) throw new Error("The stale GridFS file was not deleted after an edit");
    logger.info(
      "agents/run-contracts-test",
      "VERIFIED: edit cleared pdf_path, deleted the stale file, marked only totalFee, left status sent"
    );

    // --- Empty string normalizes to null; edited_fields is a running union ---
    const cleared = await updateContractTerms(id, { ...edited.terms, exclusivity: "" });
    if (cleared?.terms.exclusivity !== null) throw new Error("An empty string must normalize to null");
    if (JSON.stringify(cleared.edited_fields) !== JSON.stringify(["totalFee", "exclusivity"])) {
      throw new Error(`Expected a running union, got ${JSON.stringify(cleared.edited_fields)}`);
    }
    logger.info("agents/run-contracts-test", "VERIFIED: empty string -> null, edited_fields is a running union");

    // --- Save as PDF again reflects the edited terms ---
    const regenerated = await generateContractPdf(id);
    if (!regenerated?.pdf_path) throw new Error("Regenerating the PDF did not set pdf_path");
    logger.info("agents/run-contracts-test", "VERIFIED: Save as PDF after edits produces a fresh current PDF");
  } finally {
    const latest = _id ? await collections.contracts().findOne({ _id }) : null;
    if (latest?.pdf_path) {
      await deletePdf(latest.pdf_path).catch((error: unknown) => {
        logger.error("agents/run-contracts-test", "Failed to clean up GridFS file", error);
      });
    }
    if (_id) {
      await collections.contracts().deleteOne({ _id });
    }
    logger.info("agents/run-contracts-test", "Cleaned up test contract (Mongo row + GridFS file)");
  }
}

async function testEmptyRetrieval(): Promise<void> {
  // Deliberately outside the beauty/influencer domain entirely (not just a
  // different brand) so cosine similarity against the rate card / past
  // contracts falls below MIN_RELEVANCE_SCORE, not merely a different topic
  // within the same domain vocabulary (which could still score deceptively high).
  const result = await draftContract(
    "Orbital Dynamics Aerospace",
    "Satellite propulsion system software licensing agreement"
  );
  if (result.status !== "empty") {
    throw new Error(`Expected status "empty" for a domain-unrelated brand, got "${result.status}"`);
  }
  logger.info("agents/run-contracts-test", 'VERIFIED: a domain-unrelated brand correctly returns status "empty", nothing drafted');
}

async function main(): Promise<void> {
  await connectToDatabase();
  await testGroundedDraft();
  await testEmptyRetrieval();
}

main()
  .catch((error) => {
    logger.error("agents/run-contracts-test", "Contracts test run failed", error);
    process.exitCode = 1;
  })
  .finally(() => closeDatabaseConnection());
