import { describe, it, expect } from "vitest";
import {
  LINK_MIME,
  isLinkFile,
  linkFilesFromMetaKeys,
  linkProviderFile,
  parseMaterialLink,
  youtubeEmbedUrl,
  youtubeThumbnailUrl,
} from "./linkMaterials";
import { metaKeyFor } from "../../features/collection/materialsMetaService";
import { getObjectUrlFor } from "./blobUrl";

const ID = "dQw4w9WgXcQ";

describe("parseMaterialLink: YouTube forms", () => {
  const forms = [
    `https://www.youtube.com/watch?v=${ID}`,
    `youtube.com/watch?v=${ID}`,
    `http://youtube.com/watch?v=${ID}`,
    `https://m.youtube.com/watch?v=${ID}`,
    `https://music.youtube.com/watch?v=${ID}`,
    `https://www.youtube.com/watch?feature=share&v=${ID}`,
    `https://youtu.be/${ID}`,
    `youtu.be/${ID}?si=abc123`,
    `https://www.youtube.com/shorts/${ID}`,
    `https://www.youtube.com/embed/${ID}`,
    `https://www.youtube-nocookie.com/embed/${ID}`,
    `https://www.youtube.com/live/${ID}?feature=share`,
    `https://www.youtube.com/watch?v=${ID}&list=PL123&index=2`,
    `   https://youtu.be/${ID}  \n`,
  ];
  it.each(forms)("recognises %s", (input) => {
    const info = parseMaterialLink(input);
    expect(info).not.toBeNull();
    expect(info!.kind).toBe("youtube");
    expect(info!.youtubeId).toBe(ID);
    expect(info!.url).toBe(`https://www.youtube.com/watch?v=${ID}`);
    expect(info!.displayName).toContain("YouTube video");
    expect(info!.displayName).toContain(ID);
  });

  const starts: [string, number | undefined][] = [
    [`https://www.youtube.com/watch?v=${ID}&t=90s`, 90],
    [`https://www.youtube.com/watch?v=${ID}&t=90`, 90],
    [`https://youtu.be/${ID}?t=1m30s`, 90],
    [`https://youtu.be/${ID}?t=1h2m3s`, 3723],
    [`https://www.youtube.com/embed/${ID}?start=45`, 45],
    [`https://youtu.be/${ID}?t=0`, undefined],
    [`https://youtu.be/${ID}?t=abc`, undefined],
    [`https://youtu.be/${ID}`, undefined],
  ];
  it.each(starts)("start time of %s", (input, expected) => {
    const info = parseMaterialLink(input)!;
    expect(info.startSeconds).toBe(expected);
    expect(info.url).toBe(
      expected ? `https://www.youtube.com/watch?v=${ID}&t=${expected}s` : `https://www.youtube.com/watch?v=${ID}`
    );
  });

  const badIds = [
    "https://www.youtube.com/watch?v=short",
    `https://www.youtube.com/watch?v=${ID}extra`,
    "https://www.youtube.com/watch?v=bad!chars!!",
    "https://www.youtube.com/watch",
    "https://youtu.be/",
    "https://youtu.be/abc",
    "https://www.youtube.com/shorts/",
  ];
  it.each(badIds)("does not treat %s as a YouTube video", (input) => {
    const info = parseMaterialLink(input);
    expect(info?.kind).not.toBe("youtube");
  });

  it("does not treat other hosts with a v= param as YouTube", () => {
    const info = parseMaterialLink(`https://example.com/watch?v=${ID}`)!;
    expect(info.kind).toBe("web");
    expect(info.youtubeId).toBeUndefined();
  });

  it("does not treat lookalike hosts as YouTube", () => {
    expect(parseMaterialLink(`https://notyoutube.com/watch?v=${ID}`)!.kind).toBe("web");
    expect(parseMaterialLink(`https://youtube.com.evil.io/watch?v=${ID}`)!.kind).toBe("web");
  });
});

describe("parseMaterialLink: web pages and rejection", () => {
  it("normalises a web page and names it by host and path", () => {
    const info = parseMaterialLink("https://www.example.org/archive/item-7/#top")!;
    expect(info.kind).toBe("web");
    expect(info.url).toBe("https://www.example.org/archive/item-7/");
    expect(info.displayName).toBe("example.org/archive/item-7");
  });

  it("names a bare host without a trailing slash", () => {
    expect(parseMaterialLink("https://example.org/")!.displayName).toBe("example.org");
  });

  it("adds https:// when the scheme is missing", () => {
    expect(parseMaterialLink("example.org/a?b=1")!.url).toBe("https://example.org/a?b=1");
    expect(parseMaterialLink("//example.org/x")!.url).toBe("https://example.org/x");
  });

  it("keeps http and a port", () => {
    expect(parseMaterialLink("http://example.org:8080/x")!.url).toBe("http://example.org:8080/x");
    expect(parseMaterialLink("example.org:8080/x")!.url).toBe("https://example.org:8080/x");
  });

  it("trims whitespace", () => {
    expect(parseMaterialLink("  https://example.org/x \t")!.url).toBe("https://example.org/x");
  });

  const rejected = [
    "",
    "   ",
    "javascript:alert(1)",
    "JavaScript:alert(1)",
    "data:text/html,<script>alert(1)</script>",
    "file:///etc/passwd",
    "ftp://example.org/file",
    "blob:https://example.org/uuid",
    "mailto:a@b.co",
    "not a link",
    "hello",
    "localhost",
    "https://",
    "https://user:pass@example.org/",
    "example .org",
  ];
  it.each(rejected)("rejects %j", (input) => {
    expect(parseMaterialLink(input)).toBeNull();
  });
});

describe("embed and thumbnail urls", () => {
  it("builds the privacy-enhanced embed url", () => {
    expect(youtubeEmbedUrl(ID)).toBe(`https://www.youtube-nocookie.com/embed/${ID}`);
    expect(youtubeEmbedUrl(ID, 90)).toBe(`https://www.youtube-nocookie.com/embed/${ID}?start=90`);
    expect(youtubeEmbedUrl(ID, 0)).toBe(`https://www.youtube-nocookie.com/embed/${ID}`);
  });
  it("builds the thumbnail url", () => {
    expect(youtubeThumbnailUrl(ID)).toBe(`https://i.ytimg.com/vi/${ID}/hqdefault.jpg`);
  });
});

describe("link provider files", () => {
  it("builds a file with the link provider and dedicated mime type", () => {
    const info = parseMaterialLink(`https://youtu.be/${ID}`)!;
    const file = linkProviderFile(info);
    expect(file.ref).toEqual({ providerId: "link", id: info.url });
    expect(file.mimeType).toBe(LINK_MIME);
    expect(file.mimeType.startsWith("video/")).toBe(false);
    expect(file.mimeType.startsWith("text/")).toBe(false);
    expect(file.name).toBe(info.displayName);
    expect(isLinkFile(file)).toBe(true);
    expect(isLinkFile({ ref: { providerId: "local", id: "a.jpg" }, mimeType: "image/jpeg" })).toBe(false);
  });

  it("round-trips through metaKeyFor and linkFilesFromMetaKeys", () => {
    const files = [
      linkProviderFile(parseMaterialLink(`https://youtu.be/${ID}?t=30`)!),
      linkProviderFile(parseMaterialLink("https://example.org/a b?x=1&y=2")!),
    ];
    const keys = files.map((f) => metaKeyFor(f.ref));
    keys.forEach((k) => expect(k.startsWith("link_")).toBe(true));
    const rebuilt = linkFilesFromMetaKeys([...keys, "local_photo.jpg", "google-drive_abc", ...keys]);
    expect(rebuilt).toEqual(files);
  });

  it("skips malformed link keys", () => {
    expect(linkFilesFromMetaKeys(["link_%E0%A4%A", "link_javascript%3Aalert(1)", "link_", "link_nope"])).toEqual([]);
  });

  it("getObjectUrlFor throws a clear error for links", async () => {
    const file = linkProviderFile(parseMaterialLink(`https://youtu.be/${ID}`)!);
    await expect(getObjectUrlFor(file)).rejects.toThrow(/web link/);
  });
});
