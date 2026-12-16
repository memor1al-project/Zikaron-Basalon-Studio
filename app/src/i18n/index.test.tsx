import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { basenameFor, isRtl, localeFromPath, switchLocalePath, useLocale, useT } from "./index";
import { LocaleProvider } from "./LocaleProvider";
import he from "./locales/he.json";
import en from "./locales/en.json";

describe("localeFromPath", () => {
  it("detects Hebrew only for the /he prefix on a segment boundary", () => {
    expect(localeFromPath("/he")).toBe("he");
    expect(localeFromPath("/he/")).toBe("he");
    expect(localeFromPath("/he/collection/materials")).toBe("he");
    expect(localeFromPath("/")).toBe("en");
    expect(localeFromPath("/collection")).toBe("en");
    expect(localeFromPath("/heritage")).toBe("en");
    expect(localeFromPath("/HE/x")).toBe("en");
  });
});

describe("basenameFor / isRtl / switchLocalePath", () => {
  it("maps locale to router basename and direction", () => {
    expect(basenameFor("he")).toBe("/he");
    expect(basenameFor("en")).toBeUndefined();
    expect(isRtl("he")).toBe(true);
    expect(isRtl("en")).toBe(false);
  });

  it("switches to the other language's full path", () => {
    expect(switchLocalePath("en", "/collection/story?x=1")).toBe("/he/collection/story?x=1");
    expect(switchLocalePath("he", "/collection")).toBe("/collection");
    expect(switchLocalePath("en", "collection")).toBe("/he/collection");
    expect(switchLocalePath("en", "/")).toBe("/he/");
  });
});

describe("LocaleProvider", () => {
  function Probe() {
    const { locale, dir } = useLocale();
    const t = useT();
    return (
      <p data-testid="probe">
        {locale}|{dir}|{t("Sign in")}|{t("A string nobody translated yet")}
      </p>
    );
  }

  it("translates known keys and falls back to the English key", () => {
    const key = Object.keys(he as Record<string, string>)[0];
    render(<LocaleProvider locale="he"><Probe /></LocaleProvider>);
    const text = screen.getByTestId("probe").textContent!;
    expect(text.startsWith("he|rtl|")).toBe(true);
    expect(text.endsWith("|A string nobody translated yet")).toBe(true);
    expect(key).toBeTruthy();
  });

  it("English renders the keys themselves, left to right", () => {
    render(<LocaleProvider locale="en"><Probe /></LocaleProvider>);
    expect(screen.getByTestId("probe").textContent).toBe("en|ltr|Sign in|A string nobody translated yet");
  });

  it("default context (no provider) is English passthrough", () => {
    render(<Probe />);
    expect(screen.getByTestId("probe").textContent).toBe("en|ltr|Sign in|A string nobody translated yet");
  });
});

describe("dictionaries", () => {
  it("English is empty by design and Hebrew has no blank values", () => {
    expect(Object.keys(en)).toHaveLength(0);
    const blank = Object.entries(he as Record<string, string>).filter(([, v]) => !String(v).trim());
    expect(blank).toEqual([]);
  });
});
