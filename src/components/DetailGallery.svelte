<script>
  import { onMount } from "svelte";
  import { gsap } from "gsap";

  /**
   * @type {{ project: { title: string, diagramSvg?: string, gallery?: Array<{ caption?: string, svg?: string, src?: string, alt?: string }> } | null, baseUrl?: string }}
   */
  let { project = null, baseUrl = "/" } = $props();

  let prefix = $derived(baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`);

  /** @param {string | undefined} rawUrl */
  function resolveAssetUrl(rawUrl) {
    const url = String(rawUrl || "").trim();
    if (!url) return "";
    if (/^(?:https?:|data:|blob:)|^\/\//i.test(url)) return url;
    return `${prefix}${url.replace(/^\/+/, "")}`;
  }

  let activeIndex = $state(0);
  /** @type {HTMLElement | undefined} */
  let stageEl;

  let items = $derived.by(() => {
    if (!project) return [];
    if (Array.isArray(project.gallery) && project.gallery.length) return project.gallery;
    return [{ caption: project.title, svg: project.diagramSvg || "" }];
  });

  let hasMultiple = $derived(items.length > 1);
  let current = $derived(items[activeIndex] || items[0] || { caption: "", svg: "" });

  /** @param {number} nextIndex */
  export function selectSlide(nextIndex, animate = true) {
    if (!items.length) return;
    const target = (nextIndex + items.length) % items.length;
    if (target === activeIndex && animate) return;

    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!animate || reduced || !stageEl) {
      activeIndex = target;
      return;
    }

    gsap.to(stageEl, {
      opacity: 0,
      duration: 0.12,
      ease: "power1.in",
      onComplete: () => {
        activeIndex = target;
        if (stageEl) {
          gsap.to(stageEl, { opacity: 1, duration: 0.22, ease: "power2.out", clearProps: "opacity" });
        }
      },
    });
  }

  /** @param {number} delta */
  export function step(delta) {
    if (hasMultiple) selectSlide(activeIndex + delta, true);
  }

  $effect(() => {
    // Reset to slide 0 whenever project changes
    if (project) activeIndex = 0;
  });

  onMount(() => {
    const onKey = (/** @type {KeyboardEvent} */ e) => {
      if (!project || !hasMultiple) return;
      if (e.key === "ArrowLeft") step(-1);
      else if (e.key === "ArrowRight") step(1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
</script>

<div class="detail-gallery" data-detail-gallery>
  <div bind:this={stageEl} class="detail-media" data-gallery-stage>
    {#if current.src}
      <img src={resolveAssetUrl(current.src)} alt={current.alt || current.caption || project?.title || ""} loading="eager" decoding="async">
    {:else}
      {@html current.svg || ""}
    {/if}
  </div>

  {#if hasMultiple || current.caption}
    <div class="gallery-bar" data-gallery-bar>
      <p class="gallery-caption" data-gallery-caption>{current.caption || ""}</p>
      {#if hasMultiple}
        <div class="gallery-nav">
          <span class="gallery-counter" data-gallery-counter>{activeIndex + 1} / {items.length}</span>
          <button type="button" class="gallery-arrow" data-gallery-prev onclick={() => step(-1)} aria-label="Previous image">←</button>
          <button type="button" class="gallery-arrow" data-gallery-next onclick={() => step(1)} aria-label="Next image">→</button>
        </div>
      {/if}
    </div>
  {/if}

  {#if hasMultiple}
    <div class="gallery-thumbs" data-gallery-thumbs role="region" aria-label="Project gallery thumbnails">
      {#each items as item, idx}
        <button
          type="button"
          class="gallery-thumb"
          aria-label={`View image ${idx + 1}: ${item.caption || project?.title || ""}`}
          aria-current={idx === activeIndex ? "true" : "false"}
          onclick={() => selectSlide(idx, true)}
        >
          {#if item.src}
            <img src={resolveAssetUrl(item.src)} alt={item.alt || item.caption || ""} loading="lazy" decoding="async">
          {:else}
            {@html item.svg || ""}
          {/if}
        </button>
      {/each}
    </div>
  {/if}
</div>
