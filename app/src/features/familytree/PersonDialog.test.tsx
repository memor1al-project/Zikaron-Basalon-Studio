import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PersonDialog } from "./PersonDialog";
import type { FamilyTree, TreePerson } from "./familyTree";

const blank: TreePerson = { id: "I3", firstName: "", lastName: "", sex: "" };
const miriam: TreePerson = { id: "I1", firstName: "Miriam", lastName: "Helfgott", sex: "F" };
const yosef: TreePerson = { id: "I2", firstName: "Yosef", lastName: "Helfgott", sex: "M" };

function setup(props: Partial<React.ComponentProps<typeof PersonDialog>> = {}) {
  const onSave = vi.fn();
  const onCancel = vi.fn();
  render(
    <PersonDialog
      initial={blank}
      people={[miriam, yosef]}
      faces={[]}
      mode="add"
      onSave={onSave}
      onCancel={onCancel}
      {...props}
    />
  );
  return { onSave, onCancel };
}

describe("PersonDialog (add)", () => {
  it("shows an add dialog with the relationship picker when people already exist", () => {
    setup();
    expect(screen.getByRole("dialog", { name: "Add a person" })).toBeInTheDocument();
    expect(screen.getByText("How do they connect?")).toBeInTheDocument();
  });

  it("omits the relationship picker for the very first person", () => {
    setup({ people: [] });
    expect(screen.queryByText("How do they connect?")).not.toBeInTheDocument();
  });

  it("requires a name before saving", async () => {
    const { onSave } = setup();
    await userEvent.click(screen.getByRole("button", { name: /add|save/i }));
    expect(screen.getByText("Give at least a first or last name.")).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();
  });

  it("saves a trimmed name with the chosen relationship, defaulting to child of the first person", async () => {
    const { onSave } = setup();
    const [first, last] = screen.getAllByRole("textbox");
    await userEvent.type(first, "  Leah ");
    await userEvent.type(last, "Helfgott");
    await userEvent.click(screen.getByRole("button", { name: /add|save/i }));
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave.mock.calls[0][0]).toMatchObject({
      person: { id: "I3", firstName: "Leah", lastName: "Helfgott" },
      relation: "child",
      relatedId: "I1",
    });
  });

  it("lets the relationship be changed and the related person picked", async () => {
    const { onSave } = setup();
    await userEvent.type(screen.getAllByRole("textbox")[0], "Dov");
    const [relationship, person] = screen.getAllByRole("combobox").slice(-2);
    await userEvent.selectOptions(relationship, "spouse");
    await userEvent.selectOptions(person, "I2");
    await userEvent.click(screen.getByRole("button", { name: /add|save/i }));
    expect(onSave.mock.calls[0][0]).toMatchObject({ relation: "spouse", relatedId: "I2" });
  });

  it("'Not linked yet' disables the person picker and saves with relation none", async () => {
    const { onSave } = setup();
    await userEvent.type(screen.getAllByRole("textbox")[0], "Dov");
    const [relationship, person] = screen.getAllByRole("combobox").slice(-2);
    await userEvent.selectOptions(relationship, "none");
    expect(person).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: /add|save/i }));
    expect(onSave.mock.calls[0][0].relation).toBe("none");
  });

  it("honours a pre-set relation from the right-click menu", async () => {
    const { onSave } = setup({ initialRelation: "parent", initialRelatedId: "I2" });
    await userEvent.type(screen.getAllByRole("textbox")[0], "Zeev");
    await userEvent.click(screen.getByRole("button", { name: /add|save/i }));
    expect(onSave.mock.calls[0][0]).toMatchObject({ relation: "parent", relatedId: "I2" });
  });

  it("cancels from the backdrop but not from a click inside the dialog", async () => {
    const { onCancel } = setup();
    await userEvent.click(screen.getByRole("dialog"));
    expect(onCancel).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: /cancel/i }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("disables 'Choose from tagged faces' when there are none and says why", () => {
    setup();
    expect(screen.getByRole("button", { name: "Choose from tagged faces" })).toBeDisabled();
    expect(screen.getByText("Name a face in Collection to use it here")).toBeInTheDocument();
  });
});

describe("PersonDialog (edit)", () => {
  const tree: FamilyTree = {
    people: [miriam, yosef],
    unions: [{ id: "F1", partnerIds: ["I1", "I2"], childIds: [] }],
  };

  it("shows the person's name, never changes the relation on save, and lists links", async () => {
    const onSave = vi.fn();
    const onUnlink = vi.fn();
    const onRemove = vi.fn();
    render(
      <PersonDialog
        initial={miriam}
        people={[yosef]}
        faces={[]}
        mode="edit"
        tree={tree}
        onUnlink={onUnlink}
        onLink={vi.fn()}
        onRemove={onRemove}
        onSave={onSave}
        onCancel={vi.fn()}
      />
    );
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByRole("heading", { name: "Miriam Helfgott" })).toBeInTheDocument();
    expect(within(dialog).getByText("Partner of Yosef Helfgott")).toBeInTheDocument();
    expect(within(dialog).queryByText("How do they connect?")).not.toBeInTheDocument();

    // The link row's Remove comes first; the footer has its own Remove for the person.
    await userEvent.click(within(dialog).getAllByRole("button", { name: "Remove" })[0]);
    expect(onUnlink).toHaveBeenCalledWith("F1", "partner");

    await userEvent.clear(within(dialog).getAllByRole("textbox")[0]);
    await userEvent.type(within(dialog).getAllByRole("textbox")[0], "Mira");
    await userEvent.click(within(dialog).getByRole("button", { name: /save/i }));
    expect(onSave.mock.calls[0][0]).toMatchObject({ person: { firstName: "Mira" }, relation: "none" });
  });

  it("says when nobody is connected yet", () => {
    render(
      <PersonDialog
        initial={miriam}
        people={[yosef]}
        faces={[]}
        mode="edit"
        tree={{ people: [miriam, yosef], unions: [] }}
        onUnlink={vi.fn()}
        onSave={vi.fn()}
        onCancel={vi.fn()}
      />
    );
    expect(screen.getByText("Not connected to anyone yet.")).toBeInTheDocument();
  });
});
