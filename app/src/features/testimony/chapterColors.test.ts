import { describe, expect, it } from "vitest";
import { CHAPTER_COLORS, colorFor } from "./chapterColors";

describe("chapter colours", () => {
  it("has fourteen distinct colours", () => {
    expect(CHAPTER_COLORS).toHaveLength(14);
    expect(new Set(CHAPTER_COLORS).size).toBe(14);
  });
  it("colorFor wraps around so a chapter always gets a colour", () => {
    expect(colorFor(0)).toBe(CHAPTER_COLORS[0]);
    expect(colorFor(14)).toBe(CHAPTER_COLORS[0]);
    expect(colorFor(15)).toBe(CHAPTER_COLORS[1]);
  });
});
