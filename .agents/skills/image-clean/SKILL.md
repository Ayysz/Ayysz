---
name: image-clean
description: >-
  Generate clean ReadCV-style minimalist 2D technical diagrams, metric charts,
  project gallery visuals, university crests, or image prompts matching this
  portfolio's ink aesthetic. Also triggered by the /image-clean slash command.
---

# `/image-clean` — ReadCV Minimalist Portfolio Visuals

Use this project skill when the user runs `/image-clean <topic>` or asks to generate prompts, SVGs, diagrams, or images for `Profile`, `Projects`, `Gallery`, or `Education` so every asset matches the portfolio's clean engineering-whiteboard theme.

## 1. Visual Design System (Non-Negotiable)

Match `src/styles/board.css` and `src/data/portfolio.js` exactly:

- **Aesthetic**: Flat 2D Swiss technical schematic / ReadCV minimalist whiteboard diagram. Crisp, airy, zero clutter.
- **Background**: Pure solid white `#ffffff` (or transparent background for standalone `.svg` / `.png`). Never draw paper grain, dot-matrix textures, device frames, browser windows, or card borders inside the image—`.detail-media` and `.hover-preview__media` already render the card container and backdrop.
- **Linework & Geometry**:
  - Uniform `2px` outlines, rounded rectangle nodes (`rx="8"`), crisp directional arrows.
  - Optional `1.5px` dashed strokes (`4 3`) strictly for external boundaries, legacy systems, or cutover markers.
  - **20%–25% empty margin** on all sides so CSS `object-fit: cover` (`16:8` / `16:9`) never clips labels or arrowheads.
- **Strict Ink Palette**:
  - `#181c24` — Primary ink (main nodes, labels, borders)
  - `#1e56d9` — Royal blue (active data bus, primary pipeline, chart line)
  - `#197b52` — Emerald green (cache, parity, healthy target metric)
  - `#c93628` — Signal red (cutover marker, critical write path, warning threshold)
  - `#6d6d6d` / `#d5d8de` — Muted slate (baseline labels, axes, subtle gridlines)
- **Typography**: `IBM Plex Mono` (or clean geometric monospace), `9.5px–11px` visual scale, max 2–4 words per label. No paragraphs or marketing copy inside graphics.
- **Hard Negative Rules**: NO 3D, NO isometric tilt, NO gradients, NO drop shadows, NO neon glow, NO glassmorphism, NO photorealistic textures.

## 2. Target Aspect Ratios by Portfolio Slot

| Sheet Column | Container Ratio | Fit Mode | Recommended Dimensions / ViewBox |
| :--- | :--- | :--- | :--- |
| `Gallery.imageUrl` | `16:8` (`2:1`) | `cover` | `1600×800px` or `viewBox="0 0 420 200"` |
| `Projects.imageUrl` | `16:9` | `cover` | `1280×720px` (or `16:8` shared with slide 01) |
| `Education.logoUrl` | `16:10` | `contain` | `800×500px` or `viewBox="0 0 180 100"` |

## 3. Execution Workflow when Triggered (`/image-clean`)

1. **Identify Intent & Target Slot**:
   - Check what the user asked after `/image-clean` (e.g., architecture topology, before/after latency chart, canary rollout flow, university crest, or prompt only).
   - Default to `Gallery` (`16:8` / `2:1`) unless a hover preview (`16:9`) or `Education` crest (`16:10`) is requested.
2. **Choose Cleanest Output Format**:
   - **If user asks for a prompt**: Output a tailored ready-to-paste image prompt filling `[SUBJECT]` into the template in Section 4, plus the negative prompt.
   - **If user asks for crisp technical diagrams/charts/logos**:
     - Generate a clean standalone **SVG** (strictly following the palette, `IBM Plex Mono`, `rx="8"`, centered composition with 20%+ margin) — **OR** invoke `image-generator` with the prompt below if they want a rendered `.png` ready for Google Drive upload (note: for box/arrow diagrams with exact English labels, SVG or `image-generator` reviewed visually prevents text garbling).
   - **Keep repo clean**: Never commit generated preview/temporary images into `src/` or `public/sheets-media/` unless explicitly asked. Save temporary exports in `<Artifact Directory Path>/scratch/` or deliver SVG/prompt directly for Google Drive → Google Sheets workflow (`scripts/sync-sheets.mjs` bundles Drive `.svg`/`.png`/`.webp`/`.jpg` automatically at build time into `dist/sheets-media/`).

## 4. Reusable Image Prompt Templates

### Template A — Diagram / System Architecture / Metric Chart (`2:1`)
> Minimalist 2D technical vector diagram of [SUBJECT], ReadCV aesthetic on a pure solid flat white #ffffff background, crisp uniform 2px rounded rectangular outlines and clean directional arrows, strict 4-color technical ink palette using only deep charcoal #181c24, royal blue #1e56d9, emerald green #197b52, and signal red #c93628, short centered IBM Plex Mono monospace labels, ultra-clean architectural schematic style, wide 2:1 horizontal composition with generous 25% empty whitespace margin on all sides. Flat 2D vector, zero gradients, zero 3D, zero drop shadows, zero device mockups, no background texture or dots.

### Template B — University / Organization Crest (`16:10`)
> Minimalist 2D monochrome-and-cobalt geometric crest emblem for [INSTITUTION NAME], centered on a pure solid flat white #ffffff 16:10 canvas with generous whitespace padding, thin uniform 2px crisp linework in #181c24 with a single royal blue #1e56d9 accent, small clean IBM Plex Mono label centered underneath, flat Swiss stationery stamp aesthetic. Zero gradients, zero 3D bevels, zero shadows, no background texture.
