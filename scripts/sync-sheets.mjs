/**
 * Fetches portfolio content from a published/shared Google Sheet (CSV export per tab)
 * and writes src/data/sheets.json before Astro builds.
 *
 * Usage:
 *   GOOGLE_SHEET_ID=your_sheet_id node scripts/sync-sheets.mjs
 */
import fs from "node:fs/promises";
import path from "node:path";

const SHEET_ID = (process.env.GOOGLE_SHEET_ID || "").trim();
const OUT_PATH = path.resolve("src/data/sheets.json");
const MEDIA_DIR = path.resolve("public/sheets-media");

/** @type {Map<string, Promise<string>>} */
const mediaCache = new Map();

/**
 * Extract a Google Drive file ID from common share/view/thumbnail URL formats.
 * @param {string} rawUrl
 */
function extractDriveFileId(rawUrl) {
  const url = String(rawUrl || "").trim();
  if (!url) return "";

  const patterns = [
    /drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/,
    /drive\.google\.com\/(?:open|uc|thumbnail)\?[^#]*\bid=([a-zA-Z0-9_-]+)/,
    /drive\.usercontent\.google\.com\/download\?[^#]*\bid=([a-zA-Z0-9_-]+)/,
    /lh3\.googleusercontent\.com\/d\/([a-zA-Z0-9_-]+)/,
  ];

  for (const re of patterns) {
    const m = url.match(re);
    if (m?.[1]) return m[1];
  }
  return "";
}

/**
 * Detect image extension from binary magic bytes or HTTP Content-Type header.
 * Returns "" if the payload looks like HTML/text error instead of an image.
 * @param {Uint8Array} bytes
 * @param {string} contentType
 */
function detectImageExtension(bytes, contentType) {
  if (!bytes || bytes.length < 4) return "";

  // PNG
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "png";
  // JPEG
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpg";
  // GIF
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) return "gif";
  // WEBP (RIFF....WEBP)
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  ) {
    return "webp";
  }
  // AVIF (....ftypavif / ftypavis)
  if (
    bytes.length >= 12 &&
    bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70
  ) {
    const brand = String.fromCharCode(...bytes.slice(8, 12));
    if (brand === "avif" || brand === "avis") return "avif";
  }
  // ICO
  if (bytes[0] === 0x00 && bytes[1] === 0x00 && bytes[2] === 0x01 && bytes[3] === 0x00) return "ico";

  // Check text head for HTML error page vs inline SVG
  const headText = Buffer.from(bytes.slice(0, 256)).toString("utf8").trimStart();
  if (/^(?:<!doctype\s+html|<html|<head|<body)/i.test(headText)) return "";
  if (/^(?:<\?xml[^>]*>\s*)?(?:<!doctype\s+svg[^>]*>\s*)?<svg[\s>]/i.test(headText)) return "svg";

  const ct = String(contentType || "").toLowerCase();
  if (ct.includes("image/png")) return "png";
  if (ct.includes("image/jpeg") || ct.includes("image/jpg")) return "jpg";
  if (ct.includes("image/webp")) return "webp";
  if (ct.includes("image/gif")) return "gif";
  if (ct.includes("image/svg+xml")) return "svg";
  if (ct.includes("image/avif")) return "avif";
  if (ct.includes("image/x-icon") || ct.includes("image/vnd.microsoft.icon")) return "ico";

  return "";
}

/**
 * Download a Google Drive image file into public/sheets-media/<id>.<ext> during sync/build
 * so Astro bundles it directly into dist/sheets-media/ without hotlink/CORS issues.
 * Falls back to https://lh3.googleusercontent.com/d/<id> if download fails.
 * @param {string} id
 * @param {Set<string>} usedFiles
 * @returns {Promise<string>}
 */
async function mirrorDriveImage(id, usedFiles) {
  if (mediaCache.has(id)) {
    return /** @type {Promise<string>} */ (mediaCache.get(id));
  }

  const task = (async () => {
    const candidates = [
      `https://drive.usercontent.google.com/download?id=${id}&export=download&confirm=t`,
      `https://drive.google.com/uc?export=download&id=${id}`,
      `https://lh3.googleusercontent.com/d/${id}=s2048`,
    ];

    for (const candidate of candidates) {
      try {
        const res = await fetch(candidate, {
          redirect: "follow",
          headers: {
            "User-Agent": "Mozilla/5.0 (compatible; PortfolioBuildSync/1.0)",
          },
        });
        if (!res.ok) continue;

        const buf = new Uint8Array(await res.arrayBuffer());
        const ext = detectImageExtension(buf, res.headers.get("content-type") || "");
        if (!ext) continue;

        await fs.mkdir(MEDIA_DIR, { recursive: true });
        const filename = `${id}.${ext}`;
        await fs.writeFile(path.join(MEDIA_DIR, filename), buf);
        usedFiles.add(filename);
        console.log(`[sync-sheets] Bundled Drive image -> public/sheets-media/${filename}`);
        return `sheets-media/${filename}`;
      } catch {
        // Try next candidate
      }
    }

    console.warn(`[sync-sheets] Could not download Drive image ${id} (pastikan sharing "Anyone with the link: Viewer"). Falling back to lh3 URL.`);
    return `https://lh3.googleusercontent.com/d/${id}`;
  })();

  mediaCache.set(id, task);
  return task;
}

/**
 * Resolve an image URL from Google Sheets.
 * If it is a Google Drive file link, mirror it into public/sheets-media/ for the static build.
 * @param {string | undefined} rawUrl
 * @param {Set<string>} usedFiles
 * @returns {Promise<string>}
 */
async function resolveImageUrl(rawUrl, usedFiles) {
  const url = String(rawUrl || "").trim();
  if (!url) return "";

  const driveId = extractDriveFileId(url);
  if (driveId) {
    return mirrorDriveImage(driveId, usedFiles);
  }

  return url;
}

/**
 * Convert Google Drive / Google Docs share links into direct auto-download URLs.
 * @param {string | undefined} rawUrl
 */
function normalizeDownloadUrl(rawUrl) {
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

/**
 * RFC-4180 compliant CSV parser (supports quoted commas & multiline cells).
 * @param {string} text
 * @returns {Array<Record<string, string>>}
 */
function parseCsv(text) {
  /** @type {string[][]} */
  const rows = [];
  /** @type {string[]} */
  let row = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell.trim());
      cell = "";
    } else if (ch === "\r" && next === "\n") {
      row.push(cell.trim());
      if (row.some((v) => v !== "")) rows.push(row);
      row = [];
      cell = "";
      i++;
    } else if (ch === "\n" || ch === "\r") {
      row.push(cell.trim());
      if (row.some((v) => v !== "")) rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim());
    if (row.some((v) => v !== "")) rows.push(row);
  }

  if (rows.length < 2) return [];
  const headers = rows[0].map((h) => h.trim());
  return rows.slice(1).map((vals) => {
    /** @type {Record<string, string>} */
    const obj = {};
    headers.forEach((h, idx) => {
      if (h) obj[h] = vals[idx] ?? "";
    });
    return obj;
  });
}

/** @param {string} tabName */
async function fetchTab(tabName) {
  const url = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(SHEET_ID)}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(tabName)}`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to fetch tab "${tabName}" (HTTP ${res.status})`);
  }
  const csv = await res.text();
  if (/^\s*<!doctype html/i.test(csv)) {
    throw new Error(`Tab "${tabName}" returned HTML instead of CSV. Make sure the Google Sheet is shared as "Anyone with the link can view".`);
  }
  return parseCsv(csv);
}

/**
 * @param {string} tabName
 * @returns {Promise<Array<Record<string, string>> | null>}
 */
async function safeFetchTab(tabName) {
  try {
    return await fetchTab(tabName);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn(`[sync-sheets] Skipping tab "${tabName}": ${msg}`);
    return null;
  }
}

async function main() {
  if (!SHEET_ID) {
    console.log("[sync-sheets] GOOGLE_SHEET_ID not set — keeping existing src/data/sheets.json.");
    return;
  }

  console.log(`[sync-sheets] Syncing tabs from Google Sheet ${SHEET_ID}...`);

  const [profileRows, expRows, projRows, galleryRows, eduRows, contactRows] = await Promise.all([
    safeFetchTab("Profile"),
    safeFetchTab("Experience"),
    safeFetchTab("Projects"),
    safeFetchTab("Gallery"),
    safeFetchTab("Education"),
    safeFetchTab("Contact"),
  ]);

  /** @type {Record<string, unknown>} */
  const data = {};
  /** @type {Set<string>} */
  const usedFiles = new Set();

  if (profileRows && profileRows.length) {
    /** @type {Record<string, string>} */
    const profile = {};
    if ("key" in profileRows[0] && "value" in profileRows[0]) {
      for (const r of profileRows) {
        if (!r.key) continue;
        if (r.key === "avatarUrl") profile[r.key] = await resolveImageUrl(r.value, usedFiles);
        else if (r.key === "cvUrl") profile[r.key] = normalizeDownloadUrl(r.value);
        else profile[r.key] = r.value;
      }
    } else {
      const first = profileRows[0];
      for (const [k, v] of Object.entries(first)) {
        if (!v) continue;
        if (k === "avatarUrl") profile[k] = await resolveImageUrl(v, usedFiles);
        else if (k === "cvUrl") profile[k] = normalizeDownloadUrl(v);
        else profile[k] = v;
      }
    }
    if (Object.keys(profile).length) data.profile = profile;
  }

  if (expRows && expRows.length) {
    data.experience = expRows
      .filter((r) => r.title)
      .map((r) => ({
        period: r.period || "",
        title: r.title,
        location: r.location || "",
        projectId: r.projectId || "",
      }));
  }

  /** @type {Map<string, Array<{ caption: string, src: string, alt: string }>>} */
  const galleryByProject = new Map();
  if (galleryRows && galleryRows.length) {
    for (const g of galleryRows) {
      if (!g.projectId) continue;
      const src = await resolveImageUrl(g.imageUrl || g.src, usedFiles);
      if (!src) continue;
      const list = galleryByProject.get(g.projectId) || [];
      list.push({
        caption: g.caption || "",
        src,
        alt: g.alt || g.caption || "",
      });
      galleryByProject.set(g.projectId, list);
    }
  }

  if (projRows && projRows.length) {
    const validProjects = projRows.filter((r) => r.id && r.title);
    data.projects = await Promise.all(
      validProjects.map(async (r) => {
        const previewSrc = await resolveImageUrl(r.imageUrl || r.src, usedFiles);
        const sheetGallery = galleryByProject.get(r.id) || [];
        return {
          id: r.id,
          year: r.year || "",
          index: r.index || r.year || "",
          title: r.title,
          summary: r.summary || "",
          problem: r.problem || "",
          architecture: r.architecture || "",
          outcome: r.outcome || "",
          stack: String(r.stack || "")
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          previewSrc,
          gallery: sheetGallery.length
            ? sheetGallery
            : previewSrc
              ? [{ caption: r.title, src: previewSrc, alt: r.title }]
              : undefined,
        };
      }),
    );
  }

  if (eduRows && eduRows.length) {
    const validEdu = eduRows.filter((r) => r.title);
    data.education = await Promise.all(
      validEdu.map(async (r) => ({
        period: r.period || "",
        title: r.title,
        location: r.location || "",
        logoUrl: await resolveImageUrl(r.logoUrl, usedFiles),
      })),
    );
  }

  if (contactRows && contactRows.length) {
    data.contact = contactRows
      .filter((r) => r.label && r.value)
      .map((r) => {
        let href = r.href || "";
        if (!href && r.value.includes("@")) href = `mailto:${r.value}`;
        return {
          label: r.label,
          value: r.value,
          href,
        };
      });
  }

  // Prune stale cached Drive images that are no longer referenced in Sheets
  try {
    const existing = await fs.readdir(MEDIA_DIR);
    await Promise.all(
      existing
        .filter((name) => !usedFiles.has(name))
        .map((name) => fs.unlink(path.join(MEDIA_DIR, name))),
    );
  } catch {
    // public/sheets-media may not exist yet if no Drive images were used
  }

  await fs.writeFile(OUT_PATH, `${JSON.stringify(data, null, 2)}\n`, "utf8");
  console.log(`[sync-sheets] Wrote ${OUT_PATH}`);
}

main().catch((err) => {
  console.error("[sync-sheets] Error:", err);
  process.exit(1);
});
