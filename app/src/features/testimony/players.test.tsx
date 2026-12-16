import { describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { activeSegmentIndexAt, formatTime, useHtml5Player, useYouTubePlayer } from "./players";
import type { TestimonySegment } from "./types";

describe("formatTime", () => {
  it("formats m:ss and h:mm:ss", () => {
    expect(formatTime(0)).toBe("0:00");
    expect(formatTime(5.9)).toBe("0:05");
    expect(formatTime(65)).toBe("1:05");
    expect(formatTime(3600)).toBe("1:00:00");
    expect(formatTime(3725)).toBe("1:02:05");
  });
  it("treats negatives and non-finite numbers as zero", () => {
    expect(formatTime(-3)).toBe("0:00");
    expect(formatTime(NaN)).toBe("0:00");
    expect(formatTime(Infinity)).toBe("0:00");
  });
});

describe("activeSegmentIndexAt", () => {
  const seg = (id: string, startTime: number, endTime: number): TestimonySegment => ({
    id, title: id, summary: "", keySubjects: [], startTime, endTime,
  });
  const segments = [seg("a", 0, 10), seg("b", 10, 30), seg("c", 30, 60)];

  it("finds the chapter containing the time, boundary starts the next one", () => {
    expect(activeSegmentIndexAt(segments, 0)).toBe(0);
    expect(activeSegmentIndexAt(segments, 9.99)).toBe(0);
    expect(activeSegmentIndexAt(segments, 10)).toBe(1);
    expect(activeSegmentIndexAt(segments, 59)).toBe(2);
  });
  it("clamps past the end to the last chapter and handles empty lists", () => {
    expect(activeSegmentIndexAt(segments, 60)).toBe(2);
    expect(activeSegmentIndexAt(segments, 9999)).toBe(2);
    expect(activeSegmentIndexAt([], 5)).toBe(0);
  });
  it("falls back to the first chapter for a time in a gap before the end", () => {
    const gapped = [seg("a", 0, 10), seg("b", 20, 30)];
    expect(activeSegmentIndexAt(gapped, 15)).toBe(0);
  });
});

describe("useHtml5Player", () => {
  it("starts idle and exposes controls that tolerate a missing video element", () => {
    const { result } = renderHook(() => useHtml5Player());
    expect(result.current.state).toEqual({ ready: false, playing: false, currentTime: 0, duration: 0 });
    expect(() => {
      result.current.controls.play();
      result.current.controls.pause();
      result.current.controls.seek(3);
      result.current.controls.setRate(1.5);
    }).not.toThrow();
  });

  it("syncs state from a video element's events and drives it through controls", () => {
    // Attach a real <video> before the effect runs by pre-populating the ref via a wrapper.
    const video = document.createElement("video");
    Object.defineProperty(video, "readyState", { value: 4, configurable: true });
    Object.defineProperty(video, "duration", { value: 120, configurable: true });
    Object.defineProperty(video, "paused", { value: false, configurable: true });
    const { result } = renderHook(() => {
      const p = useHtml5Player();
      // Assign on first render so the mount effect sees it.
      (p.videoRef as { current: HTMLVideoElement | null }).current ??= video;
      return p;
    });

    act(() => {
      video.currentTime = 12;
      video.dispatchEvent(new Event("timeupdate"));
    });
    expect(result.current.state).toMatchObject({ ready: true, playing: true, duration: 120 });

    act(() => result.current.controls.seek(42));
    expect(video.currentTime).toBe(42);
    act(() => result.current.controls.setRate(0.75));
    expect(video.playbackRate).toBe(0.75);
  });
});

describe("useYouTubePlayer", () => {
  it("creates a player for the video and destroys it on unmount", async () => {
    const destroy = vi.fn();
    const ctor = vi.fn();
    class FakePlayer {
      constructor(_el: HTMLElement, opts: { videoId: string; events: { onReady: () => void } }) {
        ctor(opts.videoId);
        queueMicrotask(() => opts.events.onReady());
      }
      destroy = destroy;
      getPlayerState = () => 1;
      getCurrentTime = () => 7;
      getDuration = () => 100;
      playVideo = vi.fn();
      pauseVideo = vi.fn();
      seekTo = vi.fn();
      setPlaybackRate = vi.fn();
    }
    (window as unknown as { YT: unknown }).YT = { Player: FakePlayer, PlayerState: { PLAYING: 1 } };

    const { result, unmount } = renderHook(() => {
      const p = useYouTubePlayer("abc123");
      (p.hostRef as { current: HTMLDivElement | null }).current ??= document.createElement("div");
      return p;
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 300));
    });
    expect(ctor).toHaveBeenCalledWith("abc123");
    expect(result.current.state).toMatchObject({ ready: true, playing: true, currentTime: 7, duration: 100 });
    unmount();
    expect(destroy).toHaveBeenCalled();
    delete (window as unknown as { YT?: unknown }).YT;
  });
});
