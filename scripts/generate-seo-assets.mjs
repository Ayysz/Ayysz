/**
 * Generates build-time SEO visual assets from synced portfolio data:
 *   - public/og-card.jpg          (1200x630 Open Graph / Twitter social share card)
 *   - public/apple-touch-icon.png (180x180 iOS touch icon from profile photo)
 *
 * Runs automatically inside `npm run build` (both locally and in GitHub Actions)
 * right after `scripts/sync-sheets.mjs`, so any update to Google Sheets / Drive
 * profile photo or bio is reflected in the social link preview on every deploy.
 */
import fs from "node:fs/promises";
import path from "node:path";
import satori from "satori";
import sharp from "sharp";

const ROOT = process.cwd();
const SHEETS_PATH = path.join(ROOT, "src/data/sheets.json");
const PUBLIC_DIR = path.join(ROOT, "public");
const OG_OUT = path.join(PUBLIC_DIR, "og-card.jpg");
const GH_OG_OUT = path.join(PUBLIC_DIR, "og-github.jpg");
const GH_AVATAR_OUT = path.join(PUBLIC_DIR, "github-avatar.jpg");
const LINK_PREVIEWS_OUT = path.join(ROOT, "src/data/linkPreviews.json");
const APPLE_ICON_OUT = path.join(PUBLIC_DIR, "apple-touch-icon.png");

const WIDTH = 1200;
const HEIGHT = 630;
const GH_WIDTH = 1280;
const GH_HEIGHT = 640;
const CARD_W = 996;
const CARD_H = 440;
const AVATAR_SIZE = 324;

/** @param {string} text @param {number} maxLen */
function truncateWords(text, maxLen) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (clean.length <= maxLen) return clean;
  const slice = clean.slice(0, maxLen - 1);
  // Prefer ending cleanly on a complete sentence if one falls in the latter half
  const lastSentenceEnd = slice.lastIndexOf(". ");
  if (lastSentenceEnd >= Math.floor(maxLen * 0.55)) {
    return slice.slice(0, lastSentenceEnd + 1);
  }
  const lastSpace = slice.lastIndexOf(" ");
  return `${(lastSpace > 40 ? slice.slice(0, lastSpace) : slice).replace(/[.,;:\-—\s]+$/, "")}…`;
}

/** @param {string} name */
function getInitials(name) {
  return (
    String(name || "AA")
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() || "")
      .join("") || "AA"
  );
}

async function loadPortfolioData() {
  try {
    const raw = await fs.readFile(SHEETS_PATH, "utf8");
    return JSON.parse(raw);
  } catch {
    return {
      profile: {
        name: "Ammar Ayyis Azizan",
        role: "Technical Project Manager",
        domain: "ayysz.my.id",
        avatarUrl: "",
        bio: "Technical Project Manager and fullstack engineer.",
      },
      projects: [],
    };
  }
}

/** @param {string} avatarUrl */
async function loadAvatarBuffer(avatarUrl) {
  const raw = String(avatarUrl || "").trim();
  if (!raw) return null;

  if (/^https?:\/\//i.test(raw)) {
    try {
      const res = await fetch(raw, {
        redirect: "follow",
        headers: { "User-Agent": "Mozilla/5.0 (compatible; PortfolioOgBuilder/1.0)" },
      });
      if (res.ok) return Buffer.from(await res.arrayBuffer());
    } catch {
      return null;
    }
    return null;
  }

  const cleanRel = raw.replace(/^\/+/, "");
  try {
    return await fs.readFile(path.join(PUBLIC_DIR, cleanRel));
  } catch {
    return null;
  }
}

/** @param {Buffer | null} inputBuf */
async function buildAvatarDataUri(inputBuf) {
  if (!inputBuf || inputBuf.length < 32) return null;
  try {
    const processed = await sharp(inputBuf)
      .rotate()
      .resize(AVATAR_SIZE * 2, AVATAR_SIZE * 2, {
        fit: "cover",
        position: "attention",
      })
      .sharpen({ sigma: 0.7 })
      .png()
      .toBuffer();

    return `data:image/png;base64,${processed.toString("base64")}`;
  } catch (err) {
    console.warn("[seo-assets] Failed to process avatar image:", err instanceof Error ? err.message : err);
    return null;
  }
}

/** Subtle dot-matrix SVG backdrop matching the portfolio's dot-clock aesthetic. */
function buildDotMatrixBackdrop(w = WIDTH, h = HEIGHT) {
  const dots = [];
  const step = 28;
  for (let y = 28; y < h; y += step) {
    for (let x = 28; x < w; x += step) {
      dots.push(`<circle cx="${x}" cy="${y}" r="1.45" fill="#9ca3af" fill-opacity="0.32"/>`);
    }
  }
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
      <rect width="${w}" height="${h}" fill="#fafafa"/>
      ${dots.join("")}
    </svg>`,
  );
}

/** @param {string} relPath */
async function readFont(relPath) {
  return fs.readFile(path.join(ROOT, "node_modules", relPath));
}

/**
 * Pick up to 4 diverse stack labels across top projects (round-robin).
 * @param {Array<{ stack?: string[] }>} projects
 */
function pickFeaturedTags(projects) {
  /** @type {string[]} */
  const picked = [];
  const seen = new Set();
  const maxDepth = 4;

  for (let depth = 0; depth < maxDepth && picked.length < 4; depth++) {
    for (const p of projects) {
      if (!Array.isArray(p?.stack)) continue;
      const item = String(p.stack[depth] || "").trim();
      if (item && item.length <= 16 && !seen.has(item.toLowerCase())) {
        seen.add(item.toLowerCase());
        picked.push(item);
        if (picked.length >= 4) break;
      }
    }
  }

  return picked.length ? picked : ["Portfolio", "Engineering", "Delivery"];
}

/** @param {any} data @param {Buffer | null} avatarBuf */
async function generateOgCard(data, avatarBuf) {
  const profile = data?.profile || {};
  const projects = Array.isArray(data?.projects) ? data.projects : [];

  const name = String(profile.name || "Ammar Ayyis Azizan").trim();
  const role = String(profile.role || "Technical Project Manager").trim();
  const domain = String(profile.domain || "ayysz.my.id")
    .replace(/^https?:\/\//i, "")
    .replace(/\/+$/, "");
  const bio = truncateWords(profile.bio || "", 158);
  const tags = pickFeaturedTags(projects);

  const [interRegular, interMedium, interSemiBold, monoRegular, monoMedium, avatarDataUri] =
    await Promise.all([
      readFont("@fontsource/inter/files/inter-latin-400-normal.woff"),
      readFont("@fontsource/inter/files/inter-latin-500-normal.woff"),
      readFont("@fontsource/inter/files/inter-latin-600-normal.woff"),
      readFont("@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-400-normal.woff"),
      readFont("@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff"),
      buildAvatarDataUri(avatarBuf),
    ]);

  const avatarNode = avatarDataUri
    ? {
        type: "img",
        props: {
          src: avatarDataUri,
          width: AVATAR_SIZE,
          height: AVATAR_SIZE,
          style: {
            width: `${AVATAR_SIZE}px`,
            height: `${AVATAR_SIZE}px`,
            borderRadius: "32px",
            objectFit: "cover",
            display: "flex",
          },
        },
      }
    : {
        type: "div",
        props: {
          style: {
            width: `${AVATAR_SIZE}px`,
            height: `${AVATAR_SIZE}px`,
            borderRadius: "32px",
            backgroundColor: "#f6f6f6",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontFamily: "Inter",
            fontSize: "92px",
            fontWeight: 600,
            color: "#111111",
            letterSpacing: "-0.04em",
          },
          children: getInitials(name),
        },
      };

  const cardTree = {
    type: "div",
    props: {
      style: {
        width: `${WIDTH}px`,
        height: `${HEIGHT}px`,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontFamily: "Inter",
        color: "#111111",
      },
      children: {
        type: "div",
        props: {
          style: {
            width: `${CARD_W}px`,
            height: `${CARD_H}px`,
            display: "flex",
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            backgroundColor: "#ffffff",
            border: "1.5px solid #e5e5e5",
            borderRadius: "28px",
            padding: "48px 54px",
            boxShadow: "0 16px 42px rgba(17, 17, 17, 0.07)",
          },
          children: [
            // Left: Portrait frame (exact 342x342 box)
            {
              type: "div",
              props: {
                style: {
                  width: `${AVATAR_SIZE + 18}px`,
                  height: `${AVATAR_SIZE + 18}px`,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  borderRadius: "40px",
                  backgroundColor: "#ffffff",
                  border: "1.5px solid #e5e5e5",
                  boxShadow: "0 12px 28px rgba(17, 17, 17, 0.08)",
                  flexShrink: 0,
                },
                children: avatarNode,
              },
            },

            // Right: Identity & summary (exact 596px width)
            {
              type: "div",
              props: {
                style: {
                  width: "596px",
                  height: "412px",
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                },
                children: [
                  // Top eyebrow row
                  {
                    type: "div",
                    props: {
                      style: {
                        width: "596px",
                        display: "flex",
                        flexDirection: "row",
                        alignItems: "center",
                        justifyContent: "space-between",
                      },
                      children: [
                        {
                          type: "div",
                          props: {
                            style: {
                              display: "flex",
                              alignItems: "center",
                              gap: "10px",
                              padding: "8px 16px",
                              borderRadius: "999px",
                              backgroundColor: "#f6f6f6",
                              border: "1px solid #e5e5e5",
                              fontFamily: "IBM Plex Mono",
                              fontSize: "17px",
                              fontWeight: 500,
                              color: "#111111",
                            },
                            children: [
                              {
                                type: "div",
                                props: {
                                  style: {
                                    width: "8px",
                                    height: "8px",
                                    borderRadius: "999px",
                                    backgroundColor: "#111111",
                                  },
                                },
                              },
                              {
                                type: "span",
                                props: { children: domain },
                              },
                            ],
                          },
                        },
                        {
                          type: "span",
                          props: {
                            style: {
                              fontFamily: "IBM Plex Mono",
                              fontSize: "14px",
                              fontWeight: 500,
                              color: "#6d6d6d",
                              letterSpacing: "0.08em",
                            },
                            children: "PORTFOLIO",
                          },
                        },
                      ],
                    },
                  },

                  // Middle: Name, role, concise bio
                  {
                    type: "div",
                    props: {
                      style: {
                        width: "596px",
                        display: "flex",
                        flexDirection: "column",
                        gap: "12px",
                      },
                      children: [
                        {
                          type: "div",
                          props: {
                            style: {
                              fontFamily: "Inter",
                              fontSize: name.length > 22 ? "44px" : "48px",
                              fontWeight: 600,
                              color: "#111111",
                              letterSpacing: "-0.03em",
                              lineHeight: 1.08,
                            },
                            children: name,
                          },
                        },
                        {
                          type: "div",
                          props: {
                            style: {
                              fontFamily: "Inter",
                              fontSize: "22px",
                              fontWeight: 500,
                              color: "#555555",
                              lineHeight: 1.35,
                            },
                            children: role,
                          },
                        },
                        bio
                          ? {
                              type: "div",
                              props: {
                                style: {
                                  fontFamily: "Inter",
                                  fontSize: "18px",
                                  fontWeight: 400,
                                  color: "#6d6d6d",
                                  lineHeight: 1.5,
                                  marginTop: "4px",
                                },
                                children: bio,
                              },
                            }
                          : null,
                      ].filter(Boolean),
                    },
                  },

                  // Bottom: Hairline divider + capability tags
                  {
                    type: "div",
                    props: {
                      style: {
                        width: "596px",
                        display: "flex",
                        flexDirection: "row",
                        alignItems: "center",
                        flexWrap: "wrap",
                        gap: "10px",
                        paddingTop: "18px",
                        borderTop: "1px solid #ececec",
                      },
                      children: tags.map((tag) => ({
                        type: "div",
                        props: {
                          style: {
                            display: "flex",
                            padding: "7px 14px",
                            borderRadius: "999px",
                            backgroundColor: "#f6f6f6",
                            border: "1px solid #e5e5e5",
                            fontFamily: "IBM Plex Mono",
                            fontSize: "15px",
                            fontWeight: 400,
                            color: "#555555",
                          },
                          children: tag,
                        },
                      })),
                    },
                  },
                ],
              },
            },
          ],
        },
      },
    },
  };

  const foregroundSvg = await satori(cardTree, {
    width: WIDTH,
    height: HEIGHT,
    fonts: [
      { name: "Inter", data: interRegular, weight: 400, style: "normal" },
      { name: "Inter", data: interMedium, weight: 500, style: "normal" },
      { name: "Inter", data: interSemiBold, weight: 600, style: "normal" },
      { name: "IBM Plex Mono", data: monoRegular, weight: 400, style: "normal" },
      { name: "IBM Plex Mono", data: monoMedium, weight: 500, style: "normal" },
    ],
  });

  await fs.mkdir(PUBLIC_DIR, { recursive: true });

  await sharp(buildDotMatrixBackdrop())
    .composite([{ input: Buffer.from(foregroundSvg), top: 0, left: 0 }])
    .jpeg({ quality: 90, mozjpeg: true, progressive: true })
    .toFile(OG_OUT);

  const stat = await fs.stat(OG_OUT);
  console.log(
    `[seo-assets] Generated public/og-card.jpg (${WIDTH}x${HEIGHT}, ${(stat.size / 1024).toFixed(1)} KB, avatar=${avatarDataUri ? "embedded" : "monogram"})`,
  );
}

/** @param {Buffer | null} avatarBuf @param {string} name */
async function generateAppleTouchIcon(avatarBuf, name) {
  if (avatarBuf && avatarBuf.length >= 32) {
    await sharp(avatarBuf)
      .rotate()
      .resize(180, 180, { fit: "cover", position: "attention" })
      .sharpen({ sigma: 0.6 })
      .png({ compressionLevel: 9 })
      .toFile(APPLE_ICON_OUT);

    console.log("[seo-assets] Generated public/apple-touch-icon.png (180x180, profile photo)");
    return;
  }

  const initials = getInitials(name);
  const fallbackSvg = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="180" height="180" viewBox="0 0 180 180">
      <rect width="180" height="180" fill="#111111"/>
      <text x="90" y="108" text-anchor="middle" font-family="sans-serif" font-size="68" font-weight="600" fill="#ffffff">${initials}</text>
    </svg>`,
  );

  await sharp(fallbackSvg).png({ compressionLevel: 9 }).toFile(APPLE_ICON_OUT);
  console.log("[seo-assets] Generated public/apple-touch-icon.png (180x180, monogram fallback)");
}

/** @param {string} url */
function extractGithubUsername(url) {
  const match = String(url || "").match(/github\.com\/([a-zA-Z0-9-]+)(?:\/|$)/i);
  return match ? match[1] : "";
}

async function loadCachedLinkPreviews() {
  try {
    const raw = await fs.readFile(LINK_PREVIEWS_OUT, "utf8");
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/** @param {any} data */
async function fetchGithubMetadata(data) {
  const contacts = Array.isArray(data?.contact) ? data.contact : [];
  const ghContact = contacts.find((/** @type {any} */ c) => /github\.com\//i.test(String(c?.href || "")));
  const username = extractGithubUsername(ghContact?.href) || "Ayysz";
  const cached = await loadCachedLinkPreviews();

  try {
    const headers = {
      Accept: "application/vnd.github+json",
      "User-Agent": "porto-interactive-seo-builder",
    };
    const [userRes, reposRes] = await Promise.all([
      fetch(`https://api.github.com/users/${username}`, { headers }),
      fetch(`https://api.github.com/users/${username}/repos?sort=pushed&per_page=20`, { headers }),
    ]);

    if (!userRes.ok) throw new Error(`GitHub user API HTTP ${userRes.status}`);
    const user = await userRes.json();
    const repos = reposRes.ok ? await reposRes.json() : [];

    /** @type {Map<string, number>} */
    const langCounts = new Map();
    if (Array.isArray(repos)) {
      for (const r of repos) {
        const lang = String(r?.language || "").trim();
        if (lang) langCounts.set(lang, (langCounts.get(lang) || 0) + 1);
      }
    }
    const topLanguages = Array.from(langCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([lang]) => lang);

    const avatarUrl = String(user?.avatar_url || "").trim();
    let avatarBuf = null;
    if (avatarUrl) {
      const avRes = await fetch(avatarUrl, { headers: { "User-Agent": "porto-interactive-seo-builder" } });
      if (avRes.ok) avatarBuf = Buffer.from(await avRes.arrayBuffer());
    }

    const rawBio = String(user?.bio || "").trim();
    const cleanBio = rawBio.replace(/^[;.,\s]+$/, "").trim();
    const repoCount = Number(user?.public_repos || 0);
    const followers = Number(user?.followers || 0);

    return {
      username,
      name: String(user?.name || data?.profile?.name || username).trim(),
      bio: cleanBio,
      location: String(user?.location || "").trim(),
      publicRepos: repoCount,
      followers,
      topLanguages: topLanguages.length ? topLanguages : ["TypeScript", "JavaScript", "Dart"],
      avatarUrl,
      avatarBuf,
    };
  } catch (err) {
    console.warn("[seo-assets] GitHub API fallback:", err instanceof Error ? err.message : err);
    const prev = cached?.github;
    let avatarBuf = null;
    try {
      avatarBuf = await fs.readFile(GH_AVATAR_OUT);
    } catch {
      avatarBuf = null;
    }
    return {
      username,
      name: prev?.name || String(data?.profile?.name || username),
      bio: prev?.bio || "",
      location: prev?.location || "Indonesia",
      publicRepos: Number(prev?.publicRepos || 0),
      followers: Number(prev?.followers || 0),
      topLanguages: Array.isArray(prev?.topLanguages) && prev.topLanguages.length ? prev.topLanguages : ["TypeScript", "Dart", "Go"],
      avatarUrl: prev?.avatarUrl || `https://github.com/${username}.png`,
      avatarBuf,
    };
  }
}

/** @param {any} data @param {Awaited<ReturnType<typeof fetchGithubMetadata>>} gh */
async function generateGithubOgCard(data, gh) {
  const [interRegular, interMedium, interSemiBold, monoRegular, monoMedium] = await Promise.all([
    readFont("@fontsource/inter/files/inter-latin-400-normal.woff"),
    readFont("@fontsource/inter/files/inter-latin-500-normal.woff"),
    readFont("@fontsource/inter/files/inter-latin-600-normal.woff"),
    readFont("@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-400-normal.woff"),
    readFont("@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff"),
  ]);

  await fs.mkdir(PUBLIC_DIR, { recursive: true });

  let ghAvatarDataUri = null;
  if (gh.avatarBuf && gh.avatarBuf.length >= 32) {
    try {
      await sharp(gh.avatarBuf)
        .rotate()
        .resize(256, 256, { fit: "cover" })
        .jpeg({ quality: 90, mozjpeg: true })
        .toFile(GH_AVATAR_OUT);
      const pngBuf = await sharp(gh.avatarBuf)
        .rotate()
        .resize(520, 520, { fit: "cover" })
        .png()
        .toBuffer();
      ghAvatarDataUri = `data:image/png;base64,${pngBuf.toString("base64")}`;
    } catch {
      ghAvatarDataUri = null;
    }
  }

  const ghAvatarSize = 270;
  const ghAvatarNode = ghAvatarDataUri
    ? {
        type: "img",
        props: {
          src: ghAvatarDataUri,
          width: ghAvatarSize,
          height: ghAvatarSize,
          style: {
            width: `${ghAvatarSize}px`,
            height: `${ghAvatarSize}px`,
            borderRadius: "28px",
            objectFit: "cover",
            display: "flex",
          },
        },
      }
    : {
        type: "div",
        props: {
          style: {
            width: `${ghAvatarSize}px`,
            height: `${ghAvatarSize}px`,
            borderRadius: "28px",
            backgroundColor: "#f6f6f6",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontFamily: "Inter",
            fontSize: "84px",
            fontWeight: 600,
            color: "#111111",
          },
          children: getInitials(gh.name),
        },
      };

  const repoCountText = gh.publicRepos > 0 ? `${gh.publicRepos} Repositories` : "Open Source";
  const followerText = gh.followers > 0 ? `${gh.followers} Followers` : "";
  const sublineParts = [`@${gh.username}`, gh.location, followerText].filter(Boolean);
  const summaryText = gh.bio
    ? truncateWords(gh.bio, 150)
    : truncateWords(data?.profile?.bio || `${gh.name} — ${repoCountText} on GitHub.`, 162);

  const ghCardTree = {
    type: "div",
    props: {
      style: {
        width: `${GH_WIDTH}px`,
        height: `${GH_HEIGHT}px`,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontFamily: "Inter",
        color: "#111111",
      },
      children: {
        type: "div",
        props: {
          style: {
            width: "1088px",
            height: "468px",
            display: "flex",
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            backgroundColor: "#ffffff",
            border: "1.5px solid #e5e5e5",
            borderRadius: "28px",
            padding: "46px 54px",
            boxShadow: "0 16px 42px rgba(17, 17, 17, 0.07)",
          },
          children: [
            {
              type: "div",
              props: {
                style: {
                  width: `${ghAvatarSize + 18}px`,
                  height: `${ghAvatarSize + 18}px`,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  borderRadius: "36px",
                  backgroundColor: "#ffffff",
                  border: "1.5px solid #e5e5e5",
                  boxShadow: "0 12px 28px rgba(17, 17, 17, 0.08)",
                  flexShrink: 0,
                },
                children: ghAvatarNode,
              },
            },
            {
              type: "div",
              props: {
                style: {
                  width: "656px",
                  height: "376px",
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                },
                children: [
                  {
                    type: "div",
                    props: {
                      style: {
                        width: "656px",
                        display: "flex",
                        flexDirection: "row",
                        alignItems: "center",
                        justifyContent: "space-between",
                      },
                      children: [
                        {
                          type: "div",
                          props: {
                            style: {
                              display: "flex",
                              alignItems: "center",
                              gap: "10px",
                              padding: "8px 16px",
                              borderRadius: "999px",
                              backgroundColor: "#f6f6f6",
                              border: "1px solid #e5e5e5",
                              fontFamily: "IBM Plex Mono",
                              fontSize: "17px",
                              fontWeight: 500,
                              color: "#111111",
                            },
                            children: [
                              {
                                type: "svg",
                                props: {
                                  width: 18,
                                  height: 18,
                                  viewBox: "0 0 24 24",
                                  fill: "#111111",
                                  children: [
                                    {
                                      type: "path",
                                      props: {
                                        d: "M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0024 12c0-6.63-5.37-12-12-12z",
                                      },
                                    },
                                  ],
                                },
                              },
                              { type: "span", props: { children: `github.com/${gh.username}` } },
                            ],
                          },
                        },
                        {
                          type: "span",
                          props: {
                            style: {
                              fontFamily: "IBM Plex Mono",
                              fontSize: "14px",
                              fontWeight: 500,
                              color: "#6d6d6d",
                              letterSpacing: "0.08em",
                            },
                            children: "GITHUB · OVERVIEW",
                          },
                        },
                      ],
                    },
                  },
                  {
                    type: "div",
                    props: {
                      style: {
                        width: "656px",
                        display: "flex",
                        flexDirection: "column",
                        gap: "10px",
                      },
                      children: [
                        {
                          type: "div",
                          props: {
                            style: {
                              fontFamily: "Inter",
                              fontSize: "46px",
                              fontWeight: 600,
                              color: "#111111",
                              letterSpacing: "-0.03em",
                              lineHeight: 1.08,
                            },
                            children: gh.name,
                          },
                        },
                        {
                          type: "div",
                          props: {
                            style: {
                              fontFamily: "IBM Plex Mono",
                              fontSize: "19px",
                              fontWeight: 500,
                              color: "#555555",
                              lineHeight: 1.35,
                            },
                            children: sublineParts.join(" · "),
                          },
                        },
                        {
                          type: "div",
                          props: {
                            style: {
                              fontFamily: "Inter",
                              fontSize: "18px",
                              fontWeight: 400,
                              color: "#6d6d6d",
                              lineHeight: 1.5,
                              marginTop: "2px",
                            },
                            children: summaryText,
                          },
                        },
                      ],
                    },
                  },
                  {
                    type: "div",
                    props: {
                      style: {
                        width: "656px",
                        display: "flex",
                        flexDirection: "row",
                        alignItems: "center",
                        justifyContent: "space-between",
                        paddingTop: "18px",
                        borderTop: "1px solid #ececec",
                      },
                      children: [
                        {
                          type: "div",
                          props: {
                            style: {
                              display: "flex",
                              flexDirection: "row",
                              alignItems: "center",
                              gap: "8px",
                            },
                            children: gh.topLanguages.slice(0, 4).map((/** @type {string} */ lang) => ({
                              type: "div",
                              props: {
                                style: {
                                  display: "flex",
                                  padding: "7px 14px",
                                  borderRadius: "999px",
                                  backgroundColor: "#f6f6f6",
                                  border: "1px solid #e5e5e5",
                                  fontFamily: "IBM Plex Mono",
                                  fontSize: "15px",
                                  fontWeight: 400,
                                  color: "#555555",
                                },
                                children: lang,
                              },
                            })),
                          },
                        },
                        {
                          type: "div",
                          props: {
                            style: {
                              display: "flex",
                              padding: "8px 16px",
                              borderRadius: "999px",
                              backgroundColor: "#111111",
                              fontFamily: "IBM Plex Mono",
                              fontSize: "15px",
                              fontWeight: 500,
                              color: "#ffffff",
                            },
                            children: repoCountText,
                          },
                        },
                      ],
                    },
                  },
                ],
              },
            },
          ],
        },
      },
    },
  };

  const foregroundSvg = await satori(ghCardTree, {
    width: GH_WIDTH,
    height: GH_HEIGHT,
    fonts: [
      { name: "Inter", data: interRegular, weight: 400, style: "normal" },
      { name: "Inter", data: interMedium, weight: 500, style: "normal" },
      { name: "Inter", data: interSemiBold, weight: 600, style: "normal" },
      { name: "IBM Plex Mono", data: monoRegular, weight: 400, style: "normal" },
      { name: "IBM Plex Mono", data: monoMedium, weight: 500, style: "normal" },
    ],
  });

  await sharp(buildDotMatrixBackdrop(GH_WIDTH, GH_HEIGHT))
    .composite([{ input: Buffer.from(foregroundSvg), top: 0, left: 0 }])
    .jpeg({ quality: 90, mozjpeg: true, progressive: true })
    .toFile(GH_OG_OUT);

  const stat = await fs.stat(GH_OG_OUT);
  console.log(
    `[seo-assets] Generated public/og-github.jpg (${GH_WIDTH}x${GH_HEIGHT}, ${(stat.size / 1024).toFixed(1)} KB, repos=${gh.publicRepos})`,
  );

  // Persist link previews snapshot for zero-latency Contact hover cards
  const profile = data?.profile || {};
  const linkedinContact = (Array.isArray(data?.contact) ? data.contact : []).find((/** @type {any} */ c) =>
    /linkedin\.com\//i.test(String(c?.href || ""))
  );
  const linkPreviews = {
    github: {
      title: `${gh.username} — Overview`,
      description: gh.bio
        ? `${gh.bio} · ${gh.publicRepos} public repositories on GitHub.`
        : `${gh.name} has ${gh.publicRepos} public repositories available. Follow their code on GitHub.`,
      domain: `github.com/${gh.username}`,
      avatarSrc: ghAvatarDataUri ? "github-avatar.jpg" : gh.avatarUrl,
      ogImageSrc: "og-github.jpg",
      username: gh.username,
      name: gh.name,
      publicRepos: gh.publicRepos,
      followers: gh.followers,
      topLanguages: gh.topLanguages,
    },
    linkedin: {
      title: `${String(profile.name || "Ammar Ayyis Azizan").trim()} | LinkedIn`,
      description: truncateWords(
        `${String(profile.role || "").trim()}. ${String(profile.bio || "").trim()}`,
        150,
      ),
      domain: String(linkedinContact?.href || "https://linkedin.com/in/ayysz")
        .replace(/^https?:\/\//i, "")
        .replace(/\/+$/, ""),
      avatarSrc: String(profile.avatarUrl || "").trim() || "apple-touch-icon.png",
      ogImageSrc: "og-card.jpg",
    },
  };

  await fs.mkdir(path.dirname(LINK_PREVIEWS_OUT), { recursive: true });
  await fs.writeFile(LINK_PREVIEWS_OUT, JSON.stringify(linkPreviews, null, 2) + "\n", "utf8");
  console.log("[seo-assets] Wrote src/data/linkPreviews.json");
}

async function main() {
  const data = await loadPortfolioData();
  const [avatarBuf, ghMeta] = await Promise.all([
    loadAvatarBuffer(data?.profile?.avatarUrl),
    fetchGithubMetadata(data),
  ]);
  await Promise.all([
    generateOgCard(data, avatarBuf),
    generateGithubOgCard(data, ghMeta),
    generateAppleTouchIcon(avatarBuf, data?.profile?.name || "Ammar Ayyis Azizan"),
  ]);
}

main().catch((err) => {
  console.error("[seo-assets] Error:", err);
  process.exit(1);
});
