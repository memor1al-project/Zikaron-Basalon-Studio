import { describeRelations, displayName, type FamilyTree } from "../familytree/familyTree";
import { storySections } from "./storySections";
import type { StoryEvent, StorySectionData, StorySectionKey } from "./interviewService";
import { toHtml, toMarkdown, type ArticleBlock } from "../products/articleModel";
import { fill, identity, localLifespan, type Translate } from "../products/localize";

export interface SummaryArticleInput {
  subjectName: string;
  sections: Record<StorySectionKey, StorySectionData>;
  tree: FamilyTree;
  places: string[];
  /** Translator for the fixed strings, section titles and questions. Defaults to English. */
  t?: Translate;
  /** Right-to-left reading (Hebrew). */
  rtl?: boolean;
}

/**
 * A family's gathered story as a structured article.
 *
 * Deliberately not an AI rewrite: this is the family's own words, in the order they gave
 * them, with the questions kept alongside so the article can't quietly become a claim
 * nobody made. Anything unanswered is simply absent rather than filled in.
 */
export function summaryArticleBlocks({ subjectName, sections, tree, places, t = identity }: SummaryArticleInput): ArticleBlock[] {
  const out: ArticleBlock[] = [{ kind: "h1", text: subjectName }];
  out.push({ kind: "note", text: t("Gathered with Zikaron BaSalon Story Studio. Not yet reviewed or published.") });

  if (tree.people.length > 0) {
    const subject = tree.people.find((p) => p.isSubject);
    out.push({ kind: "h2", text: t("Family") });
    if (subject) {
      const relations = describeRelations(tree, subject.id, t);
      const years = localLifespan(subject, t);
      out.push({
        kind: "p",
        lead: displayName(subject),
        text: `${years ? ` (${years})` : ""}${relations ? ` — ${relations}` : ""}.`,
      });
    }
    for (const person of tree.people) {
      if (subject && person.id === subject.id) continue;
      const years = localLifespan(person, t);
      out.push({ kind: "li", text: `${displayName(person)}${years ? ` (${years})` : ""}` });
    }
  }

  if (places.length > 0) {
    out.push({ kind: "h2", text: t("Places") }, { kind: "p", text: places.join(" · ") });
  }

  const events = storySections.flatMap((s) =>
    sections[s.key].events.map((event) => ({ event, sectionTitle: t(s.title) }))
  );
  if (events.length > 0) {
    out.push({ kind: "h2", text: t("Timeline") });
    for (const { event, sectionTitle } of events) {
      out.push({ kind: "h3", text: `${event.title || t("Untitled event")}${event.when ? ` — ${event.when}` : ""}` });
      out.push({ kind: "note", text: [sectionTitle, event.location, peopleLine(event, t)].filter(Boolean).join(" · ") });
      if (event.description) out.push({ kind: "p", text: event.description });
    }
  }

  out.push({ kind: "h2", text: t("The story") });
  for (const section of storySections) {
    const answered = section.fields
      .map((field) => ({ key: field.key, label: field.label, value: sections[section.key].answers[field.key]?.trim() }))
      .filter((a) => a.value);
    if (answered.length === 0) continue;

    out.push({ kind: "h3", text: t(section.title) });
    for (const answer of answered) {
      out.push({ kind: "question", text: t(answer.label) }, { kind: "p", text: answer.value! });
      // On screen this is a coloured chip; a page has no chip, so the same fact is
      // written out. A reader still needs to know which answers a machine drafted.
      const source = sections[section.key].answerSources?.[answer.key];
      if (source) out.push({ kind: "note", text: fill(t, "Drafted from {source}.", { source: t(source) }) });
    }
  }

  return out;
}

/** Markdown, for anyone who wants it. */
export function summaryArticle(input: SummaryArticleInput): string {
  return toMarkdown(summaryArticleBlocks(input));
}

/** A standalone web page that opens in any browser, and in Word. */
export function summaryArticleHtml(input: SummaryArticleInput): string {
  return toHtml(summaryArticleBlocks(input), {
    title: input.subjectName,
    lang: input.rtl ? "he" : "en",
    dir: input.rtl ? "rtl" : "ltr",
  });
}

function peopleLine(event: StoryEvent, t: Translate): string {
  return event.people?.length ? fill(t, "with {names}", { names: event.people.join(", ") }) : "";
}
