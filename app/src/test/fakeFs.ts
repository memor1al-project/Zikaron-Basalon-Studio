/**
 * A tiny in-memory stand-in for the File System Access API, enough for localFsProvider and
 * localMetaStore: directories you can list, files you can read and overwrite.
 */

export class FakeFileHandle {
  readonly kind = "file" as const;
  name: string;
  private store: { file: File };
  constructor(name: string, store: { file: File }) {
    this.name = name;
    this.store = store;
  }
  async getFile(): Promise<File> {
    return this.store.file;
  }
  async createWritable() {
    const store = this.store;
    const name = this.name;
    const chunks: BlobPart[] = [];
    return {
      write: async (data: BlobPart) => {
        chunks.push(data);
      },
      close: async () => {
        store.file = new File(chunks, name, { type: store.file.type });
      },
    };
  }
}

export class FakeDirectoryHandle {
  readonly kind = "directory" as const;
  private entries = new Map<string, FakeFileHandle | FakeDirectoryHandle>();
  name: string;
  constructor(name: string) {
    this.name = name;
  }

  /** Test helper: drop a file in, creating any subfolders along the path. */
  put(path: string, content: BlobPart | File = "", type = ""): this {
    const parts = path.split("/");
    const fileName = parts.pop()!;
    const dir = parts.reduce<FakeDirectoryHandle>((current, part) => {
      let next = current.entries.get(part);
      if (!(next instanceof FakeDirectoryHandle)) {
        next = new FakeDirectoryHandle(part);
        current.entries.set(part, next);
      }
      return next;
    }, this);
    const file = content instanceof File ? content : new File([content], fileName, { type });
    dir.entries.set(fileName, new FakeFileHandle(fileName, { file }));
    return this;
  }

  has(name: string): boolean {
    return this.entries.has(name);
  }

  async *values() {
    for (const entry of this.entries.values()) yield entry;
  }

  async getDirectoryHandle(name: string, options?: { create?: boolean }): Promise<FakeDirectoryHandle> {
    const existing = this.entries.get(name);
    if (existing instanceof FakeDirectoryHandle) return existing;
    if (!options?.create) throw new DOMException("not found", "NotFoundError");
    const dir = new FakeDirectoryHandle(name);
    this.entries.set(name, dir);
    return dir;
  }

  /** Test helper: read a file's text by path, or null if absent. */
  async readText(path: string): Promise<string | null> {
    const parts = path.split("/");
    const fileName = parts.pop()!;
    let dir: FakeDirectoryHandle = this as FakeDirectoryHandle;
    for (const part of parts) {
      const next = dir.entries.get(part);
      if (!(next instanceof FakeDirectoryHandle)) return null;
      dir = next;
    }
    const handle = dir.entries.get(fileName);
    return handle instanceof FakeFileHandle ? (await handle.getFile()).text() : null;
  }

  async getFileHandle(name: string, options?: { create?: boolean }): Promise<FakeFileHandle> {
    const existing = this.entries.get(name);
    if (existing instanceof FakeFileHandle) return existing;
    if (!options?.create) throw new DOMException("not found", "NotFoundError");
    const handle = new FakeFileHandle(name, { file: new File([], name) });
    this.entries.set(name, handle);
    return handle;
  }
}
