import { describe, expect, it } from "vitest";
import { labelsFor } from "./labels";

describe("labelsFor", () => {
  it.each(["Hebrew", "he", "HE", "heb", "iw", "he-IL", "he_IL", " hebrew ", "עברית"])("treats %s as Hebrew", (lang) => {
    expect(labelsFor(lang).chapters).toBe("פרקים");
  });

  it.each(["English", "en", "Arabic", "ru", "Polish", "de", "yi", "", "klingon"])("falls back to English for %s", (lang) => {
    expect(labelsFor(lang).chapters).toBe("Chapters");
  });

  it("builds chapter counters and jump labels in each language", () => {
    expect(labelsFor("en").chapterOf(2, 9)).toBe("Chapter 2 of 9");
    expect(labelsFor("he").chapterOf(2, 9)).toBe("פרק 2 מתוך 9");
    expect(labelsFor("en").jumpTo("Arrival")).toBe("Jump to: Arrival");
    expect(labelsFor("he").jumpTo("הגעה")).toBe("קפוץ אל: הגעה");
  });

  it("both label sets provide every key", () => {
    const en = labelsFor("en");
    const he = labelsFor("he");
    expect(Object.keys(he).sort()).toEqual(Object.keys(en).sort());
    for (const [k, v] of Object.entries(he)) {
      if (typeof v === "string") expect(v.trim(), k).not.toBe("");
    }
  });
});
