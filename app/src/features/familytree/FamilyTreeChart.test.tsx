import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { FamilyTreeChart } from "./FamilyTreeChart";
import type { FamilyTree } from "./familyTree";

const tree: FamilyTree = {
  people: [
    { id: "I1", firstName: "Miriam", lastName: "Helfgott", sex: "F", birthDate: "1902", deathDate: "1943" },
    { id: "I2", firstName: "Yosef", lastName: "Helfgott", sex: "M", isSubject: true },
    { id: "I3", firstName: "Leah", lastName: "", sex: "F", birthDate: "ABT 1930" },
  ],
  unions: [{ id: "F1", partnerIds: ["I1", "I2"], childIds: ["I3"] }],
};

describe("FamilyTreeChart", () => {
  it("renders nothing for an empty tree", () => {
    const { container } = render(<FamilyTreeChart tree={{ people: [], unions: [] }} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("describes itself and shows each person's name and lifespan", () => {
    render(<FamilyTreeChart tree={tree} />);
    expect(screen.getByRole("img", { name: "Family tree with 3 people" })).toBeInTheDocument();
    expect(screen.getAllByText(/Miriam/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Yosef/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Leah/).length).toBeGreaterThan(0);
    expect(screen.getByText("1902–1943")).toBeInTheDocument();
    expect(screen.getByText("b. 1930")).toBeInTheDocument();
  });

  it("is a picture, not controls, when no onSelect is given", () => {
    render(<FamilyTreeChart tree={tree} />);
    expect(screen.queryAllByRole("button")).toHaveLength(0);
  });

  it("makes people selectable by click and by keyboard", async () => {
    const onSelect = vi.fn();
    render(<FamilyTreeChart tree={tree} onSelect={onSelect} />);
    const buttons = screen.getAllByRole("button");
    expect(buttons).toHaveLength(3);

    await userEvent.click(buttons[0]);
    expect(onSelect).toHaveBeenCalledTimes(1);

    buttons[1].focus();
    await userEvent.keyboard("{Enter}");
    await userEvent.keyboard(" ");
    expect(onSelect).toHaveBeenCalledTimes(3);
  });

  it("right-click selects and reports the pointer position", () => {
    const onSelect = vi.fn();
    const onContextMenu = vi.fn();
    render(<FamilyTreeChart tree={tree} onSelect={onSelect} onContextMenu={onContextMenu} />);
    fireEvent.contextMenu(screen.getAllByRole("button")[0], { clientX: 120, clientY: 80 });
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onContextMenu).toHaveBeenCalledWith(expect.objectContaining({ id: expect.any(String) }), 120, 80);
  });

  it("draws an SVG sized by the layout", () => {
    const { container } = render(<FamilyTreeChart tree={tree} />);
    const svg = container.querySelector("svg")!;
    expect(Number(svg.getAttribute("width"))).toBeGreaterThan(0);
    expect(svg.getAttribute("viewBox")).toMatch(/^0 0 \d+(\.\d+)? \d+(\.\d+)?$/);
  });
});
