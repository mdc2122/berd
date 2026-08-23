import { describe, expect, it } from "vitest";
import {
  clampReplayToolResultText,
  REPLAY_TOOL_RESULT_CLAMP_THRESHOLD,
} from "../replayToolResultClamp";

describe("clampReplayToolResultText", () => {
  it("returns short tool results verbatim", () => {
    const text = "grep: 3 matches";
    expect(clampReplayToolResultText(text)).toBe(text);
  });

  it("returns results exactly at the threshold verbatim", () => {
    const text = "a".repeat(REPLAY_TOOL_RESULT_CLAMP_THRESHOLD);
    expect(clampReplayToolResultText(text)).toBe(text);
  });

  it("keeps the head and tail of oversized results and marks the elision", () => {
    const head = `HEAD--${"h".repeat(48 * 1024)}`;
    const middle = "m".repeat(100 * 1024);
    const tail = `${"t".repeat(10 * 1024)}--TAIL`;
    const text = head + middle + tail;
    const clamped = clampReplayToolResultText(text);

    expect(clamped.startsWith("HEAD--")).toBe(true);
    expect(clamped.endsWith("--TAIL")).toBe(true);
    expect(clamped).toContain("replayed tool output truncated");
    // The elided count must be honest: exactly the characters dropped
    // (everything that is neither the kept head nor the kept tail).
    const elided = text.length - 48 * 1024 - 16 * 1024;
    expect(clamped).toContain(elided.toLocaleString());
    // Head (48 KiB) + tail (16 KiB) + the marker line bounds the kept text.
    expect(clamped.length).toBeLessThan(48 * 1024 + 16 * 1024 + 512);
    // The middle must actually be gone.
    expect(clamped.includes(middle)).toBe(false);
  });
});
