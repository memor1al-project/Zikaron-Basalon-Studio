import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ProviderFile } from "./storage/types";

const getObjectUrlFor = vi.fn();
vi.mock("./storage/blobUrl", () => ({ getObjectUrlFor: (f: ProviderFile) => getObjectUrlFor(f) }));

import { canThumbnail, makeThumbnail } from "./thumbnail";

const file = (mimeType: string): ProviderFile => ({ ref: { providerId: "local", id: "a" }, name: "a", mimeType });

describe("canThumbnail", () => {
  it("supports images, video and PDF only", () => {
    expect(canThumbnail(file("image/jpeg"))).toBe(true);
    expect(canThumbnail(file("video/mp4"))).toBe(true);
    expect(canThumbnail(file("application/pdf"))).toBe(true);
    expect(canThumbnail(file("text/plain"))).toBe(false);
    expect(canThumbnail(file("audio/mpeg"))).toBe(false);
  });
});

describe("makeThumbnail", () => {
  beforeEach(() => {
    getObjectUrlFor.mockReset();
  });

  it("returns null without touching storage for unsupported types", async () => {
    expect(await makeThumbnail(file("text/plain"))).toBeNull();
    expect(getObjectUrlFor).not.toHaveBeenCalled();
  });

  it("returns null instead of throwing when the file cannot be opened", async () => {
    getObjectUrlFor.mockImplementation(async () => {
      throw new Error("gone");
    });
    expect(await makeThumbnail(file("image/png"))).toBeNull();
  });

  it("scales an image down to 200px on the long edge and encodes JPEG at 0.6", async () => {
    getObjectUrlFor.mockResolvedValue("blob:x");
    const OriginalImage = globalThis.Image;
    class FakeImage {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      naturalWidth = 800;
      naturalHeight = 400;
      set src(_v: string) {
        queueMicrotask(() => this.onload?.());
      }
    }
    globalThis.Image = FakeImage as unknown as typeof Image;
    const drawImage = vi.fn();
    const canvases: HTMLCanvasElement[] = [];
    const getContext = HTMLCanvasElement.prototype.getContext;
    const toDataURL = HTMLCanvasElement.prototype.toDataURL;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement) {
      canvases.push(this);
      return { drawImage } as never;
    } as never;
    const toDataURLSpy = vi.fn(() => "data:image/jpeg;base64,AAA");
    HTMLCanvasElement.prototype.toDataURL = toDataURLSpy as never;
    try {
      expect(await makeThumbnail(file("image/png"))).toBe("data:image/jpeg;base64,AAA");
      expect(canvases[0].width).toBe(200);
      expect(canvases[0].height).toBe(100);
      expect(toDataURLSpy).toHaveBeenCalledWith("image/jpeg", 0.6);
    } finally {
      globalThis.Image = OriginalImage;
      HTMLCanvasElement.prototype.getContext = getContext;
      HTMLCanvasElement.prototype.toDataURL = toDataURL;
    }
  });

  it("never upscales a small image", async () => {
    getObjectUrlFor.mockResolvedValue("blob:x");
    const OriginalImage = globalThis.Image;
    class FakeImage {
      onload: (() => void) | null = null;
      naturalWidth = 50;
      naturalHeight = 20;
      set src(_v: string) {
        queueMicrotask(() => this.onload?.());
      }
    }
    globalThis.Image = FakeImage as unknown as typeof Image;
    const sizes: number[][] = [];
    const getContext = HTMLCanvasElement.prototype.getContext;
    const toDataURL = HTMLCanvasElement.prototype.toDataURL;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement) {
      sizes.push([this.width, this.height]);
      return { drawImage: () => {} } as never;
    } as never;
    HTMLCanvasElement.prototype.toDataURL = (() => "x") as never;
    try {
      await makeThumbnail(file("image/png"));
      expect(sizes[0]).toEqual([50, 20]);
    } finally {
      globalThis.Image = OriginalImage;
      HTMLCanvasElement.prototype.getContext = getContext;
      HTMLCanvasElement.prototype.toDataURL = toDataURL;
    }
  });

  it("returns null when the image fails to load", async () => {
    getObjectUrlFor.mockResolvedValue("blob:x");
    const OriginalImage = globalThis.Image;
    class Broken {
      onerror: (() => void) | null = null;
      set src(_v: string) {
        queueMicrotask(() => this.onerror?.());
      }
    }
    globalThis.Image = Broken as unknown as typeof Image;
    try {
      expect(await makeThumbnail(file("image/png"))).toBeNull();
    } finally {
      globalThis.Image = OriginalImage;
    }
  });
});
