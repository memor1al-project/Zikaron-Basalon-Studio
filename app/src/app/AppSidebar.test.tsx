import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { AppSidebar } from "./AppSidebar";
import { LocaleProvider } from "../i18n/LocaleProvider";

vi.mock("../features/auth/useAuth", () => ({ signOutUser: vi.fn(async () => {}) }));
vi.mock("../features/collection/CollectionSessionContext", () => ({
  useCollectionSessionOptional: () => null,
}));

function renderSidebar(signedIn: boolean) {
  return render(
    <LocaleProvider locale="en">
      <MemoryRouter>
        <AppSidebar current="presentation" profileDone signedIn={signedIn} />
      </MemoryRouter>
    </LocaleProvider>
  );
}

describe("AppSidebar", () => {
  it.each([true, false])("never nests an anchor inside an anchor (signedIn=%s)", (signedIn) => {
    const { container } = renderSidebar(signedIn);
    expect(container.querySelector("a a")).toBeNull();
  });

  it("keeps the Presentation and conversation destinations as separate links", () => {
    renderSidebar(true);
    expect(screen.getByRole("link", { name: /Presentation/ })).toHaveAttribute("href", "/presentation/examples");
    expect(screen.getByRole("link", { name: "The conversation" })).toHaveAttribute("href", "/presentation/conversation");
  });
});
