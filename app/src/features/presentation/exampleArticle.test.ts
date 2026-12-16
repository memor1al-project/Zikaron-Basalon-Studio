import { describe, it, expect } from "vitest";
import { exampleArticle, exampleArticleHtml, languageTag } from "./exampleArticle";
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

// Real example stories store the wizard's section titles and questions in English, even when
// the testimony is Hebrew. This is the bug the first family saw: English headings in a Hebrew export.
describe("example exports translate the wizard's own titles and questions", () => {
  const english: ExampleStoryFile = {
    ...story,
    language: "Hebrew",
    sections: [{ key: "k", slug: "s", title: "Setting the scene", answers: [
      { key: "a", label: "Who is this story about?", answer: "סבתא", sourceSegmentIds: [] },
    ] }],
  };
  const heT = (s: string) =>
    ({ "Setting the scene": "שאלות מרכזיות", "Who is this story about?": "על מי הסיפור?" } as Record<string, string>)[s] ?? s;

  it("article headings and questions follow the translator", () => {
    const html = exampleArticleHtml(english, "u", heT);
    expect(html).toContain("<h2>שאלות מרכזיות</h2>");
    expect(html).toContain("על מי הסיפור?");
    expect(html).not.toContain("Setting the scene");
    expect(html).not.toContain("Who is this story about?");
  });

  it("deck slide titles, labels and notes follow the translator", () => {
    const slide = exampleDeck(english, "u", heT).slides[0];
    expect(slide.title).toBe("שאלות מרכזיות");
    expect(slide.bullets?.[0].label).toBe("על מי הסיפור?");
    expect(slide.notes).toContain("על מי הסיפור?");
  });

  it("without a translator the titles stay English", () => {
    expect(exampleDeck(english, "u").slides[0].title).toBe("Setting the scene");
  });
});

describe("languageTag", () => {
  it("maps the story files' language names to BCP 47 tags", () => {
    expect(languageTag({ language: "Hebrew", dir: "rtl" })).toBe("he");
    expect(languageTag({ language: "English", dir: "ltr" })).toBe("en");
    expect(languageTag({ language: "he", dir: "rtl" })).toBe("he");
    expect(languageTag({ language: "pt-BR", dir: "ltr" })).toBe("pt-BR");
  });
  it("falls back on direction when the name is unknown or empty", () => {
    expect(languageTag({ language: "", dir: "rtl" })).toBe("he");
    expect(languageTag({ language: "Klingon tongue", dir: "ltr" })).toBe("en");
  });
  it("the article never writes a language name as its lang attribute", () => {
    expect(exampleArticleHtml({ ...story, language: "Hebrew" }, "u")).toContain('lang="he"');
  });
});
