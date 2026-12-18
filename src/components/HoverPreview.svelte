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
   *   emailPreview?: {
   *     address: string
   *   } | null,
   *   previewEl?: HTMLElement,
   *   emailCharmEl?: SVGSVGElement
   * }}
   */
  let {
    visible = false,
    caption = "",
    svg = "",
    src = "",
    isLogo = false,
    linkPreview = null,
    emailPreview = null,
    previewEl = $bindable(),
    emailCharmEl = $bindable(),
  } = $props();
</script>

<div
  bind:this={previewEl}
  class="hover-preview"
  class:is-visible={visible}
  class:hover-preview--logo={isLogo && !linkPreview && !emailPreview}
  class:hover-preview--link={Boolean(linkPreview)}
  class:hover-preview--email={Boolean(emailPreview)}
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
  {:else if emailPreview}
    <svg bind:this={emailCharmEl} class="email-keychain__svg" viewBox="0 0 44 42" fill="none">
      <!-- Top keychain jump ring & clasp -->
      <circle cx="22" cy="5.5" r="3.2" stroke="currentColor" stroke-width="1.6" />
      <path d="M22 8.7V13" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
      <!-- Compact envelope charm body -->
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
