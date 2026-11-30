<script>
  import { onMount } from "svelte";
  import { gsap } from "gsap";
  import { setClockMode } from "../stores/clockMode.svelte.js";

  /** @type {{ code?: number | string, attemptedPath?: string, baseUrl?: string, onBackHome?: () => void }} */
  let { code = 404, attemptedPath = "", baseUrl = "/", onBackHome } = $props();

  const ERROR_COPY = /** @type {Record<string, { code: string, label: string, title: string, desc: string, highlight: string, tail: string }>} */ ({
    "400": {
      code: "400",
      label: "Bad Request",
      title: "That request couldn't be understood.",
      desc: "The path you entered contains",
      highlight: "malformed URL or parameters",
      tail: ". Head back to the main portfolio to continue browsing.",
    },
    "404": {
      code: "404",
      label: "Page Not Found",
      title: "This page doesn't exist.",
      desc: "The link you followed may be",
      highlight: "mistyped or moved",
      tail: ". Everything else is organized back on the main page.",
    },
    "500": {
      code: "500",
      label: "Server Error",
      title: "Something went wrong on our side.",
      desc: "An",
      highlight: "unexpected runtime issue",
      tail: " occurred while loading this view. Try returning home or reloading.",
    },
  });

  let spec = $derived(ERROR_COPY[String(code)] || ERROR_COPY["404"]);
  let displayPath = $state("");
  let homeHref = $derived(baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`);
  /** @type {HTMLElement | undefined} */
  let sectionEl;

  onMount(() => {
    displayPath = attemptedPath || `${window.location.pathname}${window.location.search}`;
    setClockMode("error", spec.code);
    document.title = `${spec.code} — ${spec.label}`;

    if (matchMedia("(prefers-reduced-motion: reduce)").matches || !sectionEl) return;
    const parts = sectionEl.querySelectorAll(".error-kicker, .error-title, .error-desc, .error-route-line, .error-actions");
    gsap.fromTo(
      parts,
      { opacity: 0, y: 12 },
      { opacity: 1, y: 0, duration: 0.44, stagger: 0.05, ease: "expo.out", clearProps: "transform,opacity" }
    );
  });
</script>

<section bind:this={sectionEl} class="cv-error" data-error-view data-code={spec.code} aria-labelledby="error-title">
  <div class="error-dot-spacer" aria-hidden="true"></div>

  <p class="error-kicker">
    <span class="error-dot-indicator" aria-hidden="true"></span>
    <span class="error-code-pill" data-error-code>{spec.code}</span>
    <span data-error-label>{spec.label}</span>
  </p>

  <h1 id="error-title" class="error-title" data-error-title>{spec.title}</h1>
  <p class="error-desc" data-error-desc>
    {spec.desc} <mark class="err-mark">{spec.highlight}</mark>{spec.tail}
  </p>

  <p class="error-route-line">
    <span class="error-meta-key">Requested</span>
    <code class="error-route-code" data-error-path>{displayPath || "/unknown"}</code>
  </p>

  <div class="error-actions">
    {#if onBackHome}
      <button type="button" class="send-btn" data-error-home onclick={onBackHome}>← Back to Portfolio</button>
    {:else}
      <a class="send-btn" data-error-home href={homeHref}>← Back to Portfolio</a>
    {/if}
  </div>
</section>
