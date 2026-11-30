import { gsap } from "gsap";

/**
 * @typedef {{
 *   ch: string, tx: number, ty: number, w: number, h: number,
 *   hw: number, hh: number, font: string, color: string, styleKey: string
 * }} CharSample
 *
 * @typedef {CharSample & {
 *   x: number, y: number, restY: number, vx: number, vy: number,
 *   rot: number, vrot: number, gravity: number, delay: number,
 *   bounces: number, asleep: boolean, alpha: number, gone?: boolean
 * }} CharBody
 */

/**
 * GSAP-driven per-letter Canvas physics + smooth timeline transitions.
 * @param {{
 *   homeView: HTMLElement,
 *   detailView: HTMLElement,
 *   physicsCanvas: HTMLCanvasElement,
 *   onBeforeOpen?: () => void
 * }} opts
 */
export function initPageTransition({ homeView, detailView, physicsCanvas, onBeforeOpen }) {
  const maybeCtx = physicsCanvas.getContext("2d");
  if (!maybeCtx) {
    return {
      openDetail: async () => {},
      backToHome: async () => {},
      isDetailOpen: () => false,
    };
  }
  const ctx = maybeCtx;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");

  let width = 0;
  let height = 0;
  let dpr = 1;
  let busy = false;

  /** @type {CharBody[]} */
  let piledBodies = [];
  let interactiveActive = false;
  let tickerRunning = false;

  const pointer = { x: -999, y: -999, vx: 0, vy: 0, active: false };

  function syncCanvasSize() {
    const prevHeight = height;
    const prevWidth = width;
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    width = Math.max(1, window.innerWidth);
    height = Math.max(1, window.innerHeight);
    physicsCanvas.width = Math.round(width * dpr);
    physicsCanvas.height = Math.round(height * dpr);

    if (piledBodies.length && prevHeight > 0 && (prevHeight !== height || prevWidth !== width)) {
      const scaleX = width / Math.max(1, prevWidth);
      const dy = height - prevHeight;
      for (let i = 0; i < piledBodies.length; i++) {
        piledBodies[i].x = Math.max(4, Math.min(width - 12, piledBodies[i].x * scaleX));
        piledBodies[i].y += dy;
        piledBodies[i].restY += dy;
      }
      drawBodiesFast(piledBodies);
    }
  }

  function clearCanvas() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, physicsCanvas.width, physicsCanvas.height);
  }

  /** @param {Array<{ x: number, y: number, hw: number, hh: number, rot: number, alpha: number, font: string, color: string, ch: string }>} bodies */
  function drawBodiesFast(bodies) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, physicsCanvas.width, physicsCanvas.height);
    ctx.textBaseline = "middle";
    ctx.textAlign = "center";

    let curFont = "";
    let curColor = "";
    let curAlpha = -1;

    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i];
      if (b.alpha <= 0.02) continue;

      if (b.font !== curFont) {
        curFont = b.font;
        ctx.font = curFont;
      }
      if (b.color !== curColor) {
        curColor = b.color;
        ctx.fillStyle = curColor;
      }
      if (b.alpha !== curAlpha) {
        curAlpha = b.alpha;
        ctx.globalAlpha = curAlpha;
      }

      const cx = (b.x + b.hw) * dpr;
      const cy = (b.y + b.hh) * dpr;

      if (b.rot === 0) {
        ctx.setTransform(dpr, 0, 0, dpr, cx, cy);
      } else {
        const c = Math.cos(b.rot) * dpr;
        const s = Math.sin(b.rot) * dpr;
        ctx.setTransform(c, s, -s, c, cx, cy);
      }

      ctx.fillText(b.ch, 0, 0);
    }

    ctx.globalAlpha = 1;
  }

  /** @returns {CharSample[]} */
  function sampleHalfCharacters() {
    /** @type {CharSample[]} */
    const chars = [];
    const range = document.createRange();
    const walker = document.createTreeWalker(homeView, NodeFilter.SHOW_TEXT);
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let charIndex = 0;

    let node;
    while ((node = walker.nextNode())) {
      const text = node.nodeValue;
      if (!text || !text.trim()) continue;
      const parent = node.parentElement;
      if (!parent) continue;

      const style = getComputedStyle(parent);
      if (style.visibility === "hidden" || style.display === "none") continue;

      const font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      const color = style.color;
      const styleKey = `${font}|${color}`;

      for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        if (/\s/.test(ch)) continue;
        if ((charIndex++ & 1) === 1) continue;

        range.setStart(node, i);
        range.setEnd(node, i + 1);
        const rect = range.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) continue;
        if (rect.bottom < -20 || rect.top > vh + 20 || rect.right < 0 || rect.left > vw) continue;

        chars.push({
          ch,
          tx: rect.left,
          ty: rect.top,
          w: rect.width,
          h: rect.height,
          hw: rect.width * 0.5,
          hh: rect.height * 0.5,
          font,
          color,
          styleKey,
        });
      }
    }

    chars.sort((a, b) => (a.styleKey < b.styleKey ? -1 : a.styleKey > b.styleKey ? 1 : 0));
    return chars;
  }

  /**
   * @param {number} _time
   * @param {number} deltaTime
   */
  function stepInteractivePile(_time, deltaTime) {
    if (!interactiveActive || !piledBodies.length) {
      stopInteractivePile();
      return;
    }

    const dt = Math.min(28, deltaTime) / 16.6667;
    const pushRadius = 78;
    const pushRadiusSq = pushRadius * pushRadius;
    let movingCount = 0;

    for (let i = 0; i < piledBodies.length; i++) {
      const b = piledBodies[i];

      if (pointer.active) {
        const dx = b.x + b.hw - pointer.x;
        const dy = b.y + b.hh - pointer.y;
        const distSq = dx * dx + dy * dy;

        if (distSq < pushRadiusSq && distSq > 0.01) {
          const dist = Math.sqrt(distSq);
          const falloff = 1 - dist / pushRadius;
          const nx = dx / dist;
          const ny = dy / dist;

          b.vx += nx * falloff * 2.4 + pointer.vx * falloff * 0.45;
          b.vy += ny * falloff * 2.2 - falloff * 2.6 + pointer.vy * falloff * 0.35;
          b.vrot += (pointer.vx * 0.012 + nx * 0.05) * falloff;
          b.asleep = false;
        }
      }

      if (b.asleep) continue;

      b.vy += 0.55 * dt;
      b.vx *= 0.985;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.rot += b.vrot * dt;

      if (b.x < 4) {
        b.x = 4;
        b.vx = Math.abs(b.vx) * 0.55;
      } else if (b.x + b.w > width - 4) {
        b.x = width - 4 - b.w;
        b.vx = -Math.abs(b.vx) * 0.55;
      }

      if (b.y < 4) {
        b.y = 4;
        b.vy = Math.abs(b.vy) * 0.3;
      }

      if (b.y >= b.restY) {
        b.y = b.restY;
        if (Math.abs(b.vy) > 1.6) {
          b.vy = -b.vy * 0.34;
          b.vx *= 0.78;
          b.vrot *= 0.65;
        } else {
          b.vy = 0;
          b.vx *= 0.8;
          b.vrot *= 0.75;
          if (Math.abs(b.vx) < 0.08 && Math.abs(b.vrot) < 0.008) {
            b.vx = 0;
            b.vrot = 0;
            b.asleep = true;
          }
        }
      }

      if (!b.asleep) movingCount++;
    }

    pointer.vx *= 0.5;
    pointer.vy *= 0.5;
    drawBodiesFast(piledBodies);

    if (movingCount === 0) {
      pauseInteractiveTicker();
    }
  }

  function wakeInteractivePile() {
    if (!interactiveActive || tickerRunning || !piledBodies.length) return;
    tickerRunning = true;
    gsap.ticker.add(stepInteractivePile);
  }

  function pauseInteractiveTicker() {
    if (!tickerRunning) return;
    tickerRunning = false;
    gsap.ticker.remove(stepInteractivePile);
  }

  function stopInteractivePile() {
    interactiveActive = false;
    pauseInteractiveTicker();
  }

  window.addEventListener(
    "pointermove",
    (e) => {
      if (!interactiveActive || !piledBodies.length) return;
      const nx = e.clientX;
      const ny = e.clientY;
      pointer.vx = pointer.active ? Math.max(-36, Math.min(36, nx - pointer.x)) : 0;
      pointer.vy = pointer.active ? Math.max(-36, Math.min(36, ny - pointer.y)) : 0;
      pointer.x = nx;
      pointer.y = ny;
      pointer.active = true;

      if (ny > height - 180) wakeInteractivePile();
    },
    { passive: true }
  );

  window.addEventListener("pointerleave", () => {
    pointer.active = false;
  });

  /**
   * @param {CharSample[]} chars
   * @returns {Promise<void>}
   */
  function runFallAndSpreadPile(chars) {
    return new Promise((resolve) => {
      syncCanvasSize();
      const count = Math.max(1, chars.length);
      const startTime = performance.now();

      const spreadSlots = Array.from({ length: count }, (_, i) => i);
      for (let i = count - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = spreadSlots[i];
        spreadSlots[i] = spreadSlots[j];
        spreadSlots[j] = tmp;
      }

      const margin = 8;
      const usableW = Math.max(40, width - margin * 2);
      const maxStackH = Math.min(28, Math.max(16, height * 0.032));

      /** @type {CharBody[]} */
      const bodies = chars.map((c, idx) => {
        const slotFrac = (spreadSlots[idx] + Math.random() * 0.85) / count;
        const targetX = margin + slotFrac * (usableW - c.w);
        const restY = height - c.h - 3 - Math.random() * maxStackH;

        const normY = Math.max(0, Math.min(1, c.ty / Math.max(1, height)));
        const fallDist = Math.max(80, restY - c.ty);
        const gravity = 0.62 + Math.random() * 0.24;
        const estFrames = Math.max(18, Math.sqrt((2 * fallDist) / gravity));
        const vx = (targetX - c.tx) / estFrames;

        return {
          ...c,
          x: c.tx,
          y: c.ty,
          restY,
          vx,
          vy: -(0.5 + Math.random() * 1.4),
          rot: 0,
          vrot: (Math.random() - 0.5) * 0.14,
          gravity,
          delay: (1 - normY) * 100 + Math.random() * 80,
          bounces: 0,
          asleep: false,
          alpha: 0.8,
        };
      });

      /**
       * @param {number} _time
       * @param {number} deltaTime
       */
      function tick(_time, deltaTime) {
        const elapsed = performance.now() - startTime;
        const dt = Math.min(28, deltaTime) / 16.6667;
        let active = 0;

        for (let i = 0; i < bodies.length; i++) {
          const b = bodies[i];
          if (b.asleep) continue;
          if (elapsed < b.delay) {
            active++;
            continue;
          }

          b.vy += b.gravity * dt;
          b.x += b.vx * dt;
          b.y += b.vy * dt;
          b.rot += b.vrot * dt;

          if (b.x < 4) {
            b.x = 4;
            b.vx = Math.abs(b.vx) * 0.45;
          } else if (b.x + b.w > width - 4) {
            b.x = width - 4 - b.w;
            b.vx = -Math.abs(b.vx) * 0.45;
          }

          if (b.y >= b.restY) {
            b.y = b.restY;
            if (b.bounces < 1 && Math.abs(b.vy) > 2.2) {
              b.vy = -b.vy * 0.26;
              b.vx *= 0.4;
              b.vrot *= 0.35;
              b.bounces++;
              active++;
            } else {
              b.vx = 0;
              b.vy = 0;
              b.vrot = 0;
              b.asleep = true;
            }
          } else {
            active++;
          }
        }

        drawBodiesFast(bodies);

        if (active === 0 || elapsed > 1000) {
          gsap.ticker.remove(tick);
          for (let i = 0; i < bodies.length; i++) {
            const b = bodies[i];
            if (!b.asleep) {
              b.y = b.restY;
              b.vx = 0;
              b.vy = 0;
              b.vrot = 0;
              b.asleep = true;
            }
          }
          piledBodies = bodies;
          drawBodiesFast(piledBodies);
          resolve();
        }
      }

      gsap.ticker.add(tick);
    });
  }

  /** @returns {Promise<void>} */
  function runPileReleaseDrop() {
    return new Promise((resolve) => {
      stopInteractivePile();
      if (!piledBodies.length) {
        clearCanvas();
        resolve();
        return;
      }

      const startTime = performance.now();
      const bodies = piledBodies.map((b) => ({
        ...b,
        vx: (Math.random() - 0.5) * 1.4,
        vy: 1.2 + Math.random() * 2.2,
        vrot: (Math.random() - 0.5) * 0.12,
        gravity: 1.1 + Math.random() * 0.3,
        delay: Math.random() * 65,
        gone: false,
      }));

      /**
       * @param {number} _time
       * @param {number} deltaTime
       */
      function tick(_time, deltaTime) {
        const elapsed = performance.now() - startTime;
        const dt = Math.min(28, deltaTime) / 16.6667;
        let active = 0;

        for (let i = 0; i < bodies.length; i++) {
          const b = bodies[i];
          if (b.gone) continue;
          if (elapsed < b.delay) {
            active++;
            continue;
          }

          b.vy += b.gravity * dt;
          b.x += b.vx * dt;
          b.y += b.vy * dt;
          b.rot += b.vrot * dt;

          if (b.y > height + 36) {
            b.gone = true;
            b.alpha = 0;
          } else {
            active++;
          }
        }

        drawBodiesFast(bodies);

        if (active === 0 || elapsed > 420) {
          gsap.ticker.remove(tick);
          piledBodies = [];
          clearCanvas();
          resolve();
        }
      }

      gsap.ticker.add(tick);
    });
  }

  /**
   * @param {CharSample[]} chars
   * @returns {Promise<void>}
   */
  function runSandRainParticles(chars) {
    return new Promise((resolve) => {
      syncCanvasSize();
      const state = { progress: 0 };

      const grains = chars.map((c) => {
        const normY = Math.max(0, Math.min(1, c.ty / Math.max(1, height)));
        const dropDist = Math.min(height * 0.72, Math.max(180, c.ty + 100)) + Math.random() * 110;
        const startAt = (1 - normY) * 0.22 + Math.random() * 0.18;
        const span = 0.42 + Math.random() * 0.2;
        return {
          ...c,
          x: c.tx,
          y: c.ty - dropDist,
          dropDist,
          driftX: (Math.random() - 0.5) * 24,
          startRot: (Math.random() - 0.5) * 0.36,
          rot: 0,
          startAt,
          span,
          alpha: 0,
        };
      });

      gsap.to(state, {
        progress: 1,
        duration: 0.72,
        ease: "none",
        onUpdate() {
          const p = state.progress;
          for (let i = 0; i < grains.length; i++) {
            const g = grains[i];
            const localT = (p - g.startAt) / g.span;
            if (localT <= 0 || localT >= 1) {
              g.alpha = 0;
              continue;
            }
            const inv = 1 - localT;
            const ease = 1 - inv * inv * inv;
            g.y = g.ty - g.dropDist * (1 - ease);
            g.x = g.tx + g.driftX * (1 - ease);
            g.rot = g.startRot * (1 - ease);
            const fadeIn = Math.min(1, localT * 4.5);
            const fadeOut = localT > 0.68 ? Math.max(0, 1 - (localT - 0.68) / 0.32) : 1;
            g.alpha = fadeIn * fadeOut * 0.85;
          }
          drawBodiesFast(grains);
        },
        onComplete() {
          clearCanvas();
          resolve();
        },
      });
    });
  }

  /** @param {() => void | Promise<void>} renderDetailFn */
  async function openDetail(renderDetailFn) {
    if (busy) return;
    busy = true;
    stopInteractivePile();
    onBeforeOpen?.();

    if (reduced.matches) {
      homeView.hidden = true;
      await renderDetailFn();
      detailView.hidden = false;
      window.scrollTo({ top: 0 });
      /** @type {HTMLElement | null} */ (detailView.querySelector("[data-back-btn]"))?.focus();
      busy = false;
      return;
    }

    const chars = sampleHalfCharacters();
    homeView.hidden = true;

    await renderDetailFn();
    detailView.hidden = false;
    window.scrollTo({ top: 0 });

    const detailBlocks = detailView.querySelectorAll(".detail-back, .detail-header, .detail-gallery, .detail-rows .cv-row");
    gsap.set(detailBlocks, { opacity: 0, y: 18 });

    const fallPromise = runFallAndSpreadPile(chars);

    gsap.to(detailBlocks, {
      opacity: 1,
      y: 0,
      duration: 0.56,
      stagger: 0.05,
      delay: 0.24,
      ease: "expo.out",
      clearProps: "transform,opacity",
    });

    await fallPromise;
    interactiveActive = true;
    /** @type {HTMLElement | null} */ (detailView.querySelector("[data-back-btn]"))?.focus();
    busy = false;
  }

  async function backToHome() {
    if (busy || detailView.hidden) return;
    busy = true;

    if (reduced.matches) {
      stopInteractivePile();
      detailView.hidden = true;
      piledBodies = [];
      clearCanvas();
      homeView.hidden = false;
      window.scrollTo({ top: 0 });
      busy = false;
      return;
    }

    await Promise.all([
      gsap.to(detailView, { opacity: 0, y: -12, duration: 0.26, ease: "power2.in" }),
      runPileReleaseDrop(),
    ]);

    detailView.hidden = true;
    gsap.set(detailView, { clearProps: "opacity,transform" });

    homeView.hidden = false;
    window.scrollTo({ top: 0 });

    const homeBlocks = homeView.querySelectorAll(".cv-header, .cv-section > .cv-heading, .cv-about, .cv-row, .cv-footer > .cv-heading");
    gsap.set(homeBlocks, { opacity: 0, y: 0 });
    const chars = sampleHalfCharacters();
    gsap.set(homeBlocks, { y: -14 });

    const rainPromise = runSandRainParticles(chars);

    const domTimeline = gsap.to(homeBlocks, {
      opacity: 1,
      y: 0,
      duration: 0.52,
      stagger: { each: 0.028, from: "end" },
      delay: 0.22,
      ease: "expo.out",
      clearProps: "transform,opacity",
    });

    await Promise.all([rainPromise, domTimeline.then()]);
    clearCanvas();
    busy = false;
  }

  syncCanvasSize();
  window.addEventListener("resize", syncCanvasSize);

  return {
    openDetail,
    backToHome,
    isDetailOpen: () => !detailView.hidden,
  };
}
