/**
 * Shared Svelte 5 rune state for the global Dot-Matrix Background Canvas & Theme.
 */
export const clockState = $state({
  /** @type {"clock" | "error"} */
  mode: "clock",
  code: "404",
  /** @type {"light" | "dark"} */
  theme: "light",
  themeInstant: false,
});

/**
 * @param {"clock" | "error"} mode
 * @param {number | string} [code="404"]
 */
export function setClockMode(mode, code = "404") {
  clockState.mode = mode;
  clockState.code = String(code);
}

/** @type {Set<(isDark: boolean, instant: boolean) => void>} */
const themeListeners = new Set();

/**
 * Subscribe to synchronous theme changes (used by canvas backgrounds for atomic commits).
 * @param {(isDark: boolean, instant: boolean) => void} fn
 */
export function onThemeChange(fn) {
  themeListeners.add(fn);
  return () => themeListeners.delete(fn);
}

/**
 * @param {"light" | "dark"} nextTheme
 * @param {{ instant?: boolean }} [opts]
 */
export function setTheme(nextTheme, opts = {}) {
  const instant = Boolean(opts.instant);
  clockState.themeInstant = instant;
  clockState.theme = nextTheme;
  if (typeof document !== "undefined") {
    document.documentElement.dataset.theme = nextTheme;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", nextTheme === "dark" ? "#0e1014" : "#ffffff");
  }
  try {
    localStorage.setItem("porto_theme", nextTheme);
  } catch {
    // ignore storage errors
  }
  const isDark = nextTheme === "dark";
  themeListeners.forEach((fn) => fn(isDark, instant));
}

export function initTheme() {
  if (typeof window === "undefined") return "light";
  let initial = /** @type {"light" | "dark"} */ ("light");
  try {
    const saved = localStorage.getItem("porto_theme");
    if (saved === "dark" || saved === "light") {
      initial = saved;
    } else if (matchMedia("(prefers-color-scheme: dark)").matches) {
      initial = "dark";
    }
  } catch {
    // ignore
  }
  clockState.theme = initial;
  document.documentElement.dataset.theme = initial;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", initial === "dark" ? "#0e1014" : "#ffffff");
  return initial;
}
