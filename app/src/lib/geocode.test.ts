import { afterEach, describe, expect, it, vi } from "vitest";
import { searchPlaces } from "./geocode";

afterEach(() => vi.unstubAllGlobals());

describe("searchPlaces", () => {
  it("queries Nominatim with an encoded query and maps results to numbers", async () => {
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify([{ display_name: "Stryi, Lviv Oblast, Ukraine", lat: "49.25", lon: "23.85" }]))
    );
    vi.stubGlobal("fetch", fetchMock);
    const signal = new AbortController().signal;

    const out = await searchPlaces("Stryj & co/ביתי", signal);

    expect(out).toEqual([{ displayName: "Stryi, Lviv Oblast, Ukraine", lat: 49.25, lon: 23.85 }]);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain("https://nominatim.openstreetmap.org/search?");
    expect(url).toContain(`q=${encodeURIComponent("Stryj & co/ביתי")}`);
    expect(url).toContain("limit=6");
    expect(init.signal).toBe(signal);
  });

  it("returns an empty list for no results", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("[]")));
    expect(await searchPlaces("zzzz")).toEqual([]);
  });

  it("throws with the status on a non-OK response", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("no", { status: 429 })));
    await expect(searchPlaces("x")).rejects.toThrow("Place search failed (429)");
  });
});
