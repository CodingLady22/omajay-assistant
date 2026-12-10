import { Collection, ObjectId } from "mongodb";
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
import { VersionConflictError } from "@/db/versioning";
import { closeDatabaseConnection, connectToDatabase, getDb } from "@/db/client";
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

// --- Concurrency (version guard) ---

const RACE_BRAND = "__race-test__";

// Reads GridFS itself, not the contract row: an orphan is a stored file that no
// row points at, which the row alone can never reveal.
async function raceFileIds(): Promise<string[]> {
  const files = await getDb()
    .collection("contract_pdfs.files")
    .find({ filename: { $regex: `^${RACE_BRAND}-` } })
    .toArray();
  return files.map((file) => file._id.toString()).sort();
}

async function assertNoOrphans(id: ObjectId, label: string): Promise<void> {
  const row = await collections.contracts().findOne({ _id: id });
  const expected = row?.pdf_path ? [row.pdf_path] : [];
  const actual = await raceFileIds();
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(`${label}: GridFS holds ${JSON.stringify(actual)}, the contract points at ${JSON.stringify(expected)}`);
  }
}

// A loser must fail with the conflict error specifically — any other rejection
// is a real bug, not a lost race.
function countConflicts(results: PromiseSettledResult<unknown>[], label: string): number {
  const rejected = results.filter((result): result is PromiseRejectedResult => result.status === "rejected");
  for (const result of rejected) {
    if (!(result.reason instanceof VersionConflictError)) {
      throw new Error(`${label}: unexpected failure: ${String(result.reason)}`);
    }
  }
  return rejected.length;
}

async function currentVersion(_id: ObjectId): Promise<number> {
  return (await collections.contracts().findOne({ _id }))?.version ?? 0;
}

async function expectConflict(attempt: Promise<unknown>, label: string): Promise<void> {
  const outcome = await attempt.then(
    () => "succeeded",
    (error: unknown) => (error instanceof VersionConflictError ? "conflict" : String(error))
  );
  if (outcome !== "conflict") throw new Error(`${label}: expected a conflict, got ${outcome}`);
}

// An editor opened on an older version — no overlap in time at all.
async function testStaleVersion(_id: ObjectId): Promise<void> {
  const id = _id.toString();
  const opened = await collections.contracts().findOne({ _id });
  if (!opened) throw new Error("Race contract disappeared");
  const staleVersion = opened.version ?? 0;
  await updateContractTerms(id, { ...opened.terms, usageRights: "newer wording" }, staleVersion);
  const newer = JSON.stringify(await collections.contracts().findOne({ _id }));

  const staleSave = () => updateContractTerms(id, { ...opened.terms, totalFee: "$1" }, staleVersion);
  await expectConflict(staleSave(), "stale save");
  await expectConflict(staleSave(), "retried stale save");
  await expectConflict(updateContractTerms(id, opened.terms, staleVersion), "stale unchanged save");
  await expectConflict(generateContractPdf(id, staleVersion), "stale PDF request");
  if (JSON.stringify(await collections.contracts().findOne({ _id })) !== newer) {
    throw new Error("A stale request changed the contract");
  }
  await assertNoOrphans(_id, "stale version");
  logger.info("agents/run-contracts-test", "VERIFIED: stale save / retry / PDF are refused, newer terms untouched");
}

type WriteFailure = "before-apply" | "after-apply";

// Runs `action` while the PDF's attach write throws, either before reaching the
// database or after it has been applied (a lost reply).
async function withFailingAttach(failure: WriteFailure, detachAlsoFails: boolean, action: () => Promise<unknown>) {
  const original = collections.contracts;
  collections.contracts = () => {
    const real = original();
    Object.assign(real, {
      findOneAndUpdate: async (...args: unknown[]) => {
        if (failure === "after-apply") await Reflect.apply(Collection.prototype.findOneAndUpdate, real, args);
        throw new Error("injected write failure");
      },
    });
    if (detachAlsoFails) {
      Object.assign(real, {
        updateOne: async () => {
          throw new Error("injected detach failure");
        },
      });
    }
    return real;
  };
  try {
    await action();
    throw new Error("Expected the injected failure to surface");
  } catch (error) {
    if (!(error instanceof Error) || error.message !== "injected write failure") throw error;
  } finally {
    collections.contracts = original;
  }
}

async function testErroredPdfWrite(_id: ObjectId): Promise<void> {
  const id = _id.toString();
  for (const failure of ["before-apply", "after-apply"] as const) {
    // Start from "no PDF" so any file left behind is unambiguously the upload.
    const row = await collections.contracts().findOne({ _id });
    if (!row) throw new Error("Race contract disappeared");
    await updateContractTerms(id, { ...row.terms, revisions: `round ${failure}` }, row.version ?? 0);
    const version = await currentVersion(_id);

    await withFailingAttach(failure, false, () => generateContractPdf(id, version));
    const after = await collections.contracts().findOne({ _id });
    if (after?.pdf_path !== null) throw new Error(`${failure}: contract still points at a discarded file`);
    await assertNoOrphans(_id, failure);
  }
  logger.info("agents/run-contracts-test", "VERIFIED: an errored attach (before or after applying) removes the upload");

  // Database unreachable for the detach too: keep the file rather than risk
  // deleting one the contract may be pointing at.
  const version = await currentVersion(_id);
  await withFailingAttach("after-apply", true, () => generateContractPdf(id, version));
  await assertNoOrphans(_id, "detach failure"); // applied write: file kept AND referenced
  logger.info("agents/run-contracts-test", "VERIFIED: if the detach fails, a referenced file is never deleted");
}

// Inserts its own row directly (no LLM, no retrieval). Deliberately has no
// `version` and carries untrimmed strings and a shuffled key order, standing in
// for a contract stored before this guard existed.
async function testConcurrency(): Promise<void> {
  // Open spare pool connections first: if the second of two "concurrent" calls
  // has to wait on a fresh TLS handshake, they run one after the other and the
  // race never happens.
  await Promise.all(Array.from({ length: 4 }, () => getDb().command({ ping: 1 })));

  const _id = new ObjectId();
  const id = _id.toString();
  const terms = {
    revisions: null,
    timeline: "  2 weeks  ",
    exclusivity: null,
    usageRights: null,
    paymentTerms: "Net 15",
    totalFee: "$1,000",
    deliverables: [{ rate: null, name: "1 Reel " }],
  };
  await collections.contracts().insertOne({
    _id,
    brand: RACE_BRAND,
    deal_summary: "concurrency test",
    terms,
    pdf_path: null,
    sources: [],
    status: "draft",
    created_at: new Date(),
  });

  try {
    const noop = await updateContractTerms(id, terms, 0);
    if (noop?.version !== undefined || (noop?.edited_fields ?? []).length !== 0) {
      throw new Error("A no-edit save of an untrimmed legacy contract must not write or mark anything edited");
    }
    const first = await generateContractPdf(id, 0);
    if (first?.version !== 1) throw new Error(`Expected a legacy contract to move to version 1, got ${first?.version}`);
    await assertNoOrphans(_id, "first PDF");
    logger.info("agents/run-contracts-test", "VERIFIED: legacy contract (no version) saves clean and gets version 1");

    const doubleClick = await Promise.allSettled([generateContractPdf(id, 1), generateContractPdf(id, 1)]);
    const pdfLosers = countConflicts(doubleClick, "double PDF");
    if (pdfLosers !== 1) {
      const row = await collections.contracts().findOne({ _id });
      throw new Error(`Expected exactly one of two PDF requests to lose, got ${pdfLosers} (version ${row?.version})`);
    }
    await assertNoOrphans(_id, "double PDF");
    logger.info("agents/run-contracts-test", "VERIFIED: double Save as PDF — one wins, no orphaned file");

    const base = await collections.contracts().findOne({ _id });
    if (!base) throw new Error("Race contract disappeared");
    const twoSaves = await Promise.allSettled([
      updateContractTerms(id, { ...base.terms, totalFee: "$2,000" }, base.version ?? 0),
      updateContractTerms(id, { ...base.terms, exclusivity: "30 days" }, base.version ?? 0),
    ]);
    if (countConflicts(twoSaves, "two saves") !== 1) throw new Error("Expected exactly one of two saves to lose");
    const afterSaves = await collections.contracts().findOne({ _id });
    const winnerKey = twoSaves[0].status === "fulfilled" ? "totalFee" : "exclusivity";
    if (JSON.stringify(afterSaves?.edited_fields) !== JSON.stringify([winnerKey])) {
      throw new Error(`Expected edited_fields ["${winnerKey}"], got ${JSON.stringify(afterSaves?.edited_fields)}`);
    }
    await assertNoOrphans(_id, "two saves");
    logger.info("agents/run-contracts-test", "VERIFIED: concurrent saves — one wins, edited_fields matches the winner");

    // Staggered starts so both finishing orders get exercised.
    for (const [round, delayMs] of [0, 3, 6, 9, 12, 15, 18, 21, 24, 30, 120].entries()) {
      await generateContractPdf(id, await currentVersion(_id));
      const before = await collections.contracts().findOne({ _id });
      if (!before) throw new Error("Race contract disappeared");
      const version = before.version ?? 0;
      const pdf = generateContractPdf(id, version);
      const save = new Promise((resolve) => setTimeout(resolve, delayMs)).then(() =>
        updateContractTerms(id, { ...before.terms, totalFee: `$${3000 + round}` }, version)
      );
      const results = await Promise.allSettled([pdf, save]);
      const conflicts = countConflicts(results, `save+PDF round ${round}`);
      // Both started from the same version, so overlapping or not, only one may land.
      if (conflicts !== 1) throw new Error(`save+PDF round ${round}: expected exactly one loser, got ${conflicts}`);
      await assertNoOrphans(_id, `save+PDF round ${round}`);
      logger.info("agents/run-contracts-test", `save+PDF delay ${delayMs}ms`, {
        pdf: results[0].status,
        save: results[1].status,
        conflicts,
      });
    }
    logger.info("agents/run-contracts-test", "VERIFIED: concurrent save + PDF never leaves an orphaned GridFS file");

    await testStaleVersion(_id);
    await testErroredPdfWrite(_id);
  } finally {
    for (const fileId of await raceFileIds()) {
      await deletePdf(fileId).catch((error: unknown) => {
        logger.error("agents/run-contracts-test", "Failed to clean up GridFS file", error);
      });
    }
    await collections.contracts().deleteOne({ _id });
    logger.info("agents/run-contracts-test", "Cleaned up race-test contract");
  }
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
    const withPdf = await generateContractPdf(id, 0);
    if (!withPdf?.pdf_path) throw new Error("generateContractPdf did not set pdf_path");
    const firstPdfId = withPdf.pdf_path;
    const pdfBuffer = await downloadPdf(firstPdfId);
    if (pdfBuffer.subarray(0, 5).toString("ascii") !== "%PDF-") {
      throw new Error("Stored GridFS file is not a valid PDF (missing %PDF- header)");
    }
    logger.info("agents/run-contracts-test", `VERIFIED: Save as PDF stored a valid PDF, ${pdfBuffer.length} bytes`);

    // --- An unchanged re-save keeps the PDF and marks nothing edited ---
    const unchanged = await updateContractTerms(id, terms, withPdf.version ?? 0);
    if (unchanged?.pdf_path !== firstPdfId || (unchanged.edited_fields ?? []).length !== 0) {
      throw new Error("An unchanged terms save must keep the PDF and mark nothing edited");
    }
    logger.info("agents/run-contracts-test", "VERIFIED: unchanged re-save keeps the PDF, edited_fields stays empty");

    // --- A real edit invalidates the PDF, marks only that field, leaves status alone ---
    await setContractStatus(id, "sent");
    const edited = await updateContractTerms(id, { ...terms, totalFee: "  $7,000  " }, unchanged.version ?? 0);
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
    const cleared = await updateContractTerms(id, { ...edited.terms, exclusivity: "" }, edited.version ?? 0);
    if (cleared?.terms.exclusivity !== null) throw new Error("An empty string must normalize to null");
    if (JSON.stringify(cleared.edited_fields) !== JSON.stringify(["totalFee", "exclusivity"])) {
      throw new Error(`Expected a running union, got ${JSON.stringify(cleared.edited_fields)}`);
    }
    logger.info("agents/run-contracts-test", "VERIFIED: empty string -> null, edited_fields is a running union");

    // --- Save as PDF again reflects the edited terms ---
    const regenerated = await generateContractPdf(id, cleared.version ?? 0);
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
  await testConcurrency();
  await testGroundedDraft();
  await testEmptyRetrieval();
}

main()
  .catch((error) => {
    logger.error("agents/run-contracts-test", "Contracts test run failed", error);
    process.exitCode = 1;
  })
  .finally(() => closeDatabaseConnection());
