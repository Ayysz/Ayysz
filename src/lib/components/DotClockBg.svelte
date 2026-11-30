<script>
  import { onMount } from "svelte";
  import { initDotClockBg } from "$lib/modules/dotClockBg.js";
  import { clockState } from "$lib/stores/clockMode.svelte.js";

  /** @type {HTMLCanvasElement | undefined} */
  let canvasEl;
  /** @type {ReturnType<typeof initDotClockBg> | undefined} */
  let controller;

  onMount(() => {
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
