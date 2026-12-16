import { describe, it, expect, vi } from "vitest";
import he from "../../i18n/locales/he.json";
import { summaryDeck } from "./summaryDeck";
import { summaryArticle, summaryArticleHtml } from "./summaryArticle";
import { storySections } from "./storySections";
import { EMPTY_SECTION, type StorySectionData, type StorySectionKey } from "./interviewService";
import type { FamilyTree } from "../familytree/familyTree";

vi.mock("../../lib/storage/blobUrl", () => ({ getObjectUrlFor: vi.fn() }));

const dict = he as Record<string, string>;
const tHe = (s: string) => dict[s] ?? s;

const tree: FamilyTree = {
  people: [
    { id: "I1", firstName: "אנה", lastName: "לוי", sex: "F", birthDate: "1920", isSubject: true },
    { id: "I2", firstName: "דן", lastName: "לוי", sex: "M", deathDate: "1990" },
  ],
  unions: [],
} as unknown as FamilyTree;

function sections(): Record<StorySectionKey, StorySectionData> {
  const out = {} as Record<StorySectionKey, StorySectionData>;
  for (const s of storySections) out[s.key] = { ...EMPTY_SECTION, answers: {}, events: [], answerSources: {} };
  const first = storySections[0];
  out[first.key].answers[first.fields[0].key] = "ילדות בעיירה <script>alert(1)</script> & משפחה";
  out[first.key].answerSources = { [first.fields[0].key]: "Interview" };
  out[first.key].events = [{ id: "e", title: "", when: "1940", resourceKeys: [], people: ["דני"] }];
  return out;
}

const hasLatinWords = (s: string) => /[A-Za-z]{3,}/.test(s);

describe("summaryDeck", () => {
  it("is fully Hebrew and rtl with a Hebrew translator", async () => {
    const deck = await summaryDeck({ subjectName: "אנה", sections: sections(), tree, files: [], t: tHe, rtl: true });
    expect(deck.rtl).toBe(true);
    const bits = [
      deck.footer,
      deck.subtitle ?? "",
      ...deck.slides.flatMap((s) => [s.title, s.subtitle ?? "", ...(s.bullets ?? []).flatMap((b) => [b.label ?? ""])]),
    ];
    for (const b of bits) expect(hasLatinWords(b), b).toBe(false);
    expect(deck.slides.map((s) => s.title)).toContain("רגע ללא כותרת");
    expect(deck.slides.some((s) => s.bullets?.some((b) => b.label === tHe("Who was here")))).toBe(true);
  });

  it("keeps English unchanged by default", async () => {
    const deck = await summaryDeck({ subjectName: "Anna", sections: sections(), tree, files: [] });
    expect(deck.rtl).toBe(false);
    expect(deck.footer).toBe("אנה לוי · Zikaron BaSalon");
    expect(deck.slides.map((s) => s.title)).toContain("Untitled moment");
    expect(deck.slides[0].title).toBe(storySections[0].title);
  });
});

describe("summaryArticle", () => {
  const input = { subjectName: "אנה", sections: sections(), tree, places: ["לודז׳"] };

  it("renders Hebrew rtl html with escaped user text", () => {
    const html = summaryArticleHtml({ ...input, t: tHe, rtl: true });
    expect(html).toContain('<html lang="he" dir="rtl">');
    expect(html).toContain('<meta charset="utf-8">');
    expect(html).toContain("<h2>משפחה</h2>");
    expect(html).toContain(`<h2>${tHe("Timeline")}</h2>`);
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("&amp; משפחה");
    expect(html).not.toMatch(/<h[123]>[^<]*[A-Za-z]{3,}/);
  });

  it("omits unanswered questions", () => {
    const html = summaryArticleHtml(input);
    const unanswered = storySections[0].fields[1].label;
    expect(html).not.toContain(unanswered);
    expect(html).toContain('<html lang="en" dir="ltr">');
  });

  it("keeps a Markdown renderer", () => {
    const md = summaryArticle(input);
    expect(md).toContain("# אנה");
    expect(md).toContain("## Family");
    expect(md).toContain("*Drafted from Interview.*");
  });
});
