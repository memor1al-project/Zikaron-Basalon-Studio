import { describe, expect, it } from "vitest";
import { sectionBySlug, storySections } from "./storySections";
import { STORY_SECTION_KEYS } from "./interviewService";
import he from "../../i18n/locales/he.json";

const dictionary = he as Record<string, string>;

describe("storySections integrity", () => {
  it("has unique keys, slugs and field keys", () => {
    const keys = storySections.map((s) => s.key);
    const slugs = storySections.map((s) => s.slug);
    expect(new Set(keys).size).toBe(keys.length);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const section of storySections) {
      const fieldKeys = section.fields.map((f) => f.key);
      expect(new Set(fieldKeys).size, section.key).toBe(fieldKeys.length);
      expect(section.fields.length, section.key).toBeGreaterThan(0);
    }
  });

  it("matches the section keys the interview service knows, in order", () => {
    expect(storySections.map((s) => s.key)).toEqual(STORY_SECTION_KEYS);
  });

  it("has url-safe slugs and non-empty copy", () => {
    for (const s of storySections) {
      expect(s.slug).toMatch(/^[a-z0-9-]+$/);
      expect(s.title.trim()).not.toBe("");
      expect(s.intro.trim()).not.toBe("");
      for (const f of s.fields) {
        expect(f.label.trim()).not.toBe("");
      }
    }
  });

  it("has a Hebrew translation for every title, intro, label and (non-empty) placeholder", () => {
    const missing: string[] = [];
    for (const s of storySections) {
      for (const text of [s.title, s.intro, ...s.fields.flatMap((f) => [f.label, f.placeholder])].filter(Boolean)) {
        if (!dictionary[text]?.trim()) missing.push(text);
      }
    }
    expect(missing).toEqual([]);
  });

  it("looks sections up by slug", () => {
    expect(sectionBySlug("life-before-war")?.key).toBe("lifeBeforeWar");
    expect(sectionBySlug("nope")).toBeUndefined();
    expect(sectionBySlug(undefined)).toBeUndefined();
  });
});
