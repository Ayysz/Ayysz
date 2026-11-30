/**
 * Nothing-style 4x7 Dot-Matrix background canvas.
 * - Normal mode: displays live HH:MM clock subtly in the background.
 * - Error mode: morphs the dot-matrix into the error code (400 / 404 / 500)
 *   with a smaller crisp dot-matrix live clock below.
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

/** @param {HTMLCanvasElement | null | undefined} canvas */
export function initDotClockBg(canvas) {
  if (!canvas) return { setMode: (/** @type {"clock" | "error"} */ _m, /** @type {number | string} */ _c = "404") => {}, destroy: () => {} };
  const maybeCtx = canvas.getContext("2d");
  if (!maybeCtx) return { setMode: (/** @type {"clock" | "error"} */ _m, /** @type {number | string} */ _c = "404") => {}, destroy: () => {} };
  const ctx = maybeCtx;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");

  let width = 0;
  let height = 0;
  let dpr = 1;
  /** @type {number | null} */
  let timer = null;

  /** @type {"clock" | "error"} */
  let mode = "clock";
  let errorCode = "404";
  let pulseTick = 0;

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = Math.max(1, window.innerWidth);
    height = Math.max(1, window.innerHeight);
    if (!canvas) return;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    render();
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

  function render() {
    ctx.clearRect(0, 0, width, height);

    const now = new Date();
    const isError = mode === "error";
    const displayStr = isError
      ? errorCode
      : `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;

    const showColon = reduced.matches ? true : now.getSeconds() % 2 === 0;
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

    const colsLeft = Math.ceil(startX / step) + 1;
    const colsRight = Math.ceil((width - startX) / step) + 1;
    const rowsTop = Math.ceil(startY / step) + 1;
    const rowsBottom = Math.ceil((height - startY) / step) + 1;

    const errorPulse = isError && !reduced.matches ? (pulseTick % 2 === 0 ? 0.22 : 0.16) : 0.2;

    for (let r = -rowsTop; r <= rowsBottom; r++) {
      const y = startY + r * step;
      for (let c = -colsLeft; c <= colsRight; c++) {
        const x = startX + c * step;
        const dist = Math.hypot(x - cx, y - cy);

        if (dist > dialRadius * 1.18) continue;
        const edgeFade = Math.max(0, Math.min(1, 1 - (dist - dialRadius * 0.72) / (dialRadius * 0.46)));

        const isLit = c >= 0 && c < totalCols && r >= 0 && r < totalRows && active.has(`${c},${r}`);

        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);

        if (isLit) {
          if (isError) {
            const is500 = errorCode === "500";
            ctx.fillStyle = is500
              ? `rgba(180, 35, 24, ${(errorPulse * edgeFade).toFixed(3)})`
              : `rgba(17, 24, 39, ${(errorPulse * edgeFade).toFixed(3)})`;
          } else {
            ctx.fillStyle = `rgba(17, 24, 39, ${(0.095 * edgeFade).toFixed(3)})`;
          }
          ctx.fill();
          ctx.lineWidth = 1;
          ctx.strokeStyle = `rgba(255, 255, 255, ${(0.85 * edgeFade).toFixed(3)})`;
          ctx.stroke();
        } else {
          ctx.fillStyle = `rgba(17, 24, 39, ${(0.032 * edgeFade).toFixed(3)})`;
          ctx.fill();
        }
      }
    }

    if (isError) {
      const timeStr = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
      const mini = getActiveCells(timeStr, showColon);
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
          ctx.fillStyle = isLitMini ? "rgba(17, 24, 39, 0.22)" : "rgba(17, 24, 39, 0.045)";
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
    render();
  }

  resize();
  window.addEventListener("resize", resize);
  timer = window.setInterval(render, 1000);

  return {
    setMode,
    destroy() {
      window.removeEventListener("resize", resize);
      if (timer) window.clearInterval(timer);
    },
  };
}
