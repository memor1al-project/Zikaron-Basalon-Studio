import { beforeEach, describe, expect, it, vi } from "vitest";
import type { MaterialAiSummary } from "./materialsMetaService";
import type { StorySectionData } from "./interviewService";

const draftStoryFromText = vi.fn();
const store = new Map<string, StorySectionData>();
const getSection = vi.fn(async (_uid: string, key: string) => store.get(key) ?? emptySection());
const saveSection = vi.fn(async (_uid: string, key: string, data: StorySectionData) => {
  store.set(key, data);
});

function emptySection(): StorySectionData {
  return { answers: {}, answerSources: {}, answerQuotes: {}, answerSourceKeys: {}, answerPages: {}, resourceKeys: [], events: [] };
}

vi.mock("./materialsAiService", () => ({ draftStoryFromText: (...a: unknown[]) => draftStoryFromText(...a) }));
vi.mock("./interviewService", () => ({
  getSection: (...a: [string, string]) => getSection(...a),
  saveSection: (...a: [string, string, StorySectionData]) => saveSection(...a),
}));

import { describeStoryFill, detailsFromSummary, fillStoryFromText } from "./materialAutofill";

const summary = (over: Partial<MaterialAiSummary> = {}): MaterialAiSummary => ({
  summary: "A letter from 1941.",
  entities: { people: [], organizations: [], locations: ["Stryj", "Lviv"], dates: [], events: [] },
  keywords: ["letter", "Family", "war"],
  confidence: 0.9,
  ...over,
});

describe("detailsFromSummary", () => {
  it("adds new tags (case-insensitive dedupe), fills note and place when blank", () => {
    const out = detailsFromSummary(summary(), { tags: ["family"], notes: "", location: { name: "" } });
    expect(out.tags).toEqual(["family", "letter", "war"]);
    expect(out.notes).toBe("A letter from 1941.");
    expect(out.location).toEqual({ name: "Stryj", coords: undefined });
    expect(out.changed).toEqual(["2 tags", "a note", "a place"]);
  });

  it("never overwrites an existing note or place", () => {
    const out = detailsFromSummary(summary({ keywords: [] }), {
      tags: [],
      notes: "Grandmother's kitchen",
      location: { name: "Warsaw", coords: { lat: 1, lon: 2 } },
    });
    expect(out.notes).toBe("Grandmother's kitchen");
    expect(out.location).toEqual({ name: "Warsaw", coords: { lat: 1, lon: 2 } });
    expect(out.changed).toEqual([]);
  });

  it("caps suggested tags at 6, ignores blanks, and uses singular for one tag", () => {
    const many = detailsFromSummary(summary({ keywords: ["a", "b", " ", "c", "d", "e", "f", "g", "h"] }), {
      tags: [],
      notes: "x",
      location: { name: "y" },
    });
    expect(many.tags).toEqual(["a", "b", "c", "d", "e", "f"]);
    const one = detailsFromSummary(summary({ keywords: ["solo"] }), { tags: [], notes: "x", location: { name: "y" } });
    expect(one.changed).toEqual(["1 tag"]);
  });

  it("leaves place alone when the summary names none", () => {
    const out = detailsFromSummary(
      summary({ entities: { people: [], organizations: [], locations: [], dates: [], events: [] } }),
      { tags: [], notes: "n", location: { name: "" } }
    );
    expect(out.location).toEqual({ name: "" });
  });
});

describe("fillStoryFromText", () => {
  const text = "Before the war we lived in Stryj. We left in 1941 for Lviv.";
  const base = { uid: "u1", text, sourceName: "letter.pdf", sourceKey: "letter.pdf" };

  beforeEach(() => {
    store.clear();
    vi.clearAllMocks();
  });

  it("fills blank answers with attribution, quote page, and attaches the resource", async () => {
    draftStoryFromText.mockResolvedValue({
      language: "en",
      sections: [
        {
          key: "lifeBeforeWar",
          answers: [
            { key: "home", answer: " We lived in Stryj ", quote: "we lived in Stryj" },
            { key: "empty", answer: "   ", quote: "" },
          ],
          events: [],
        },
      ],
    });
    const result = await fillStoryFromText({ ...base, pageOffsets: [0] });
    expect(result).toEqual({ filled: 1, skipped: 0, events: 0 });
    const saved = store.get("lifeBeforeWar")!;
    expect(saved.answers).toEqual({ home: "We lived in Stryj" });
    expect(saved.answerSources).toEqual({ home: "letter.pdf" });
    expect(saved.answerSourceKeys).toEqual({ home: "letter.pdf" });
    expect(saved.answerQuotes).toEqual({ home: "we lived in Stryj" });
    expect(saved.answerPages).toEqual({ home: 0 });
    expect(saved.resourceKeys).toEqual(["letter.pdf"]);
  });

  it("never overwrites a person's own answer and counts it as skipped", async () => {
    store.set("scene", { ...emptySection(), answers: { period: "Mine" } });
    draftStoryFromText.mockResolvedValue({
      language: "en",
      sections: [{ key: "scene", answers: [{ key: "period", answer: "Machine", quote: "" }], events: [] }],
    });
    const result = await fillStoryFromText(base);
    expect(result).toEqual({ filled: 0, skipped: 1, events: 0 });
    expect(saveSection).not.toHaveBeenCalled();
    expect(store.get("scene")!.answers.period).toBe("Mine");
  });

  it("adds events once, skips untitled and duplicate moments, and attaches the source", async () => {
    store.set("warYears", {
      ...emptySection(),
      events: [{ id: "e0", title: "Moved to Lviv", when: "1941", resourceKeys: [] }],
    });
    draftStoryFromText.mockResolvedValue({
      language: "en",
      sections: [
        {
          key: "warYears",
          answers: [],
          events: [
            { title: "  moved   to lviv ", when: "1941", where: "", people: [], description: "", quote: "" },
            { title: "  ", when: "", where: "", people: [], description: "", quote: "" },
            {
              title: "Left Stryj",
              when: " 1941 ",
              where: "Stryj",
              people: [" Anna ", ""],
              description: "",
              quote: "We left in 1941",
            },
          ],
        },
      ],
    });
    const result = await fillStoryFromText({ ...base, pageOffsets: [0] });
    expect(result).toEqual({ filled: 0, skipped: 0, events: 1 });
    const events = store.get("warYears")!.events;
    expect(events).toHaveLength(2);
    expect(events[1]).toMatchObject({
      title: "Left Stryj",
      when: "1941",
      location: "Stryj",
      people: ["Anna"],
      resourceKeys: ["letter.pdf"],
      source: "letter.pdf",
      page: 0,
    });
    expect(typeof events[1].id).toBe("string");
  });

  it("does not touch sections the material contributed nothing to", async () => {
    draftStoryFromText.mockResolvedValue({
      language: "en",
      sections: [{ key: "afterWar", answers: [{ key: "a", answer: "", quote: "" }], events: [] }],
    });
    await fillStoryFromText(base);
    expect(saveSection).not.toHaveBeenCalled();
  });

  it("sends the section template with keys, slugs, titles and field labels", async () => {
    draftStoryFromText.mockResolvedValue({ language: "en", sections: [] });
    await fillStoryFromText(base);
    const arg = draftStoryFromText.mock.calls[0][0];
    expect(arg.text).toBe(text);
    expect(arg.template.map((s: { key: string }) => s.key)).toEqual([
      "scene",
      "lifeBeforeWar",
      "warYears",
      "afterWar",
      "messageToday",
    ]);
    expect(arg.template[0].fields[0]).toHaveProperty("label");
  });
});

describe("describeStoryFill", () => {
  it("says what happened, with plurals", () => {
    expect(describeStoryFill({ filled: 1, skipped: 0, events: 0 }, "a.pdf")).toContain("filled 1 blank answer,");
    expect(describeStoryFill({ filled: 2, skipped: 0, events: 3 }, "a.pdf")).toContain(
      "filled 2 blank answers and added 3 moments"
    );
    expect(describeStoryFill({ filled: 1, skipped: 2, events: 1 }, "a.pdf")).toContain("2 already answered, left alone.");
    expect(describeStoryFill({ filled: 0, skipped: 0, events: 1 }, "a.pdf")).toContain("added 1 moment,");
  });
  it("explains a no-op in two ways", () => {
    expect(describeStoryFill({ filled: 0, skipped: 2, events: 0 }, "a")).toMatch(/already answered/);
    expect(describeStoryFill({ filled: 0, skipped: 0, events: 0 }, "a")).toMatch(/doesn't answer any/);
  });
});
