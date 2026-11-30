<script>
  import { onMount } from "svelte";
  import "$lib/styles/tokens.css";
  import "$lib/styles/board.css";
  import DotClockBg from "$lib/components/DotClockBg.svelte";
  import { initTheme } from "$lib/stores/clockMode.svelte.js";

  let { children } = $props();

  onMount(() => {
    initTheme();
  });
</script>

<a class="skip-link" href="#main">Skip to content</a>
<DotClockBg />

<div class="cv-shell">
  {@render children()}
</div>
