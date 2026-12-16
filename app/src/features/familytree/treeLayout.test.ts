import { describe, expect, it } from "vitest";
import { generations, layoutTree, NODE_RADIUS, treeLinks } from "./treeLayout";
import type { FamilyTree, TreePerson } from "./familyTree";

const p = (id: string): TreePerson => ({ id, firstName: id, lastName: "", sex: "" });

describe("treeLinks", () => {
  it("emits a spouse link for a couple and parent links per partner per child", () => {
    const tree: FamilyTree = { people: [], unions: [{ id: "F1", partnerIds: ["A", "B"], childIds: ["C", "D"] }] };
    const links = treeLinks(tree);
    expect(links.filter((l) => l.relationship === "Spouse")).toHaveLength(1);
    expect(links.filter((l) => l.relationship === "Parent")).toHaveLength(4);
  });

  it("emits no spouse link for a single parent", () => {
    const tree: FamilyTree = { people: [], unions: [{ id: "F1", partnerIds: ["A"], childIds: ["C"] }] };
    expect(treeLinks(tree)).toEqual([{ sourceId: "A", targetId: "C", relationship: "Parent" }]);
  });
});

describe("generations", () => {
  it("puts children strictly below parents and partners on one row", () => {
    const tree: FamilyTree = {
      people: ["gp", "gm", "dad", "mum", "kid"].map(p),
      unions: [
        { id: "F1", partnerIds: ["gp", "gm"], childIds: ["dad"] },
        { id: "F2", partnerIds: ["dad", "mum"], childIds: ["kid"] },
      ],
    };
    const gen = generations(tree, treeLinks(tree));
    expect(gen).toEqual({ gp: 0, gm: 0, dad: 1, mum: 1, kid: 2 });
  });

  it("drags a partner without recorded parents down to their spouse's row (no diagonal)", () => {
    const tree: FamilyTree = {
      people: ["gp", "dad", "mum"].map(p),
      unions: [
        { id: "F1", partnerIds: ["gp"], childIds: ["dad"] },
        { id: "F2", partnerIds: ["dad", "mum"], childIds: [] },
      ],
    };
    const gen = generations(tree, treeLinks(tree));
    expect(gen.dad).toBe(1);
    expect(gen.mum).toBe(1);
  });

  it("terminates on a cycle", () => {
    const tree: FamilyTree = {
      people: ["a", "b"].map(p),
      unions: [
        { id: "F1", partnerIds: ["a"], childIds: ["b"] },
        { id: "F2", partnerIds: ["b"], childIds: ["a"] },
      ],
    };
    expect(() => generations(tree, treeLinks(tree))).not.toThrow();
  });
});

describe("layoutTree", () => {
  it("handles an empty tree with a sane size", () => {
    const g = layoutTree({ people: [], unions: [] });
    expect(g.nodes).toEqual([]);
    expect(g.width).toBeGreaterThan(0);
    expect(g.height).toBeGreaterThan(0);
  });

  it("places every person once, rows by generation, partners adjacent", () => {
    const tree: FamilyTree = {
      people: ["a", "x", "b", "c", "kid"].map(p),
      unions: [
        { id: "F1", partnerIds: ["a", "b"], childIds: ["kid"] },
      ],
    };
    const g = layoutTree(tree);
    expect(g.nodes).toHaveLength(5);
    const pos = g.positionById;
    expect(pos.kid.y).toBeGreaterThan(pos.a.y);
    expect(pos.a.y).toBe(pos.b.y);
    // a and b are adjacent despite x between them in the input order
    const rowOrder = g.nodes.filter((n) => n.y === pos.a.y).sort((m, n) => m.x - n.x).map((n) => n.person.id);
    expect(Math.abs(rowOrder.indexOf("a") - rowOrder.indexOf("b"))).toBe(1);
  });

  it("keeps every node inside the viewBox with room for labels", () => {
    const tree: FamilyTree = {
      people: ["a", "b", "c", "d"].map(p),
      unions: [{ id: "F1", partnerIds: ["a"], childIds: ["b", "c", "d"] }],
    };
    const g = layoutTree(tree);
    for (const n of g.nodes) {
      expect(n.x - NODE_RADIUS).toBeGreaterThanOrEqual(0);
      expect(n.x + NODE_RADIUS).toBeLessThanOrEqual(g.width);
      expect(n.y + NODE_RADIUS + 37).toBeLessThanOrEqual(g.height);
    }
  });
});
