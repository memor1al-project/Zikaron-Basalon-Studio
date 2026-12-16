import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { ReactNode } from "react";

vi.mock("../auth/useAuth", () => ({ useAuth: () => ({ user: null, loading: false }) }));
vi.mock("../../app/AppLayout", () => ({
  AppLayout: ({ children, signedIn }: { children: ReactNode; signedIn?: boolean }) => (
    <div data-testid="layout" data-signed-in={String(signedIn)}>
      {children}
    </div>
  ),
}));

import { TutorialPage } from "./TutorialPage";

function renderPage() {
  return render(
    <MemoryRouter>
      <TutorialPage />
    </MemoryRouter>
  );
}

describe("TutorialPage", () => {
  it("renders in the layout as a visitor (not signed in) and stays right-to-left Hebrew", () => {
    const { container } = renderPage();
    expect(screen.getByTestId("layout")).toHaveAttribute("data-signed-in", "false");
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("סטודיו הסיפורים — מדריך למשתמש");
    expect(container.querySelector(".tut")).toHaveAttribute("dir", "rtl");
  });

  it("every table-of-contents link points at a chapter that exists", () => {
    const { container } = renderPage();
    const links = Array.from(container.querySelectorAll<HTMLAnchorElement>(".tut-toc a"));
    expect(links).toHaveLength(12);
    for (const link of links) {
      const id = link.getAttribute("href")!.slice(1);
      expect(container.querySelector(`#${id}`), `${link.textContent} -> #${id}`).not.toBeNull();
    }
  });

  it("chapter anchors are unique and numbered 1..12 in order", () => {
    const { container } = renderPage();
    const ids = Array.from(container.querySelectorAll(".tut-chapter")).map((el) => el.id);
    expect(ids).toEqual(Array.from({ length: 12 }, (_, i) => `ch${i + 1}`));
  });
});
