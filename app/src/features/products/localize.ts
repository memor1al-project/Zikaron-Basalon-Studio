import { lifespan, type TreePerson } from "../familytree/familyTree";

export type Translate = (text: string) => string;

export const identity: Translate = (text) => text;

/** Fills {name} placeholders after translating the template. */
export function fill(t: Translate, template: string, values: Record<string, string | number>): string {
  return Object.entries(values).reduce((s, [k, v]) => s.split(`{${k}}`).join(String(v)), t(template));
}

/**
 * lifespan() writes "b. 1920" / "d. 1990" in English; the year-range form needs no
 * translation. Translated here so familyTree.ts needn't change.
 */
export function localLifespan(person: TreePerson, t: Translate): string {
  const text = lifespan(person);
  const m = text.match(/^([bd])\. (\d{4})$/);
  if (!m) return text;
  return fill(t, m[1] === "b" ? "b. {year}" : "d. {year}", { year: m[2] });
}
