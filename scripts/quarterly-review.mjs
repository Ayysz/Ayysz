/**
 * Quarterly Portfolio & CV Review Script
 *
 * Compares:
 *   1. Latest published GitHub Release snapshot (`snapshots/ddmmyy-hhmmss` -> `data.json`)
 *      vs. current live Google Sheets data (`src/data/sheets.json`).
 *   2. Current live Google Sheets portfolio entries (role, experience, projects, education)
 *      vs. text extracted from the user's CV PDF (`profile.cvUrl`).
 *
 * Writes:
 *   - snapshots/latest-review.json  (committed on the review PR branch for Git JSON diff)
 *   - snapshots/quarterly-review.md (committed report with quarterly check-in prompt)
 *   - .tmp/pr-body.md               (gitignored PR body for `gh pr create --body-file`)
 */
import fs from "node:fs/promises";
import path from "node:path";
import { extractText } from "unpdf";

const ROOT = process.cwd();
const SHEETS_PATH = path.join(ROOT, "src/data/sheets.json");
const SNAPSHOTS_DIR = path.join(ROOT, "snapshots");
const LATEST_REVIEW_JSON = path.join(SNAPSHOTS_DIR, "latest-review.json");
const QUARTERLY_REPORT_MD = path.join(SNAPSHOTS_DIR, "quarterly-review.md");
const TMP_DIR = path.join(ROOT, ".tmp");
const PR_BODY_PATH = path.join(TMP_DIR, "pr-body.md");

const GH_TOKEN = (process.env.GH_TOKEN || process.env.GITHUB_TOKEN || "").trim();
const GH_REPO = (process.env.GITHUB_REPOSITORY || "").trim();
const LOCAL_CV_FALLBACK = (process.env.LOCAL_CV_PATH || "").trim();

/**
 * Format current timestamp in Asia/Jakarta (WIB).
 */
function getWibContext() {
  const now = new Date();
  const fmt = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
  /** @type {Record<string, string>} */
  const parts = {};
  for (const p of fmt.formatToParts(now)) {
    if (p.type !== "literal") parts[p.type] = p.value;
  }
  const monthNum = Number(parts.month);
  const quarter = Math.ceil(monthNum / 3);
  return {
    year: parts.year,
    quarter: `Q${quarter}`,
    quarterLabel: `${parts.year}-Q${quarter}`,
    branchName: `review/quarterly-${parts.year}-Q${quarter}`,
    displayDate: `${parts.day}/${parts.month}/${parts.year} ${parts.hour}:${parts.minute} WIB`,
  };
}

/** @param {string} filePath */
async function readJsonSafe(filePath) {
  try {
    const raw = await fs.readFile(filePath, "utf8");
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/**
 * Fetch the latest `snapshots/*` GitHub Release and download its `data.json` asset.
 * Falls back to local `snapshots/latest-review.json` if no release exists yet.
 * @returns {Promise<{ tag: string, url: string, publishedAt: string, data: any, source: "release" | "repo" | "empty" }>}
 */
async function fetchLatestReleaseSnapshot() {
  if (GH_REPO && GH_TOKEN) {
    try {
      const listRes = await fetch(
        `https://api.github.com/repos/${GH_REPO}/releases?per_page=30`,
        {
          headers: {
            Accept: "application/vnd.github+json",
            Authorization: `Bearer ${GH_TOKEN}`,
            "User-Agent": "PortfolioQuarterlyReview/1.0",
          },
        },
      );

      if (listRes.ok) {
        /** @type {Array<any>} */
        const releases = await listRes.json();
        const snapshotRelease = releases.find(
          (r) => !r.draft && typeof r.tag_name === "string" && r.tag_name.startsWith("snapshots/"),
        );

        if (snapshotRelease) {
          const asset = (snapshotRelease.assets || []).find(
            (/** @type {any} */ a) => a.name === "data.json",
          );

          if (asset?.url) {
            const assetRes = await fetch(asset.url, {
              headers: {
                Accept: "application/octet-stream",
                Authorization: `Bearer ${GH_TOKEN}`,
                "User-Agent": "PortfolioQuarterlyReview/1.0",
              },
              redirect: "follow",
            });
            if (assetRes.ok) {
              const data = JSON.parse(await assetRes.text());
              return {
                tag: snapshotRelease.tag_name,
                url: snapshotRelease.html_url || "",
                publishedAt: snapshotRelease.published_at || snapshotRelease.created_at || "",
                data,
                source: "release",
              };
            }
          }
        }
      } else {
        console.warn(`[quarterly-review] GitHub Releases API returned HTTP ${listRes.status}`);
      }
    } catch (err) {
      console.warn(
        "[quarterly-review] Could not fetch release snapshot:",
        err instanceof Error ? err.message : err,
      );
    }
  }

  const repoFallback = await readJsonSafe(LATEST_REVIEW_JSON);
  if (repoFallback && Object.keys(repoFallback).length > 0) {
    return {
      tag: "snapshots/latest-review.json (fallback repo)",
      url: "",
      publishedAt: "",
      data: repoFallback,
      source: "repo",
    };
  }

  return {
    tag: "(belum ada release snapshot)",
    url: "",
    publishedAt: "",
    data: {},
    source: "empty",
  };
}

/** @param {string} str */
function trimPreview(str, max = 100) {
  const s = String(str || "").replace(/\s+/g, " ").trim();
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

/**
 * Compare previous snapshot data against current Google Sheets data.
 * @param {any} prev
 * @param {any} curr
 */
function comparePortfolioData(prev, curr) {
  /** @type {string[]} */
  const profileDiffs = [];
  const prevProfile = prev?.profile || {};
  const currProfile = curr?.profile || {};
  const profileFields = ["name", "role", "domain", "email", "avatarUrl", "cvUrl", "bio"];

  for (const field of profileFields) {
    const a = String(prevProfile[field] || "").trim();
    const b = String(currProfile[field] || "").trim();
    if (a !== b) {
      profileDiffs.push(
        `- **\`profile.${field}\`**: ${a ? `\`${trimPreview(a, 80)}\`` : "_kosong_"} → ${b ? `\`${trimPreview(b, 80)}\`` : "_kosong_"}`,
      );
    }
  }

  /**
   * Diff list of objects keyed by `getKey`.
   * @param {Array<any>} oldList
   * @param {Array<any>} newList
   * @param {(item: any) => string} getKey
   * @param {(item: any) => string} getLabel
   * @param {string[]} fields
   */
  function diffCollection(oldList, newList, getKey, getLabel, fields) {
    const aList = Array.isArray(oldList) ? oldList : [];
    const bList = Array.isArray(newList) ? newList : [];
    const aMap = new Map(aList.map((item) => [getKey(item), item]));
    const bMap = new Map(bList.map((item) => [getKey(item), item]));

    /** @type {string[]} */
    const lines = [];

    for (const [key, item] of bMap.entries()) {
      if (!aMap.has(key)) {
        lines.push(`- ➕ **Ditambahkan:** ${getLabel(item)}`);
      } else {
        const before = aMap.get(key);
        /** @type {string[]} */
        const changedFields = [];
        for (const f of fields) {
          const v1 = JSON.stringify(before?.[f] ?? "");
          const v2 = JSON.stringify(item?.[f] ?? "");
          if (v1 !== v2) changedFields.push(f);
        }
        if (changedFields.length) {
          lines.push(`- ✏️ **Diubah:** ${getLabel(item)} _(field: ${changedFields.join(", ")})_`);
        }
      }
    }

    for (const [key, item] of aMap.entries()) {
      if (!bMap.has(key)) {
        lines.push(`- ➖ **Dihapus:** ${getLabel(item)}`);
      }
    }

    return lines;
  }

  const experienceDiffs = diffCollection(
    prev?.experience,
    curr?.experience,
    (e) => String(e?.projectId || e?.title || "").trim().toLowerCase(),
    (e) => `${e?.title || "-"} (${e?.period || "-"})`,
    ["period", "title", "location", "projectId"],
  );

  const projectDiffs = diffCollection(
    prev?.projects,
    curr?.projects,
    (p) => String(p?.id || p?.title || "").trim().toLowerCase(),
    (p) => `${p?.title || "-"} (${p?.year || "-"})`,
    ["year", "index", "title", "summary", "problem", "architecture", "outcome", "stack", "previewSrc"],
  );

  const educationDiffs = diffCollection(
    prev?.education,
    curr?.education,
    (e) => String(e?.title || "").trim().toLowerCase(),
    (e) => `${e?.title || "-"} (${e?.period || "-"})`,
    ["period", "title", "location", "logoUrl"],
  );

  const contactDiffs = diffCollection(
    prev?.contact,
    curr?.contact,
    (c) => String(c?.label || "").trim().toLowerCase(),
    (c) => `${c?.label || "-"}: ${c?.value || "-"}`,
    ["label", "value", "href"],
  );

  const totalChanges =
    profileDiffs.length +
    experienceDiffs.length +
    projectDiffs.length +
    educationDiffs.length +
    contactDiffs.length;

  return {
    totalChanges,
    hasChanges: totalChanges > 0,
    sections: [
      { title: "Profile", lines: profileDiffs },
      { title: "Experience", lines: experienceDiffs },
      { title: "Projects", lines: projectDiffs },
      { title: "Education", lines: educationDiffs },
      { title: "Contact", lines: contactDiffs },
    ],
  };
}

/** @param {string} str */
function normalizeForMatch(str) {
  return String(str || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const STOP_WORDS = new Set([
  "and", "the", "for", "with", "from", "into", "that", "this", "across",
  "core", "apps", "platform", "system", "systems", "solo", "team", "at", "in", "of",
]);

/**
 * Extract distinctive tokens from a label to check whether an entry appears in CV PDF text.
 * @param {string} label
 */
function extractKeyTokens(label) {
  return normalizeForMatch(label)
    .split(" ")
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w))
    .slice(0, 6);
}

/**
 * Download CV PDF from Google Drive / URL (or local fallback) and compare against Sheets entries.
 * @param {any} curr
 */
async function auditCvAlignment(curr) {
  const cvUrl = String(curr?.profile?.cvUrl || "").trim();
  /** @type {Buffer | null} */
  let pdfBuf = null;
  let sourceLabel = cvUrl || "(cvUrl belum diisi)";

  if (LOCAL_CV_FALLBACK) {
    try {
      pdfBuf = await fs.readFile(path.resolve(LOCAL_CV_FALLBACK));
      sourceLabel = LOCAL_CV_FALLBACK;
    } catch {
      pdfBuf = null;
    }
  }

  if (!pdfBuf && cvUrl) {
    const driveIdMatch =
      cvUrl.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/) ||
      cvUrl.match(/[?&]id=([a-zA-Z0-9_-]+)/);
    const candidates = driveIdMatch
      ? [
          `https://drive.usercontent.google.com/download?id=${driveIdMatch[1]}&export=download&confirm=t`,
          `https://drive.google.com/uc?export=download&id=${driveIdMatch[1]}`,
        ]
      : [cvUrl];

    for (const url of candidates) {
      try {
        const res = await fetch(url, {
          redirect: "follow",
          headers: { "User-Agent": "Mozilla/5.0 (compatible; PortfolioQuarterlyReview/1.0)" },
        });
        if (!res.ok) continue;
        const buf = Buffer.from(await res.arrayBuffer());
        // Verify PDF magic header (%PDF-)
        if (buf.length > 100 && buf.subarray(0, 5).toString("ascii") === "%PDF-") {
          pdfBuf = buf;
          break;
        }
      } catch {
        // Try next candidate
      }
    }
  }

  if (!pdfBuf) {
    return {
      ok: false,
      sourceLabel,
      pages: 0,
      items: /** @type {Array<{ category: string, label: string, found: boolean }>} */ ([]),
      missingCount: 0,
      note: "File CV PDF tidak dapat diunduh/dibaca otomatis (pastikan link `cvUrl` di Google Sheets bersifat publik *Anyone with the link: Viewer*).",
    };
  }

  try {
    const extracted = await extractText(new Uint8Array(pdfBuf), { mergePages: true });
    const cvTextNorm = normalizeForMatch(extracted.text || "");

    /** @type {Array<{ category: string, label: string, found: boolean }>} */
    const items = [];

    const roleTitle = String(curr?.profile?.role || "").split("·")[0].trim();
    if (roleTitle) {
      const tokens = extractKeyTokens(roleTitle);
      const hitCount = tokens.filter((t) => cvTextNorm.includes(t)).length;
      items.push({
        category: "Role",
        label: roleTitle,
        found: tokens.length > 0 && hitCount >= Math.ceil(tokens.length * 0.65),
      });
    }

    for (const exp of Array.isArray(curr?.experience) ? curr.experience : []) {
      const label = String(exp?.title || "").trim();
      if (!label) continue;
      const rolePart = label.split(" at ")[0].trim();
      const tokens = extractKeyTokens(rolePart);
      const hitCount = tokens.filter((t) => cvTextNorm.includes(t)).length;
      items.push({
        category: "Experience",
        label,
        found: tokens.length > 0 && hitCount >= Math.max(2, Math.ceil(tokens.length * 0.5)),
      });
    }

    for (const proj of Array.isArray(curr?.projects) ? curr.projects : []) {
      const label = String(proj?.title || "").trim();
      if (!label) continue;
      const tokens = extractKeyTokens(label);
      const hitCount = tokens.filter((t) => cvTextNorm.includes(t)).length;
      items.push({
        category: "Project",
        label,
        found: tokens.length > 0 && hitCount >= Math.max(2, Math.ceil(tokens.length * 0.45)),
      });
    }

    for (const edu of Array.isArray(curr?.education) ? curr.education : []) {
      const label = String(edu?.title || "").trim();
      if (!label) continue;
      const inst = (label.split(",")[1] || label).replace(/\([^)]*\)/g, "").trim();
      const tokens = extractKeyTokens(inst);
      const hitCount = tokens.filter((t) => cvTextNorm.includes(t)).length;
      items.push({
        category: "Education",
        label: inst,
        found: tokens.length > 0 && hitCount >= Math.ceil(tokens.length * 0.6),
      });
    }

    const missingCount = items.filter((i) => !i.found).length;

    return {
      ok: true,
      sourceLabel,
      pages: extracted.totalPages || 0,
      items,
      missingCount,
      note: "",
    };
  } catch (err) {
    return {
      ok: false,
      sourceLabel,
      pages: 0,
      items: [],
      missingCount: 0,
      note: `Gagal membaca teks PDF CV: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}

/**
 * Build Markdown report shared by `snapshots/quarterly-review.md` and the PR body.
 * @param {{ wib: ReturnType<typeof getWibContext>, snapshot: Awaited<ReturnType<typeof fetchLatestReleaseSnapshot>>, diff: ReturnType<typeof comparePortfolioData>, cvAudit: Awaited<ReturnType<typeof auditCvAlignment>>, curr: any }} ctx
 */
function buildMarkdownReport({ wib, snapshot, diff, cvAudit, curr }) {
  const snapshotLink = snapshot.url ? `[${snapshot.tag}](${snapshot.url})` : `\`${snapshot.tag}\``;
  const statusBanner = diff.hasChanges
    ? `Ditemukan **${diff.totalChanges} perubahan** antara snapshot release terakhir (${snapshotLink}) dan data Google Sheets saat ini.`
    : `**Tidak ada perubahan** antara snapshot release terakhir (${snapshotLink}) dan data Google Sheets saat ini.`;

  const diffBlocks = diff.sections
    .filter((s) => s.lines.length > 0)
    .map((s) => `### ${s.title}\n${s.lines.join("\n")}`)
    .join("\n\n");

  let cvSection = "";
  if (cvAudit.ok) {
    const rows = cvAudit.items
      .map(
        (i) =>
          `| ${i.category} | ${i.label.replace(/\|/g, "\\|")} | ${i.found ? "✅ Ada di CV" : "⚠️ Belum terdeteksi di CV PDF"} |`,
      )
      .join("\n");
    cvSection = [
      `Sumber CV PDF: ${cvAudit.sourceLabel} _(${cvAudit.pages} halaman)_`,
      "",
      cvAudit.missingCount > 0
        ? `> ⚠️ Ada **${cvAudit.missingCount} item** di portfolio web/Google Sheets yang belum terdeteksi di file PDF CV. Pertimbangkan untuk menyelaraskan CV PDF kamu.`
        : `> ✅ Semua item utama di portfolio web sudah selaras dan terdeteksi di file PDF CV.`,
      "",
      "| Kategori | Item Portfolio (Google Sheets) | Status di CV PDF |",
      "| --- | --- | --- |",
      rows,
    ].join("\n");
  } else {
    cvSection = `> ℹ️ ${cvAudit.note}`;
  }

  const profileName = curr?.profile?.name || "Portfolio";
  const ghOwner = (process.env.GITHUB_REPOSITORY_OWNER || "").trim();
  const mention = ghOwner ? ` (@${ghOwner})` : "";

  return [
    `# Quarterly Portfolio & CV Review — ${wib.quarterLabel}`,
    "",
    `> 👋 **Halo ${profileName}${mention}!** Sudah masuk siklus review **3 bulanan (${wib.quarterLabel})**.`,
    `> **Adakah perkembangan pengalaman kerja, proyek baru, pencapaian, atau update CV kamu dalam 3 bulan terakhir?**`,
    "",
    "---",
    "",
    "## Ringkasan Perbandingan",
    "",
    `- **Waktu Review:** ${wib.displayDate}`,
    `- **Snapshot Terakhir (Release):** ${snapshotLink}`,
    `- **Status Google Sheets vs Snapshot:** ${statusBanner}`,
    "",
    "## 1. Diff Snapshot Terakhir vs Google Sheets Live",
    "",
    diff.hasChanges
      ? diffBlocks
      : "_Tidak ada perbedaan konten antara release snapshot terakhir dan Google Sheets. Jika ada update baru, silakan edit Google Sheets lalu jalankan ulang workflow atau merge PR ini setelah selesai._",
    "",
    "## 2. Cek Keselarasan Web Portfolio vs File CV PDF",
    "",
    cvSection,
    "",
    "## 3. Checklist Review 3 Bulanan",
    "",
    "- [ ] Adakah pengalaman kerja / posisi baru dalam 3 bulan terakhir?",
    "- [ ] Adakah proyek, metrik dampak, atau sertifikasi/penghargaan baru yang perlu masuk Google Sheets?",
    "- [ ] Apakah link & isi file PDF CV (`cvUrl`) sudah diperbarui dan selaras dengan isi web portfolio?",
    "- [ ] Apakah foto profil & bio di Google Sheets masih relevan (OG preview card akan otomatis ikut ter-update saat merge)?",
    "",
    "---",
    "_Merge PR ini setelah selesai review untuk memicu deploy GitHub Pages dan menerbitkan snapshot release terbaru (`snapshots/ddmmyy-hhmmss`)._",
    "",
  ].join("\n");
}

/** @param {Record<string, string>} outputs */
async function writeGitHubOutputs(outputs) {
  const outFile = process.env.GITHUB_OUTPUT;
  if (!outFile) return;
  const lines = Object.entries(outputs).map(([k, v]) => `${k}=${String(v).replace(/\r?\n/g, " ")}`);
  await fs.appendFile(outFile, `${lines.join("\n")}\n`, "utf8");
}

async function main() {
  const wib = getWibContext();
  const curr = (await readJsonSafe(SHEETS_PATH)) || {};
  const snapshot = await fetchLatestReleaseSnapshot();
  const diff = comparePortfolioData(snapshot.data, curr);
  const cvAudit = await auditCvAlignment(curr);

  const reportMd = buildMarkdownReport({ wib, snapshot, diff, cvAudit, curr });

  await fs.mkdir(SNAPSHOTS_DIR, { recursive: true });
  await fs.mkdir(TMP_DIR, { recursive: true });

  await Promise.all([
    fs.writeFile(LATEST_REVIEW_JSON, `${JSON.stringify(curr, null, 2)}\n`, "utf8"),
    fs.writeFile(QUARTERLY_REPORT_MD, reportMd, "utf8"),
    fs.writeFile(PR_BODY_PATH, reportMd, "utf8"),
  ]);

  const changeTag = diff.hasChanges
    ? `${diff.totalChanges} perubahan`
    : "cek perkembangan CV & portfolio";
  const prTitle = `chore(review): Quarterly Portfolio & CV Review ${wib.quarterLabel} (${changeTag})`;

  await writeGitHubOutputs({
    quarter_label: wib.quarterLabel,
    branch_name: wib.branchName,
    pr_title: prTitle,
    has_changes: String(diff.hasChanges),
    total_changes: String(diff.totalChanges),
    snapshot_tag: snapshot.tag,
    cv_missing_count: String(cvAudit.missingCount),
  });

  console.log(`[quarterly-review] Snapshot compared: ${snapshot.tag} (source=${snapshot.source})`);
  console.log(`[quarterly-review] Sheets diff count: ${diff.totalChanges}`);
  console.log(
    `[quarterly-review] CV PDF audit: ok=${cvAudit.ok}, pages=${cvAudit.pages}, missing=${cvAudit.missingCount}`,
  );
  console.log(`[quarterly-review] Wrote snapshots/latest-review.json & snapshots/quarterly-review.md`);
}

main().catch((err) => {
  console.error("[quarterly-review] Error:", err);
  process.exit(1);
});
