import type { ProviderFile } from "./types";

/**
 * Materials that live on the web rather than on disk: a YouTube testimony, an archive page.
 *
 * A link has no blob, so it deliberately gets its own mime type — not video/ or text/ —
 * which keeps every blob-based action (transcription, text extraction, thumbnails) from
 * trying to read it.
 */
export const LINK_MIME = "application/x-zikaron-link";

export interface LinkInfo {
  /** Normalised absolute URL. */
  url: string;
  kind: "youtube" | "web";
  youtubeId?: string;
  startSeconds?: number;
  displayName: string;
}

const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;
const YOUTUBE_HOSTS = new Set(["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com", "youtube-nocookie.com", "www.youtube-nocookie.com"]);

/** "90", "90s", "1m30s", "1h2m3s" -> seconds. */
function parseStart(raw: string | null): number | undefined {
  if (!raw) return undefined;
  const plain = /^(\d+)s?$/.exec(raw);
  if (plain) {
    const n = Number(plain[1]);
    return n > 0 ? n : undefined;
  }
  const parts = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(raw);
  if (!parts || !(parts[1] || parts[2] || parts[3])) return undefined;
  const n = Number(parts[1] ?? 0) * 3600 + Number(parts[2] ?? 0) * 60 + Number(parts[3] ?? 0);
  return n > 0 ? n : undefined;
}

function youtubeIdFrom(url: URL): string | null {
  const host = url.hostname.toLowerCase();
  const segments = url.pathname.split("/").filter(Boolean);
  let candidate: string | null = null;
  if (host === "youtu.be" || host === "www.youtu.be") {
    candidate = segments[0] ?? null;
  } else if (YOUTUBE_HOSTS.has(host)) {
    if (segments[0] === "watch") candidate = url.searchParams.get("v");
    else if (["shorts", "embed", "live", "v"].includes(segments[0] ?? "")) candidate = segments[1] ?? null;
  }
  return candidate && YOUTUBE_ID.test(candidate) ? candidate : null;
}

function withScheme(input: string): string | null {
  if (/^[a-z][a-z0-9+.-]*:/i.test(input) && !/^[^/]+:\d+(\/|$)/.test(input)) {
    // Has an explicit scheme (host:port without scheme is handled below).
    return input;
  }
  if (input.startsWith("//")) return `https:${input}`;
  // Looks like a domain: no spaces, a dot inside the host part.
  const host = input.split(/[/?#]/)[0];
  if (/\s/.test(input) || !/^[^\s/.]+(\.[^\s/.]+)+(:\d+)?$/.test(host)) return null;
  return `https://${input}`;
}

export function parseMaterialLink(input: string): LinkInfo | null {
  const trimmed = (input ?? "").trim();
  if (!trimmed) return null;
  const candidate = withScheme(trimmed);
  if (!candidate) return null;

  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (!url.hostname.includes(".") || url.username || url.password) return null;

  const youtubeId = youtubeIdFrom(url);
  if (youtubeId) {
    const startSeconds = parseStart(url.searchParams.get("t") ?? url.searchParams.get("start"));
    const canonical = new URL("https://www.youtube.com/watch");
    canonical.searchParams.set("v", youtubeId);
    if (startSeconds) canonical.searchParams.set("t", `${startSeconds}s`);
    return {
      url: canonical.toString(),
      kind: "youtube",
      youtubeId,
      startSeconds,
      displayName: `YouTube video ${youtubeId}`,
    };
  }

  url.hash = "";
  const normalised = url.toString();
  const host = url.hostname.replace(/^www\./, "");
  const path = url.pathname === "/" ? "" : url.pathname.replace(/\/$/, "");
  return { url: normalised, kind: "web", displayName: `${host}${path}` };
}

export function linkProviderFile(info: LinkInfo): ProviderFile {
  return { ref: { providerId: "link", id: info.url }, name: info.displayName, mimeType: LINK_MIME };
}

export function isLinkFile(file: Pick<ProviderFile, "ref" | "mimeType">): boolean {
  return file.ref.providerId === "link";
}

export function youtubeEmbedUrl(id: string, start?: number): string {
  const base = `https://www.youtube-nocookie.com/embed/${id}`;
  return start && start > 0 ? `${base}?start=${Math.floor(start)}` : base;
}

export function youtubeThumbnailUrl(id: string): string {
  return `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
}

/** Link materials are rebuilt from their stored meta keys ("link_<encoded url>"). */
export function linkFilesFromMetaKeys(keys: string[]): ProviderFile[] {
  const files: ProviderFile[] = [];
  const seen = new Set<string>();
  for (const key of keys) {
    if (!key.startsWith("link_")) continue;
    let decoded: string;
    try {
      decoded = decodeURIComponent(key.slice("link_".length));
    } catch {
      continue;
    }
    const info = parseMaterialLink(decoded);
    if (!info || seen.has(info.url)) continue;
    seen.add(info.url);
    files.push(linkProviderFile(info));
  }
  return files;
}

/** The link info for a link material, or null. */
export function linkInfoFor(file: ProviderFile): LinkInfo | null {
  return isLinkFile(file) ? parseMaterialLink(file.ref.id) : null;
}
