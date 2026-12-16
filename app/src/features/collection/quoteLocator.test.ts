import { describe, expect, it } from "vitest";
import { locateQuote, markersForPage, pageForOffset, pageText, type Marker } from "./quoteLocator";

describe("locateQuote", () => {
  const text = "We left Stryj in the spring.\n\nMy mother said  “don’t look back” and we walked.";

  it("finds an exact quote and returns original offsets", () => {
    const m = locateQuote(text, "We left Stryj")!;
    expect(text.slice(m.start, m.end)).toBe("We left Stryj");
  });

  it("is case-insensitive and tolerant of curly quotes and collapsed whitespace", () => {
    const m = locateQuote(text, `My mother said "don't look back"`)!;
    expect(m).not.toBeNull();
    expect(text.slice(m.start, m.end)).toBe("My mother said  “don’t look back”");
  });

  it("tolerates odd dashes", () => {
    const t = "the war—it was long";
    const m = locateQuote(t, "the war-it was long")!;
    expect(m).not.toBeNull();
  });

  it("falls back to the longest leading run of words of at least 4", () => {
    const m = locateQuote(text, "We left Stryj in the spring and then everything changed")!;
    expect(text.slice(m.start, m.end)).toBe("We left Stryj in the spring.".slice(0, "We left Stryj in the spring".length));
  });

  it("returns null when nothing close is present, or inputs are empty", () => {
    expect(locateQuote(text, "completely unrelated sentence here")).toBeNull();
    expect(locateQuote(text, "")).toBeNull();
    expect(locateQuote(text, "   ")).toBeNull();
    expect(locateQuote("", "abc")).toBeNull();
  });

  it("does not use a fallback shorter than 4 words", () => {
    expect(locateQuote("one two three four", "one two three zebra")).toBeNull();
  });

  it("reports the page the quote lands on", () => {
    const pages = "Page one text here.\n\nPage two has the quote.";
    const offsets = [0, pages.indexOf("Page two")];
    expect(locateQuote(pages, "the quote", offsets)!.pageIndex).toBe(1);
    expect(locateQuote(pages, "page one", offsets)!.pageIndex).toBe(0);
  });
});

describe("pageForOffset / pageText", () => {
  it("defaults to page 0 with no offsets", () => {
    expect(pageForOffset(50)).toBe(0);
    expect(pageForOffset(50, [])).toBe(0);
  });
  it("picks the last page starting at or before the offset", () => {
    expect(pageForOffset(0, [0, 10, 20])).toBe(0);
    expect(pageForOffset(10, [0, 10, 20])).toBe(1);
    expect(pageForOffset(999, [0, 10, 20])).toBe(2);
  });
  it("slices a page's text and trims it", () => {
    const text = "aaa\n\nbbb\n\nccc";
    const offsets = [0, 5, 10];
    expect(pageText(text, offsets, 0)).toBe("aaa");
    expect(pageText(text, offsets, 1)).toBe("bbb");
    expect(pageText(text, offsets, 2)).toBe("ccc");
    expect(pageText(text, undefined, 1)).toBe(text);
  });
});

describe("markersForPage", () => {
  const marker = (start: number, end: number, pageIndex: number): Marker => ({
    start, end, pageIndex, sectionKey: "scene", sectionTitle: "t", fieldLabel: "f", slug: "scene",
  });

  it("keeps this page only, relative to the page start, sorted", () => {
    const out = markersForPage([marker(120, 130, 1), marker(105, 110, 1), marker(1, 2, 0)], [0, 100], 1);
    expect(out.map((o) => [o.start, o.end])).toEqual([[5, 10], [20, 30]]);
  });

  it("drops markers that overlap an earlier one", () => {
    const out = markersForPage([marker(0, 10, 0), marker(5, 15, 0), marker(30, 40, 0)], undefined, 0);
    expect(out.map((o) => [o.start, o.end])).toEqual([[0, 10], [30, 40]]);
  });

  // Quirk worth knowing: each marker is compared with its immediate predecessor in the
  // sorted list even when that predecessor was itself dropped, so (10,20) is lost here
  // because it overlaps the dropped (5,15), though it does not overlap the kept (0,10).
  it("also drops a marker that only overlaps one that was itself dropped", () => {
    const out = markersForPage([marker(0, 10, 0), marker(5, 15, 0), marker(10, 20, 0)], undefined, 0);
    expect(out.map((o) => [o.start, o.end])).toEqual([[0, 10]]);
  });
});
