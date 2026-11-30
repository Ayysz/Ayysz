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

/**
 * Convert Google Drive share links into direct image URLs usable in <img>.
 * @param {string | undefined} rawUrl
 */
function normalizeImageUrl(rawUrl) {
  const url = String(rawUrl || "").trim();
  if (!url) return "";

  const fileMatch = url.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (fileMatch) return `https://lh3.googleusercontent.com/d/${fileMatch[1]}`;

  const idMatch = url.match(/drive\.google\.com\/(?:open|uc)\?[^#]*id=([a-zA-Z0-9_-]+)/);
  if (idMatch) return `https://lh3.googleusercontent.com/d/${idMatch[1]}`;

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

  if (profileRows && profileRows.length) {
    /** @type {Record<string, string>} */
    const profile = {};
    if ("key" in profileRows[0] && "value" in profileRows[0]) {
      for (const r of profileRows) {
        if (!r.key) continue;
        if (r.key === "avatarUrl") profile[r.key] = normalizeImageUrl(r.value);
        else if (r.key === "cvUrl") profile[r.key] = normalizeDownloadUrl(r.value);
        else profile[r.key] = r.value;
      }
    } else {
      const first = profileRows[0];
      Object.entries(first).forEach(([k, v]) => {
        if (!v) return;
        if (k === "avatarUrl") profile[k] = normalizeImageUrl(v);
        else if (k === "cvUrl") profile[k] = normalizeDownloadUrl(v);
        else profile[k] = v;
      });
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
      const src = normalizeImageUrl(g.imageUrl || g.src);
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
    data.projects = projRows
      .filter((r) => r.id && r.title)
      .map((r) => {
        const previewSrc = normalizeImageUrl(r.imageUrl || r.src);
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
      });
  }

  if (eduRows && eduRows.length) {
    data.education = eduRows
      .filter((r) => r.title)
      .map((r) => ({
        period: r.period || "",
        title: r.title,
        location: r.location || "",
        logoUrl: normalizeImageUrl(r.logoUrl),
      }));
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

  await fs.writeFile(OUT_PATH, `${JSON.stringify(data, null, 2)}\n`, "utf8");
  console.log(`[sync-sheets] Wrote ${OUT_PATH}`);
}

main().catch((err) => {
  console.error("[sync-sheets] Error:", err);
  process.exit(1);
});
