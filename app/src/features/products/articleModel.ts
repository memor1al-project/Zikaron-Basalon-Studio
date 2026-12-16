/**
 * A small structured model for a written story, rendered as Markdown or as a standalone
 * web page.
 *
 * The page is what a family actually downloads: an .html file opens in any browser on any
 * device, and pastes cleanly into Word or an email. Markdown stays available for anyone
 * who wants it. Both renderers read the same blocks, so they can't drift apart.
 */

export type ArticleBlock =
  | { kind: "h1" | "h2" | "h3"; text: string }
  /** A paragraph, optionally led by a bold run (a name, or a question). */
  | { kind: "p"; text: string; lead?: string }
  /** An italic aside — provenance, a gap, a caption. */
  | { kind: "note"; text: string }
  /** A bold question line sitting above its answer. */
  | { kind: "question"; text: string }
  | { kind: "li"; text: string };

export function toMarkdown(blocks: ArticleBlock[]): string {
  const out: string[] = [];
  for (const [i, b] of blocks.entries()) {
    switch (b.kind) {
      case "h1":
        out.push(`# ${b.text}`, "");
        break;
      case "h2":
        out.push(`## ${b.text}`, "");
        break;
      case "h3":
        out.push(`### ${b.text}`, "");
        break;
      case "p":
        out.push(b.lead ? `**${b.lead}**${b.text}` : b.text, "");
        break;
      case "note":
        out.push(`*${b.text}*`, "");
        break;
      case "question":
        out.push(`**${b.text}**`, "");
        break;
      case "li":
        out.push(`- ${b.text}`);
        if (blocks[i + 1]?.kind !== "li") out.push("");
        break;
    }
  }
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trimEnd() + "\n";
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Escapes first, then links bare http(s) URLs, so user text can never inject markup. */
function inline(value: string): string {
  return escapeHtml(value).replace(
    /https?:\/\/[^\s<]+[^\s<.,;:!?)\]'"]/g,
    (url) => `<a href="${url}" rel="noopener noreferrer">${url}</a>`
  );
}

function paragraphs(value: string): string {
  return value
    .split(/\n{2,}/)
    .map((part) => inline(part.trim()).replace(/\n/g, "<br>"))
    .filter(Boolean)
    .join("</p><p>");
}

const CSS = `
  body { margin: 0; background: #fbf8f3; color: #2f2118; font: 17px/1.65 Georgia, "Times New Roman", serif; }
  main { max-width: 42rem; margin: 0 auto; padding: 2.5rem 1.25rem 4rem; }
  h1, h2, h3 { font-family: Georgia, "Times New Roman", serif; line-height: 1.25; }
  h1 { font-size: 2.1rem; margin: 0 0 .5rem; }
  h2 { font-size: 1.4rem; margin: 2.4rem 0 .8rem; padding-bottom: .3rem; border-bottom: 1px solid #d9d0c3; }
  h3 { font-size: 1.1rem; margin: 1.6rem 0 .4rem; }
  p { margin: 0 0 1rem; }
  .note { color: #6e6158; font-style: italic; }
  .q { font-weight: 700; margin-bottom: .25rem; }
  a { color: #9a4a2b; }
  ul { padding-inline-start: 1.4rem; }
  @media print { body { background: #fff; font-size: 12pt; } main { max-width: none; padding: 0; } h2, h3 { break-after: avoid; } }
`;

export function toHtml(
  blocks: ArticleBlock[],
  { title, lang = "en", dir = "ltr" }: { title: string; lang?: string; dir?: "ltr" | "rtl" }
): string {
  const body: string[] = [];
  for (const [i, b] of blocks.entries()) {
    switch (b.kind) {
      case "h1":
      case "h2":
      case "h3":
        body.push(`<${b.kind}>${inline(b.text)}</${b.kind}>`);
        break;
      case "p":
        body.push(`<p>${b.lead ? `<strong>${escapeHtml(b.lead)}</strong>` : ""}${paragraphs(b.text)}</p>`);
        break;
      case "note":
        body.push(`<p class="note">${paragraphs(b.text)}</p>`);
        break;
      case "question":
        body.push(`<p class="q">${paragraphs(b.text)}</p>`);
        break;
      case "li":
        if (blocks[i - 1]?.kind !== "li") body.push("<ul>");
        body.push(`<li>${inline(b.text)}</li>`);
        if (blocks[i + 1]?.kind !== "li") body.push("</ul>");
        break;
    }
  }
  return `<!DOCTYPE html>
<html lang="${escapeHtml(lang)}" dir="${dir}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<style>${CSS}</style>
</head>
<body>
<main>
${body.join("\n")}
</main>
</body>
</html>
`;
}
