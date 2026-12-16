import { afterEach, describe, expect, it, vi } from "vitest";
import { downloadFile, KIND_LABELS, reportsAsJson, reportsAsMarkdown, timestampedName } from "./issueExport";
import type { IssueReport } from "./reportStore";

const report = (over: Partial<IssueReport> = {}): IssueReport => ({
  id: "1",
  createdAt: "2026-12-16T00:00:00Z",
  kind: "wording",
  note: "Typo in heading",
  selector: "main > h1",
  elementLabel: "h1",
  excerpt: "Welcom",
  page: "/collection",
  locale: "en",
  version: "0.11.13",
  build: "abc123",
  viewport: "1200x800",
  ...over,
});

afterEach(() => vi.restoreAllMocks());

describe("reportsAsJson", () => {
  it("wraps the reports with version, kind, count, summary and site", () => {
    const parsed = JSON.parse(reportsAsJson([report(), report({ id: "2" })], "Review"));
    expect(parsed).toMatchObject({ version: 1, kind: "issue-reports", summary: "Review", count: 2, site: location.origin });
    expect(parsed.reports).toHaveLength(2);
    expect(Number.isNaN(Date.parse(parsed.created))).toBe(false);
  });
  it("ends with a newline", () => {
    expect(reportsAsJson([], "").endsWith("\n")).toBe(true);
  });
});

describe("reportsAsMarkdown", () => {
  it("uses the summary as heading, falling back to a default", () => {
    expect(reportsAsMarkdown([], "My review")).toMatch(/^# My review/);
    expect(reportsAsMarkdown([], "")).toMatch(/^# Issue reports/);
  });

  it("pluralises the count", () => {
    expect(reportsAsMarkdown([report()], "")).toContain("1 report ·");
    expect(reportsAsMarkdown([report(), report()], "")).toContain("2 reports ·");
  });

  it("groups by page and prints the kind label, element, excerpt, selector and build info", () => {
    const md = reportsAsMarkdown(
      [report(), report({ page: "/resources", kind: "broken", note: "Link dead", excerpt: "" }), report({ id: "3", kind: "visual" })],
      ""
    );
    expect(md.match(/^## \/collection$/gm)).toHaveLength(1);
    expect(md).toContain("## /resources");
    expect(md).toContain("- **Doesn't work** — Link dead");
    expect(md).toContain("- **Looks wrong** — Typo in heading");
    expect(md).toContain("  - element: `h1`");
    expect(md).toContain("  - selector: `main > h1`");
    expect(md).toContain("en · v0.11.13 build abc123 · 1200x800");
    expect(md).toContain("text on screen: “Welcom”");
    // An empty excerpt is omitted entirely.
    const resourcesBlock = md.split("## /resources")[1];
    expect(resourcesBlock).not.toContain("text on screen");
  });

  it("falls back to the raw kind for an unknown kind", () => {
    expect(reportsAsMarkdown([report({ kind: "weird" as never })], "")).toContain("**weird**");
  });

  it("has a label for every issue kind", () => {
    expect(Object.keys(KIND_LABELS).sort()).toEqual(["broken", "confusing", "missing", "other", "visual", "wording"]);
  });
});

describe("downloadFile / timestampedName", () => {
  it("clicks a download anchor with the filename and revokes the URL later", () => {
    vi.useFakeTimers();
    const create = vi.fn(() => "blob:abc");
    const revoke = vi.fn();
    URL.createObjectURL = create as never;
    URL.revokeObjectURL = revoke as never;
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      expect(this.download).toBe("r.json");
      expect(this.href).toBe("blob:abc");
    });
    downloadFile("r.json", "{}", "application/json");
    expect(click).toHaveBeenCalledTimes(1);
    expect(revoke).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1000);
    expect(revoke).toHaveBeenCalledWith("blob:abc");
    vi.useRealTimers();
  });

  it("names files with a filesystem-safe timestamp", () => {
    expect(timestampedName("md")).toMatch(/^zikaron-issues-\d{4}-\d{2}-\d{2}-\d{2}-\d{2}-\d{2}\.md$/);
  });
});
