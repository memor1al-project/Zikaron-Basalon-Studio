import { deleteField, doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";
import { db } from "../../lib/firebase";
import type { StorageProviderId } from "../../lib/storage/types";

/**
 * Phase 0/1 simplification: one active story per user, keyed by uid.
 * The full stories/{storyId} model (docs/plan/01-architecture.md) waits
 * until multi-story support is actually needed.
 */
export interface PersistedStory {
  storageProvider: StorageProviderId;
  storageLabel: string;
  driveFolderId?: string; // only set when storageProvider === "google-drive"
  /** Set when the user ticked specific files rather than taking the whole folder. */
  driveFileIds?: string[];
  fileCount?: number;
}

function requireDb() {
  if (!db) throw new Error("Firebase is not configured");
  return db;
}

export async function getCurrentStory(uid: string): Promise<PersistedStory | null> {
  const snap = await getDoc(doc(requireDb(), "stories", uid));
  return snap.exists() ? (snap.data() as PersistedStory) : null;
}

/**
 * `resetDriveFileIds` clears a previously remembered file selection (the write merges, so
 * simply omitting the field would leave the old one behind).
 */
export async function saveStorageConnection(
  uid: string,
  story: PersistedStory,
  options: { resetDriveFileIds?: boolean } = {}
): Promise<void> {
  await setDoc(
    doc(requireDb(), "stories", uid),
    {
      ownerUid: uid,
      ...story,
      ...(options.resetDriveFileIds && !story.driveFileIds ? { driveFileIds: deleteField() } : {}),
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
}
