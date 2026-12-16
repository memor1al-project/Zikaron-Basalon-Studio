import { describe, expect, it } from "vitest";
import { shortSourceName, sourceColor, sourceTint } from "./sourceColors";
import { CHAPTER_COLORS } from "../testimony/chapterColors";

describe("sourceColor / sourceTint", () => {
  it("is deterministic and drawn from the chapter palette", () => {
    expect(sourceColor("diary.pdf")).toBe(sourceColor("diary.pdf"));
    expect(CHAPTER_COLORS).toContain(sourceColor("diary.pdf"));
    expect(CHAPTER_COLORS).toContain(sourceColor(""));
  });
  it("spreads different names across several colours", () => {
    const colours = new Set(Array.from({ length: 40 }, (_, i) => sourceColor(`file-${i}.jpg`)));
    expect(colours.size).toBeGreaterThan(5);
  });
  it("tint mixes the same hue into the cream", () => {
    expect(sourceTint("a.pdf")).toContain(sourceColor("a.pdf"));
    expect(sourceTint("a.pdf")).toContain("var(--bg-cream)");
  });
});

describe("shortSourceName", () => {
  it("drops the extension and turns separators into spaces", () => {
    expect(shortSourceName("war_diary-1944.pdf")).toBe("war diary 1944");
  });
  it("leaves short names alone", () => {
    expect(shortSourceName("Letters.docx")).toBe("Letters");
  });
  it("truncates in the middle, keeping start and end, within max", () => {
    const out = shortSourceName("A very long family archive collection called War Diary.pdf", 20);
    expect(out).toContain("…");
    expect(out.startsWith("A very lo")).toBe(true);
    expect(out.endsWith("War Diary")).toBe(true);
    expect(out.length).toBeLessThanOrEqual(20);
  });
});
