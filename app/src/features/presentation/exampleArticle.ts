import type { ExampleStoryFile } from "../testimony/types";
import { toHtml, toMarkdown, type ArticleBlock } from "../products/articleModel";
import { identity, type Translate } from "../products/localize";

/**
 * A worked example as a structured article.
 *
 * Unanswered questions are carried through as unanswered rather than dropped, for the
 * same reason the on-screen panel shows them: a recording genuinely can't supply a birth
 * name or a date, and those gaps are what tell a family which parts only they can fill in.
 * An article that silently omitted them would read as a complete story and teach the
 * opposite lesson.
 *
 * The story's own text stays in its own language. `t` translates the fixed strings around
 * it and the wizard's section titles and questions, and should be Hebrew when the story is.
 */
export function exampleArticleBlocks(story: ExampleStoryFile, sourceUrl: string, t: Translate = identity): ArticleBlock[] {
  const out: ArticleBlock[] = [{ kind: "h1", text: story.title }];
  out.push(
    {
      kind: "note",
      text: t(
        "A worked example from Zikaron BaSalon's testimony archive — the Collection Wizard's own questions, answered from a real recording."
      ),
    },
    { kind: "p", text: `${t("Source:")} ${sourceUrl}` }
  );

  for (const section of story.sections) {
    out.push({ kind: "h2", text: t(section.title) });
    for (const answer of section.answers) {
      out.push({ kind: "question", text: t(answer.label) });
      const text = answer.answer.trim();
      out.push(text ? { kind: "p", text } : { kind: "note", text: t("Not addressed in this recording.") });
    }
  }

  if (story.events.length > 0) {
    out.push({ kind: "h2", text: t("Moments") });
    for (const event of story.events) {
      out.push({ kind: "h3", text: `${event.title}${event.when ? ` — ${event.when}` : ""}` });
      if (event.description) out.push({ kind: "p", text: event.description });
    }
  }

  return out;
}

export function exampleArticle(story: ExampleStoryFile, sourceUrl: string, t: Translate = identity): string {
  return toMarkdown(exampleArticleBlocks(story, sourceUrl, t));
}

export function exampleArticleHtml(story: ExampleStoryFile, sourceUrl: string, t: Translate = identity): string {
  return toHtml(exampleArticleBlocks(story, sourceUrl, t), {
    title: story.title,
    lang: languageTag(story),
    dir: story.dir,
  });
}

/** The story files name their language in English ("Hebrew"); HTML wants a BCP 47 tag. */
export function languageTag(story: Pick<ExampleStoryFile, "language" | "dir">): string {
  const name = (story.language || "").trim().toLowerCase();
  if (name === "hebrew" || name === "he" || name === "iw") return "he";
  if (name === "english" || name === "en") return "en";
  if (/^[a-z]{2,3}(-[a-z0-9]+)*$/i.test(story.language ?? "")) return story.language;
  return story.dir === "rtl" ? "he" : "en";
}
