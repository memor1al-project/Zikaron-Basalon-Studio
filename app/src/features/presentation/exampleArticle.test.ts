import { describe, it, expect } from "vitest";
import { exampleArticle, exampleArticleHtml } from "./exampleArticle";
import { exampleDeck } from "./exampleDeck";
import type { ExampleStoryFile } from "../testimony/types";

const story: ExampleStoryFile = {
  videoId: "v",
  title: "עדות <b>",
  generatedAt: "",
  language: "he",
  dir: "rtl",
  sections: [{ key: "k", slug: "s", title: "ילדות", answers: [
    { key: "a", label: "מי?", answer: "אני", sourceSegmentIds: [] },
    { key: "b", label: "מתי?", answer: "", sourceSegmentIds: [] },
  ] }],
  events: [{ id: "e", title: "רגע", when: "1942", description: "תיאור", segmentId: "x" }],
};
const t = (s: string) => ({ "Moments": "רגעים", "Source:": "מקור:", "Not addressed in this recording.": "לא נדון בהקלטה הזו." } as Record<string, string>)[s] ?? s;

describe("example article/deck in Hebrew", () => {
  it("html is rtl, Hebrew fixed strings, escaped title", () => {
    const html = exampleArticleHtml(story, "https://youtu.be/v", t);
    expect(html).toContain('lang="he" dir="rtl"');
    expect(html).toContain("<h2>רגעים</h2>");
    expect(html).toContain("מקור:");
    expect(html).toContain("לא נדון בהקלטה הזו.");
    expect(html).toContain("&lt;b&gt;");
    expect(html).not.toContain("Moments");
  });
  it("markdown still works and English is default", () => {
    expect(exampleArticle(story, "u")).toContain("## Moments");
  });
  it("deck carries rtl and translator", () => {
    const deck = exampleDeck(story, "u", t);
    expect(deck.rtl).toBe(true);
    expect(deck.slides.at(-1)?.notes).toBe("מקור: u");
  });
});
