// Optimistic concurrency for documents she edits by hand (contracts, scripts).
// An editor sends the `version` it opened on; a write lands only while the
// stored document is still at that version, and increments it.
import type { ObjectId } from "mongodb";

export const CHANGED_ELSEWHERE_MESSAGE = "This was changed elsewhere — reopen to see the latest version";

// Thrown when the document is no longer at the version the caller was working
// from. Nothing was stored; routes map it to 409.
export class VersionConflictError extends Error {
  constructor() {
    super(CHANGED_ELSEWHERE_MESSAGE);
    this.name = "VersionConflictError";
  }
}

type Versioned = { version?: number };

// A document with no `version` field (stored before it existed) is at version 0.
export function versionOf(doc: Versioned): number {
  return doc.version ?? 0;
}

export function assertVersion(doc: Versioned, expected: number): void {
  if (versionOf(doc) !== expected) throw new VersionConflictError();
}

// Matches the document only while its version is still the one that was read.
// Version 0 also matches a missing field, so older documents need no migration
// ($inc creates it at 1 on their first write).
export function versionFilter(doc: Versioned & { _id: ObjectId }) {
  const version = versionOf(doc);
  if (version !== 0) return { _id: doc._id, version };
  return { _id: doc._id, $or: [{ version: 0 }, { version: { $exists: false } }] };
}
