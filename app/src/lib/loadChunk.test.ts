import { describe, expect, it } from "vitest";
import { loadChunk } from "./loadChunk";

describe("loadChunk", () => {
  it("returns the loaded module", async () => {
    await expect(loadChunk(async () => 42, "The thing")).resolves.toBe(42);
  });

  it.each([
    "Failed to fetch dynamically imported module: /assets/x.js",
    "Importing a module script failed.",
    "TypeError: Failed to fetch",
  ])("turns a stale-chunk error (%s) into a reload hint naming the feature", async (message) => {
    await expect(
      loadChunk(() => Promise.reject(new Error(message)), "The PDF reader")
    ).rejects.toThrow(/The PDF reader couldn't load because the app was updated.*Reload the page/s);
  });

  it("rethrows any other error unchanged", async () => {
    const boom = new RangeError("boom");
    await expect(loadChunk(() => Promise.reject(boom), "X")).rejects.toBe(boom);
  });
});
