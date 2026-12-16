import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { LanguageSwitch } from "./LanguageSwitch";
import { LocaleProvider } from "../i18n/LocaleProvider";

function renderAt(locale: "en" | "he", path: string) {
  return render(
    <LocaleProvider locale={locale}>
      <MemoryRouter initialEntries={[path]}>
        <LanguageSwitch />
      </MemoryRouter>
    </LocaleProvider>
  );
}

describe("LanguageSwitch", () => {
  it("English page links to the Hebrew path, labelled in Hebrew", () => {
    renderAt("en", "/collection/story?tab=1");
    const link = screen.getByRole("link", { name: "עברית" });
    expect(link).toHaveAttribute("href", "/he/collection/story?tab=1");
    expect(link).toHaveAttribute("lang", "he");
  });

  it("Hebrew page links back to the English path, labelled English", () => {
    renderAt("he", "/collection");
    const link = screen.getByRole("link", { name: "English" });
    expect(link).toHaveAttribute("href", "/collection");
    expect(link).toHaveAttribute("lang", "en");
  });
});
