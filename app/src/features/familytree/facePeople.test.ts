import { describe, expect, it } from "vitest";
import { namedFacesFrom, splitName, toPortrait } from "./facePeople";
import type { MaterialMeta } from "../collection/materialsMetaService";

const meta = (faces: { label?: string; dataUrl?: string }[]): MaterialMeta =>
  ({ tags: [], notes: "", connections: [], faces }) as unknown as MaterialMeta;

describe("namedFacesFrom", () => {
  it("dedupes by case-insensitive name, counts appearances, sorts by label", () => {
    const out = namedFacesFrom({
      a: meta([{ label: "Miriam", dataUrl: "d1" }, { label: "Aaron", dataUrl: "d2" }]),
      b: meta([{ label: " miriam ", dataUrl: "d3" }]),
    });
    expect(out).toEqual([
      { label: "Aaron", dataUrl: "d2", appearances: 1 },
      { label: "Miriam", dataUrl: "d1", appearances: 2 },
    ]);
  });

  it("skips unnamed faces and faces without a crop; tolerates missing faces", () => {
    const out = namedFacesFrom({
      a: meta([{ label: "  ", dataUrl: "d" }, { dataUrl: "d" }, { label: "X" }]),
      b: { tags: [], notes: "", connections: [] } as unknown as MaterialMeta,
    });
    expect(out).toEqual([]);
  });
});

describe("splitName", () => {
  it("uses the last word as the surname", () => {
    expect(splitName("Miriam Helfgott")).toEqual({ firstName: "Miriam", lastName: "Helfgott" });
    expect(splitName("Anna Maria Popper")).toEqual({ firstName: "Anna Maria", lastName: "Popper" });
  });
  it("treats a single word as a given name, and blank as empty", () => {
    expect(splitName("  Miriam ")).toEqual({ firstName: "Miriam", lastName: "" });
    expect(splitName("   ")).toEqual({ firstName: "", lastName: "" });
  });
});

describe("toPortrait", () => {
  it("resolves to an empty string when the image fails to load", async () => {
    const original = globalThis.Image;
    class BrokenImage {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_v: string) {
        queueMicrotask(() => this.onerror?.());
      }
    }
    globalThis.Image = BrokenImage as unknown as typeof Image;
    try {
      await expect(toPortrait("data:image/png;base64,xx")).resolves.toBe("");
    } finally {
      globalThis.Image = original;
    }
  });

  it("re-encodes via canvas as JPEG when the image loads", async () => {
    const original = globalThis.Image;
    class OkImage {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_v: string) {
        queueMicrotask(() => this.onload?.());
      }
    }
    globalThis.Image = OkImage as unknown as typeof Image;
    const ctx = { fillRect: () => {}, drawImage: () => {}, fillStyle: "" };
    const getContext = HTMLCanvasElement.prototype.getContext;
    const toDataURL = HTMLCanvasElement.prototype.toDataURL;
    HTMLCanvasElement.prototype.getContext = (() => ctx) as never;
    HTMLCanvasElement.prototype.toDataURL = ((type: string) => `data:${type};stub`) as never;
    try {
      await expect(toPortrait("data:x")).resolves.toBe("data:image/jpeg;stub");
    } finally {
      globalThis.Image = original;
      HTMLCanvasElement.prototype.getContext = getContext;
      HTMLCanvasElement.prototype.toDataURL = toDataURL;
    }
  });
});
