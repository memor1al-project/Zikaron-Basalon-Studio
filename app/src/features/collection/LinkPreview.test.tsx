import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { LinkPreview } from "./LinkPreview";
import { linkProviderFile, parseMaterialLink } from "../../lib/storage/linkMaterials";
import * as blobUrl from "../../lib/storage/blobUrl";

vi.mock("../../i18n", () => ({ useT: () => (text: string) => text }));

const file = (input: string) => linkProviderFile(parseMaterialLink(input)!);

describe("LinkPreview", () => {
  it("embeds YouTube via the nocookie domain without touching blob urls", () => {
    const spy = vi.spyOn(blobUrl, "getObjectUrlFor");
    const { container } = render(<LinkPreview file={file("https://youtu.be/dQw4w9WgXcQ?t=90")} />);
    const frame = container.querySelector("iframe")!;
    expect(frame.getAttribute("src")).toBe("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?start=90");
    expect(frame.getAttribute("title")).toBeTruthy();
    expect(frame.getAttribute("allow")).toBe("encrypted-media; picture-in-picture; fullscreen");
    expect(frame.getAttribute("referrerpolicy")).toBe("strict-origin-when-cross-origin");
    const open = screen.getByRole("link", { name: "Open on YouTube" });
    expect(open.getAttribute("href")).toBe("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=90s");
    expect(open.getAttribute("target")).toBe("_blank");
    expect(open.getAttribute("rel")).toBe("noreferrer noopener");
    expect(spy).not.toHaveBeenCalled();
  });

  it("shows a card with an Open link button for web pages", () => {
    const spy = vi.spyOn(blobUrl, "getObjectUrlFor");
    const { container } = render(<LinkPreview file={file("https://example.org/archive/7")} />);
    expect(container.querySelector("iframe")).toBeNull();
    expect(screen.getByText("https://example.org/archive/7")).toBeTruthy();
    const open = screen.getByRole("link", { name: "Open link" });
    expect(open.getAttribute("href")).toBe("https://example.org/archive/7");
    expect(open.getAttribute("rel")).toBe("noreferrer noopener");
    expect(spy).not.toHaveBeenCalled();
  });
});
