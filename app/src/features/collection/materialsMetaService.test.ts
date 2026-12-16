import { beforeEach, describe, expect, it, vi } from "vitest";
import type { FakeStore } from "../../test/fakeFirestore";

const store = vi.hoisted(() => new Map<string, Record<string, unknown>>()) as FakeStore;
vi.mock("../../lib/firebase", () => ({ db: {} }));
vi.mock("firebase/firestore", async () => (await import("../../test/fakeFirestore")).makeFakeFirestore(store));

import { deleteMaterialMeta, listMaterialMetas, metaKeyFor, saveMaterialMeta, type MaterialMeta } from "./materialsMetaService";

beforeEach(() => store.clear());

describe("metaKeyFor", () => {
  it("is slash-free so it is a valid single Firestore document id", () => {
    const key = metaKeyFor({ providerId: "local", id: "albums/1948/wedding.jpg" });
    expect(key).toBe("local_albums%2F1948%2Fwedding.jpg");
    expect(key).not.toContain("/");
  });
  it("keeps providers apart", () => {
    expect(metaKeyFor({ providerId: "local", id: "a" })).not.toBe(metaKeyFor({ providerId: "google-drive", id: "a" }));
  });
});

describe("material metadata in Firestore", () => {
  const meta: MaterialMeta = { tags: ["wedding"], notes: "n", connections: [], location: "Stryj", locationCoords: { lat: 1, lon: 2 } };

  it("saves and lists with defaults for absent fields", async () => {
    await saveMaterialMeta("u", "k1", meta);
    await saveMaterialMeta("u", "k2", { tags: [], notes: "", connections: [] });
    const all = await listMaterialMetas("u");
    expect(Object.keys(all).sort()).toEqual(["k1", "k2"]);
    expect(all.k1).toMatchObject({ tags: ["wedding"], location: "Stryj", locationCoords: { lat: 1, lon: 2 } });
    expect(all.k2.location).toBeUndefined();
    expect(all.k2.locationCoords).toBeUndefined();
    expect(all.k2.aiSummary).toBeUndefined();
  });

  it("scopes a list to the user's own story", async () => {
    await saveMaterialMeta("u", "k1", meta);
    await saveMaterialMeta("other", "k9", meta);
    expect(Object.keys(await listMaterialMetas("u"))).toEqual(["k1"]);
  });

  it("deletes", async () => {
    await saveMaterialMeta("u", "k1", meta);
    await deleteMaterialMeta("u", "k1");
    expect(await listMaterialMetas("u")).toEqual({});
  });

  it("refuses an oversized material and says which part is largest", async () => {
    const huge = {
      ...meta,
      faces: [{ id: "f", label: "x", dataUrl: "y".repeat(950_000) }],
      aiTranscript: { transcript: "short", language: "en" },
    } as unknown as MaterialMeta;
    await expect(saveMaterialMeta("u", "k", huge)).rejects.toThrow(/too large to save.*face crops/s);
    expect(store.size).toBe(0);
  });
});
