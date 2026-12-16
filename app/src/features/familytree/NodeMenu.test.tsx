import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NodeMenu } from "./NodeMenu";
import { LocaleProvider } from "../../i18n/LocaleProvider";

const person = { id: "I1", firstName: "Miriam", lastName: "Helfgott", sex: "F" as const };

function setup() {
  const handlers = { onAdd: vi.fn(), onConnect: vi.fn(), onEdit: vi.fn(), onClose: vi.fn() };
  render(<NodeMenu person={person} x={20} y={30} {...handlers} />);
  return handlers;
}

describe("NodeMenu", () => {
  it("is a labelled menu for the person with every action", () => {
    setup();
    expect(screen.getByRole("menu", { name: "Actions for Miriam Helfgott" })).toBeInTheDocument();
    for (const name of ["Add a child", "Add a parent", "Add a sibling", "Add a partner", "Connect to someone in the tree", "Edit details"]) {
      expect(screen.getByRole("menuitem", { name })).toBeInTheDocument();
    }
  });

  it("reports the chosen relationship", async () => {
    const h = setup();
    await userEvent.click(screen.getByRole("menuitem", { name: "Add a parent" }));
    expect(h.onAdd).toHaveBeenCalledWith("parent");
    await userEvent.click(screen.getByRole("menuitem", { name: "Edit details" }));
    expect(h.onEdit).toHaveBeenCalled();
    await userEvent.click(screen.getByRole("menuitem", { name: "Connect to someone in the tree" }));
    expect(h.onConnect).toHaveBeenCalled();
  });

  it("closes on Escape, resize, scroll, backdrop click and a second right-click", () => {
    const h = setup();
    fireEvent.keyDown(window, { key: "Escape" });
    fireEvent(window, new Event("resize"));
    fireEvent.scroll(document);
    expect(h.onClose).toHaveBeenCalledTimes(3);
    fireEvent.contextMenu(screen.getByRole("menu").parentElement!);
    expect(h.onClose).toHaveBeenCalledTimes(4);
  });

  it("a click inside the menu does not hit the backdrop", () => {
    const h = setup();
    fireEvent.click(screen.getByRole("menu"));
    expect(h.onClose).not.toHaveBeenCalled();
  });

  it("is translated when the locale is Hebrew", () => {
    render(
      <LocaleProvider locale="he">
        <NodeMenu person={person} x={0} y={0} onAdd={vi.fn()} onConnect={vi.fn()} onEdit={vi.fn()} onClose={vi.fn()} />
      </LocaleProvider>
    );
    expect(screen.queryByRole("menuitem", { name: "Add a child" })).not.toBeInTheDocument();
    expect(screen.getAllByRole("menuitem")).toHaveLength(6);
  });
});
