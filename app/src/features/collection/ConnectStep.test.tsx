import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

vi.mock("../../lib/firebase", () => ({ db: null, auth: null }));
vi.mock("./CollectionPageShell", () => ({ CollectionPageShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));
vi.mock("./CollectionSessionContext", () => ({
  useCollectionSession: () => ({
    connection: null,
    files: [],
    persistedStory: null,
    connectAndPersist: vi.fn(),
    setConnection: vi.fn(),
    setFiles: vi.fn(),
  }),
}));

import { ConnectStep } from "./ConnectStep";

describe("ConnectStep file inputs", () => {
  it("the 'Choose files directly' card picks files, not folders", () => {
    render(
      <MemoryRouter>
        <ConnectStep />
      </MemoryRouter>
    );
    const label = screen.getByText("Choose files directly").closest("label")!;
    const input = label.querySelector("input[type=file]")!;
    expect(input).toHaveAttribute("multiple");
    expect(input).not.toHaveAttribute("webkitdirectory");
    expect(screen.getByText("Pick individual photos, documents or recordings")).toBeInTheDocument();
  });

  it("keeps a separate folder input for browsers without folder access", () => {
    render(
      <MemoryRouter>
        <ConnectStep />
      </MemoryRouter>
    );
    expect(screen.getByTestId("folder-input")).toHaveAttribute("webkitdirectory");
  });
});
