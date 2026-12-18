<script>
  import { onMount, tick } from "svelte";
  import { gsap } from "gsap";
  import { BOARD_DATA } from "../data/portfolio.js";
  import { initPageTransition } from "../modules/pageTransition.js";
  import { createSymbioteTransition } from "../modules/symbioteTransition.js";
  import { clockState, initTheme, setClockMode, setTheme } from "../stores/clockMode.svelte.js";
  import HoverPreview from "./HoverPreview.svelte";
  import DetailGallery from "./DetailGallery.svelte";
  import ErrorScreen from "./ErrorScreen.svelte";

  /** @type {{ baseUrl?: string }} */
  let { baseUrl = "/" } = $props();

  const { profile, experience, projects, education, contact } = BOARD_DATA;
  const projectMap = new Map(projects.map((/** @type {any} */ p) => [p.id, p]));
  const jobTitle = String(profile.role || "Portfolio").split("·")[0].trim();
  const homeTitle = `${profile.name} — ${jobTitle}`;
  let homeHref = $derived(baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`);

  /** @type {any} */
  let selectedProject = $state(null);
  /** @type {string | null} */
  let queryErrorCode = $state(null);
  let queryErrorPath = $state("/");
  let avatarFailed = $state(false);

  // Hover preview reactive state (shared for Work Experience, Side Projects, and Education)
  let previewVisible = $state(false);
  let previewCaption = $state("");
  let previewSvg = $state("");
  let previewSrc = $state("");
  let previewIsLogo = $state(false);
  /** @type {HTMLElement | undefined} */
  let previewEl = $state();

  /** @type {HTMLCanvasElement | undefined} */
  let physicsCanvas;
  /** @type {HTMLElement | undefined} */
  let homeView;
  /** @type {HTMLElement | undefined} */
  let detailView;
  /** @type {HTMLElement | undefined} */
  let backBtn;

  /** @type {ReturnType<typeof initPageTransition> | undefined} */
  let transition;
  /** @type {ReturnType<typeof createSymbioteTransition> | undefined} */
  let symbiote;
  /** @type {((x: number) => void) | undefined} */
  let moveX;
  /** @type {((y: number) => void) | undefined} */
  let moveY;
  /** @type {((r: number) => void) | undefined} */
  let moveRot;
  let lastPointerX = 0;

  /** @param {string} rawUrl */
  function resolveAssetUrl(rawUrl) {
    const url = String(rawUrl || "").trim();
    if (!url) return "";
    if (/^(?:https?:|data:|blob:)|^\/\//i.test(url)) return url;
    const clean = url.replace(/^\/+/, "");
    return `${homeHref}${clean}`;
  }

  /** @param {string} rawUrl */
  function resolveCvDownloadUrl(rawUrl) {
    const url = String(rawUrl || "").trim();
    if (!url) return "";
    const docMatch = url.match(/docs\.google\.com\/document\/d\/([a-zA-Z0-9_-]+)/);
    if (docMatch) return `https://docs.google.com/document/d/${docMatch[1]}/export?format=pdf`;
    const fileMatch = url.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
    if (fileMatch) return `https://drive.google.com/uc?export=download&id=${fileMatch[1]}`;
    const idMatch = url.match(/drive\.google\.com\/(?:open|uc)\?[^#]*id=([a-zA-Z0-9_-]+)/);
    if (idMatch) return `https://drive.google.com/uc?export=download&id=${idMatch[1]}`;
    return url;
  }

  const cvDownloadUrl = resolveCvDownloadUrl(profile.cvUrl);
  const cvFilename = `${profile.name.replace(/\s+/g, "_")}_CV.pdf`;

  function handleDownloadCv() {
    window.print();
  }

  /** @param {MouseEvent} e */
  function toggleTheme(e) {
    const btn = /** @type {HTMLElement | null} */ (e?.currentTarget || null);
    if (!symbiote) {
      setTheme(clockState.theme === "dark" ? "light" : "dark");
      return;
    }
    symbiote.toggle(btn, (isDark) => {
      setTheme(isDark ? "dark" : "light", { instant: true });
    });
  }

  /** @param {MouseEvent} e @param {boolean} immediate */
  function positionPreview(e, immediate = false) {
    if (!previewEl) return;
    const w = previewIsLogo ? 210 : 260;
    const h = previewIsLogo ? 140 : 166;
    const x = Math.min(window.innerWidth - w - 16, Math.max(16, e.clientX + 22));
    const y = Math.min(window.innerHeight - h - 16, Math.max(16, e.clientY - h * 0.45));
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (immediate || reduced) {
      gsap.set(previewEl, { x, y, rotation: 0 });
    } else {
      const vx = gsap.utils.clamp(-8, 8, (e.clientX - lastPointerX) * 0.22);
      moveX?.(x);
      moveY?.(y);
      moveRot?.(vx);
    }
    lastPointerX = e.clientX;
  }

  /** @param {string} projectId @param {PointerEvent} e */
  function handleRowEnter(projectId, e) {
    if (!matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    const proj = projectMap.get(projectId);
    if (!proj) return;
    previewIsLogo = false;
    previewSrc = resolveAssetUrl(proj.previewSrc || proj.gallery?.[0]?.src || "");
    previewSvg = proj.diagramSvg || "";
    previewCaption = `${proj.title} · ${proj.year}`;
    positionPreview(e, !previewVisible);
    previewVisible = true;
  }

  /** @param {{ period: string, title: string, location: string, logoUrl?: string, logoSvg?: string }} edu @param {PointerEvent} e */
  function handleEducationEnter(edu, e) {
    if (!matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    if (!edu.logoUrl && !edu.logoSvg) return;
    previewIsLogo = true;
    previewSrc = resolveAssetUrl(edu.logoUrl || "");
    previewSvg = edu.logoSvg || "";
    previewCaption = `${edu.location} · ${edu.period}`;
    positionPreview(e, !previewVisible);
    previewVisible = true;
  }

  /** @param {PointerEvent} e */
  function handleRowMove(e) {
    if (previewVisible) positionPreview(e, false);
  }

  function hidePreview() {
    if (!previewVisible) return;
    previewVisible = false;
    moveRot?.(0);
  }

  /** @param {string} projectId */
  async function openProject(projectId) {
    const proj = projectMap.get(projectId);
    if (!proj || !transition) return;
    await transition.openDetail(async () => {
      selectedProject = proj;
      await tick();
    });
  }

  function handleBack() {
    transition?.backToHome();
  }

  function recoverFromQueryError() {
    queryErrorCode = null;
    setClockMode("clock");
    document.title = homeTitle;
    history.pushState({}, "", homeHref);
    window.scrollTo({ top: 0 });
  }

  onMount(() => {
    initTheme();
    setClockMode("clock");

    if (previewEl) {
      moveX = gsap.quickTo(previewEl, "x", { duration: 0.28, ease: "power3.out" });
      moveY = gsap.quickTo(previewEl, "y", { duration: 0.28, ease: "power3.out" });
      moveRot = gsap.quickTo(previewEl, "rotation", { duration: 0.35, ease: "power3.out" });
    }

    symbiote = createSymbioteTransition();

    if (homeView && detailView && physicsCanvas) {
      transition = initPageTransition({
        homeView,
        detailView,
        physicsCanvas,
        onBeforeOpen: hidePreview,
      });
    }

    const checkQueryError = () => {
      const err = new URLSearchParams(window.location.search).get("error");
      if (err === "400" || err === "404" || err === "500") {
        queryErrorCode = err;
        queryErrorPath = `${window.location.pathname}${window.location.search}`;
        setClockMode("error", err);
      } else {
        queryErrorCode = null;
        setClockMode("clock");
        document.title = homeTitle;
      }
    };

    checkQueryError();
    window.addEventListener("popstate", checkQueryError);

    const onKeyDown = (/** @type {KeyboardEvent} */ e) => {
      if (e.key === "Escape" && transition?.isDetailOpen()) {
        e.preventDefault();
        transition.backToHome();
      }
    };
    window.addEventListener("keydown", onKeyDown);

    return () => {
      symbiote?.destroy();
      window.removeEventListener("popstate", checkQueryError);
      window.removeEventListener("keydown", onKeyDown);
    };
  });
</script>

<!-- High-DPI per-letter physics & sand-rain overlay canvas -->
<canvas bind:this={physicsCanvas} class="char-physics-canvas" aria-hidden="true"></canvas>

<!-- Floating hover preview image/logo card (desktop pointer-fine) -->
<HoverPreview
  bind:previewEl
  visible={previewVisible}
  caption={previewCaption}
  svg={previewSvg}
  src={previewSrc}
  isLogo={previewIsLogo}
/>

{#if queryErrorCode}
  <ErrorScreen
    code={queryErrorCode}
    attemptedPath={queryErrorPath}
    {baseUrl}
    onBackHome={recoverFromQueryError}
  />
{/if}

<!-- HOME VIEW -->
<div bind:this={homeView} class="cv-home" data-home-view hidden={Boolean(queryErrorCode)}>
  <header class="cv-header">
    <div class="cv-avatar" aria-hidden={!(profile.avatarUrl && !avatarFailed)}>
      {#if profile.avatarUrl && !avatarFailed}
        <img
          src={resolveAssetUrl(profile.avatarUrl)}
          alt={profile.name}
          decoding="async"
          onerror={() => { avatarFailed = true; }}
        >
      {:else}
        <svg viewBox="0 0 92 92" fill="none">
          <rect width="92" height="92" rx="46" fill="var(--pill-bg)"/>
          <circle cx="46" cy="36" r="14" stroke="var(--ink)" stroke-width="2" stroke-linecap="round"/>
          <path d="M24 76 C27 60, 65 60, 68 76" stroke="var(--ink)" stroke-width="2" stroke-linecap="round"/>
        </svg>
      {/if}
    </div>

    <div class="cv-identity">
      <h1 class="cv-name">{profile.name}</h1>
      <p class="cv-subtitle">{profile.role}</p>
      <div class="cv-header__pills">
        <a class="cv-pill" href="#contact">{profile.domain}</a>
        {#if cvDownloadUrl}
          <a
            class="cv-pill cv-pill--action"
            data-download-cv
            href={cvDownloadUrl}
            download={cvFilename}
            rel="noopener noreferrer"
          >
            <span>Download CV</span>
            <span aria-hidden="true">↓</span>
          </a>
        {:else}
          <button type="button" class="cv-pill cv-pill--action" data-download-cv onclick={handleDownloadCv}>
            <span>Download CV</span>
            <span aria-hidden="true">↓</span>
          </button>
        {/if}
        <button
          type="button"
          class="cv-pill cv-pill--action"
          data-theme-toggle
          aria-pressed={clockState.theme === "dark"}
          aria-label="Toggle dark mode"
          onclick={toggleTheme}
        >
          <span class="theme-icon" aria-hidden="true">
            {#if clockState.theme === "dark"}
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <circle cx="12" cy="12" r="4"/>
                <path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32l1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41m11.32-11.32l1.41-1.41"/>
              </svg>
            {:else}
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M21 12.79A9 9 0 1 1 11.21 3a7 7 0 0 0 9.79 9.79z"/>
              </svg>
            {/if}
          </span>
          <span>{clockState.theme === "dark" ? "Light" : "Dark"}</span>
        </button>
      </div>
    </div>
  </header>

  <main id="main" tabindex="-1" class="cv-main">
    <section class="cv-section" aria-labelledby="sec-about">
      <h2 id="sec-about" class="cv-heading">About</h2>
      <p class="cv-about">{profile.bio}</p>
    </section>

    <section class="cv-section" aria-labelledby="sec-work">
      <h2 id="sec-work" class="cv-heading">Work Experience</h2>
      <div class="cv-rows">
        {#each experience as item}
          <div
            class="cv-row"
            role="presentation"
            onpointerenter={(e) => handleRowEnter(item.projectId, e)}
            onpointermove={handleRowMove}
            onpointerleave={hidePreview}
          >
            <span class="cv-row__left">{item.period}</span>
            <div class="cv-row__right">
              <button type="button" class="cv-entry-link" onclick={() => openProject(item.projectId)}>
                <span>{item.title}</span>
                <span class="cv-arrow" aria-hidden="true">↗</span>
              </button>
              <p class="cv-entry-sub">{item.location}</p>
            </div>
          </div>
        {/each}
      </div>
    </section>

    <section class="cv-section" aria-labelledby="sec-projects">
      <h2 id="sec-projects" class="cv-heading">Side Projects</h2>
      <div class="cv-rows">
        {#each projects as proj}
          <div
            class="cv-row"
            role="presentation"
            onpointerenter={(e) => handleRowEnter(proj.id, e)}
            onpointermove={handleRowMove}
            onpointerleave={hidePreview}
          >
            <span class="cv-row__left">{proj.year}</span>
            <div class="cv-row__right">
              <button type="button" class="cv-entry-link" onclick={() => openProject(proj.id)}>
                <span>{proj.title}</span>
                <span class="cv-arrow" aria-hidden="true">↗</span>
              </button>
              <p class="cv-entry-sub">{proj.summary}</p>
            </div>
          </div>
        {/each}
      </div>
    </section>

    <section class="cv-section" aria-labelledby="sec-edu">
      <h2 id="sec-edu" class="cv-heading">Education</h2>
      <div class="cv-rows">
        {#each education as edu}
          <div
            class="cv-row"
            role="presentation"
            onpointerenter={(e) => handleEducationEnter(edu, e)}
            onpointermove={handleRowMove}
            onpointerleave={hidePreview}
          >
            <span class="cv-row__left">{edu.period}</span>
            <div class="cv-row__right">
              <p class="cv-entry-link" style="cursor: default;">{edu.title}</p>
              <p class="cv-entry-sub">{edu.location}</p>
            </div>
          </div>
        {/each}
      </div>
    </section>
  </main>

  <footer id="contact" class="cv-footer" aria-labelledby="sec-contact">
    <h2 id="sec-contact" class="cv-heading">Contact</h2>
    <div class="cv-rows cv-rows--tight">
      {#each contact as item}
        <div class="cv-row">
          <span class="cv-row__left">{item.label}</span>
          <div class="cv-row__right">
            <a
              class="cv-entry-link"
              href={item.href}
              target={item.href.startsWith("mailto:") ? undefined : "_blank"}
              rel={item.href.startsWith("mailto:") ? undefined : "noopener noreferrer"}
            >
              <span>{item.value}</span>
              <span class="cv-arrow" aria-hidden="true">↗</span>
            </a>
          </div>
        </div>
      {/each}
    </div>
  </footer>
</div>

<!-- CLEAN IN-PAGE PROJECT DETAIL VIEW (Replaces Home after Physics Fall) -->
<article bind:this={detailView} class="cv-detail" data-detail-view hidden aria-labelledby="detail-title">
  <button bind:this={backBtn} type="button" class="detail-back" data-back-btn onclick={handleBack}>
    <span aria-hidden="true">←</span>
    <span>Back</span>
  </button>

  {#if selectedProject}
    <header class="detail-header">
      <p class="detail-kicker">{selectedProject.index}</p>
      <h1 id="detail-title" class="detail-title">{selectedProject.title}</h1>
      <p class="detail-summary">{selectedProject.summary}</p>
    </header>

    <DetailGallery project={selectedProject} {baseUrl} />

    <div class="cv-rows detail-rows">
      <div class="cv-row">
        <span class="cv-row__left">Challenge</span>
        <div class="cv-row__right">
          <p class="cv-entry-sub">{selectedProject.problem}</p>
        </div>
      </div>
      <div class="cv-row">
        <span class="cv-row__left">Architecture</span>
        <div class="cv-row__right">
          <p class="cv-entry-sub">{selectedProject.architecture}</p>
        </div>
      </div>
      <div class="cv-row">
        <span class="cv-row__left">Outcome</span>
        <div class="cv-row__right">
          <p class="cv-entry-sub">{selectedProject.outcome}</p>
        </div>
      </div>
      <div class="cv-row">
        <span class="cv-row__left">Stack</span>
        <div class="cv-row__right">
          <div class="stack-pills">
            {#each selectedProject.stack as tech}
              <span class="stack-pill">{tech}</span>
            {/each}
          </div>
        </div>
      </div>
    </div>
  {/if}
</article>
