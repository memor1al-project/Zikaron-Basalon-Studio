import { describe, expect, it } from "vitest";
import { chapteredVideoCount, chaptersForVideo, cueLoaderForVideo, storyForVideo } from "./exampleChapters";
import testimonies from "../presentation/exampleTestimonies.json";
import { storySections } from "../collection/storySections";

describe("example chapters data", () => {
  it("returns null / undefined for an unknown video", () => {
    expect(chaptersForVideo("nope")).toBeNull();
    expect(storyForVideo("nope")).toBeNull();
    expect(cueLoaderForVideo("nope")).toBeUndefined();
  });

  it("counts the processed videos", () => {
    expect(chapteredVideoCount()).toBeGreaterThan(0);
  });

  it("every processed testimony is in the gallery list and has well-formed, ordered chapters", () => {
    const ids = new Set(testimonies.map((t) => t.id));
    let checked = 0;
    for (const id of testimonies.map((t) => t.id)) {
      const file = chaptersForVideo(id);
      if (!file) continue;
      checked++;
      expect(ids.has(file.videoId), id).toBe(true);
      expect(file.videoId, id).toBe(id);
      expect(["rtl", "ltr"]).toContain(file.dir);
      expect(file.segments.length, id).toBeGreaterThan(0);
      let prevEnd = -1;
      for (const s of file.segments) {
        expect(s.title.trim(), id).not.toBe("");
        expect(s.endTime, `${id}/${s.id}`).toBeGreaterThan(s.startTime);
        expect(s.startTime, `${id}/${s.id}`).toBeGreaterThanOrEqual(prevEnd - 0.001);
        prevEnd = s.endTime;
      }
    }
    expect(checked).toBe(chapteredVideoCount());
  });

  it("worked example stories use the wizard's own section slugs and question keys, and cite real chapters", () => {
    const bySlug = new Map(storySections.map((s) => [s.slug, s]));
    for (const t of testimonies) {
      const story = storyForVideo(t.id);
      if (!story) continue;
      const chapters = chaptersForVideo(t.id);
      const segmentIds = new Set(chapters?.segments.map((s) => s.id));
      for (const section of story.sections) {
        const real = bySlug.get(section.slug);
        expect(real, `${t.id}: ${section.slug}`).toBeDefined();
        expect(section.key).toBe(real!.key);
        const fieldKeys = new Set(real!.fields.map((f) => f.key));
        for (const a of section.answers) {
          expect(fieldKeys.has(a.key), `${t.id}: ${a.key}`).toBe(true);
          if (chapters) for (const sid of a.sourceSegmentIds) expect(segmentIds.has(sid), `${t.id}: ${sid}`).toBe(true);
        }
      }
    }
  });

  it("lazy cue loaders resolve to arrays", async () => {
    for (const t of testimonies) {
      const load = cueLoaderForVideo(t.id);
      if (!load) continue;
      const cues = await load();
      expect(Array.isArray(cues)).toBe(true);
      return;
    }
  });
});
