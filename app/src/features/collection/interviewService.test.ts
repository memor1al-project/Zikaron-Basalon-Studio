import { beforeEach, describe, expect, it, vi } from "vitest";

// An in-memory Firestore: enough of getDoc/setDoc/deleteDoc for this service's usage.
const docs = new Map<string, Record<string, unknown>>();
const state = vi.hoisted(() => ({ dbConfigured: true }));

vi.mock("../../lib/firebase", () => ({
  get db() {
    return state.dbConfigured ? { fake: true } : null;
  },
}));
vi.mock("firebase/firestore", () => ({
  doc: (_db: unknown, ...segments: string[]) => ({ path: segments.join("/") }),
  getDoc: async (ref: { path: string }) => ({
    exists: () => docs.has(ref.path),
    data: () => docs.get(ref.path),
  }),
  setDoc: async (ref: { path: string }, data: Record<string, unknown>) => {
    docs.set(ref.path, JSON.parse(JSON.stringify(data)));
  },
  deleteDoc: async (ref: { path: string }) => {
    docs.delete(ref.path);
  },
  serverTimestamp: () => "TS",
}));

import {
  discardResetBackup,
  EMPTY_SECTION,
  getResetBackup,
  getSection,
  resetStory,
  saveSection,
  STORY_SECTION_KEYS,
  undoReset,
} from "./interviewService";

beforeEach(() => {
  docs.clear();
  state.dbConfigured = true;
});

describe("getSection", () => {
  it("returns the empty section when nothing is stored", async () => {
    expect(await getSection("u", "scene")).toBe(EMPTY_SECTION);
  });

  it("normalises missing fields and adds people to old events", async () => {
    docs.set("stories/u/details/scene", {
      answers: { a: "x" },
      events: [{ id: "e", title: "T", resourceKeys: [] }],
    });
    const s = await getSection("u", "scene");
    expect(s.answers).toEqual({ a: "x" });
    expect(s.answerSources).toEqual({});
    expect(s.resourceKeys).toEqual([]);
    expect(s.events[0].people).toEqual([]);
  });

  it("migrates the legacy '— drafted from' suffix into answerSources", async () => {
    docs.set("stories/u/details/scene", {
      answers: { a: "My answer\n\n— drafted from diary.pdf", b: "Plain" },
      answerSources: { b: "keep.pdf" },
    });
    const s = await getSection("u", "scene");
    expect(s.answers).toEqual({ a: "My answer", b: "Plain" });
    expect(s.answerSources).toEqual({ b: "keep.pdf", a: "diary.pdf" });
  });

  it("does not overwrite an existing source with the legacy one", async () => {
    docs.set("stories/u/details/scene", {
      answers: { a: "Ans — drafted from old.pdf" },
      answerSources: { a: "new.pdf" },
    });
    expect((await getSection("u", "scene")).answerSources).toEqual({ a: "new.pdf" });
  });

  it("throws a clear error when Firebase is not configured", async () => {
    state.dbConfigured = false;
    await expect(getSection("u", "scene")).rejects.toThrow("Firebase is not configured");
  });
});

describe("saveSection", () => {
  it("strips undefined values at any depth and stamps updatedAt", async () => {
    await saveSection("u", "warYears", {
      answers: { a: "x" },
      resourceKeys: [],
      events: [{ id: "e", title: "T", when: undefined, resourceKeys: ["k"], locationCoords: undefined }],
    });
    const stored = docs.get("stories/u/details/warYears")!;
    expect(stored.updatedAt).toBe("TS");
    expect(stored.events).toEqual([{ id: "e", title: "T", resourceKeys: ["k"] }]);
  });

  it("writes whole: a cleared source key does not come back", async () => {
    await saveSection("u", "scene", { answers: {}, answerSources: { a: "x.pdf" }, resourceKeys: [], events: [] });
    await saveSection("u", "scene", { answers: {}, answerSources: {}, resourceKeys: [], events: [] });
    expect((await getSection("u", "scene")).answerSources).toEqual({});
  });
});

describe("reset and undo", () => {
  it("clears all sections, parks a backup, and undo restores and discards it", async () => {
    await saveSection("u", "scene", { answers: { a: "keep me" }, resourceKeys: ["r"], events: [] });
    await saveSection("u", "afterWar", { answers: { b: "me too" }, resourceKeys: [], events: [] });

    const backup = await resetStory("u");
    expect(backup.sections.scene.answers).toEqual({ a: "keep me" });
    expect(typeof backup.at).toBe("number");

    for (const key of STORY_SECTION_KEYS) {
      const s = await getSection("u", key);
      expect(s.answers).toEqual({});
      expect(s.events).toEqual([]);
    }
    expect(await getResetBackup("u")).not.toBeNull();

    await undoReset("u");
    expect((await getSection("u", "scene")).answers).toEqual({ a: "keep me" });
    expect((await getSection("u", "afterWar")).answers).toEqual({ b: "me too" });
    expect(await getResetBackup("u")).toBeNull();
  });

  it("reset gives each section its own empty object", async () => {
    await resetStory("u");
    const a = await getSection("u", "scene");
    a.answers.x = "mutated";
    expect((await getSection("u", "warYears")).answers).toEqual({});
  });

  it("undoReset with no backup is a no-op", async () => {
    await saveSection("u", "scene", { answers: { a: "x" }, resourceKeys: [], events: [] });
    await undoReset("u");
    expect((await getSection("u", "scene")).answers).toEqual({ a: "x" });
  });

  it("getResetBackup tolerates a malformed document and discard removes it", async () => {
    docs.set("stories/u/details/resetBackup", { at: 5 });
    expect(await getResetBackup("u")).toBeNull();
    docs.set("stories/u/details/resetBackup", { sections: {}, at: 5 });
    expect(await getResetBackup("u")).toEqual({ sections: {}, at: 5 });
    await discardResetBackup("u");
    expect(await getResetBackup("u")).toBeNull();
  });
});
