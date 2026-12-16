import { beforeEach, describe, expect, it, vi } from "vitest";
import type { FakeStore } from "../../test/fakeFirestore";

const store = vi.hoisted(() => new Map<string, Record<string, unknown>>()) as FakeStore;
const state = vi.hoisted(() => ({ configured: true }));
vi.mock("../../lib/firebase", () => ({
  get db() {
    return state.configured ? {} : null;
  },
}));
vi.mock("firebase/firestore", async () => (await import("../../test/fakeFirestore")).makeFakeFirestore(store));

import { getProfile, saveProfile, type UserProfile } from "./profileService";

const profile: UserProfile = { displayName: "Dana", email: "d@example.com", role: "family", languagePreference: "he" };

beforeEach(() => {
  store.clear();
  state.configured = true;
});

describe("profileService", () => {
  it("returns null before a profile exists", async () => {
    expect(await getProfile("u1")).toBeNull();
  });

  it("first save stamps createdAt and lastActiveAt; later saves only lastActiveAt, preserving createdAt", async () => {
    await saveProfile("u1", profile, true);
    expect(store.get("users/u1")).toMatchObject({ ...profile, createdAt: "SERVER_TS", lastActiveAt: "SERVER_TS" });

    store.set("users/u1", { ...store.get("users/u1")!, createdAt: "ORIGINAL" });
    await saveProfile("u1", { ...profile, role: "host" }, false);
    expect(store.get("users/u1")).toMatchObject({ role: "host", createdAt: "ORIGINAL" });
  });

  it("round-trips the profile", async () => {
    await saveProfile("u1", { ...profile, relationshipNote: "granddaughter" }, true);
    expect(await getProfile("u1")).toMatchObject({ displayName: "Dana", relationshipNote: "granddaughter" });
  });

  it("throws when Firebase isn't configured", async () => {
    state.configured = false;
    await expect(getProfile("u1")).rejects.toThrow(/Firebase is not configured/);
  });
});
