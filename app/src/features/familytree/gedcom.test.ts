import { describe, expect, it } from "vitest";
import { parseGedcom, renumber, serializeGedcom } from "./gedcom";
import type { FamilyTree } from "./familyTree";

const SAMPLE = [
  "0 HEAD",
  "1 CHAR UTF-8",
  "0 @I1@ INDI",
  "1 NAME Miriam /Helfgott/",
  "2 _MARNM Katz",
  "1 SEX F",
  "1 BIRT",
  "2 DATE 12 MAR 1902",
  "2 PLAC Stryj, Poland",
  "1 DEAT",
  "2 DATE ABT 1943",
  "2 PLAC Belzec",
  "1 OCCU Teacher",
  "1 NOTE First line",
  "2 CONT Second line",
  "2 CONC  continued",
  "0 @I2@ INDI",
  "1 NAME Yosef /Helfgott/",
  "1 SEX M",
  "1 DEAT Y",
  "0 @I3@ INDI",
  "1 NAME null /Shlezinger/",
  "1 SEX X",
  "0 @F1@ FAM",
  "1 HUSB @I2@",
  "1 WIFE @I1@",
  "1 CHIL @I3@",
  "1 CHIL @I99@",
  "0 @F2@ FAM",
  "1 HUSB @I98@",
  "0 TRLR",
].join("\r\n");

describe("parseGedcom", () => {
  const tree = parseGedcom(SAMPLE);

  it("reads individuals with names, sex, dates, places, occupation", () => {
    expect(tree.people).toHaveLength(3);
    const miriam = tree.people[0];
    expect(miriam).toMatchObject({
      id: "I1",
      firstName: "Miriam",
      lastName: "Helfgott",
      maidenName: "Katz",
      sex: "F",
      birthDate: "12 MAR 1902",
      birthPlace: "Stryj, Poland",
      deathDate: "ABT 1943",
      deathPlace: "Belzec",
      occupation: "Teacher",
      deceased: true,
    });
  });

  it("joins NOTE continuation lines (CONT starts a new line)", () => {
    const t = parseGedcom("0 @I1@ INDI\n1 NOTE First line\n2 CONT Second line\n2 CONC and more\n");
    expect(t.people[0].note).toBe("First line\nSecond lineand more");
  });

  // BUG: GEDCOM CONC values keep any whitespace after the single delimiter space, but both the
  // record split (l.trim()) and splitLine (value.trim()) discard it, so "2 CONC  continued"
  // glues words together. See gedcom.ts parseIndividual / splitLine.
  it.fails("preserves the leading space of a CONC value", () => {
    expect(tree.people[0].note).toBe("First line\nSecond line continued");
  });

  it("marks DEAT Y as deceased with no date", () => {
    expect(tree.people[1].deceased).toBe(true);
    expect(tree.people[1].deathDate).toBeUndefined();
  });

  it("blanks exporter 'null' names and unknown sex", () => {
    expect(tree.people[2].firstName).toBe("");
    expect(tree.people[2].lastName).toBe("Shlezinger");
    expect(tree.people[2].sex).toBe("");
  });

  it("builds unions and drops references to undefined people and empty unions", () => {
    expect(tree.unions).toEqual([{ id: "F1", partnerIds: ["I2", "I1"], childIds: ["I3"] }]);
  });

  it("handles LF, CR line endings and empty input", () => {
    expect(parseGedcom(SAMPLE.replace(/\r\n/g, "\r")).people).toHaveLength(3);
    expect(parseGedcom("")).toEqual({ people: [], unions: [] });
    expect(parseGedcom("not gedcom at all")).toEqual({ people: [], unions: [] });
  });

  it("reads a name with no slashes as a first name only", () => {
    const t = parseGedcom("0 @I1@ INDI\n1 NAME Cher\n");
    expect(t.people[0]).toMatchObject({ firstName: "Cher", lastName: "" });
  });
});

describe("serializeGedcom", () => {
  const tree: FamilyTree = {
    people: [
      { id: "I1", firstName: "Miriam", lastName: "Helfgott", sex: "F", birthDate: "1902", birthPlace: "Stryj", maidenName: "Katz", note: "a\nb" },
      { id: "I2", firstName: "Yosef", lastName: "Helfgott", sex: "M", deceased: true, occupation: "Tailor" },
      { id: "I3", firstName: "Leah", lastName: "", sex: "", deathDate: "1944", deathPlace: "Auschwitz" },
    ],
    unions: [{ id: "F1", partnerIds: ["I1", "I2"], childIds: ["I3"] }],
  };
  const text = serializeGedcom(tree);

  it("has a header, trailer and GEDCOM 5.5.1 marker", () => {
    expect(text.startsWith("0 HEAD\n")).toBe(true);
    expect(text.trimEnd().endsWith("0 TRLR")).toBe(true);
    expect(text).toContain("2 VERS 5.5.1");
  });

  it("writes HUSB/WIFE by sex regardless of stored order", () => {
    expect(text).toContain("1 HUSB @I2@");
    expect(text).toContain("1 WIFE @I1@");
    expect(text).toContain("1 CHIL @I3@");
  });

  it("writes FAMC/FAMS pointers, DEAT Y, and multi-line notes", () => {
    expect(text).toContain("1 FAMS @F1@");
    expect(text).toContain("1 FAMC @F1@");
    expect(text).toContain("1 DEAT Y");
    expect(text).toContain("1 NOTE a\n2 CONT b");
  });

  it("keeps stored order when sex is unknown", () => {
    const t: FamilyTree = {
      people: [
        { id: "I1", firstName: "A", lastName: "", sex: "" },
        { id: "I2", firstName: "B", lastName: "", sex: "" },
      ],
      unions: [{ id: "F1", partnerIds: ["I2", "I1"], childIds: [] }],
    };
    const out = serializeGedcom(t);
    expect(out).toContain("1 HUSB @I2@");
    expect(out).toContain("1 WIFE @I1@");
  });

  it("round-trips people and unions", () => {
    const back = parseGedcom(text);
    expect(back.people.map((p) => [p.id, p.firstName, p.lastName, p.sex])).toEqual(
      tree.people.map((p) => [p.id, p.firstName, p.lastName, p.sex])
    );
    expect(back.people[0]).toMatchObject({ birthDate: "1902", birthPlace: "Stryj", maidenName: "Katz", note: "a\nb" });
    expect(back.people[1]).toMatchObject({ deceased: true, occupation: "Tailor" });
    expect(back.people[2]).toMatchObject({ deathDate: "1944", deathPlace: "Auschwitz" });
    expect(back.unions).toHaveLength(1);
    expect(new Set(back.unions[0].partnerIds)).toEqual(new Set(["I1", "I2"]));
    expect(back.unions[0].childIds).toEqual(["I3"]);
  });

  it("round-trips a childless couple", () => {
    const t: FamilyTree = {
      people: [
        { id: "I1", firstName: "A", lastName: "X", sex: "M" },
        { id: "I2", firstName: "B", lastName: "X", sex: "F" },
      ],
      unions: [{ id: "F1", partnerIds: ["I1", "I2"], childIds: [] }],
    };
    expect(parseGedcom(serializeGedcom(t)).unions).toHaveLength(1);
  });
});

describe("renumber", () => {
  const imported: FamilyTree = {
    people: [
      { id: "P42", firstName: "A", lastName: "", sex: "" },
      { id: "P43", firstName: "B", lastName: "", sex: "" },
    ],
    unions: [{ id: "FAM9", partnerIds: ["P42"], childIds: ["P43", "ghost"] }],
  };

  it("re-keys onto ids that do not collide with the existing tree", () => {
    const existing: FamilyTree = {
      people: [{ id: "I1", firstName: "X", lastName: "", sex: "" }, { id: "I5", firstName: "Y", lastName: "", sex: "" }],
      unions: [{ id: "F3", partnerIds: ["I1"], childIds: ["I5"] }],
    };
    const out = renumber(imported, existing);
    expect(out.people.map((p) => p.id)).toEqual(["I6", "I7"]);
    expect(out.unions).toEqual([{ id: "F4", partnerIds: ["I6"], childIds: ["I7"] }]);
  });

  it("starts at 1 for an empty tree", () => {
    const out = renumber(imported, { people: [], unions: [] });
    expect(out.people.map((p) => p.id)).toEqual(["I1", "I2"]);
    expect(out.unions[0].id).toBe("F1");
  });
});
