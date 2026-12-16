import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TestimonyNavigator } from "./TestimonyNavigator";
import type { PlayerControls, PlayerState, TestimonyChapters } from "./types";

const chapters = (over: Partial<TestimonyChapters> = {}): TestimonyChapters => ({
  language: "English",
  dir: "ltr",
  segments: [
    { id: "a", title: "Childhood", summary: "Growing up.", keySubjects: ["Stryj"], startTime: 0, endTime: 60 },
    { id: "b", title: "The ghetto", summary: "Moved to the ghetto.", keySubjects: ["Lviv"], startTime: 60, endTime: 180 },
    { id: "c", title: "Liberation", summary: "After.", keySubjects: [], startTime: 180, endTime: 240 },
  ],
  ...over,
});

const idle: PlayerState = { ready: true, playing: false, currentTime: 0, duration: 240 };

function setup(props: { state?: Partial<PlayerState>; chapters?: TestimonyChapters; loadCues?: () => Promise<{ start: number; end: number; text: string }[]> } = {}) {
  const controls: PlayerControls = { play: vi.fn(), pause: vi.fn(), seek: vi.fn(), setRate: vi.fn() };
  const utils = render(
    <TestimonyNavigator
      chapters={props.chapters ?? chapters()}
      title="Testimony"
      videoSlot={<div data-testid="video" />}
      state={{ ...idle, ...props.state }}
      controls={controls}
      loadCues={props.loadCues}
    />
  );
  return { controls, ...utils };
}

beforeEach(() => localStorage.clear());

describe("TestimonyNavigator", () => {
  it("shows the active chapter for the playback position", () => {
    setup({ state: { currentTime: 100 } });
    expect(screen.getByText("Chapter 2 of 3 · 1:00–3:00")).toBeInTheDocument();
    expect(screen.getByTestId("video")).toBeInTheDocument();
    expect(screen.getByText("Moved to the ghetto.")).toBeInTheDocument();
  });

  it("jumping to a chapter seeks to its start and plays", async () => {
    const { controls } = setup();
    await userEvent.click(screen.getAllByRole("button", { name: "Jump to: Liberation" })[0]);
    expect(controls.seek).toHaveBeenCalledWith(180);
    expect(controls.play).toHaveBeenCalled();
  });

  it("play and pause follow the player state", async () => {
    const { controls } = setup();
    await userEvent.click(screen.getByRole("button", { name: "Play" }));
    expect(controls.play).toHaveBeenCalled();
  });

  it("pauses when playing", async () => {
    const { controls } = setup({ state: { playing: true } });
    await userEvent.click(screen.getByRole("button", { name: "Pause" }));
    expect(controls.pause).toHaveBeenCalled();
  });

  it("next/previous chapter buttons move by chapter", async () => {
    const { controls } = setup({ state: { currentTime: 100 } });
    await userEvent.click(screen.getByRole("button", { name: "Next chapter" }));
    expect(controls.seek).toHaveBeenLastCalledWith(180);
    await userEvent.click(screen.getByRole("button", { name: "Previous chapter" }));
    expect(controls.seek).toHaveBeenLastCalledWith(0);
  });

  it("slower speed asks the player for 0.75", async () => {
    const { controls } = setup();
    expect(controls.setRate).toHaveBeenLastCalledWith(1);
    await userEvent.click(screen.getByRole("button", { name: "Slower" }));
    expect(controls.setRate).toHaveBeenLastCalledWith(0.75);
  });

  it("'stop at the end of this chapter' pauses just before the chapter ends", () => {
    // Rendering with the checkbox already on is not possible, so toggle it and re-render with new time.
    const controls: PlayerControls = { play: vi.fn(), pause: vi.fn(), seek: vi.fn(), setRate: vi.fn() };
    const element = (time: number) => (
      <TestimonyNavigator
        chapters={chapters()}
        title="T"
        videoSlot={null}
        state={{ ready: true, playing: true, currentTime: time, duration: 240 }}
        controls={controls}
      />
    );
    const { rerender } = render(element(10));
    return userEvent.click(screen.getByLabelText("Stop at the end of this chapter")).then(() => {
      expect(controls.pause).not.toHaveBeenCalled();
      rerender(element(59.9));
      expect(controls.pause).toHaveBeenCalled();
      expect(controls.seek).toHaveBeenCalledWith(expect.closeTo(59.65, 2));
    });
  });

  it("loads captions once, on demand", async () => {
    const loadCues = vi.fn(async () => [{ start: 0, end: 5, text: "We lived in Stryj." }]);
    setup({ loadCues, state: { currentTime: 2 } });
    expect(loadCues).not.toHaveBeenCalled();
    await userEvent.click(screen.getByLabelText("Show the words"));
    await waitFor(() => expect(screen.getByText("We lived in Stryj.")).toBeInTheDocument());
    await userEvent.click(screen.getByLabelText("Show the words"));
    await userEvent.click(screen.getByLabelText("Show the words"));
    expect(loadCues).toHaveBeenCalledTimes(1);
  });

  it("a failed caption download degrades to no captions rather than an error", async () => {
    const loadCues = vi.fn(async () => {
      throw new Error("offline");
    });
    setup({ loadCues });
    await userEvent.click(screen.getByLabelText("Show the words"));
    await waitFor(() => expect(loadCues).toHaveBeenCalled());
    expect(screen.queryByText(/offline/)).not.toBeInTheDocument();
  });

  it("remembers the chosen text size", async () => {
    setup();
    const sizeButtons = screen.getAllByRole("button", { name: /^A$/ });
    await userEvent.click(sizeButtons[sizeButtons.length - 1]);
    expect(localStorage.getItem("zb.testimony.textScale")).not.toBeNull();
  });

  it("uses Hebrew controls and RTL for a Hebrew testimony", () => {
    setup({ chapters: chapters({ language: "Hebrew", dir: "rtl" }) });
    expect(screen.getByRole("button", { name: "נגן" })).toBeInTheDocument();
    expect(document.querySelector("[dir=rtl]")).not.toBeNull();
  });

  it("explains when no chapters exist", () => {
    setup({ chapters: chapters({ segments: [] }) });
    expect(screen.getByText("Chapters haven't been prepared for this testimony yet.")).toBeInTheDocument();
  });
});
