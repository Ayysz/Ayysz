<script>
  /** @type {{ visible: boolean, caption: string, svg: string, previewEl?: HTMLElement }} */
  let { visible = false, caption = "", svg = "", previewEl = $bindable() } = $props();
</script>

<div bind:this={previewEl} class="hover-preview" class:is-visible={visible} aria-hidden="true">
  <div class="hover-preview__media">
    {@html svg}
  </div>
  <p class="hover-preview__caption">{caption}</p>
</div>
