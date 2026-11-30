<script>
  /** @type {{ visible: boolean, caption: string, svg?: string, src?: string, isLogo?: boolean, previewEl?: HTMLElement }} */
  let { visible = false, caption = "", svg = "", src = "", isLogo = false, previewEl = $bindable() } = $props();
</script>

<div
  bind:this={previewEl}
  class="hover-preview"
  class:is-visible={visible}
  class:hover-preview--logo={isLogo}
  aria-hidden="true"
>
  <div class="hover-preview__media">
    {#if src}
      <img {src} alt="" loading="eager" decoding="async">
    {:else}
      {@html svg}
    {/if}
  </div>
  <p class="hover-preview__caption">{caption}</p>
</div>
