<script>
  import { onMount } from "svelte";
  import { initDotClockBg } from "../modules/dotClockBg.js";
  import { clockState, initTheme, setClockMode } from "../stores/clockMode.svelte.js";

  /** @type {{ initialMode?: "clock" | "error", initialCode?: string }} */
  let { initialMode = "clock", initialCode = "404" } = $props();

  /** @type {HTMLCanvasElement | undefined} */
  let canvasEl;
  /** @type {ReturnType<typeof initDotClockBg> | undefined} */
  let controller;

  onMount(() => {
    initTheme();
    if (initialMode === "error") {
      setClockMode("error", initialCode);
    }
    if (!canvasEl) return;
    controller = initDotClockBg(canvasEl);
    controller.setMode(clockState.mode, clockState.code);
    controller.setTheme(clockState.theme === "dark");
    return () => controller?.destroy();
  });

  $effect(() => {
    controller?.setMode(clockState.mode, clockState.code);
  });

  $effect(() => {
    controller?.setTheme(clockState.theme === "dark");
  });
</script>

<canvas bind:this={canvasEl} class="dot-clock-bg" aria-hidden="true"></canvas>
