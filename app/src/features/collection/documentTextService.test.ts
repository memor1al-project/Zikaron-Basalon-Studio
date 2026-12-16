import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ProviderFile } from "../../lib/storage/types";

const getObjectUrlFor = vi.fn();
vi.mock("../../lib/storage/blobUrl", () => ({ getObjectUrlFor: (f: ProviderFile) => getObjectUrlFor(f) }));

import { canExtractText, extractDocumentText, pageOffsetsFromText } from "./documentTextService";

const file = (mimeType: string): ProviderFile => ({
  ref: { providerId: "local", id: "x" },
  name: "x",
  mimeType,
});

describe("canExtractText", () => {
  it("accepts PDFs and any text/*", () => {
    expect(canExtractText(file("application/pdf"))).toBe(true);
    expect(canExtractText(file("text/plain"))).toBe(true);
    expect(canExtractText(file("text/markdown"))).toBe(true);
  });
  it("rejects images, video, office docs, octet-stream", () => {
    for (const t of ["image/png", "video/mp4", "audio/mpeg", "application/octet-stream", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"]) {
      expect(canExtractText(file(t)), t).toBe(false);
    }
  });
});

describe("extractDocumentText (plain text)", () => {
  beforeEach(() => {
    getObjectUrlFor.mockResolvedValue("blob:fake");
  });

  it("reads and trims a text file as a single page", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("  Hello family\n")));
    const progress = vi.fn();
    const out = await extractDocumentText(file("text/plain"), progress);
    expect(out).toEqual({ text: "Hello family", pageCount: 1, totalPages: 1, pageOffsets: [0] });
    expect(progress).toHaveBeenCalledWith("Reading file...");
    vi.unstubAllGlobals();
  });
});

describe("pageOffsetsFromText", () => {
  it("recovers page starts from the blank-line joins", () => {
    const text = ["page one", "page two longer", "p3"].join("\n\n");
    const offsets = pageOffsetsFromText(text);
    expect(offsets).toEqual([0, 10, 27]);
    expect(text.slice(offsets[1], offsets[2]).trim()).toBe("page two longer");
  });
  it("gives a single page for text with no blank line, and [0] for empty text", () => {
    expect(pageOffsetsFromText("just one page")).toEqual([0]);
    expect(pageOffsetsFromText("")).toEqual([0]);
  });
});
