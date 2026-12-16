import { describe, expect, it } from "vitest";
import {
  addPerson,
  describeRelations,
  detachFromUnion,
  displayName,
  EMPTY_TREE,
  initialsOf,
  isEmptyTree,
  lifespan,
  linkPeople,
  nextId,
  personMemberships,
  removePerson,
  setSubject,
  updatePerson,
  whyNotLinkable,
  yearOf,
  type FamilyTree,
  type TreePerson,
} from "./familyTree";

const person = (id: string, firstName: string, lastName = "Levi", extra: Partial<TreePerson> = {}): TreePerson => ({
  id,
  firstName,
  lastName,
  sex: "",
  ...extra,
});

describe("small helpers", () => {
  it("displayName joins names and falls back to Unnamed", () => {
    expect(displayName(person("I1", "Miriam", "Helfgott"))).toBe("Miriam Helfgott");
    expect(displayName(person("I1", "Miriam", ""))).toBe("Miriam");
    expect(displayName(person("I1", "", ""))).toBe("Unnamed");
  });

  it("yearOf takes the first 4-digit year from messy GEDCOM dates", () => {
    expect(yearOf("12 MAR 1902")).toBe("1902");
    expect(yearOf("ABT 1902")).toBe("1902");
    expect(yearOf("Unknown")).toBe("");
    expect(yearOf(undefined)).toBe("");
  });

  it("lifespan reports whatever is known", () => {
    expect(lifespan(person("I1", "A", "B", { birthDate: "1902", deathDate: "1943" }))).toBe("1902–1943");
    expect(lifespan(person("I1", "A", "B", { birthDate: "1902" }))).toBe("b. 1902");
    expect(lifespan(person("I1", "A", "B", { deathDate: "ABT 1943" }))).toBe("d. 1943");
    expect(lifespan(person("I1", "A", "B", { deathDate: "Unknown" }))).toBe("");
    expect(lifespan(person("I1", "A", "B"))).toBe("");
  });

  it("initialsOf upper-cases and falls back to ?", () => {
    expect(initialsOf(person("I1", "miriam", "helfgott"))).toBe("MH");
    expect(initialsOf(person("I1", "miriam", ""))).toBe("M");
    expect(initialsOf(person("I1", "", ""))).toBe("?");
  });

  it("nextId continues from the highest numeric id", () => {
    expect(nextId("I", [])).toBe("I1");
    expect(nextId("I", [{ id: "I1" }, { id: "I7" }, { id: "I3" }])).toBe("I8");
    expect(nextId("F", [{ id: "F2" }])).toBe("F3");
    expect(nextId("I", [{ id: "weird" }])).toBe("I1");
  });

  it("isEmptyTree", () => {
    expect(isEmptyTree(EMPTY_TREE)).toBe(true);
    expect(isEmptyTree({ people: [person("I1", "A")], unions: [] })).toBe(false);
  });
});

describe("addPerson", () => {
  const base: FamilyTree = { people: [person("I1", "Child")], unions: [] };

  it("adds without linking when relation is none", () => {
    const next = addPerson(base, person("I2", "Loose"), "none", undefined);
    expect(next.people).toHaveLength(2);
    expect(next.unions).toEqual([]);
  });

  it("does not mutate the original tree", () => {
    const snapshot = JSON.stringify(base);
    addPerson(base, person("I2", "Mum"), "parent", "I1");
    expect(JSON.stringify(base)).toBe(snapshot);
  });

  it("parent: creates a union with the new person as partner and related as child", () => {
    const next = addPerson(base, person("I2", "Mum"), "parent", "I1");
    expect(next.unions).toEqual([{ id: "F1", partnerIds: ["I2"], childIds: ["I1"] }]);
  });

  it("parent: second parent joins the same union", () => {
    const withMum = addPerson(base, person("I2", "Mum"), "parent", "I1");
    const withDad = addPerson(withMum, person("I3", "Dad"), "parent", "I1");
    expect(withDad.unions).toHaveLength(1);
    expect(withDad.unions[0].partnerIds).toEqual(["I2", "I3"]);
  });

  it("child: creates a union under the related parent", () => {
    const next = addPerson(base, person("I2", "Kid"), "child", "I1");
    expect(next.unions).toEqual([{ id: "F1", partnerIds: ["I1"], childIds: ["I2"] }]);
  });

  it("child: joins an existing family of the parent", () => {
    const t1 = addPerson(base, person("I2", "Kid1"), "child", "I1");
    const t2 = addPerson(t1, person("I3", "Kid2"), "child", "I1");
    expect(t2.unions).toHaveLength(1);
    expect(t2.unions[0].childIds).toEqual(["I2", "I3"]);
  });

  it("sibling: creates a childless-parent union holding both", () => {
    const next = addPerson(base, person("I2", "Sis"), "sibling", "I1");
    expect(next.unions).toEqual([{ id: "F1", partnerIds: [], childIds: ["I1", "I2"] }]);
  });

  it("sibling: joins the related person's existing family", () => {
    const t1 = addPerson(base, person("I2", "Mum"), "parent", "I1");
    const t2 = addPerson(t1, person("I3", "Sis"), "sibling", "I1");
    expect(t2.unions).toHaveLength(1);
    expect(t2.unions[0].childIds).toEqual(["I1", "I3"]);
  });

  it("spouse: forms a couple", () => {
    const next = addPerson(base, person("I2", "Wife"), "spouse", "I1");
    expect(next.unions).toEqual([{ id: "F1", partnerIds: ["I1", "I2"], childIds: [] }]);
  });

  it("spouse: a second marriage does not land in a full couple", () => {
    const t1 = addPerson(base, person("I2", "Wife1"), "spouse", "I1");
    const t2 = addPerson(t1, person("I3", "Wife2"), "spouse", "I1");
    expect(t2.unions).toHaveLength(2);
    expect(t2.unions[1].partnerIds).toEqual(["I1", "I3"]);
  });

  it("ignores a relation with no related id", () => {
    const next = addPerson(base, person("I2", "X"), "parent", undefined);
    expect(next.unions).toEqual([]);
    expect(next.people).toHaveLength(2);
  });
});

describe("whyNotLinkable / linkPeople", () => {
  const family: FamilyTree = {
    people: [person("I1", "Kid"), person("I2", "Mum"), person("I3", "Dad"), person("I4", "Other"), person("I5", "Sib")],
    unions: [{ id: "F1", partnerIds: ["I2", "I3"], childIds: ["I1"] }],
  };

  it("requires a relationship and refuses self-links", () => {
    expect(whyNotLinkable(family, "I1", "none", "I2")).toMatch(/Choose how/);
    expect(whyNotLinkable(family, "I1", "child", "I1")).toMatch(/themselves/);
  });

  it("flags a duplicate parent and a third parent", () => {
    expect(whyNotLinkable(family, "I2", "parent", "I1")).toMatch(/Already recorded as a parent of Kid/);
    expect(whyNotLinkable(family, "I4", "parent", "I1")).toMatch(/Kid Levi already has two parents/);
  });

  it("flags duplicate child links and a child with two parents already", () => {
    expect(whyNotLinkable(family, "I1", "child", "I2")).toMatch(/Already recorded as a child of Mum/);
    expect(whyNotLinkable(family, "I1", "child", "I4")).toMatch(/Kid Levi already has two parents/);
  });

  it("flags siblings already in the same family, and in different families", () => {
    const t: FamilyTree = {
      people: family.people,
      unions: [
        { id: "F1", partnerIds: ["I2", "I3"], childIds: ["I1", "I5"] },
        { id: "F2", partnerIds: ["I4"], childIds: ["I5x"] },
      ],
    };
    expect(whyNotLinkable(t, "I5", "sibling", "I1")).toMatch(/Already recorded as a sibling/);

    const different: FamilyTree = {
      people: family.people,
      unions: [
        { id: "F1", partnerIds: ["I2"], childIds: ["I1"] },
        { id: "F2", partnerIds: ["I3"], childIds: ["I5"] },
      ],
    };
    expect(whyNotLinkable(different, "I5", "sibling", "I1")).toMatch(/different families/);
  });

  it("flags partners already together", () => {
    expect(whyNotLinkable(family, "I2", "spouse", "I3")).toMatch(/Already recorded as partners/);
  });

  it("returns null when linkable and uses the translator", () => {
    expect(whyNotLinkable(family, "I4", "spouse", "I1")).toBeNull();
    const t = (s: string) => (s === "A person can't be linked to themselves." ? "HE" : s);
    expect(whyNotLinkable(family, "I1", "child", "I1", t)).toBe("HE");
  });

  it("linkPeople connects two existing people", () => {
    const next = linkPeople(family, "I4", "spouse", "I1");
    expect(next.unions).toHaveLength(2);
    expect(next.unions[1].partnerIds).toEqual(["I1", "I4"]);
    // people are untouched
    expect(next.people).toBe(family.people);
  });

  it("linkPeople returns the same tree when linking is impossible", () => {
    expect(linkPeople(family, "I2", "spouse", "I3")).toBe(family);
  });

  it("linkPeople sibling: the person without a family joins the other's", () => {
    const next = linkPeople(family, "I5", "sibling", "I1");
    expect(next.unions[0].childIds).toEqual(["I1", "I5"]);
  });
});

describe("memberships, detach, update, remove, subject", () => {
  const tree: FamilyTree = {
    people: [
      person("I1", "Rivka", "Levi"),
      person("I2", "Aaron", "Levi"),
      person("I3", "Leah", "Levi"),
      person("I4", "Sam", "Cohen"),
    ],
    unions: [
      { id: "F1", partnerIds: ["I1", "I4"], childIds: ["I2", "I3"] },
      { id: "F2", partnerIds: ["I2"], childIds: [] },
    ],
  };

  it("personMemberships lists each family with role and prose", () => {
    const m = personMemberships(tree, "I1");
    expect(m).toEqual([
      { unionId: "F1", role: "partner", description: "Partner of Sam Cohen · parent of Aaron Levi, Leah Levi" },
    ]);
    const aaron = personMemberships(tree, "I2");
    expect(aaron.map((x) => `${x.unionId}:${x.role}`).sort()).toEqual(["F1:child", "F2:partner"]);
  });

  it("personMemberships describes a child with parents and siblings, and lone partners", () => {
    const aaron = personMemberships(tree, "I2");
    const child = aaron.find((x) => x.role === "child")!;
    expect(child.description).toBe("Child of Rivka Levi and Sam Cohen · sibling of Leah Levi");
    const lone = aaron.find((x) => x.role === "partner")!;
    expect(lone.description).toBe("In a family of their own");
  });

  it("personMemberships and describeRelations translate through t", () => {
    const t = (s: string) => `[${s}]`;
    expect(personMemberships(tree, "I1", t)[0].description).toContain("[Partner of]");
    expect(describeRelations(tree, "I1", t)).toContain("[partner of]");
    expect(describeRelations(tree, "I2", t)).toContain("[child of]");
  });

  it("describeRelations builds prose", () => {
    expect(describeRelations(tree, "I3")).toBe("child of Rivka Levi and Sam Cohen · sibling of Aaron Levi");
    expect(describeRelations(tree, "I1")).toBe("partner of Sam Cohen · parent of Aaron Levi, Leah Levi");
    expect(describeRelations(tree, "nobody")).toBe("");
  });

  it("detachFromUnion removes only that role, keeps the person, drops single-person unions", () => {
    const out = detachFromUnion(tree, "I2", "F1", "child");
    expect(out.people).toBe(tree.people);
    expect(out.unions.find((u) => u.id === "F1")!.childIds).toEqual(["I3"]);
    // F2 has one person and no children, so it vanishes
    expect(out.unions.find((u) => u.id === "F2")).toBeUndefined();
  });

  it("detachFromUnion keeps a childless couple", () => {
    const couple: FamilyTree = { people: tree.people, unions: [{ id: "F1", partnerIds: ["I1", "I4"], childIds: [] }] };
    expect(detachFromUnion(couple, "I3", "F1", "child").unions).toHaveLength(1);
  });

  it("detachFromUnion on a partner leaves the children", () => {
    const out = detachFromUnion(tree, "I1", "F1", "partner");
    expect(out.unions[0]).toEqual({ id: "F1", partnerIds: ["I4"], childIds: ["I2", "I3"] });
  });

  it("updatePerson patches but never changes the id", () => {
    const out = updatePerson(tree, "I1", { firstName: "Rebecca", id: "HACK" } as Partial<TreePerson>);
    expect(out.people[0].firstName).toBe("Rebecca");
    expect(out.people[0].id).toBe("I1");
    expect(tree.people[0].firstName).toBe("Rivka");
  });

  it("removePerson strips references and drops emptied unions", () => {
    const out = removePerson(tree, "I2");
    expect(out.people.map((p) => p.id)).toEqual(["I1", "I3", "I4"]);
    expect(out.unions).toEqual([{ id: "F1", partnerIds: ["I1", "I4"], childIds: ["I3"] }]);
  });

  it("setSubject makes exactly one subject and toggles it off", () => {
    const one = setSubject(tree, "I1");
    expect(one.people.filter((p) => p.isSubject).map((p) => p.id)).toEqual(["I1"]);
    const two = setSubject(one, "I2");
    expect(two.people.filter((p) => p.isSubject).map((p) => p.id)).toEqual(["I2"]);
    const off = setSubject(two, "I2");
    expect(off.people.some((p) => p.isSubject)).toBe(false);
  });
});
