import { strFromU8, unzipSync, zipSync } from "fflate";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FakeDirectoryHandle } from "../../test/fakeFs";
import type { LocalMaterialRecord } from "../../lib/storage/localMetaStore";
import type { ProviderFile } from "../../lib/storage/types";

const state = vi.hoisted(() => ({ dir: null as unknown }));
const urls = new Map<string, Uint8Array>();

vi.mock("../../lib/storage/localFsProvider", () => ({
  METADATA_FILENAME: "zikaron-metadata.sqlite",
  getConnectedDirectory: () => state.dir,
}));
vi.mock("../../lib/storage/blobUrl", () => ({
  getObjectUrlFor: async (file: ProviderFile) => {
    const url = `blob:${file.ref.id}`;
    if (!urls.has(url)) throw new Error("gone");
    return url;
  },
}));

import { exportStory, importStory, BUNDLE_FORMAT, BUNDLE_FORMAT_VERSION } from "./exportBundle";

const file = (id: string): ProviderFile => ({ ref: { providerId: "local", id }, name: id, mimeType: "image/jpeg" });
const record = (key: string, name: string, source: "folder" | "external" = "folder"): LocalMaterialRecord => ({
  key,
  name,
  source,
  origin: "",
  thumbnail: null,
  meta: { tags: [], notes: "", connections: [] },
});
const keyOf = (id: string) => `local_${encodeURIComponent(id)}`;

let saved: Uint8Array;

beforeEach(() => {
  urls.clear();
  state.dir = null;
  saved = new Uint8Array();
  // Capture what the export writes through the save-file picker.
  const chunks: BlobPart[] = [];
  (window as unknown as { showSaveFilePicker: unknown }).showSaveFilePicker = vi.fn(async () => ({
    createWritable: async () => ({
      write: async (blob: Blob) => {
        chunks.push(blob);
      },
      close: async () => {
        saved = new Uint8Array(await new Blob(chunks).arrayBuffer());
      },
    }),
  }));
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => new Response(urls.get(url) as BlobPart))
  );
});

describe("exportStory", () => {
  it("needs a connected folder", async () => {
    await expect(
      exportStory({ files: [], records: [], storyLabel: "x", schemaVersion: null, revision: null })
    ).rejects.toThrow("Connect the story's folder before exporting.");
  });

  it("needs the catalog file to exist", async () => {
    state.dir = new FakeDirectoryHandle("F");
    await expect(
      exportStory({ files: [], records: [], storyLabel: "x", schemaVersion: null, revision: null })
    ).rejects.toThrow(/no catalog file yet/);
  });

  it("packs materials, the catalog and a manifest; lists unreachable and unreadable ones as missing", async () => {
    state.dir = new FakeDirectoryHandle("F").put("zikaron-metadata.sqlite", "SQLITE-BYTES");
    urls.set("blob:albums/a.jpg", new TextEncoder().encode("AAA"));
    // "broken.jpg" has a file entry but its URL can't be opened; "ghost.jpg" has no file at all.
    const progress = vi.fn();

    const { manifest, filename } = await exportStory({
      files: [file("albums/a.jpg"), file("broken.jpg")],
      records: [
        record(keyOf("albums/a.jpg"), "albums/a.jpg"),
        record(keyOf("broken.jpg"), "broken.jpg"),
        record(keyOf("ghost.jpg"), "ghost.jpg", "external"),
        record(keyOf("evil"), "evil", "folder"),
      ],
      storyLabel: "Helfgott Story!",
      schemaVersion: "5",
      revision: "2026-12-16T00:00:00Z",
      onProgress: progress,
    });

    expect(filename).toMatch(/^Helfgott-Story-\d{4}-\d{2}-\d{2}\.zikaron\.zip$/);
    expect(manifest).toMatchObject({
      format: BUNDLE_FORMAT,
      formatVersion: BUNDLE_FORMAT_VERSION,
      story: { label: "Helfgott Story!" },
      database: { filename: "zikaron-metadata.sqlite", schemaVersion: "5", sizeBytes: 12 },
      counts: { materials: 4, included: 1, missing: 3 },
    });
    expect(manifest.bom.map((b) => [b.name, b.included])).toEqual([
      ["albums/a.jpg", true],
      ["broken.jpg", false],
      ["ghost.jpg", false],
      ["evil", false],
    ]);
    expect(manifest.bom[1].reason).toBe("gone");
    expect(manifest.bom[2].reason).toMatch(/not reachable/);
    expect(progress).toHaveBeenCalled();

    const entries = unzipSync(saved);
    expect(Object.keys(entries).sort()).toEqual(["manifest.json", "materials/albums/a.jpg", "zikaron-metadata.sqlite"]);
    expect(strFromU8(entries["materials/albums/a.jpg"])).toBe("AAA");
    expect(strFromU8(entries["zikaron-metadata.sqlite"])).toBe("SQLITE-BYTES");
    expect(JSON.parse(strFromU8(entries["manifest.json"])).counts.included).toBe(1);
  });

  it("strips path traversal from archive names", async () => {
    state.dir = new FakeDirectoryHandle("F").put("zikaron-metadata.sqlite", "DB");
    urls.set("blob:x", new TextEncoder().encode("X"));
    await exportStory({
      files: [file("x")],
      records: [record(keyOf("x"), "../../etc/./passwd")],
      storyLabel: "s",
      schemaVersion: null,
      revision: null,
    });
    expect(Object.keys(unzipSync(saved))).toContain("materials/etc/passwd");
    expect(Object.keys(unzipSync(saved)).some((n) => n.includes(".."))).toBe(false);
  });
});

describe("importStory", () => {
  const manifest = (over: Record<string, unknown> = {}) =>
    JSON.stringify({ format: BUNDLE_FORMAT, formatVersion: 1, ...over });
  const archiveOf = (entries: Record<string, string>) =>
    new File(
      [zipSync(Object.fromEntries(Object.entries(entries).map(([k, v]) => [k, new TextEncoder().encode(v)]))) as BlobPart],
      "a.zikaron.zip"
    );

  it("needs a connected folder, a manifest, and the right format and version", async () => {
    await expect(importStory(archiveOf({}))).rejects.toThrow("Connect a folder to import into first.");

    state.dir = new FakeDirectoryHandle("T");
    await expect(importStory(archiveOf({ "materials/a.jpg": "A" }))).rejects.toThrow(/no manifest inside/);
    await expect(importStory(archiveOf({ "manifest.json": manifest({ format: "other" }) }))).rejects.toThrow(
      /different tool/
    );
    await expect(importStory(archiveOf({ "manifest.json": manifest({ formatVersion: 99 }) }))).rejects.toThrow(
      /newer version/
    );
  });

  it("restores nested materials and the catalog into an empty folder", async () => {
    const dir = new FakeDirectoryHandle("T");
    state.dir = dir;
    const result = await importStory(
      archiveOf({
        "manifest.json": manifest(),
        "materials/a.jpg": "A",
        "materials/letters/1943/scan.txt": "S",
        "zikaron-metadata.sqlite": "DB",
      })
    );
    expect(result).toMatchObject({ written: 2, skipped: 0, databaseRestored: true });
    expect(await dir.readText("a.jpg")).toBe("A");
    expect(await dir.readText("letters/1943/scan.txt")).toBe("S");
    expect(await dir.readText("zikaron-metadata.sqlite")).toBe("DB");
  });

  it("never overwrites existing files or an existing catalog", async () => {
    const dir = new FakeDirectoryHandle("T").put("a.jpg", "NEWER").put("zikaron-metadata.sqlite", "MINE");
    state.dir = dir;
    const result = await importStory(
      archiveOf({
        "manifest.json": manifest(),
        "materials/a.jpg": "OLD",
        "materials/b.jpg": "B",
        "zikaron-metadata.sqlite": "THEIRS",
      })
    );
    expect(result).toMatchObject({ written: 1, skipped: 1, databaseRestored: false });
    expect(await dir.readText("a.jpg")).toBe("NEWER");
    expect(await dir.readText("zikaron-metadata.sqlite")).toBe("MINE");
  });

  it("round-trips an export", async () => {
    state.dir = new FakeDirectoryHandle("Src").put("zikaron-metadata.sqlite", "DB");
    urls.set("blob:p/q.txt", new TextEncoder().encode("hello"));
    await exportStory({
      files: [file("p/q.txt")],
      records: [record(keyOf("p/q.txt"), "p/q.txt")],
      storyLabel: "S",
      schemaVersion: null,
      revision: null,
    });
    const target = new FakeDirectoryHandle("Dst");
    state.dir = target;
    const result = await importStory(new File([saved as BlobPart], "x.zip"));
    expect(result.written).toBe(1);
    expect(await target.readText("p/q.txt")).toBe("hello");
    expect(await target.readText("zikaron-metadata.sqlite")).toBe("DB");
  });
});
