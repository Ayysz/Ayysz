import { gsap } from "gsap";

/**
 * Nothing-style 4x7 Dot-Matrix background canvas.
 * - Normal mode: displays live HH:MM clock subtly in the background.
 * - Error mode: morphs into the error code (400 / 404 / 500) + mini live clock below.
 * - Theme transition: smoothly interpolates dot colors via GSAP or snaps instantly.
 *
 * Performance:
 * - Caches the ~2,700 outer radial background dots on an offscreen canvas (`bgCanvas`),
 *   rebuilt only on resize/mode/theme-blend changes.
 * - 1s ticks only blit `bgCanvas` and update the inner digit bounding box (~200 cells).
 * - Skips ticks when tab is hidden, during symbiote transitions, or when minute/colon are unchanged.
 */
/** @type {Record<string, string[]>} */
const DIGITS = {
  "0": [".OO.", "O..O", "O..O", "O..O", "O..O", "O..O", ".OO."],
  "1": ["..O.", ".OO.", "..O.", "..O.", "..O.", "..O.", ".OOO"],
  "2": [".OO.", "O..O", "...O", "..O.", ".O..", "O...", "OOOO"],
  "3": [".OO.", "O..O", "...O", ".OO.", "...O", "O..O", ".OO."],
  "4": ["..O.", ".OO.", "O.O.", "O.O.", "OOOO", "..O.", "..O."],
  "5": ["OOOO", "O...", "OOO.", "...O", "...O", "O..O", ".OO."],
  "6": [".OO.", "O...", "OOO.", "O..O", "O..O", "O..O", ".OO."],
  "7": ["OOOO", "...O", "..O.", "..O.", ".O..", ".O..", ".O.."],
  "8": [".OO.", "O..O", "O..O", ".OO.", "O..O", "O..O", ".OO."],
  "9": [".OO.", "O..O", "O..O", ".OOO", "...O", "...O", ".OO."],
  ":": [".", ".", "O", ".", "O", ".", "."],
};

/** @param {number} a @param {number} b @param {number} t */
function lerp(a, b, t) {
  return Math.round(a + (b - a) * t);
}

/** @param {HTMLCanvasElement | null | undefined} canvas */
export function initDotClockBg(canvas) {
  const noop = {
    setMode: (/** @type {"clock" | "error"} */ _m, /** @type {number | string} */ _c = "404") => {},
    setTheme: (/** @type {boolean} */ _d, /** @type {{ instant?: boolean }} */ _o = {}) => {},
    destroy: () => {},
  };
  if (!canvas) return noop;
  const maybeCtx = canvas.getContext("2d");
  if (!maybeCtx) return noop;
  const ctx = maybeCtx;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");

  // Offscreen cache for static outer dot grid
  const bgCanvas = document.createElement("canvas");
  const bgCtx = bgCanvas.getContext("2d");
  let bgDirty = true;

  let width = 0;
  let height = 0;
  let dpr = 1;
  /** @type {number | null} */
  let timer = null;

  /** @type {"clock" | "error"} */
  let mode = "clock";
  let errorCode = "404";
  let pulseTick = 0;
  let lastRenderKey = "";

  // 0 = light, 1 = dark (animated smoothly with GSAP)
  const themeState = {
    blend: typeof document !== "undefined" && document.documentElement.dataset.theme === "dark" ? 1 : 0,
  };

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = Math.max(1, window.innerWidth);
    height = Math.max(1, window.innerHeight);
    if (!canvas) return;
    const pw = Math.round(width * dpr);
    const ph = Math.round(height * dpr);
    canvas.width = pw;
    canvas.height = ph;
    bgCanvas.width = pw;
    bgCanvas.height = ph;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (bgCtx) bgCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    bgDirty = true;
    lastRenderKey = "";
    render(true);
  }

  /**
   * @param {string} textStr
   * @param {boolean} showColon
   */
  function getActiveCells(textStr, showColon) {
    /** @type {Set<string>} */
    const active = new Set();
    let colOffset = 0;

    for (let i = 0; i < textStr.length; i++) {
      const ch = textStr[i];
      const pattern = DIGITS[ch];
      if (!pattern) continue;

      const charWidth = pattern[0].length;
      if (ch !== ":" || showColon) {
        for (let r = 0; r < pattern.length; r++) {
          for (let c = 0; c < charWidth; c++) {
            if (pattern[r][c] === "O") {
              active.add(`${colOffset + c},${r}`);
            }
          }
        }
      }
      colOffset += charWidth + 1;
    }

    return { active, totalCols: colOffset - 1, totalRows: 7 };
  }

  /**
   * @param {boolean} [force=false]
   */
  function render(force = false) {
    if (!force && (document.hidden || document.documentElement.classList.contains("symbiote-switching"))) {
      return;
    }

    const now = new Date();
    const isError = mode === "error";
    const timeKey = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    const displayStr = isError ? errorCode : timeKey;
    const showColon = reduced.matches ? true : now.getSeconds() % 2 === 0;
    const renderKey = `${mode}|${displayStr}|${showColon ? 1 : 0}|${themeState.blend.toFixed(3)}|${isError ? pulseTick % 2 : 0}`;

    if (!force && renderKey === lastRenderKey) {
      return;
    }
    lastRenderKey = renderKey;

    const { active, totalCols, totalRows } = getActiveCells(displayStr, showColon);

    const maxW = Math.min(width * 0.86, isError ? 680 : 920);
    const step = Math.max(12, Math.min(isError ? 44 : 42, Math.floor(maxW / (totalCols + 2))));
    const radius = step * 0.34;

    const dialRadius = Math.min(width, height) * 0.48;
    const cx = width / 2;
    const cy = isError ? Math.max(165, height * 0.33) : height / 2;

    const clockW = (totalCols - 1) * step;
    const clockH = (totalRows - 1) * step;
    const startX = cx - clockW / 2;
    const startY = cy - clockH / 2;

    const b = themeState.blend;
    const inkR = lerp(17, 236, b);
    const inkG = lerp(24, 238, b);
    const inkB = lerp(39, 242, b);
    const strokeR = lerp(255, 14, b);
    const strokeG = lerp(255, 16, b);
    const strokeB = lerp(255, 20, b);
    const unlitAlpha = 0.032 + 0.014 * b;
    const litClockAlpha = 0.095 + 0.045 * b;
    const errorPulse = isError && !reduced.matches ? (pulseTick % 2 === 0 ? 0.22 : 0.16) : 0.2;

    const maxDist = dialRadius * 1.18;
    const fadeStart = dialRadius * 0.72;
    const fadeSpan = dialRadius * 0.46;

    // Rebuild static outer dot grid only when size/mode/theme changes
    if (bgDirty && bgCtx) {
      bgCtx.clearRect(0, 0, width, height);
      const colsLeft = Math.ceil(startX / step) + 1;
      const colsRight = Math.ceil((width - startX) / step) + 1;
      const rowsTop = Math.ceil(startY / step) + 1;
      const rowsBottom = Math.ceil((height - startY) / step) + 1;

      for (let r = -rowsTop; r <= rowsBottom; r++) {
        const y = startY + r * step;
        for (let c = -colsLeft; c <= colsRight; c++) {
          // Leave inner digit bounding box for per-tick dynamic pass
          if (c >= 0 && c < totalCols && r >= 0 && r < totalRows) continue;

          const x = startX + c * step;
          const dist = Math.hypot(x - cx, y - cy);
          if (dist > maxDist) continue;

          const edgeFade = Math.max(0, Math.min(1, 1 - (dist - fadeStart) / fadeSpan));
          bgCtx.beginPath();
          bgCtx.arc(x, y, radius, 0, Math.PI * 2);
          bgCtx.fillStyle = `rgba(${inkR}, ${inkG}, ${inkB}, ${(unlitAlpha * edgeFade).toFixed(3)})`;
          bgCtx.fill();
        }
      }
      bgDirty = false;
    }

    ctx.clearRect(0, 0, width, height);
    if (bgCtx) {
      ctx.drawImage(bgCanvas, 0, 0, width, height);
    }

    // Dynamic pass: only the small inner digit bounding box (totalCols * totalRows)
    for (let r = 0; r < totalRows; r++) {
      const y = startY + r * step;
      for (let c = 0; c < totalCols; c++) {
        const x = startX + c * step;
        const dist = Math.hypot(x - cx, y - cy);
        if (dist > maxDist) continue;

        const edgeFade = Math.max(0, Math.min(1, 1 - (dist - fadeStart) / fadeSpan));
        const isLit = active.has(`${c},${r}`);

        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);

        if (isLit) {
          if (isError) {
            const is500 = errorCode === "500";
            if (is500) {
              const er = lerp(180, 248, b);
              const eg = lerp(35, 113, b);
              const eb = lerp(24, 113, b);
              ctx.fillStyle = `rgba(${er}, ${eg}, ${eb}, ${((errorPulse + 0.04 * b) * edgeFade).toFixed(3)})`;
            } else {
              ctx.fillStyle = `rgba(${inkR}, ${inkG}, ${inkB}, ${((errorPulse + 0.04 * b) * edgeFade).toFixed(3)})`;
            }
          } else {
            ctx.fillStyle = `rgba(${inkR}, ${inkG}, ${inkB}, ${(litClockAlpha * edgeFade).toFixed(3)})`;
          }
          ctx.fill();
          ctx.lineWidth = 1;
          ctx.strokeStyle = `rgba(${strokeR}, ${strokeG}, ${strokeB}, ${(0.8 * edgeFade).toFixed(3)})`;
          ctx.stroke();
        } else {
          ctx.fillStyle = `rgba(${inkR}, ${inkG}, ${inkB}, ${(unlitAlpha * edgeFade).toFixed(3)})`;
          ctx.fill();
        }
      }
    }

    if (isError) {
      const mini = getActiveCells(timeKey, showColon);
      const miniStep = Math.max(6, Math.min(10, Math.floor(Math.min(width * 0.42, 220) / mini.totalCols)));
      const miniRad = miniStep * 0.34;
      const miniW = (mini.totalCols - 1) * miniStep;
      const miniH = (mini.totalRows - 1) * miniStep;
      const miniStartX = cx - miniW / 2;
      const miniStartY = Math.min(height - miniH - 36, Math.max(height * 0.84, cy + clockH * 0.5 + 240));

      for (let r = 0; r < mini.totalRows; r++) {
        for (let c = 0; c < mini.totalCols; c++) {
          const mx = miniStartX + c * miniStep;
          const my = miniStartY + r * miniStep;
          const isLitMini = mini.active.has(`${c},${r}`);

          ctx.beginPath();
          ctx.arc(mx, my, miniRad, 0, Math.PI * 2);
          ctx.fillStyle = isLitMini
            ? `rgba(${inkR}, ${inkG}, ${inkB}, ${(0.22 + 0.06 * b).toFixed(3)})`
            : `rgba(${inkR}, ${inkG}, ${inkB}, ${(0.045 + 0.015 * b).toFixed(3)})`;
          ctx.fill();
        }
      }
    }

    pulseTick++;
  }

  /**
   * @param {"clock" | "error"} nextMode
   * @param {number | string} [code="404"]
   */
  function setMode(nextMode, code = "404") {
    mode = nextMode;
    errorCode = String(code);
    bgDirty = true;
    render(true);
  }

  /**
   * @param {boolean} isDark
   * @param {{ instant?: boolean }} [opts]
   */
  function setTheme(isDark, opts = {}) {
    const target = isDark ? 1 : 0;
    if (themeState.blend === target) return;
    if (opts.instant || reduced.matches) {
      gsap.killTweensOf(themeState);
      themeState.blend = target;
      bgDirty = true;
      render(true);
      return;
    }
    gsap.killTweensOf(themeState);
    gsap.to(themeState, {
      blend: target,
      duration: 0.48,
      ease: "power2.out",
      onUpdate: () => {
        bgDirty = true;
        render(true);
      },
    });
  }

  resize();
  window.addEventListener("resize", resize, { passive: true });
  timer = window.setInterval(() => render(false), 1000);

  return {
    setMode,
    setTheme,
    destroy() {
      gsap.killTweensOf(themeState);
      window.removeEventListener("resize", resize);
      if (timer) window.clearInterval(timer);
    },
  };
}
