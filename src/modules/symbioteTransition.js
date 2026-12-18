/**
 * High-FPS Symbiote (Venom-inspired) dark mode transition engine.
 *
 * Uses a dual full-viewport 2D Canvas overlay:
 *  1. `.symbiote-wash` (`mix-blend-mode: difference`, <= 1.0 DPR) for live selective
 *     inversion while punching out cached raster `<img>` bounds.
 *  2. `.symbiote-ink` (normal compositing) for the organic symbiote boundary and
 *     clustered liquid tendrils shaded seamlessly in the portfolio's `#0e1014` ink palette.
 *
 * Performance & visual craft:
 *  - Zero per-frame object/array/Path2D allocations for tendrils (flat Float32Array buffers).
 *  - 4 batched multi-filament `ctx.fill()` passes instead of hundreds of draw calls.
 *  - Webbed meniscus flare at tendril roots so arms ooze organically out of the boundary.
 *  - Wet sheen & specular highlights restricted to emerged tendril bodies (never inside roots).
 */

const DESKTOP_ANG_STEPS = 240;
const MOBILE_ANG_STEPS = 140;
const DESKTOP_ARMS = 42;
const MOBILE_ARMS = 24;
const DESKTOP_ARM_STEPS = 28;
const MOBILE_ARM_STEPS = 18;
const DESKTOP_BRANCH_STEPS = 14;
const MOBILE_BRANCH_STEPS = 9;

// Palette anchored directly to src/styles/tokens.css dark tokens
const INK_PALETTE = {
  shadow: "rgba(14, 16, 20, 0.14)",
  body: "#0e1014",     // Exact match to dark `--bg` so roots merge invisibly
  surface: "#1a1f27",  // Subtle raised muscle tone
  ridge: "#2c3340",    // Soft wet edge ridge
  sheen: "#828a99",    // Muted wet specular highlight (`--ink-muted`)
};

// Under `mix-blend-mode: difference`, `#f1efeb` maps `#ffffff` -> `#0e1014` (`--bg` dark)
const WASH_TO_DARK = "#f1efeb";
const WASH_TO_LIGHT = "#ffffff";

/** @param {number} v */
function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/** @param {number} v */
function smoothstep(v) {
  const t = clamp01(v);
  return t * t * (3 - 2 * t);
}

/**
 * Responsive easing curve: immediate launch from button with silky deceleration at corners.
 * @param {number} t
 */
function easeProgress(t) {
  const c = clamp01(t);
  return 0.4 * c + 0.6 * smoothstep(c);
}

/**
 * Compute backing-store DPR capped to keep full-screen rendering smooth.
 * @param {number} w
 * @param {number} h
 * @param {boolean} isMobile
 */
function computeInkDpr(w, h, isMobile) {
  const pixelBudget = isMobile ? 480000 : 1100000;
  const maxByBudget = Math.sqrt(pixelBudget / Math.max(1, w * h));
  return Math.max(0.75, Math.min(1.25, window.devicePixelRatio || 1, maxByBudget));
}

/**
 * Build procedural boundary lobes, trig tables, and reusable typed buffers.
 * @param {number} ox
 * @param {number} oy
 * @param {number} w
 * @param {number} h
 * @param {boolean} isMobile
 */
function createSymbioteField(ox, oy, w, h, isMobile) {
  const far = Math.hypot(Math.max(ox, w - ox), Math.max(oy, h - oy));
  const angSteps = isMobile ? MOBILE_ANG_STEPS : DESKTOP_ANG_STEPS;
  const armCount = isMobile ? MOBILE_ARMS : DESKTOP_ARMS;
  const armSteps = isMobile ? MOBILE_ARM_STEPS : DESKTOP_ARM_STEPS;
  const branchSteps = isMobile ? MOBILE_BRANCH_STEPS : DESKTOP_BRANCH_STEPS;
  const maxArmLen = Math.min(far * 0.25, isMobile ? 120 : 210);
  const waveAmp = Math.min(far * 0.082, isMobile ? 44 : 78);

  const phases = [
    Math.random() * Math.PI * 2,
    Math.random() * Math.PI * 2,
    Math.random() * Math.PI * 2,
    Math.random() * Math.PI * 2,
    Math.random() * Math.PI * 2,
  ];

  // Precompute angular trig tables once
  const angVals = new Float32Array(angSteps);
  const angCos = new Float32Array(angSteps);
  const angSin = new Float32Array(angSteps);
  for (let i = 0; i < angSteps; i++) {
    const a = (i / angSteps) * Math.PI * 2;
    angVals[i] = a;
    angCos[i] = Math.cos(a);
    angSin[i] = Math.sin(a);
  }

  /**
   * @typedef {{
   *   angle: number, cos: number, sin: number, perpX: number, perpY: number,
   *   reach: number, width: number, cycles: number, phase: number, amp: number,
   *   curl: number, adhesion: number,
   *   branches: Array<{ at: number, side: number, curve: number, lenRatio: number, widthRatio: number, cycles: number, phase: number }>
   * }} ArmSpec
   */

  /** @type {ArmSpec[]} */
  const arms = [];
  for (let i = 0; i < armCount; i++) {
    // Cluster angles organically with variable reach (leaders + medium tendrils + oozing lobes)
    const clusterWave = Math.sin((i / armCount) * Math.PI * 6 + phases[0]) * 0.35;
    const baseAngle = (i / armCount) * Math.PI * 2;
    const jitter = (Math.random() - 0.5) * ((Math.PI * 2) / armCount) * 0.9;
    const angle = baseAngle + jitter + clusterWave * 0.08;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);

    const roleRoll = Math.random();
    const reach =
      roleRoll < 0.28
        ? 0.88 + Math.random() * 0.38 // Long whipping leaders
        : roleRoll < 0.72
          ? 0.48 + Math.random() * 0.38 // Mid tendrils
          : 0.24 + Math.random() * 0.24; // Short oozing fingers

    const width =
      roleRoll < 0.28
        ? (isMobile ? 10 : 14) + Math.random() * (isMobile ? 6 : 10)
        : (isMobile ? 7 : 9) + Math.random() * (isMobile ? 5 : 8);

    const branches = [];
    if (reach > 0.52 && Math.random() < 0.55) {
      const side = Math.random() < 0.5 ? -1 : 1;
      branches.push({
        at: 0.32 + Math.random() * 0.28,
        side,
        curve: 0.38 + Math.random() * 0.35,
        lenRatio: 0.36 + Math.random() * 0.26,
        widthRatio: 0.48 + Math.random() * 0.18,
        cycles: 1.2 + Math.random() * 1.1,
        phase: Math.random() * Math.PI * 2,
      });
    }

    arms.push({
      angle,
      cos,
      sin,
      perpX: -sin,
      perpY: cos,
      reach,
      width,
      cycles: 1.4 + Math.random() * 1.6,
      phase: Math.random() * Math.PI * 2,
      amp: (isMobile ? 12 : 18) + Math.random() * (isMobile ? 14 : 24),
      curl: (Math.random() - 0.5) * 0.55,
      adhesion: 0.55 + Math.random() * 0.85,
      branches,
    });
  }

  // Reusable flat typed scratch buffers (0 per-frame allocations)
  const maxFilaments = armCount * 2;
  const maxSteps = armSteps + 1;
  const filLen = new Int16Array(maxFilaments);
  const filLightSide = new Int8Array(maxFilaments);
  const filX = new Float32Array(maxFilaments * maxSteps);
  const filY = new Float32Array(maxFilaments * maxSteps);
  const filR = new Float32Array(maxFilaments * maxSteps);
  const filHighlightR = new Float32Array(maxFilaments * maxSteps);
  const filNx = new Float32Array(maxFilaments * maxSteps);
  const filNy = new Float32Array(maxFilaments * maxSteps);

  /**
   * @param {number} a
   * @param {number} baseR
   * @param {number} envAmp
   * @param {number} tSec
   */
  function radiusAt(a, baseR, envAmp, tSec) {
    if (envAmp <= 0.01) return baseR;
    const wave =
      Math.sin(3 * a + phases[0] + tSec * 1.1) * 0.36 +
      Math.sin(5 * a - phases[1] - tSec * 1.5) * 0.28 +
      Math.sin(8 * a + phases[2] + tSec * 2.1) * 0.19 +
      Math.sin(13 * a - phases[3] - tSec * 2.6) * 0.11 +
      Math.sin(21 * a + phases[4]) * 0.06;
    return Math.max(0, baseR + wave * envAmp);
  }

  /**
   * Build closed boundary `Path2D` using precomputed trig tables.
   * @param {number} p
   * @param {number} tSec
   */
  function buildBoundaryPath(p, tSec) {
    const baseR = (far + 24) * (0.62 * p + 0.38 * smoothstep(p));
    const envelope = smoothstep(p * 4.2) * smoothstep((1 - p) * 4.4);
    const envAmp = envelope * waveAmp;
    const path = new Path2D();

    for (let i = 0; i < angSteps; i++) {
      const r = radiusAt(angVals[i], baseR, envAmp, tSec);
      const x = ox + angCos[i] * r;
      const y = oy + angSin[i] * r;
      if (i === 0) path.moveTo(x, y);
      else path.lineTo(x, y);
    }
    path.closePath();
    return path;
  }

  /**
   * Smooth spine in-place and compute unit normals + facing side.
   * @param {number} fIdx
   * @param {number} len
   */
  function finalizeFilament(fIdx, len) {
    const base = fIdx * maxSteps;
    if (len >= 3) {
      let prevX = filX[base];
      let prevY = filY[base];
      for (let i = 1; i < len - 1; i++) {
        const idx = base + i;
        const curX = filX[idx];
        const curY = filY[idx];
        filX[idx] = prevX * 0.25 + curX * 0.5 + filX[idx + 1] * 0.25;
        filY[idx] = prevY * 0.25 + curY * 0.5 + filY[idx + 1] * 0.25;
        prevX = curX;
        prevY = curY;
      }
    }

    let facingSum = 0;
    for (let i = 0; i < len; i++) {
      const iPrev = base + (i > 0 ? i - 1 : 0);
      const iNext = base + (i < len - 1 ? i + 1 : len - 1);
      const dx = filX[iNext] - filX[iPrev];
      const dy = filY[iNext] - filY[iPrev];
      const invLen = 1 / (Math.hypot(dx, dy) || 1);
      const nx = -dy * invLen;
      const ny = dx * invLen;
      const idx = base + i;
      filNx[idx] = nx;
      filNy[idx] = ny;
      facingSum += nx * -0.55 + ny * -0.83;
    }

    filLen[fIdx] = len;
    filLightSide[fIdx] = facingSum >= 0 ? 1 : -1;
  }

  /**
   * Trace all filaments into a single `ctx` path and fill once.
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} filCount
   * @param {Float32Array} radiusBuf
   * @param {number} posLeft
   * @param {number} posRight
   * @param {number} negLeft
   * @param {number} negRight
   * @param {number} shiftY
   */
  function fillBatchedLayer(ctx, filCount, radiusBuf, posLeft, posRight, negLeft, negRight, shiftY = 0) {
    ctx.beginPath();
    for (let f = 0; f < filCount; f++) {
      const len = filLen[f];
      if (len < 3) continue;
      const ls = filLightSide[f] > 0;
      const lScale = ls ? posLeft : negLeft;
      const rScale = ls ? posRight : negRight;
      const base = f * maxSteps;

      for (let i = 0; i < len; i++) {
        const idx = base + i;
        const off = radiusBuf[idx] * lScale;
        const px = filX[idx] + filNx[idx] * off;
        const py = filY[idx] + filNy[idx] * off + shiftY;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      for (let i = len - 1; i >= 0; i--) {
        const idx = base + i;
        const off = radiusBuf[idx] * rScale;
        ctx.lineTo(
          filX[idx] - filNx[idx] * off,
          filY[idx] - filNy[idx] * off + shiftY
        );
      }
      ctx.closePath();
    }
    ctx.fill();
  }

  /**
   * Render boundary collar + all batched organic tendrils onto `inkCtx`.
   * @param {CanvasRenderingContext2D} inkCtx
   * @param {Path2D} boundaryPath
   * @param {number} p
   * @param {number} tSec
   * @param {boolean} isRetracting
   */
  function drawTendrils(inkCtx, boundaryPath, p, tSec, isRetracting) {
    const envelope = smoothstep((p - 0.03) * 5.2) * smoothstep((1 - p) * 4.4);
    if (envelope <= 0.005) return;

    const baseR = (far + 24) * (0.62 * p + 0.38 * smoothstep(p));
    const envAmp = envelope * waveAmp;

    // Seamless boundary collar matching `#0e1014` dark `--bg`
    inkCtx.strokeStyle = INK_PALETTE.body;
    inkCtx.lineWidth = (isMobile ? 7 : 10) * envelope;
    inkCtx.lineJoin = "round";
    inkCtx.stroke(boundaryPath);

    let filCount = 0;
    const retractAdhesion = isRetracting ? 0.32 * smoothstep(1 - p) : 0;

    for (let i = 0; i < arms.length; i++) {
      const arm = arms[i];
      const armBaseR = radiusAt(arm.angle, baseR, envAmp, tSec);
      const adhesionBoost = isRetracting ? 1 + retractAdhesion * arm.adhesion : 1;
      const tipDist = maxArmLen * arm.reach * envelope * adhesionBoost;
      if (tipDist < 6) continue;

      // Embed anchor 8px inside the boundary collar so the flared shoulder melts cleanly into the pool
      const embedDepth = Math.min(armBaseR * 0.35, 8 * envelope);
      const totalSpan = embedDepth + tipDist;

      const fIdx = filCount++;
      const base = fIdx * maxSteps;

      for (let s = 0; s <= armSteps; s++) {
        const u = s / armSteps;
        const dist = -embedDepth + totalSpan * u;
        const rPos = Math.max(0, armBaseR + dist);

        // `uOut` is 0 inside/at boundary and 0..1 along the emerged tentacle
        const uOut = clamp01(dist / Math.max(1, tipDist));
        const swayMask = smoothstep(uOut * 1.6);
        const bend =
          (Math.sin(uOut * Math.PI * arm.cycles + arm.phase - tSec * 3.4) * arm.amp +
            arm.curl * tipDist * 0.16 * uOut) *
          swayMask;

        // Webbed meniscus flare at base (`uOut -> 0`) + organic muscular taper toward tip
        const meniscusFlare = 1 + 1.45 * Math.exp(-uOut * 7.5);
        const bulge = 1 + 0.18 * Math.sin(uOut * Math.PI * 2.5 - tSec * 3.6 + arm.phase);
        const bodyRadius =
          Math.max(0.35, arm.width * 0.5 * envelope * meniscusFlare * Math.pow(1 - uOut * 0.94, 1.25) * bulge);

        // Highlight radius stays 0 inside the root and tapers off before the ultra-thin tip
        const highlightGate = smoothstep((uOut - 0.08) / 0.18) * smoothstep((0.88 - uOut) / 0.22);

        const idx = base + s;
        filX[idx] = ox + arm.cos * rPos + arm.perpX * bend;
        filY[idx] = oy + arm.sin * rPos + arm.perpY * bend;
        filR[idx] = bodyRadius;
        filHighlightR[idx] = bodyRadius * highlightGate;
      }

      finalizeFilament(fIdx, armSteps + 1);

      // Branching side filaments peeling organically off mid-body
      for (let b = 0; b < arm.branches.length; b++) {
        const br = arm.branches[b];
        const aOff = Math.min(armSteps - 3, Math.max(3, Math.floor(br.at * armSteps)));
        const aIdx = base + aOff;
        const ax = filX[aIdx];
        const ay = filY[aIdx];
        const brLen = tipDist * br.lenRatio;
        const brBaseW = Math.max(2.2, filR[aIdx] * br.widthRatio);
        if (brLen < 8) continue;

        // Align branch starting direction smoothly with parent spine tangent
        const nextIdx = base + Math.min(armSteps, aOff + 1);
        const prevIdx = base + Math.max(0, aOff - 1);
        const parentAngle = Math.atan2(filY[nextIdx] - filY[prevIdx], filX[nextIdx] - filX[prevIdx]);

        const bfIdx = filCount++;
        const bBase = bfIdx * maxSteps;
        for (let k = 0; k <= branchSteps; k++) {
          const bu = k / branchSteps;
          const theta = parentAngle + br.side * br.curve * smoothstep(bu * 1.4);
          const d = brLen * bu;
          const wave = Math.sin(bu * Math.PI * br.cycles + br.phase - tSec * 3.8) * (arm.amp * 0.32) * bu;
          const perpX = -Math.sin(theta);
          const perpY = Math.cos(theta);
          const flare = 1 + 0.65 * Math.exp(-bu * 6);
          const brRadius = Math.max(0.3, brBaseW * flare * Math.pow(1 - bu * 0.94, 1.35));
          const hlGate = smoothstep((bu - 0.12) / 0.2) * smoothstep((0.82 - bu) / 0.25);

          const idx = bBase + k;
          filX[idx] = ax + Math.cos(theta) * d + perpX * wave;
          filY[idx] = ay + Math.sin(theta) * d + perpY * wave;
          filR[idx] = brRadius;
          filHighlightR[idx] = brRadius * hlGate;
        }
        finalizeFilament(bfIdx, branchSteps + 1);
      }
    }

    if (filCount === 0) return;

    // 4 batched passes: soft shadow, seamless `#0e1014` ink body, raised dark surface, subtle wet sheen
    inkCtx.fillStyle = INK_PALETTE.shadow;
    fillBatchedLayer(inkCtx, filCount, filR, 1.04, 1.04, 1.04, 1.04, 2);

    inkCtx.fillStyle = INK_PALETTE.body;
    fillBatchedLayer(inkCtx, filCount, filR, 1, 1, 1, 1);

    inkCtx.fillStyle = INK_PALETTE.surface;
    fillBatchedLayer(inkCtx, filCount, filHighlightR, 0.78, 0.18, 0.18, 0.78);

    const prevAlpha = inkCtx.globalAlpha;
    inkCtx.globalAlpha = 0.26;
    inkCtx.fillStyle = INK_PALETTE.sheen;
    fillBatchedLayer(inkCtx, filCount, filHighlightR, 0.48, -0.14, -0.14, 0.48);

    inkCtx.globalAlpha = 0.18;
    inkCtx.fillStyle = INK_PALETTE.ridge;
    fillBatchedLayer(inkCtx, filCount, filHighlightR, -0.58, 0.78, 0.78, -0.58);
    inkCtx.globalAlpha = prevAlpha;
  }

  return { buildBoundaryPath, drawTendrils };
}

/**
 * Collect visible raster image rects once at transition start.
 * @param {number} vw
 * @param {number} vh
 */
function collectVisibleMediaHoles(vw, vh) {
  /** @type {Array<{ left: number, top: number, width: number, height: number, round: boolean }>} */
  const holes = [];
  const imgs = document.querySelectorAll(
    ".cv-avatar img, .detail-media img, .gallery-thumb img, .hover-preview img"
  );
  for (let i = 0; i < imgs.length; i++) {
    const el = imgs[i];
    if (!(el instanceof HTMLElement)) continue;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) continue;
    if (rect.right < 0 || rect.left > vw || rect.bottom < 0 || rect.top > vh) continue;
    holes.push({
      left: rect.left,
      top: rect.top,
      width: rect.width,
      height: rect.height,
      round: Boolean(el.closest(".cv-avatar")),
    });
  }
  return holes;
}

/**
 * Create a reusable symbiote theme transition controller.
 */
export function createSymbioteTransition() {
  /**
   * @type {{
   *   washCanvas: HTMLCanvasElement,
   *   inkCanvas: HTMLCanvasElement,
   *   washCtx: CanvasRenderingContext2D,
   *   inkCtx: CanvasRenderingContext2D,
   *   field: ReturnType<typeof createSymbioteField>,
   *   holes: ReturnType<typeof collectVisibleMediaHoles>,
   *   w: number,
   *   h: number,
   *   washDpr: number,
   *   inkDpr: number,
   *   domIsDark: boolean,
   *   t: number,
   *   targetDark: boolean,
   *   rafId: number,
   *   lastTime: number,
   *   isMobile: boolean,
   *   commitTheme: (dark: boolean) => void,
   *   cleanupListeners: () => void
   * } | null}
   */
  let active = null;

  function teardown(commitFinal = false) {
    if (!active) return;
    const run = active;
    active = null;
    cancelAnimationFrame(run.rafId);
    run.cleanupListeners();

    const root = document.documentElement;
    if (commitFinal) {
      root.classList.add("theme-instant");
      run.commitTheme(run.targetDark);
      void root.offsetWidth;
    }

    run.washCanvas.remove();
    run.inkCanvas.remove();
    root.classList.remove("symbiote-switching");

    if (commitFinal) {
      requestAnimationFrame(() => {
        root.classList.remove("theme-instant");
      });
    } else {
      root.classList.remove("theme-instant");
    }
  }

  /**
   * Trigger or reverse a symbiote dark mode transition from `triggerEl`.
   * Computes the target theme automatically so rapid mid-flight clicks reverse cleanly.
   * @param {HTMLElement | null} triggerEl
   * @param {(dark: boolean) => void} commitTheme
   */
  function toggle(triggerEl, commitTheme) {
    const nextDark = active
      ? !active.targetDark
      : document.documentElement.dataset.theme !== "dark";

    const canAnimate =
      typeof window !== "undefined" &&
      typeof Path2D !== "undefined" &&
      typeof CSS !== "undefined" &&
      CSS.supports("mix-blend-mode", "difference") &&
      !matchMedia("(prefers-reduced-motion: reduce)").matches &&
      !document.hidden;

    if (!canAnimate) {
      teardown(false);
      commitTheme(nextDark);
      return;
    }

    if (active) {
      active.targetDark = nextDark;
      active.commitTheme = commitTheme;
      return;
    }

    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    const isMobile = matchMedia("(max-width: 767px), (pointer: coarse)").matches;
    const inkDpr = computeInkDpr(w, h, isMobile);
    const washDpr = Math.min(1, inkDpr);

    const washCanvas = document.createElement("canvas");
    washCanvas.className = "symbiote-wash";
    washCanvas.setAttribute("aria-hidden", "true");
    washCanvas.width = Math.round(w * washDpr);
    washCanvas.height = Math.round(h * washDpr);

    const inkCanvas = document.createElement("canvas");
    inkCanvas.className = "symbiote-ink";
    inkCanvas.setAttribute("aria-hidden", "true");
    inkCanvas.width = Math.round(w * inkDpr);
    inkCanvas.height = Math.round(h * inkDpr);

    const washCtx = washCanvas.getContext("2d");
    const inkCtx = inkCanvas.getContext("2d");
    if (!washCtx || !inkCtx) {
      commitTheme(nextDark);
      return;
    }

    const rect = triggerEl?.getBoundingClientRect();
    const ox = rect ? rect.left + rect.width * 0.5 : w * 0.5;
    const oy = rect ? rect.top + rect.height * 0.5 : 80;

    const domIsDark = document.documentElement.dataset.theme === "dark";
    const field = createSymbioteField(ox, oy, w, h, isMobile);
    const holes = collectVisibleMediaHoles(w, h);

    document.documentElement.classList.add("symbiote-switching");
    document.body.appendChild(washCanvas);
    document.body.appendChild(inkCanvas);

    const startScrollY = window.scrollY;
    const onAbort = () => teardown(true);
    const onScroll = () => {
      if (Math.abs(window.scrollY - startScrollY) > 24) teardown(true);
    };
    const onVisibility = () => {
      if (document.hidden) teardown(true);
    };

    window.addEventListener("resize", onAbort, { passive: true });
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("pagehide", onAbort, { passive: true });
    document.addEventListener("visibilitychange", onVisibility);

    active = {
      washCanvas,
      inkCanvas,
      washCtx,
      inkCtx,
      field,
      holes,
      w,
      h,
      washDpr,
      inkDpr,
      domIsDark,
      t: domIsDark ? 1 : 0,
      targetDark: nextDark,
      rafId: 0,
      lastTime: performance.now(),
      isMobile,
      commitTheme,
      cleanupListeners: () => {
        window.removeEventListener("resize", onAbort);
        window.removeEventListener("scroll", onScroll);
        window.removeEventListener("pagehide", onAbort);
        document.removeEventListener("visibilitychange", onVisibility);
      },
    };

    const durationToDark = isMobile ? 1240 : 1680;
    const durationToLight = isMobile ? 1100 : 1520;

    /** @param {number} now */
    function step(now) {
      if (!active) return;
      const dt = Math.max(0, now - active.lastTime);
      active.lastTime = now;

      const goalT = active.targetDark ? 1 : 0;
      const dur = active.targetDark ? durationToDark : durationToLight;
      const delta = dt / dur;

      active.t = goalT > active.t ? Math.min(1, active.t + delta) : Math.max(0, active.t - delta);
      const p = easeProgress(active.t);

      const {
        washCtx: wCtx,
        inkCtx: iCtx,
        w: vw,
        h: vh,
        washDpr: wScale,
        inkDpr: iScale,
        domIsDark: startedDark,
        holes: cachedHoles,
      } = active;

      const tSec = now * 0.001;
      const boundaryPath = active.field.buildBoundaryPath(p, tSec);

      // 1. Selective inversion wash layer (cached holes, <=1.0 DPR)
      wCtx.setTransform(wScale, 0, 0, wScale, 0, 0);
      wCtx.clearRect(0, 0, vw, vh);
      wCtx.save();

      if (startedDark) {
        const outsidePath = new Path2D();
        outsidePath.addPath(boundaryPath);
        outsidePath.rect(0, 0, vw, vh);
        wCtx.clip(outsidePath, "evenodd");
        wCtx.fillStyle = WASH_TO_LIGHT;
      } else {
        wCtx.clip(boundaryPath, "evenodd");
        wCtx.fillStyle = WASH_TO_DARK;
      }
      wCtx.fillRect(0, 0, vw, vh);
      wCtx.restore();

      for (let hIdx = 0; hIdx < cachedHoles.length; hIdx++) {
        const hole = cachedHoles[hIdx];
        if (hole.round) {
          wCtx.save();
          wCtx.beginPath();
          wCtx.arc(
            hole.left + hole.width * 0.5,
            hole.top + hole.height * 0.5,
            Math.min(hole.width, hole.height) * 0.5,
            0,
            Math.PI * 2
          );
          wCtx.clip();
          wCtx.clearRect(hole.left - 1, hole.top - 1, hole.width + 2, hole.height + 2);
          wCtx.restore();
        } else {
          wCtx.clearRect(hole.left, hole.top, hole.width, hole.height);
        }
      }

      // 2. Glossy symbiote boundary & tendrils layer
      iCtx.setTransform(iScale, 0, 0, iScale, 0, 0);
      iCtx.clearRect(0, 0, vw, vh);
      active.field.drawTendrils(iCtx, boundaryPath, p, tSec, !active.targetDark);

      if (active.t === goalT) {
        teardown(true);
        return;
      }

      active.rafId = requestAnimationFrame(step);
    }

    active.rafId = requestAnimationFrame(step);
  }

  return {
    toggle,
    destroy: () => teardown(false),
  };
}
