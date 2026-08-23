/**
 * Replay-only clamp for oversized tool-result text.
 *
 * Long sessions accumulate multi-hundred-kilobyte tool outputs (grep sweeps,
 * SSH logs) in the goose store. Replaying them verbatim puts every byte into
 * the chat store AND the transcript DOM, which is what pushes the WebContent
 * process past its memory limit on ~1,800-message sessions and kills the
 * renderer mid-rehydration (2026-08-23: four OOM crashes on session
 * 20260823_176 — 5.6 MB of tool-result text across 674 blocks, the two
 * largest at 611 KB each). Live tool output is never clamped: the current
 * turn's full result may still be needed. The goose session store and
 * `goose session export` keep the untruncated text; only the replayed
 * transcript view is elided.
 */

export const REPLAY_TOOL_RESULT_CLAMP_THRESHOLD = 64 * 1024;
const REPLAY_TOOL_RESULT_CLAMP_HEAD = 48 * 1024;
const REPLAY_TOOL_RESULT_CLAMP_TAIL = 16 * 1024;

export function clampReplayToolResultText(text: string): string {
  if (text.length <= REPLAY_TOOL_RESULT_CLAMP_THRESHOLD) {
    return text;
  }

  const head = text.slice(0, REPLAY_TOOL_RESULT_CLAMP_HEAD);
  const tail = text.slice(-REPLAY_TOOL_RESULT_CLAMP_TAIL);
  const elided = text.length - head.length - tail.length;
  return `${head}\n\n[… replayed tool output truncated: ${elided.toLocaleString()} characters elided — full output preserved in the session store …]\n\n${tail}`;
}
