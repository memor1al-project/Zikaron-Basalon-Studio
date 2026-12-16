import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearDriveToken,
  DriveError,
  driveErrorMessage,
  getDriveObjectUrl,
  listDriveFolder,
  requestDriveAccessToken,
  type DriveErrorCode,
} from "./driveApi";

type TokenResp = { access_token?: string; error?: string; expires_in?: number };
let respond: (cb: (r: TokenResp) => void, errCb: (e: { type?: string }) => void) => void;
const requestAccessToken = vi.fn();

function installGis() {
  (window as unknown as { google: unknown }).google = {
    accounts: {
      oauth2: {
        initTokenClient: (cfg: { callback: (r: TokenResp) => void; error_callback: (e: { type?: string }) => void }) => ({
          requestAccessToken: () => {
            requestAccessToken();
            respond(cfg.callback, cfg.error_callback);
          },
        }),
      },
    },
  };
}

function okJson(body: unknown): Response {
  return { ok: true, status: 200, json: async () => body, blob: async () => new Blob(["x"]) } as unknown as Response;
}
function status(code: number): Response {
  return { ok: false, status: code } as unknown as Response;
}

beforeEach(() => {
  vi.stubEnv("VITE_GOOGLE_OAUTH_CLIENT_ID", "client-id");
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
  clearDriveToken();
  requestAccessToken.mockClear();
  let n = 0;
  respond = (cb) => cb({ access_token: `tok${++n}`, expires_in: 3600 });
  installGis();
  URL.createObjectURL = vi.fn(() => "blob:fake");
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("token cache", () => {
  it("reuses a token until a minute before it expires, then refreshes", async () => {
    expect(await requestDriveAccessToken()).toBe("tok1");
    expect(await requestDriveAccessToken()).toBe("tok1");
    vi.setSystemTime(Date.now() + (3600 - 61) * 1000);
    expect(await requestDriveAccessToken()).toBe("tok1");
    vi.setSystemTime(Date.now() + 2 * 1000);
    expect(await requestDriveAccessToken()).toBe("tok2");
    expect(requestAccessToken).toHaveBeenCalledTimes(2);
  });

  it("clearDriveToken forces a new request", async () => {
    await requestDriveAccessToken();
    clearDriveToken();
    expect(await requestDriveAccessToken()).toBe("tok2");
  });

  it("defaults to one hour when Google omits expires_in", async () => {
    respond = (cb) => cb({ access_token: "t" });
    await requestDriveAccessToken();
    vi.setSystemTime(Date.now() + 30 * 60 * 1000);
    respond = (cb) => cb({ access_token: "t2" });
    expect(await requestDriveAccessToken()).toBe("t");
  });
});

describe("GIS error mapping", () => {
  const cases: [string, "callback" | "error_callback", DriveErrorCode][] = [
    ["popup_failed_to_open", "error_callback", "popup-blocked"],
    ["popup_closed", "error_callback", "popup-closed"],
    ["access_denied", "callback", "access-denied"],
    ["something_else", "callback", "unknown"],
  ];
  for (const [type, via, code] of cases) {
    it(`${type} -> ${code}`, async () => {
      respond = (cb, errCb) => (via === "callback" ? cb({ error: type }) : errCb({ type }));
      await expect(requestDriveAccessToken()).rejects.toMatchObject({ code });
    });
  }

  it("reports not-configured without a client id", async () => {
    vi.stubEnv("VITE_GOOGLE_OAUTH_CLIENT_ID", "");
    await expect(requestDriveAccessToken()).rejects.toMatchObject({ code: "not-configured" });
  });

  it("reports library-timeout when GIS never loads", async () => {
    vi.useFakeTimers();
    delete (window as unknown as { google?: unknown }).google;
    const p = requestDriveAccessToken();
    const assertion = expect(p).rejects.toMatchObject({ code: "library-timeout" });
    await vi.advanceTimersByTimeAsync(9000);
    await assertion;
  });
});

describe("401 retry", () => {
  it("refreshes the token and retries once when listing", async () => {
    const token = await requestDriveAccessToken();
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(okJson({ name: "F" }))
      .mockResolvedValueOnce(status(401))
      .mockResolvedValueOnce(okJson({ files: [{ id: "1", name: "a.jpg", mimeType: "image/jpeg", size: "5" }] }));
    vi.stubGlobal("fetch", fetchMock);
    const { items } = await listDriveFolder(token, "abc");
    expect(items).toHaveLength(1);
    expect(requestAccessToken).toHaveBeenCalledTimes(2);
    const auths = fetchMock.mock.calls.map((c) => (c[1] as RequestInit).headers as Record<string, string>);
    expect(auths[2].Authorization).toBe("Bearer tok2");
  });

  it("gives up after one retry", async () => {
    const fetchMock = vi.fn().mockResolvedValue(status(401));
    vi.stubGlobal("fetch", fetchMock);
    await expect(listDriveFolder("tok", "root")).rejects.toMatchObject({ code: "expired" });
  });

  it("maps HTTP statuses and network failures", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(status(403)));
    await expect(listDriveFolder("t", "x")).rejects.toMatchObject({ code: "forbidden" });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(status(404)));
    await expect(listDriveFolder("t", "x")).rejects.toMatchObject({ code: "not-found" });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(status(500)));
    await expect(listDriveFolder("t", "x")).rejects.toMatchObject({ code: "unknown" });
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    await expect(listDriveFolder("t", "x")).rejects.toMatchObject({ code: "network" });
  });
});

describe("getDriveObjectUrl", () => {
  it("retries after a failure instead of caching the rejection", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(status(404)));
    await expect(getDriveObjectUrl("f1")).rejects.toBeInstanceOf(DriveError);
    await Promise.resolve();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(okJson({})));
    await expect(getDriveObjectUrl("f1")).resolves.toBe("blob:fake");
  });

  it("caches a success", async () => {
    const fetchMock = vi.fn().mockResolvedValue(okJson({}));
    vi.stubGlobal("fetch", fetchMock);
    await getDriveObjectUrl("f2");
    await getDriveObjectUrl("f2");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("driveErrorMessage", () => {
  const codes: DriveErrorCode[] = [
    "not-configured", "library-timeout", "popup-blocked", "popup-closed", "access-denied",
    "expired", "forbidden", "not-found", "network", "unknown",
  ];
  it("gives each code its own friendly sentence, passed through t", () => {
    const t = vi.fn((s: string) => `T:${s}`);
    const seen = new Set<string>();
    for (const code of codes) {
      const msg = driveErrorMessage(new DriveError(code), t);
      expect(msg.startsWith("T:")).toBe(true);
      expect(msg).not.toContain("DriveError");
      seen.add(msg);
    }
    expect(seen.size).toBe(codes.length);
  });
  it("explains popup-blocked and treats foreign errors as unknown", () => {
    const id = (s: string) => s;
    expect(driveErrorMessage(new DriveError("popup-blocked"), id)).toMatch(/Allow pop-ups/);
    expect(driveErrorMessage(new Error("boom"), id)).toBe(driveErrorMessage(new DriveError("unknown"), id));
  });
});
