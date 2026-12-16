import type { ProviderFile } from "../../lib/storage/types";
import { linkInfoFor, youtubeEmbedUrl } from "../../lib/storage/linkMaterials";
import { useT } from "../../i18n";

/**
 * Preview for a material added by link. Never touches getObjectUrlFor: a link has no file,
 * only an address, so YouTube is embedded (privacy-enhanced domain) and anything else is a
 * card with an "Open link" button.
 */
export function LinkPreview({ file }: { file: ProviderFile }) {
  const t = useT();
  const info = linkInfoFor(file);
  if (!info) {
    return <p style={{ fontSize: 13, color: "var(--accent-deep)" }}>{t("This link can't be shown.")}</p>;
  }

  if (info.kind === "youtube" && info.youtubeId) {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <div style={{ position: "relative", width: "100%", aspectRatio: "16 / 9", borderRadius: 10, overflow: "hidden", background: "#000" }}>
          <iframe
            src={youtubeEmbedUrl(info.youtubeId, info.startSeconds)}
            title={t("YouTube video player")}
            allow="encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            style={{ position: "absolute", inset: 0, width: "100%", height: "100%", border: 0 }}
          />
        </div>
        <a href={info.url} target="_blank" rel="noreferrer noopener" className="btn-secondary" style={{ display: "inline-flex", alignSelf: "flex-start" }}>
          {t("Open on YouTube")}
        </a>
      </div>
    );
  }

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 12,
        padding: 16,
        background: "var(--card)",
        border: "1px solid var(--line)",
        borderRadius: 10,
      }}
    >
      <div style={{ fontSize: 13, wordBreak: "break-all", color: "var(--ink-soft)" }} dir="ltr">
        {info.url}
      </div>
      <a href={info.url} target="_blank" rel="noreferrer noopener" className="btn-secondary" style={{ display: "inline-flex", alignSelf: "flex-start" }}>
        {t("Open link")}
      </a>
    </div>
  );
}
