#!/usr/bin/env python3
"""
Generate portfolio design-system stylized education logos from raw source crests.

Reads source images from `assets/edu-raw/` and outputs clean 256x256 transparent PNGs
into `public/edu-logos/` preserving each institution's authentic colors while
harmonizing harsh RGB primaries into the portfolio's warm, editorial ReadCV ink tone.

Designed to run automatically during `npm run build` / GitHub Actions CI using Pillow.
"""

import colorsys
from collections import deque
from pathlib import Path
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / "assets" / "edu-raw"
OUT_DIR = ROOT / "public" / "edu-logos"
OUT_SIZE = 256
PADDING_RATIO = 0.08

# Warm editorial palette anchors matching porto-interactive tokens
WARM_INK = (26, 25, 29)        # Warm charcoal ink for text & dark outlines
WARM_PAPER = (250, 248, 243)   # #faf8f3 warm off-white paper tint


def lerp(a: float, b: float, t: float) -> float:
    return a + (b - a) * max(0.0, min(1.0, t))


def strip_outer_white_bg(img: Image.Image, threshold: int = 236) -> Image.Image:
    """Flood-fill near-white background from the image perimeter without erasing interior whites."""
    rgba = img.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()
    visited = bytearray(w * h)
    q = deque()

    def is_bg_candidate(x: int, y: int) -> bool:
        r, g, b, a = px[x, y]
        if a < 16:
            return True
        return r >= threshold and g >= threshold and b >= threshold and max(r, g, b) - min(r, g, b) <= 22

    for x in range(w):
        for y in (0, h - 1):
            if is_bg_candidate(x, y):
                visited[y * w + x] = 1
                q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            idx = y * w + x
            if not visited[idx] and is_bg_candidate(x, y):
                visited[idx] = 1
                q.append((x, y))

    while q:
        cx, cy = q.popleft()
        px[cx, cy] = (255, 255, 255, 0)
        for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
            if 0 <= nx < w and 0 <= ny < h:
                idx = ny * w + nx
                if not visited[idx] and is_bg_candidate(nx, ny):
                    visited[idx] = 1
                    q.append((nx, ny))

    return rgba


def harmonize_warm_pixel(r: int, g: int, b: int) -> tuple:
    """
    Preserve authentic crest hue while softening neon saturation and warming
    whites/blacks/midtones to match the portfolio's warm editorial design system.
    """
    rf, gf, bf = r / 255.0, g / 255.0, b / 255.0
    h, l, s = colorsys.rgb_to_hls(rf, gf, bf)

    # Neutral whites -> warm archival paper
    if s < 0.08 and l > 0.86:
        t = (l - 0.86) / 0.14
        return (
            int(round(lerp(228, WARM_PAPER[0], t))),
            int(round(lerp(225, WARM_PAPER[1], t))),
            int(round(lerp(219, WARM_PAPER[2], t))),
        )

    # Deep blacks -> warm charcoal ink
    if l < 0.15 and s < 0.35:
        t = l / 0.15
        return (
            int(round(lerp(WARM_INK[0], 46, t))),
            int(round(lerp(WARM_INK[1], 44, t))),
            int(round(lerp(WARM_INK[2], 48, t))),
        )

    # Soften harsh primary saturation while keeping colors distinct & recognizable
    s_warm = (s ** 0.88) * 0.60
    # Slightly lift ultra-dark chromatic fills (e.g. deep navy) & calm bright neon yellows
    l_warm = 0.14 + l * 0.76

    # Gentle hue warmth: pull pure electric blues slightly toward warm slate-cobalt
    if 0.56 <= h <= 0.70:
        h = lerp(h, 0.62, 0.25)

    wr, wg, wb = colorsys.hls_to_rgb(h, l_warm, s_warm)

    # Apply subtle 8% warm paper glaze & warm white-point balance
    nr = lerp(wr * 255.0, WARM_PAPER[0], 0.08) * 1.00
    ng = lerp(wg * 255.0, WARM_PAPER[1], 0.08) * 0.985
    nb = lerp(wb * 255.0, WARM_PAPER[2], 0.08) * 0.94

    return (
        max(0, min(255, int(round(nr)))),
        max(0, min(255, int(round(ng)))),
        max(0, min(255, int(round(nb)))),
    )


def stylize_to_warm_portfolio(src_path: Path, out_path: Path) -> None:
    raw = Image.open(src_path)
    cutout = strip_outer_white_bg(raw)

    bbox = cutout.getbbox()
    if not bbox:
        raise ValueError(f"Empty transparent image for {src_path}")
    cropped = cutout.crop(bbox)

    # 2x supersampled canvas for crisp typography & edge anti-aliasing
    work_size = OUT_SIZE * 2
    cw, ch = cropped.size
    inner_max = int(round(work_size * (1.0 - PADDING_RATIO * 2)))
    scale = min(inner_max / cw, inner_max / ch)
    tw = max(1, int(round(cw * scale)))
    th = max(1, int(round(ch * scale)))
    resized = cropped.resize((tw, th), Image.Resampling.LANCZOS)

    canvas = Image.new("RGBA", (work_size, work_size), (255, 255, 255, 0))
    ox = (work_size - tw) // 2
    oy = (work_size - th) // 2
    canvas.paste(resized, (ox, oy), resized)

    alpha = canvas.getchannel("A")
    white_comp = Image.new("RGB", (work_size, work_size), (255, 255, 255))
    white_comp.paste(canvas, (0, 0), alpha)

    # Mild sharpen for small emblem lettering without adding halos
    sharp_rgb = white_comp.filter(ImageFilter.UnsharpMask(radius=1.1, percent=105, threshold=4))

    rgb_px = sharp_rgb.load()
    alpha_px = alpha.load()

    work_out = Image.new("RGBA", (work_size, work_size), (255, 255, 255, 0))
    out_px = work_out.load()

    # Cache color mapping per RGB tuple for speed
    palette_cache = {}
    for y in range(work_size):
        for x in range(work_size):
            a = alpha_px[x, y]
            if a < 8:
                continue
            key = rgb_px[x, y]
            mapped = palette_cache.get(key)
            if mapped is None:
                mapped = harmonize_warm_pixel(key[0], key[1], key[2])
                palette_cache[key] = mapped
            out_px[x, y] = (mapped[0], mapped[1], mapped[2], a)

    final_img = work_out.resize((OUT_SIZE, OUT_SIZE), Image.Resampling.LANCZOS)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    final_img.save(out_path, format="PNG", optimize=True)


def main() -> None:
    if not RAW_DIR.exists():
        print(f"[edu-logos] Source directory not found: {RAW_DIR}")
        return

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    sources = sorted(
        p for p in RAW_DIR.iterdir()
        if p.is_file() and p.suffix.lower() in {".png", ".jpg", ".jpeg", ".webp"}
    )
    if not sources:
        print(f"[edu-logos] No raw logo files found in {RAW_DIR}")
        return

    for src in sources:
        out_path = OUT_DIR / f"{src.stem}.png"
        stylize_to_warm_portfolio(src, out_path)
        size_kb = out_path.stat().st_size / 1024.0
        print(f"[edu-logos] Generated {out_path.relative_to(ROOT)} ({OUT_SIZE}x{OUT_SIZE}, {size_kb:.1f} KB)")


if __name__ == "__main__":
    main()
