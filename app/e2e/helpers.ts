import { readFileSync } from "node:fs";
import { strFromU8, unzipSync } from "fflate";
import type { Download } from "@playwright/test";

/** Reads a finished download into memory. */
export async function downloadBytes(download: Download): Promise<Uint8Array> {
  const path = await download.path();
  return new Uint8Array(readFileSync(path));
}

/** The text of every slide in a .pptx, in slide order, joined per slide. */
export async function pptxSlideTexts(download: Download): Promise<string[]> {
  const files = unzipSync(await downloadBytes(download));
  return Object.keys(files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name))
    .sort((a, b) => Number(a.match(/(\d+)\.xml$/)![1]) - Number(b.match(/(\d+)\.xml$/)![1]))
    .map((name) => strFromU8(files[name]))
    .map((xml) => Array.from(xml.matchAll(/<a:t>([^<]*)<\/a:t>/g), (m) => m[1]).join(" "));
}

/** True for the five section titles in the wizard, which must never appear in Hebrew output. */
export const ENGLISH_SECTION_TITLES = [
  "Setting the scene",
  "Life before the war",
  "The war years",
  "After the war",
  "A message for today",
];

export function htmlOf(bytes: Uint8Array): string {
  return strFromU8(bytes);
}
