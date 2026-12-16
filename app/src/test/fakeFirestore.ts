/**
 * An in-memory stand-in for the slice of firebase/firestore the services use, for
 * `vi.mock("firebase/firestore", () => makeFakeFirestore(store))`.
 *
 * Paths are the doc segments joined with "/". setDoc honours { merge: true } with a shallow
 * merge, which is how Firestore treats top-level fields.
 */
export type FakeStore = Map<string, Record<string, unknown>>;

export function makeFakeFirestore(store: FakeStore) {
  const path = (segments: string[]) => segments.join("/");
  const snapshot = (id: string, data: Record<string, unknown> | undefined) => ({
    id,
    exists: () => data !== undefined,
    data: () => data,
  });

  return {
    doc: (_db: unknown, ...segments: string[]) => ({ path: path(segments), id: segments[segments.length - 1] }),
    collection: (_db: unknown, ...segments: string[]) => ({ path: path(segments) }),
    getDoc: async (ref: { path: string; id: string }) => snapshot(ref.id, store.get(ref.path)),
    getDocs: async (ref: { path: string }) => {
      const prefix = `${ref.path}/`;
      const docs = [...store.entries()]
        .filter(([key]) => key.startsWith(prefix) && !key.slice(prefix.length).includes("/"))
        .map(([key, data]) => snapshot(key.slice(prefix.length), data));
      return { forEach: (fn: (d: ReturnType<typeof snapshot>) => void) => docs.forEach(fn), size: docs.length };
    },
    setDoc: async (ref: { path: string }, data: Record<string, unknown>, options?: { merge?: boolean }) => {
      const next = JSON.parse(JSON.stringify(data));
      store.set(ref.path, options?.merge ? { ...(store.get(ref.path) ?? {}), ...next } : next);
    },
    deleteDoc: async (ref: { path: string }) => {
      store.delete(ref.path);
    },
    serverTimestamp: () => "SERVER_TS",
  };
}
