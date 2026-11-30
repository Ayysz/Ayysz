<script>
  import { onDestroy } from "svelte";
  import { page } from "$app/state";
  import ErrorScreen from "$lib/components/ErrorScreen.svelte";
  import { setClockMode } from "$lib/stores/clockMode.svelte.js";

  let statusCode = $derived(
    page.status === 400 || page.status === 500 ? page.status : 404
  );

  $effect(() => {
    setClockMode("error", statusCode);
  });

  onDestroy(() => {
    setClockMode("clock");
  });
</script>

<ErrorScreen code={statusCode} attemptedPath={page.url.pathname} />
