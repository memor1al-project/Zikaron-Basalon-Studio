import { beforeEach, describe, expect, it, vi } from "vitest";
import type { FakeStore } from "../../test/fakeFirestore";

const store = vi.hoisted(() => new Map<string, Record<string, unknown>>()) as FakeStore;
const state = vi.hoisted(() => ({ configured: true }));
vi.mock("../../lib/firebase", () => ({
  get db() {
    return state.configured ? {} : null;
  },
}));
vi.mock("firebase/firestore", async () => (await import("../../test/fakeFirestore")).makeFakeFirestore(store));

import { getFamilyTree, saveFamilyTree } from "./familyTreeService";
import type { FamilyTree } from "./familyTree";

beforeEach(() => {
  store.clear();
  state.configured = true;
});

const tree: FamilyTree = {
  people: [{ id: "I1", firstName: "Miriam", lastName: "Helfgott", sex: "F", birthDate: undefined }],
  unions: [{ id: "F1", partnerIds: ["I1"], childIds: [] }],
};

describe("family tree persistence", () => {
  it("returns an empty tree when none is saved", async () => {
    expect(await getFamilyTree("u")).toEqual({ people: [], unions: [] });
  });

  it("saves under the story's details and reads it back, dropping undefined fields", async () => {
    await saveFamilyTree("u", tree);
    const stored = store.get("stories/u/details/familyTree")!;
    expect(stored.updatedAt).toBe("SERVER_TS");
    expect(Object.keys((stored.people as object[])[0])).not.toContain("birthDate");
    expect(await getFamilyTree("u")).toEqual({
      people: [{ id: "I1", firstName: "Miriam", lastName: "Helfgott", sex: "F" }],
      unions: tree.unions,
    });
  });

  it("refuses a tree that would exceed Firestore's document limit, naming the cause", async () => {
    const big: FamilyTree = {
      people: Array.from({ length: 10 }, (_, i) => ({
        id: `I${i}`,
        firstName: "P",
        lastName: "Q",
        sex: "" as const,
        photo: "x".repeat(100_000),
      })),
      unions: [],
    };
    await expect(saveFamilyTree("u", big)).rejects.toThrow(/too large to save.*portraits/);
    expect(store.has("stories/u/details/familyTree")).toBe(false);
  });

  it("tolerates a stored document missing its arrays", async () => {
    store.set("stories/u/details/familyTree", {});
    expect(await getFamilyTree("u")).toEqual({ people: [], unions: [] });
  });

  it("throws when Firebase isn't configured", async () => {
    state.configured = false;
    await expect(getFamilyTree("u")).rejects.toThrow("Firebase is not configured");
  });
});
