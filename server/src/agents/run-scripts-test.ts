import { ObjectId } from "mongodb";
import { reviseScript, setScriptStatus, updateScript } from "@/agents/content-agent";
import { closeDatabaseConnection, connectToDatabase } from "@/db/client";
import { collections } from "@/db/collections";
import { VersionConflictError } from "@/db/versioning";
import { llm } from "@/lib/llm";
import { logger } from "@/lib/logger";
import type { ReelScriptDraft } from "@/types";

// Covers the two things that decide whether a script edit is safe: revision
// replies of the wrong shape (the model's replies are scripted here, so no LLM
// calls are made) and the version check on save. Creates its own script row and
// deletes it either way.

const CONTEXT = "agents/run-scripts-test";

const draft: ReelScriptDraft = {
  kind: "reel",
  title: "__scripts-test__",
  hook: "hook",
  body: "body",
  cta: "cta",
  hashtags: ["one", "two"],
};

function reply(overrides: Record<string, unknown>): string {
  return JSON.stringify({ ...draft, ...overrides });
}

// Runs one revision against the scripted replies, in order, and reports how
// many model calls it took.
async function reviseWith(replies: (string | Error)[]) {
  const original = llm.invoke;
  let calls = 0;
  Object.assign(llm, {
    invoke: async () => {
      const next = replies[calls++];
      if (next === undefined) throw new Error("model called more times than scripted");
      if (next instanceof Error) throw next;
      return { content: next };
    },
  });
  try {
    const outcome = await reviseScript(draft, "change something").then(
      (value) => ({ value, error: null }),
      (error: unknown) => ({ value: null, error })
    );
    return { ...outcome, calls };
  } finally {
    llm.invoke = original;
  }
}

function expect(condition: boolean, label: string, detail?: unknown): void {
  if (!condition) throw new Error(`FAILED: ${label} ${detail === undefined ? "" : JSON.stringify(detail)}`);
  logger.info(CONTEXT, `VERIFIED: ${label}`);
}

async function testRevisionShapes(): Promise<void> {
  const list = await reviseWith([reply({ body: ["Shot 1: swatch", "Shot 2: blend"] })]);
  expect(
    list.value?.kind === "reel" && list.value.body === "Shot 1: swatch\nShot 2: blend" && list.calls === 1,
    "a list body is joined into text, with no retry",
    list
  );

  const recovers = await reviseWith([reply({ body: [{ shot: 1 }] }), reply({ body: "second try" })]);
  expect(
    recovers.value?.kind === "reel" && recovers.value.body === "second try" && recovers.calls === 2,
    "a reply still invalid after normalizing is retried once and recovers",
    { calls: recovers.calls }
  );

  const notJson = await reviseWith(["sorry, here you go", reply({ body: "ok" })]);
  expect(notJson.value !== null && notJson.calls === 2, "a reply that isn't JSON is retried once", { calls: notJson.calls });

  const empty = await reviseWith([reply({ body: [] }), reply({ body: [] }), reply({ body: "too late" })]);
  expect(empty.error !== null && empty.calls === 2, "only one retry: two bad replies fail", { calls: empty.calls });

  const outage = await reviseWith([new Error("model unavailable")]);
  expect(outage.error !== null && outage.calls === 1, "a failed model call is not retried here", { calls: outage.calls });
}

async function isConflict(attempt: Promise<unknown>): Promise<boolean> {
  return attempt.then(
    () => false,
    (error: unknown) => {
      if (error instanceof VersionConflictError) return true;
      throw error;
    }
  );
}

async function testVersionedSave(): Promise<void> {
  const _id = new ObjectId();
  const id = _id.toString();
  // No `version` field, like a script stored before this check existed.
  await collections.scripts().insertOne({ ...draft, _id, status: "draft", created_at: new Date() });
  const row = () => collections.scripts().findOne({ _id });

  try {
    const noop = await updateScript(id, draft, 0);
    const first = await updateScript(id, { ...draft, hook: "first edit" }, 0);
    expect(noop !== null && noop.version === undefined && first?.version === 1, "no-edit save writes nothing; a real edit from 0 moves to 1", {
      version: first?.version,
    });

    const newer = JSON.stringify(await row());
    const stale = () => updateScript(id, { ...draft, hook: "stale edit" }, 0);
    expect(
      (await isConflict(stale())) && (await isConflict(stale())) && JSON.stringify(await row()) === newer,
      "a stale save and its retry are refused, the newer text is untouched"
    );

    await setScriptStatus(id, "posted");
    expect((await row())?.version === first?.version, "marking posted doesn't bump the version");

    const version = (await row())?.version ?? 0;
    const results = await Promise.allSettled([
      updateScript(id, { ...draft, hook: "racer A" }, version),
      updateScript(id, { ...draft, hook: "racer B" }, version),
    ]);
    const lost = results.filter((r) => r.status === "rejected" && r.reason instanceof VersionConflictError);
    const won = results.filter((r) => r.status === "fulfilled");
    expect(lost.length === 1 && won.length === 1, "of two overlapping saves exactly one lands", {
      statuses: results.map((r) => r.status),
    });

    expect((await updateScript(new ObjectId().toString(), draft, 0)) === null, "a missing script is null (404)");
  } finally {
    await collections.scripts().deleteOne({ _id });
    logger.info(CONTEXT, "Cleaned up test script");
  }
}

async function main(): Promise<void> {
  await connectToDatabase();
  await testRevisionShapes();
  await testVersionedSave();
}

main()
  .catch((error) => {
    logger.error(CONTEXT, "Scripts test run failed", error);
    process.exitCode = 1;
  })
  .finally(() => closeDatabaseConnection());
