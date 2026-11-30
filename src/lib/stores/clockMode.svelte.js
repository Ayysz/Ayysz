/**
 * Shared Svelte 5 rune state for the global Dot-Matrix Background Canvas.
 * Allows +page.svelte and +error.svelte to switch between live HH:MM clock and error code (400/404/500).
 */
export const clockState = $state({
  /** @type {"clock" | "error"} */
  mode: "clock",
  code: "404",
});

/**
 * @param {"clock" | "error"} mode
 * @param {number | string} [code="404"]
 */
export function setClockMode(mode, code = "404") {
  clockState.mode = mode;
  clockState.code = String(code);
}
