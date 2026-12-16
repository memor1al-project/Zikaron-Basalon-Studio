import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  addReport,
  clearReports,
  disableReporter,
  excerptFor,
  labelFor,
  loadReports,
  removeReport,
  REPORTER_EVENT,
  reporterEnabled,
  saveReports,
  selectorFor,
  setReporterEnabled,
  stripReportFlag,
  type IssueReport,
} from "./reportStore";

const report = (id: string, over: Partial<IssueReport> = {}): IssueReport => ({
  id,
  createdAt: "2026-12-16T00:00:00Z",
  kind: "wording",
  note: "n",
  selector: "div",
  elementLabel: "div",
  excerpt: "",
  page: "/",
  locale: "en",
  version: "1.0.0",
  build: "abc",
  viewport: "1000x800",
  ...over,
});

beforeEach(() => {
  localStorage.clear();
  window.history.replaceState({}, "", "/");
});
afterEach(() => vi.restoreAllMocks());

describe("reporterEnabled", () => {
  it("is off by default", () => {
    expect(reporterEnabled()).toBe(false);
  });
  it("?report=1 turns it on and it sticks; ?report=0 turns it off", () => {
    window.history.replaceState({}, "", "/?report=1");
    expect(reporterEnabled()).toBe(true);
    window.history.replaceState({}, "", "/");
    expect(reporterEnabled()).toBe(true);
    window.history.replaceState({}, "", "/x?report=0");
    expect(reporterEnabled()).toBe(false);
    window.history.replaceState({}, "", "/");
    expect(reporterEnabled()).toBe(false);
  });
  it("honours ?report=1 for the page view even when storage is denied", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("denied");
    });
    window.history.replaceState({}, "", "/?report=1");
    expect(reporterEnabled()).toBe(true);
  });
});

describe("setReporterEnabled", () => {
  it("persists, and dispatches the change event with the new value", () => {
    const handler = vi.fn();
    window.addEventListener(REPORTER_EVENT, handler);
    setReporterEnabled(true);
    expect(reporterEnabled()).toBe(true);
    disableReporter();
    expect(reporterEnabled()).toBe(false);
    window.removeEventListener(REPORTER_EVENT, handler);
    expect(handler).toHaveBeenCalledTimes(2);
    expect((handler.mock.calls[0][0] as CustomEvent).detail).toBe(true);
    expect((handler.mock.calls[1][0] as CustomEvent).detail).toBe(false);
  });
});

describe("stripReportFlag", () => {
  it("removes only ?report= and keeps other params and the hash", () => {
    window.history.replaceState({}, "", "/p?a=1&report=1#frag");
    stripReportFlag();
    expect(window.location.pathname + window.location.search + window.location.hash).toBe("/p?a=1#frag");
  });
  it("does nothing when absent", () => {
    window.history.replaceState({}, "", "/p?a=1");
    stripReportFlag();
    expect(window.location.search).toBe("?a=1");
  });
});

describe("report storage", () => {
  it("add / remove / clear round-trip", () => {
    expect(loadReports()).toEqual([]);
    addReport(report("1"));
    const two = addReport(report("2"));
    expect(two.map((r) => r.id)).toEqual(["1", "2"]);
    expect(removeReport("1").map((r) => r.id)).toEqual(["2"]);
    expect(loadReports().map((r) => r.id)).toEqual(["2"]);
    clearReports();
    expect(loadReports()).toEqual([]);
  });
  it("treats corrupt or non-array storage as empty", () => {
    localStorage.setItem("zikaron-issue-reports", "{not json");
    expect(loadReports()).toEqual([]);
    localStorage.setItem("zikaron-issue-reports", '{"a":1}');
    expect(loadReports()).toEqual([]);
  });
  it("does not throw when storage is full", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota");
    });
    expect(() => saveReports([report("1")])).not.toThrow();
  });
});

describe("DOM helpers", () => {
  it("selectorFor prefers an id", () => {
    document.body.innerHTML = `<main><div id="hero"><span></span></div></main>`;
    expect(selectorFor(document.getElementById("hero")!)).toBe("#hero");
    expect(selectorFor(document.body)).toBe("body");
  });

  it("selectorFor records tag, classes and position among same-tag siblings", () => {
    document.body.innerHTML = `<main><p class="a b c">x</p><p class="a issue-x">y</p></main>`;
    const second = document.querySelectorAll("p")[1];
    const selector = selectorFor(second);
    expect(selector).toBe("main > p.a:nth-of-type(2)");
    expect(document.querySelector(selector)).toBe(second);
    expect(selectorFor(document.querySelectorAll("p")[0])).toBe("main > p.a.b:nth-of-type(1)");
  });

  // BUG: when it reaches an ancestor with an id, selectorFor pushes both that ancestor's own
  // tag segment and "#id", giving "#s > section > ul > li" - which asks for a <section> *inside*
  // #s and matches nothing. reportStore.ts selectorFor(): the `parts.unshift(seg)` before the
  // `if (cur.id)` branch should be skipped (or the id used instead of seg).
  it("selectorFor anchors at the nearest ancestor with an id and still finds the element", () => {
    document.body.innerHTML = `<section id="s"><ul><li>1</li><li>2</li></ul></section>`;
    const li = document.querySelectorAll("li")[1];
    expect(document.querySelector(selectorFor(li))).toBe(li);
  });

  it("selectorFor round-trips for nested elements without ids", () => {
    document.body.innerHTML = `<main><div><p>a</p><p class="x y"><span>b</span><span>c</span></p></div></main>`;
    const target = document.querySelectorAll("span")[1];
    expect(document.querySelector(selectorFor(target))).toBe(target);
  });

  it("labelFor describes elements for humans", () => {
    document.body.innerHTML = `
      <button aria-label="Save">s</button><div role="dialog"></div><img alt="Portrait" src="http://x/a.png">
      <img src="http://x/pics/b.png"><a href="/go">g</a><input placeholder="Name"><textarea name="msg"></textarea><p>t</p>`;
    const q = (s: string) => document.querySelector(s)!;
    expect(labelFor(q("button"))).toBe("button “Save”");
    expect(labelFor(q("div"))).toBe("div (dialog)");
    expect(labelFor(q("img[alt]"))).toBe("image: Portrait");
    expect(labelFor(q("img:not([alt])"))).toBe("image: b.png");
    expect(labelFor(q("a"))).toBe("link: /go");
    expect(labelFor(q("input"))).toBe("input: Name");
    expect(labelFor(q("textarea"))).toBe("textarea: msg");
    expect(labelFor(q("p"))).toBe("p");
  });

  it("excerptFor collapses whitespace and truncates at 180 characters", () => {
    const el = document.createElement("div");
    el.textContent = "  hello \n\n  world ";
    expect(excerptFor(el)).toBe("hello world");
    el.textContent = "x".repeat(300);
    const out = excerptFor(el);
    expect(out).toHaveLength(181);
    expect(out.endsWith("…")).toBe(true);
  });
});
