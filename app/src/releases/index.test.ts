import { describe, expect, it } from "vitest";
import { currentVersion, featureSections, releases } from "./index";
import current from "./current.json";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const dir = path.dirname(fileURLToPath(import.meta.url));
const releaseFiles = fs.readdirSync(dir).filter((f) => /^\d.*\.json$/.test(f) && f !== "current.json");

describe("release notes", () => {
  it("loads one release per [0-9]*.json file", () => {
    expect(releases).toHaveLength(releaseFiles.length);
  });

  it("every release is well formed and its version matches its filename", () => {
    for (const file of releaseFiles) {
      const data = JSON.parse(fs.readFileSync(path.join(dir, file), "utf8"));
      expect(data.version, file).toMatch(/^\d+\.\d+\.\d+$/);
      expect(`${data.version}.json`, file).toBe(file);
      expect(data.date, file).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(Number.isNaN(Date.parse(data.date)), file).toBe(false);
      expect(data.title.trim(), file).not.toBe("");
      expect(Array.isArray(data.changes) && data.changes.length > 0, file).toBe(true);
      for (const change of data.changes) expect(typeof change === "string" && change.trim() !== "", file).toBe(true);
    }
  });

  it("versions are unique and sorted newest first, numerically (0.10.0 after 0.9.0)", () => {
    const versions = releases.map((r) => r.version);
    expect(new Set(versions).size).toBe(versions.length);
    const key = (v: string) => v.split(".").map(Number);
    for (let i = 1; i < versions.length; i++) {
      const [a, b] = [key(versions[i - 1]), key(versions[i])];
      const newer = a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
      expect(newer, `${versions[i - 1]} before ${versions[i]}`).toBeGreaterThan(0);
    }
    expect(versions.indexOf("0.10.0")).toBeLessThan(versions.indexOf("0.9.0"));
  });

  it("dates never go backwards as versions go up", () => {
    const oldestFirst = [...releases].reverse();
    for (let i = 1; i < oldestFirst.length; i++) {
      expect(oldestFirst[i].date >= oldestFirst[i - 1].date, `${oldestFirst[i].version} dated before ${oldestFirst[i - 1].version}`).toBe(true);
    }
  });

  it("current.json names the newest release", () => {
    expect(current.version).toBe(currentVersion);
    expect(releases[0].version).toBe(currentVersion);
  });

  it("feature sections are well formed", () => {
    expect(featureSections.length).toBeGreaterThan(0);
    for (const section of featureSections) {
      expect(section.title.trim()).not.toBe("");
      expect(section.items.length).toBeGreaterThan(0);
    }
  });
});
