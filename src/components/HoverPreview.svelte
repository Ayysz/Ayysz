<script>
  /**
   * @type {{
   *   visible: boolean,
   *   caption: string,
   *   svg?: string,
   *   src?: string,
   *   isLogo?: boolean,
   *   linkPreview?: {
   *     kind: "github" | "linkedin",
   *     title: string,
   *     description: string,
   *     domain: string,
   *     avatarSrc?: string,
   *     ogImageSrc?: string
   *   } | null,
   *   charmPreview?: {
   *     kind: "email" | "university" | "school" | "logo",
   *     src?: string
   *   } | null,
   *   previewEl?: HTMLElement,
   *   charmEl?: HTMLElement | SVGSVGElement
   * }}
   */
  let {
    visible = false,
    caption = "",
    svg = "",
    src = "",
    isLogo = false,
    linkPreview = null,
    charmPreview = null,
    previewEl = $bindable(),
    charmEl = $bindable(),
  } = $props();
</script>

<div
  bind:this={previewEl}
  class="hover-preview"
  class:is-visible={visible}
  class:hover-preview--logo={isLogo && !linkPreview && !charmPreview}
  class:hover-preview--link={Boolean(linkPreview)}
  class:hover-preview--charm={Boolean(charmPreview)}
  aria-hidden="true"
>
  {#if linkPreview}
    {#if linkPreview.ogImageSrc}
      <div class="link-preview__banner">
        <img src={linkPreview.ogImageSrc} alt="" loading="eager" decoding="async">
      </div>
    {/if}
    <div class="link-preview__card" data-kind={linkPreview.kind}>
      {#if linkPreview.avatarSrc}
        <img class="link-preview__thumb" src={linkPreview.avatarSrc} alt="" loading="eager" decoding="async">
      {/if}
      <div class="link-preview__meta">
        <p class="link-preview__title">{linkPreview.title}</p>
        <p class="link-preview__desc">{linkPreview.description}</p>
        <p class="link-preview__domain">{linkPreview.domain}</p>
      </div>
    </div>
  {:else if charmPreview}
    {#if charmPreview.kind === "logo" && charmPreview.src}
      <div bind:this={charmEl} class="charm-keychain charm-keychain--logo">
        <svg class="charm-keychain__ring" viewBox="0 0 20 12" fill="none" aria-hidden="true">
          <circle cx="10" cy="4.2" r="3" stroke="currentColor" stroke-width="1.5" />
          <path d="M10 7.2V11.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
        </svg>
        <img class="charm-keychain__img" src={charmPreview.src} alt="" loading="eager" decoding="async">
      </div>
    {:else if charmPreview.kind === "university"}
      <svg bind:this={charmEl} class="charm-keychain charm-keychain--svg" viewBox="0 0 44 44" fill="none">
        <circle cx="22" cy="5.5" r="3.2" stroke="currentColor" stroke-width="1.6" />
        <path d="M22 8.7V13.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
        <!-- Mortarboard cap -->
        <path
          d="M22 13.5L5.5 21L22 28.5L38.5 21L22 13.5Z"
          fill="var(--surface)"
          stroke="currentColor"
          stroke-width="1.8"
          stroke-linejoin="round"
        />
        <path
          d="M12.5 24.5V32.5C12.5 34.8 16.8 37 22 37C27.2 37 31.5 34.8 31.5 32.5V24.5"
          fill="var(--surface)"
          stroke="currentColor"
          stroke-width="1.8"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
        <path
          d="M35.5 22.5V31.5"
          stroke="currentColor"
          stroke-width="1.6"
          stroke-linecap="round"
        />
        <circle cx="35.5" cy="32.5" r="1.4" fill="currentColor" />
      </svg>
    {:else if charmPreview.kind === "school"}
      <svg bind:this={charmEl} class="charm-keychain charm-keychain--svg" viewBox="0 0 44 44" fill="none">
        <circle cx="22" cy="5.5" r="3.2" stroke="currentColor" stroke-width="1.6" />
        <path d="M22 8.7V13" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
        <!-- Open book / engineering notebook -->
        <path
          d="M6.5 15.5C6.5 14.4 7.4 13.5 8.5 13.5H17C19.8 13.5 22 15.2 22 17.5V36C22 34.3 19.8 33 17 33H8.5C7.4 33 6.5 32.1 6.5 31V15.5Z"
          fill="var(--surface)"
          stroke="currentColor"
          stroke-width="1.8"
          stroke-linejoin="round"
        />
        <path
          d="M37.5 15.5C37.5 14.4 36.6 13.5 35.5 13.5H27C24.2 13.5 22 15.2 22 17.5V36C22 34.3 24.2 33 27 33H35.5C36.6 33 37.5 32.1 37.5 31V15.5Z"
          fill="var(--surface)"
          stroke="currentColor"
          stroke-width="1.8"
          stroke-linejoin="round"
        />
        <path
          d="M11 20H17.5M11 25H16.5M26.5 20H33M27.5 25H33"
          stroke="currentColor"
          stroke-opacity="0.4"
          stroke-width="1.5"
          stroke-linecap="round"
        />
      </svg>
    {:else}
      <svg bind:this={charmEl} class="charm-keychain charm-keychain--svg" viewBox="0 0 44 42" fill="none">
        <circle cx="22" cy="5.5" r="3.2" stroke="currentColor" stroke-width="1.6" />
        <path d="M22 8.7V13" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
        <rect
          x="5"
          y="13"
          width="34"
          height="24"
          rx="4.5"
          fill="var(--surface)"
          stroke="currentColor"
          stroke-width="1.8"
        />
        <path
          d="M7.5 16.5L20.5 26C21.4 26.65 22.6 26.65 23.5 26L36.5 16.5"
          stroke="currentColor"
          stroke-width="1.8"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
        <path
          d="M15.5 26.5L8.5 33.5M28.5 26.5L35.5 33.5"
          stroke="currentColor"
          stroke-opacity="0.35"
          stroke-width="1.4"
          stroke-linecap="round"
        />
      </svg>
    {/if}
  {:else}
    <div class="hover-preview__media">
      {#if src}
        <img {src} alt="" loading="eager" decoding="async">
      {:else}
        {@html svg}
      {/if}
    </div>
    <p class="hover-preview__caption">{caption}</p>
  {/if}
</div>
