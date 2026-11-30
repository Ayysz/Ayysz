<script>
  import "$lib/styles/tokens.css";
  import "$lib/styles/board.css";
  import DotClockBg from "$lib/components/DotClockBg.svelte";

  let { children } = $props();
</script>

<a class="skip-link" href="#main">Skip to content</a>
<DotClockBg />

<div class="cv-shell">
  {@render children()}
</div>
