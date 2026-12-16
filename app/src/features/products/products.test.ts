import { describe, it, expect, vi, afterEach } from "vitest";
import { downloadHtml, downloadText, fileStem } from "./storyProducts";
import { toHtml } from "./articleModel";
import { downloadDeck } from "./storyDeck";

afterEach(() => vi.useRealTimers());

describe("downloadHtml", () => {
  it("uses html mime, .html name, and revokes asynchronously", () => {
    vi.useFakeTimers();
    let blob: Blob | undefined;
    URL.createObjectURL = vi.fn((b: Blob) => ((blob = b), "blob:x"));
    URL.revokeObjectURL = vi.fn();
    let name = "";
    let attached = false;
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      name = this.download;
      attached = document.body.contains(this);
    });
    downloadHtml(`${fileStem("Anna Levi")}.html`, "<p>x</p>");
    expect(blob?.type).toBe("text/html;charset=utf-8");
    expect(name).toBe("anna-levi.html");
    expect(attached).toBe(true);
    expect(document.querySelector("a[download]")).toBeNull();
    expect(URL.revokeObjectURL).not.toHaveBeenCalled();
    vi.runAllTimers();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:x");
  });

  it("downloadText defaults to plain text", () => {
    let blob: Blob | undefined;
    URL.createObjectURL = vi.fn((b: Blob) => ((blob = b), "blob:y"));
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    downloadText("a.txt", "hi");
    expect(blob?.type).toBe("text/plain;charset=utf-8");
  });
});

describe("toHtml", () => {
  it("links urls safely and groups lists", () => {
    const html = toHtml(
      [
        { kind: "p", text: 'Source: https://youtu.be/a?b=1&c=2 "x"' },
        { kind: "li", text: "<b>a</b>" },
        { kind: "li", text: "b" },
      ],
      { title: "<T>" }
    );
    expect(html).toContain('<a href="https://youtu.be/a?b=1&amp;c=2" rel="noopener noreferrer">');
    expect(html).toContain("<title>&lt;T&gt;</title>");
    expect(html.match(/<ul>/g)).toHaveLength(1);
    expect(html).toContain("<li>&lt;b&gt;a&lt;/b&gt;</li>");
  });
});

describe("downloadDeck rtl", () => {
  it("translates and right-aligns the tree slide", async () => {
    const calls: { text: unknown; opts: Record<string, unknown> }[] = [];
    const slide = () => ({
      addText: (text: unknown, opts: Record<string, unknown>) => calls.push({ text, opts }),
      addShape: vi.fn(),
      addNotes: vi.fn(),
      addImage: vi.fn(),
    });
    vi.doMock("pptxgenjs", () => ({
      default: class {
        layout = "";
        ShapeType = { ellipse: "e", line: "l" };
        addSlide = slide;
        writeFile = vi.fn();
      },
    }));
    const tree = { people: [{ id: "I1", firstName: "A", lastName: "B", sex: "F", isSubject: true }], unions: [] };
    await downloadDeck(
      { title: "t", footer: "f", slides: [], tree: tree as never, rtl: true, t: (s) => (s === "Family" ? "משפחה" : s) },
      "x.pptx"
    );
    const fam = calls.find((c) => c.text === "משפחה");
    expect(fam?.opts.align).toBe("right");
    expect(fam?.opts.rtlMode).toBe(true);
    const footer = calls.find((c) => c.text === "f");
    expect(footer?.opts.rtlMode).toBe(true);
  });
});
