import { beforeEach, describe, expect, it, vi } from "vitest";
import path from "node:path";
import { FakeDirectoryHandle } from "../../test/fakeFs";
import type { MaterialMeta } from "../../features/collection/materialsMetaService";

// sql.js needs its WASM binary. In the app Vite hands back a URL; under Node we hand it a
// file path, which sql.js reads from disk.
vi.mock("sql.js/dist/sql-wasm.wasm?url", () => ({
  default: path.resolve(process.cwd(), "node_modules/sql.js/dist/sql-wasm.wasm"),
}));

async function setup() {
  vi.resetModules();
  const fs = await import("./localFsProvider");
  const store = await import("./localMetaStore");
  const dir = new FakeDirectoryHandle("Family").put("a.jpg", "a", "image/jpeg");
  (window as unknown as { showDirectoryPicker: unknown }).showDirectoryPicker = vi.fn(async () => dir);
  await fs.localFsProvider.connect();
  return { fs, store, dir };
}

const meta = (over: Partial<MaterialMeta> = {}): MaterialMeta =>
  ({ tags: [], notes: "", connections: [], ...over }) as MaterialMeta;

beforeEach(() => {
  delete (window as unknown as { showDirectoryPicker?: unknown }).showDirectoryPicker;
});

describe("with no folder connected", () => {
  it("is unavailable and every read is empty", async () => {
    vi.resetModules();
    const store = await import("./localMetaStore");
    expect(store.localMetaStoreAvailable()).toBe(false);
    expect(await store.listLocalMaterials()).toEqual([]);
    expect(await store.listThumbnailedKeys()).toEqual(new Set());
    expect(await store.listRemovedKeys()).toEqual(new Set());
    expect(await store.listRemovedMaterials()).toEqual([]);
    expect((await store.getCatalogStats()).available).toBe(false);
    expect(store.localMetaStoreFilename()).toBe("zikaron-metadata.sqlite");
  });

  it("writes fail loudly rather than silently dropping data", async () => {
    vi.resetModules();
    const store = await import("./localMetaStore");
    await expect(store.saveLocalMaterialMeta("a", "a", meta())).rejects.toThrow("No writable local folder is connected");
  });
});

describe("with a connected folder", () => {
  it("creates the sidecar file as soon as it is first opened", async () => {
    const { store, dir, fs } = await setup();
    expect(store.localMetaStoreAvailable()).toBe(true);
    expect(await store.listLocalMaterials()).toEqual([]);
    expect(dir.has(fs.METADATA_FILENAME)).toBe(true);
  });

  it("round-trips a material's metadata and provenance", async () => {
    const { store } = await setup();
    await store.saveLocalMaterialMeta(
      "albums/a.jpg",
      "a.jpg",
      meta({
        tags: ["wedding", "1948"],
        notes: "Aunt Rivka",
        location: "Stryj",
        locationCoords: { lat: 49.25, lon: 23.85 },
        connections: [],
        aiSummary: { summary: "s", entities: { people: [], organizations: [], locations: [], dates: [], events: [] }, keywords: ["k"], confidence: 0.5 },
        faces: [{ id: "f1", label: "Rivka", dataUrl: "data:x" }] as never,
        extractedText: { text: "hello", pageCount: 1, totalPages: 1, pageOffsets: [0] } as never,
      }),
      { source: "external", origin: "Desktop/old" }
    );

    const [rec] = await store.listLocalMaterials();
    expect(rec).toMatchObject({ key: "albums/a.jpg", name: "a.jpg", source: "external", origin: "Desktop/old", thumbnail: null });
    expect(rec.meta).toMatchObject({
      tags: ["wedding", "1948"],
      notes: "Aunt Rivka",
      location: "Stryj",
      locationCoords: { lat: 49.25, lon: 23.85 },
    });
    expect(rec.meta.aiSummary?.keywords).toEqual(["k"]);
    expect(rec.meta.faces).toHaveLength(1);
    expect(rec.meta.extractedText).toMatchObject({ text: "hello" });
    expect(rec.meta.aiTimeline).toBeUndefined();
    expect(Object.keys(await store.listLocalMaterialMetas())).toEqual(["albums/a.jpg"]);
  });

  it("persists across a reopen of the same folder (the file is the source of truth)", async () => {
    const { store, dir, fs } = await setup();
    await store.saveLocalMaterialMeta("a.jpg", "a.jpg", meta({ notes: "kept" }));

    vi.resetModules();
    const fs2 = await import("./localFsProvider");
    const store2 = await import("./localMetaStore");
    (window as unknown as { showDirectoryPicker: unknown }).showDirectoryPicker = vi.fn(async () => dir);
    await fs2.localFsProvider.connect();
    expect(fs.METADATA_FILENAME).toBe(fs2.METADATA_FILENAME);
    expect((await store2.listLocalMaterials())[0].meta.notes).toBe("kept");
  });

  it("saving again updates in place and keeps a stored thumbnail", async () => {
    const { store } = await setup();
    await store.saveLocalThumbnail("a.jpg", "a.jpg", "data:image/jpeg;base64,THUMB");
    await store.saveLocalMaterialMeta("a.jpg", "a.jpg", meta({ notes: "v1" }));
    await store.saveLocalMaterialMeta("a.jpg", "a.jpg", meta({ notes: "v2" }));
    const recs = await store.listLocalMaterials();
    expect(recs).toHaveLength(1);
    expect(recs[0].meta.notes).toBe("v2");
    expect(recs[0].thumbnail).toBe("data:image/jpeg;base64,THUMB");
    expect(await store.listThumbnailedKeys()).toEqual(new Set(["a.jpg"]));
  });

  it("saveLocalThumbnail creates a bare row for an unedited file", async () => {
    const { store } = await setup();
    await store.saveLocalThumbnail("b.jpg", "b.jpg", "data:t");
    const [rec] = await store.listLocalMaterials();
    expect(rec).toMatchObject({ key: "b.jpg", source: "folder", thumbnail: "data:t" });
    expect(rec.meta.tags).toEqual([]);
  });

  it("removal tombstones the row, clears its metadata, and restore brings back the row only", async () => {
    const { store } = await setup();
    await store.saveLocalMaterialMeta("a.jpg", "a.jpg", meta({ tags: ["x"], notes: "n" }));
    await store.saveLocalThumbnail("a.jpg", "a.jpg", "data:t");
    await store.removeLocalMaterial("a.jpg", "a.jpg");

    expect(await store.listLocalMaterials()).toEqual([]);
    expect(await store.listRemovedKeys()).toEqual(new Set(["a.jpg"]));
    expect(await store.listRemovedMaterials()).toEqual([{ key: "a.jpg", name: "a.jpg" }]);
    expect(await store.listThumbnailedKeys()).toEqual(new Set());

    await store.restoreLocalMaterial("a.jpg");
    const [rec] = await store.listLocalMaterials();
    expect(rec.key).toBe("a.jpg");
    expect(rec.meta.tags).toEqual([]);
    expect(rec.meta.notes).toBe("");
    expect(await store.listRemovedKeys()).toEqual(new Set());
  });

  // BUG: the removal UPDATE nulls tags/notes/ai_*/faces/thumbnail but not extracted_text, so a
  // document's full text outlives its removal ("nothing lingers about a material the family
  // chose to take out") and reappears on restore. localMetaStore.ts removeLocalMaterialImpl.
  it.fails("removal also clears the document text extracted from the file", async () => {
    const { store } = await setup();
    await store.saveLocalMaterialMeta(
      "a.pdf",
      "a.pdf",
      meta({ extractedText: { text: "secret memoir", pageCount: 1, totalPages: 1, pageOffsets: [0] } as never })
    );
    await store.removeLocalMaterial("a.pdf", "a.pdf");
    await store.restoreLocalMaterial("a.pdf");
    const [rec] = await store.listLocalMaterials();
    expect(rec.meta.extractedText).toBeUndefined();
  });

  it("removing a material never seen before still records the tombstone", async () => {
    const { store } = await setup();
    await store.removeLocalMaterial("ghost.jpg", "ghost.jpg");
    expect(await store.listRemovedKeys()).toEqual(new Set(["ghost.jpg"]));
  });

  it("rekey moves a row (and its metadata) to a new key, replacing any occupant", async () => {
    const { store } = await setup();
    await store.saveLocalMaterialMeta("old.jpg", "old.jpg", meta({ notes: "mine" }));
    await store.saveLocalMaterialMeta("new/old.jpg", "squatter", meta({ notes: "squatter" }));
    await store.rekeyLocalMaterial("old.jpg", "new/old.jpg", "old.jpg");
    const recs = await store.listLocalMaterials();
    expect(recs).toHaveLength(1);
    expect(recs[0]).toMatchObject({ key: "new/old.jpg", name: "old.jpg" });
    expect(recs[0].meta.notes).toBe("mine");
  });

  it("concurrent saves are serialised and none is lost", async () => {
    const { store } = await setup();
    await Promise.all(
      Array.from({ length: 8 }, (_, i) => store.saveLocalMaterialMeta(`f${i}.jpg`, `f${i}.jpg`, meta({ notes: `n${i}` })))
    );
    const recs = await store.listLocalMaterials();
    expect(recs.map((r) => r.key).sort()).toEqual(Array.from({ length: 8 }, (_, i) => `f${i}.jpg`));
  });

  it("one failing operation does not wedge the queue", async () => {
    const { store } = await setup();
    const bad = store.saveLocalMaterialMeta("a", "a", undefined as never);
    await expect(bad).rejects.toBeDefined();
    await store.saveLocalMaterialMeta("ok.jpg", "ok.jpg", meta());
    expect((await store.listLocalMaterials()).map((r) => r.key)).toEqual(["ok.jpg"]);
  });

  it("reports catalog stats with real field coverage", async () => {
    const { store } = await setup();
    await store.saveLocalMaterialMeta("a.jpg", "a.jpg", meta({ tags: ["t"], notes: "n", location: "Lviv" }));
    await store.saveLocalMaterialMeta("b.jpg", "b.jpg", meta(), { source: "external", origin: "" });
    await store.saveLocalThumbnail("a.jpg", "a.jpg", "data:t");
    await store.removeLocalMaterial("b.jpg", "b.jpg");

    const stats = await store.getCatalogStats();
    expect(stats).toMatchObject({
      available: true,
      filename: "zikaron-metadata.sqlite",
      schemaVersion: "5",
      totalMaterials: 2,
      activeMaterials: 1,
      removedMaterials: 1,
      bySource: { folder: 1, external: 1 },
    });
    expect(stats.fileSizeBytes).toBeGreaterThan(0);
    expect(stats.fieldCoverage).toMatchObject({ tags: 1, notes: 1, location: 1, thumbnail: 1, aiSummary: 0 });
    expect(stats.latestUpdatedAt! >= stats.oldestUpdatedAt!).toBe(true);
  });
});
