import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ConnectDialog } from "./ConnectDialog";
import type { FamilyTree } from "./familyTree";

const p = (id: string, firstName: string) => ({ id, firstName, lastName: "Levi", sex: "" as const });
const tree: FamilyTree = {
  people: [p("I1", "Rivka"), p("I2", "Aaron"), p("I3", "Leah"), p("I4", "Sam")],
  unions: [{ id: "F1", partnerIds: ["I1", "I4"], childIds: ["I2"] }],
};

function setup(over: Partial<React.ComponentProps<typeof ConnectDialog>> = {}) {
  const onConnect = vi.fn();
  const onClose = vi.fn();
  render(<ConnectDialog tree={tree} person={tree.people[0]} onConnect={onConnect} onClose={onClose} {...over} />);
  return { onConnect, onClose };
}

describe("ConnectDialog", () => {
  it("lists everyone but the person themselves", () => {
    setup();
    expect(screen.getByText("Connect Rivka Levi")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Rivka Levi/ })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Aaron Levi/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Leah Levi/ })).toBeInTheDocument();
  });

  it("disables people who can't be linked this way and says why", () => {
    // Aaron already has two parents, so he can't also be the child of Leah - and he is
    // already recorded as Rivka's child.
    setup({ person: tree.people[1] });
    expect(screen.getByRole("button", { name: /Leah Levi/ })).toBeDisabled();
    expect(screen.getByRole("button", { name: /Rivka Levi/ })).toBeDisabled();
    expect(screen.getByText(/Already recorded as a child of Rivka Levi/)).toBeInTheDocument();
    expect(screen.getByText(/already has two parents recorded/)).toBeInTheDocument();
  });

  it("searches by name", async () => {
    setup();
    await userEvent.type(screen.getByPlaceholderText("Search people already in the tree"), "lea");
    expect(screen.getByRole("button", { name: /Leah Levi/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Aaron Levi/ })).not.toBeInTheDocument();
  });

  it("connects with the chosen relationship and person", async () => {
    const { onConnect } = setup();
    await userEvent.click(screen.getByRole("button", { name: /Leah Levi/ }));
    expect(onConnect).toHaveBeenCalledWith("child", "I3");
  });

  it("closes from the Close button", async () => {
    const { onClose } = setup();
    await userEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalled();
  });

  it("says so when the tree has nobody else", () => {
    setup({ tree: { people: [p("I1", "Rivka")], unions: [] } });
    expect(screen.getByText("There's nobody else in the tree yet.")).toBeInTheDocument();
  });
});
