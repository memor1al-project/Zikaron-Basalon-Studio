import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";

async function freshModule() {
  vi.resetModules();
  return import("./aiAvailability");
}

beforeEach(() => vi.useRealTimers());
afterEach(() => vi.unstubAllGlobals());

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

describe("checkAiAvailable", () => {
  it("is true only for a JSON health payload with status ok", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json({ status: "ok" })));
    const { checkAiAvailable } = await freshModule();
    expect(await checkAiAvailable()).toBe(true);
  });

  it("is false when Hosting's SPA rewrite answers 200 with HTML", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("<!doctype html><html></html>", { status: 200 })));
    const { checkAiAvailable } = await freshModule();
    expect(await checkAiAvailable()).toBe(false);
  });

  it("is false for a non-ok status, a wrong status field, or a network failure", async () => {
    for (const impl of [
      async () => json({ status: "ok" }, 502),
      async () => json({ status: "degraded" }),
      async () => {
        throw new TypeError("offline");
      },
    ]) {
      vi.stubGlobal("fetch", vi.fn(impl));
      const { checkAiAvailable } = await freshModule();
      expect(await checkAiAvailable()).toBe(false);
    }
  });

  it("probes once per page load", async () => {
    const fetchMock = vi.fn(async () => json({ status: "ok" }));
    vi.stubGlobal("fetch", fetchMock);
    const { checkAiAvailable } = await freshModule();
    await Promise.all([checkAiAvailable(), checkAiAvailable()]);
    await checkAiAvailable();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect((fetchMock.mock.calls[0] as unknown[])[0]).toMatch(/\/api\/health$/);
  });

  it("gives up after the timeout by aborting the request", async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      "fetch",
      vi.fn(
        (_url: string, init: RequestInit) =>
          new Promise((_resolve, reject) => {
            init.signal!.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
          })
      )
    );
    const { checkAiAvailable } = await freshModule();
    const result = checkAiAvailable();
    await vi.advanceTimersByTimeAsync(6001);
    expect(await result).toBe(false);
  });
});

describe("useAiAvailability", () => {
  it("starts as checking then settles", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json({ status: "ok" })));
    const { useAiAvailability } = await freshModule();
    const { result } = renderHook(() => useAiAvailability());
    expect(result.current).toBe("checking");
    await waitFor(() => expect(result.current).toBe("available"));
  });

  it("reports unavailable", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json({}, 500)));
    const { useAiAvailability } = await freshModule();
    const { result } = renderHook(() => useAiAvailability());
    await waitFor(() => expect(result.current).toBe("unavailable"));
  });
});
