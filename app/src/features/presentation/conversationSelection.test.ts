import { beforeEach, describe, expect, it, vi } from "vitest";
import { readChosenPrompts, writeChosenPrompts } from "./conversationSelection";

beforeEach(() => localStorage.clear());

describe("conversation selection", () => {
  it("round-trips chosen prompts", () => {
    expect(readChosenPrompts()).toEqual([]);
    writeChosenPrompts(["Why did you come?", "What did we learn?"]);
    expect(readChosenPrompts()).toEqual(["Why did you come?", "What did we learn?"]);
  });

  it("returns [] for corrupt JSON or a non-array value", () => {
    localStorage.setItem("zb.conversation.selected", "{oops");
    expect(readChosenPrompts()).toEqual([]);
    localStorage.setItem("zb.conversation.selected", '"a string"');
    expect(readChosenPrompts()).toEqual([]);
  });

  it("does not throw when storage is blocked", () => {
    const set = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(() => writeChosenPrompts(["x"])).not.toThrow();
    set.mockRestore();
    const get = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(readChosenPrompts()).toEqual([]);
    get.mockRestore();
  });
});
