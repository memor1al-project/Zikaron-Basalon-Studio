import { beforeEach, describe, expect, it, vi } from "vitest";
import { FakeDirectoryHandle } from "../../test/fakeFs";
import type { StorageConnection } from "./types";

const conn: StorageConnection = { providerId: "local", label: "x" };

/** Each test gets a pristine module: the provider keeps its file maps at module scope. */
async function load() {
  vi.resetModules();
  return import("./localFsProvider");
}

function pickFolder(dir: FakeDirectoryHandle) {
  (window as unknown as { showDirectoryPicker: unknown }).showDirectoryPicker = vi.fn(async () => dir);
}

beforeEach(() => {
  delete (window as unknown as { showDirectoryPicker?: unknown }).showDirectoryPicker;
  delete (window as unknown as { showOpenFilePicker?: unknown }).showOpenFilePicker;
  URL.createObjectURL = vi.fn(() => "blob:fake") as never;
  URL.revokeObjectURL = vi.fn() as never;
});

describe("id helpers", () => {
  it("recognises and strips the external: namespace", async () => {
    const m = await load();
    expect(m.isExternalId("external:a.jpg")).toBe(true);
    expect(m.isExternalId("a.jpg")).toBe(false);
    expect(m.displayNameForId("external:a.jpg")).toBe("a.jpg");
    expect(m.displayNameForId("sub/a.jpg")).toBe("sub/a.jpg");
  });
});

describe("connect with the File System Access API", () => {
  it("scans recursively, keys by path, and skips hidden files and the metadata sidecar", async () => {
    const m = await load();
    const dir = new FakeDirectoryHandle("Family")
      .put("top.jpg", "a", "image/jpeg")
      .put("albums/wedding/1948.png", "bb", "image/png")
      .put("albums/scan001.jpg", "c", "image/jpeg")
      .put("scans/scan001.jpg", "dd", "image/jpeg")
      .put(".DS_Store", "x")
      .put("._top.jpg", "x")
      .put(m.METADATA_FILENAME, "sqlite");
    pickFolder(dir);

    const result = await m.localFsProvider.connect();
    expect(result).toEqual({ providerId: "local", label: "Family" });
    expect(m.getConnectedDirectory()).toBe(dir);

    const files = await m.localFsProvider.listFiles(conn);
    expect(files.map((f) => f.ref.id).sort()).toEqual([
      "albums/scan001.jpg",
      "albums/wedding/1948.png",
      "scans/scan001.jpg",
      "top.jpg",
    ]);
    const png = files.find((f) => f.ref.id === "albums/wedding/1948.png")!;
    expect(png).toMatchObject({ mimeType: "image/png", sizeBytes: 2, name: "albums/wedding/1948.png" });
  });

  it("stops descending below the maximum depth", async () => {
    const m = await load();
    const deep = Array.from({ length: 12 }, (_, i) => `d${i}`).join("/");
    pickFolder(new FakeDirectoryHandle("R").put("shallow.txt", "s", "text/plain").put(`${deep}/deep.txt`, "d", "text/plain"));
    await m.localFsProvider.connect();
    const ids = (await m.localFsProvider.listFiles(conn)).map((f) => f.ref.id);
    expect(ids).toEqual(["shallow.txt"]);
  });

  it("gives unknown types octet-stream and serves blobs by id", async () => {
    const m = await load();
    pickFolder(new FakeDirectoryHandle("R").put("mystery", "zz"));
    await m.localFsProvider.connect();
    const [file] = await m.localFsProvider.listFiles(conn);
    expect(file.mimeType).toBe("application/octet-stream");
    const blob = await m.localFsProvider.getFileBlob(conn, file.ref);
    expect(await blob.text()).toBe("zz");
    await expect(m.localFsProvider.getFileBlob(conn, { providerId: "local", id: "nope" })).rejects.toThrow(
      "Local file not found: nope"
    );
  });

  it("a second connect replaces the first folder's files", async () => {
    const m = await load();
    pickFolder(new FakeDirectoryHandle("A").put("a.txt", "1", "text/plain"));
    await m.localFsProvider.connect();
    pickFolder(new FakeDirectoryHandle("B").put("b.txt", "2", "text/plain"));
    await m.localFsProvider.connect();
    expect((await m.localFsProvider.listFiles(conn)).map((f) => f.ref.id)).toEqual(["b.txt"]);
  });
});

describe("fallback without showDirectoryPicker (the <input> path)", () => {
  it("connect reports 'Selected files' and has no writable directory", async () => {
    const m = await load();
    expect(await m.localFsProvider.connect()).toEqual({ providerId: "local", label: "Selected files" });
    expect(m.getConnectedDirectory()).toBeNull();
    expect(await m.tryResumeLocalDirectory()).toBe("unavailable");
  });

  it("registerLocalFiles replaces everything and drops hidden/sidecar files", async () => {
    const m = await load();
    m.registerLocalFiles([new File(["x"], "old.jpg", { type: "image/jpeg" })]);
    m.registerLocalFiles([
      new File(["a"], "a.jpg", { type: "image/jpeg" }),
      new File(["h"], ".hidden"),
      new File(["s"], m.METADATA_FILENAME),
    ]);
    expect((await m.localFsProvider.listFiles(conn)).map((f) => f.name)).toEqual(["a.jpg"]);
  });

  it("a folder picked through the fallback input keeps same-named files from different subfolders apart", async () => {
    const m = await load();
    const inFolder = (path: string) => {
      const file = new File([path], path.split("/").at(-1)!, { type: "image/jpeg" });
      Object.defineProperty(file, "webkitRelativePath", { value: path });
      return file;
    };
    m.registerLocalFiles([
      inFolder("Family/1940s/scan001.jpg"),
      inFolder("Family/1950s/scan001.jpg"),
      inFolder("Family/top.jpg"),
      inFolder("Family/.hidden/secret.jpg"),
      inFolder("Family/1940s/._scan001.jpg"),
    ]);
    const ids = (await m.localFsProvider.listFiles(conn)).map((f) => f.ref.id).sort();
    // The same ids a scan of that folder gives, so metadata matches either way.
    expect(ids).toEqual(["1940s/scan001.jpg", "1950s/scan001.jpg", "top.jpg"]);
    const blob = await m.localFsProvider.getFileBlob(conn, { providerId: "local", id: "1950s/scan001.jpg" });
    expect(await blob.text()).toBe("Family/1950s/scan001.jpg");
  });

  it("addLocalFiles adds without clearing and uses bare filenames as ids", async () => {
    const m = await load();
    m.registerLocalFiles([new File(["a"], "a.jpg")]);
    const added = m.addLocalFiles([new File(["b"], "b.jpg", { type: "image/jpeg" }), new File(["x"], ".DS_Store")]);
    expect(added).toEqual([
      { ref: { providerId: "local", id: "b.jpg" }, name: "b.jpg", mimeType: "image/jpeg", sizeBytes: 1 },
    ]);
    expect(m.getExternalFileNames()).toEqual([]);
    expect(await m.localFsProvider.listFiles(conn)).toHaveLength(2);
  });
});

describe("external files and de-duplication", () => {
  it("with a folder connected, added files are external: namespaced and tracked", async () => {
    const m = await load();
    pickFolder(new FakeDirectoryHandle("Family").put("I1.png", "folder", "image/png"));
    await m.localFsProvider.connect();

    const added = m.addLocalFiles([new File(["outside!"], "I1.png", { type: "image/png" })]);
    expect(added[0].ref.id).toBe("external:I1.png");
    expect(added[0].name).toBe("I1.png");
    expect(m.getExternalFileNames()).toEqual(["external:I1.png"]);

    const files = await m.localFsProvider.listFiles(conn);
    // Same name, different size: both are listed, under distinct ids, displayed without the prefix.
    expect(files.map((f) => f.ref.id).sort()).toEqual(["I1.png", "external:I1.png"]);
    expect(files.every((f) => f.name === "I1.png")).toBe(true);
  });

  it("dedupeAgainstFolder drops an outside copy that matches a folder file by name (case-insensitive) and size", async () => {
    const m = await load();
    const f = (id: string, name: string, size?: number) => ({
      ref: { providerId: "local" as const, id },
      name,
      mimeType: "image/png",
      sizeBytes: size,
    });
    const out = m.dedupeAgainstFolder([
      f("albums/I1.PNG", "albums/I1.PNG", 5),
      f("external:i1.png", "i1.png", 5),
      f("external:other.png", "other.png", 5),
      f("external:I1.png", "I1.png", 6),
    ]);
    expect(out.map((x) => x.ref.id)).toEqual(["albums/I1.PNG", "external:other.png", "external:I1.png"]);
  });

  it("duplicateExternalPairs links each outside duplicate to the folder copy", async () => {
    const m = await load();
    pickFolder(new FakeDirectoryHandle("Family").put("sub/I1.png", "12345", "image/png"));
    await m.localFsProvider.connect();
    m.addLocalFiles([new File(["12345"], "I1.png", { type: "image/png" }), new File(["zz"], "new.png")]);
    expect(m.duplicateExternalPairs()).toEqual([{ externalId: "external:I1.png", folderId: "sub/I1.png" }]);
    // and listFiles already hides the duplicate
    const ids = (await m.localFsProvider.listFiles(conn)).map((x) => x.ref.id);
    expect(ids).toContain("external:new.png");
    expect(ids).not.toContain("external:I1.png");
  });

  it("copyExternalFilesIntoFolder writes outside files into the folder and untracks them", async () => {
    const m = await load();
    const dir = new FakeDirectoryHandle("Family");
    pickFolder(dir);
    await m.localFsProvider.connect();
    m.addLocalFiles([new File(["hello"], "letter.txt", { type: "text/plain" })]);

    expect(await m.copyExternalFilesIntoFolder()).toBe(1);
    expect(m.getExternalFileNames()).toEqual([]);
    const written = await (await dir.getFileHandle("letter.txt")).getFile();
    expect(await written.text()).toBe("hello");
    expect(await m.copyExternalFilesIntoFolder()).toBe(0);
  });

  it("copyExternalFilesIntoFolder refuses without a writable folder", async () => {
    const m = await load();
    await expect(m.copyExternalFilesIntoFolder()).rejects.toThrow("No writable folder is connected");
  });
});

describe("object URLs and forgetting", () => {
  it("caches object URLs per file and returns null for unknown ones", async () => {
    const m = await load();
    m.registerLocalFiles([new File(["a"], "a.jpg")]);
    expect(m.getLocalObjectUrl("a.jpg")).toBe("blob:fake");
    m.getLocalObjectUrl("a.jpg");
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
    expect(m.getLocalObjectUrl("missing.jpg")).toBeNull();
  });

  it("forgetLocalFile removes the file and revokes its URL", async () => {
    const m = await load();
    m.registerLocalFiles([new File(["a"], "a.jpg"), new File(["b"], "b.jpg")]);
    m.getLocalObjectUrl("a.jpg");
    await m.forgetLocalFile("a.jpg");
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:fake");
    expect((await m.localFsProvider.listFiles(conn)).map((f) => f.ref.id)).toEqual(["b.jpg"]);
  });

  it("forgetAllLocalStorage returns to a blank slate", async () => {
    const m = await load();
    pickFolder(new FakeDirectoryHandle("F").put("a.txt", "1", "text/plain"));
    await m.localFsProvider.connect();
    m.addLocalFiles([new File(["2"], "b.txt")]);
    m.getLocalObjectUrl("a.txt");

    await m.forgetAllLocalStorage();

    expect(m.getConnectedDirectory()).toBeNull();
    expect(m.getExternalFileNames()).toEqual([]);
    expect(await m.localFsProvider.listFiles(conn)).toEqual([]);
    expect(URL.revokeObjectURL).toHaveBeenCalled();
    expect(await m.getResumedDirectoryLabel()).toBeNull();
  });
});

describe("picking outside files and folders", () => {
  it("pickExternalFiles returns null with no picker and [] when dismissed", async () => {
    const m = await load();
    expect(await m.pickExternalFiles()).toBeNull();
    (window as unknown as { showOpenFilePicker: unknown }).showOpenFilePicker = vi.fn(async () => {
      throw new DOMException("abort", "AbortError");
    });
    expect(await m.pickExternalFiles()).toEqual([]);
  });

  it("pickExternalFiles registers each file as external, skipping hidden ones", async () => {
    const m = await load();
    const handle = (name: string) => ({ getFile: async () => new File(["x"], name, { type: "image/png" }) });
    (window as unknown as { showOpenFilePicker: unknown }).showOpenFilePicker = vi.fn(async () => [
      handle("p.png"),
      handle(".hidden"),
    ]);
    const added = await m.pickExternalFiles();
    expect(added!.map((a) => a.ref.id)).toEqual(["external:p.png"]);
    expect(m.getExternalFileNames()).toEqual(["external:p.png"]);
  });

  it("pickExternalFolder returns null without the API, [] when dismissed, and prefixes paths with the folder name", async () => {
    const m = await load();
    expect(await m.pickExternalFolder()).toBeNull();

    (window as unknown as { showDirectoryPicker: unknown }).showDirectoryPicker = vi.fn(async () => {
      throw new DOMException("abort", "AbortError");
    });
    expect(await m.pickExternalFolder()).toEqual([]);

    pickFolder(new FakeDirectoryHandle("photos-1948").put("albums/wedding.jpg", "w", "image/jpeg").put(".x", "h"));
    const added = await m.pickExternalFolder();
    expect(added).toEqual([
      {
        ref: { providerId: "local", id: "external:photos-1948/albums/wedding.jpg" },
        name: "photos-1948/albums/wedding.jpg",
        mimeType: "image/jpeg",
        sizeBytes: 1,
      },
    ]);
    // picking the same folder again adds nothing new
    expect(await m.pickExternalFolder()).toEqual([]);
  });
});
