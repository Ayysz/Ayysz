import sheetsData from "./sheets.json";

/**
 * Default fallback portfolio data (automatically overridden by src/lib/data/sheets.json
 * when synced from Google Sheets via `npm run sync` or GitHub Actions).
 */
const DEFAULT_DATA = {
  profile: {
    name: "Raka Pratama",
    role: "Solution Architect & Fullstack Dev in Jakarta",
    domain: "pratama.studio",
    email: "raka@pratama.studio",
    avatarUrl: "",
    cvUrl: "",
    bio: "Solution Architect and Technical PM with roots in fullstack engineering and 2D game development. I turn ambiguous product goals into resilient systems teams can ship calmly.",
  },

  experience: [
    {
      period: "2023 — Now",
      title: "Solution Architect & Technical PM at NusaPay",
      location: "Jakarta, ID · Remote",
      projectId: "nusapay-ledger",
    },
    {
      period: "2021 — 2023",
      title: "Senior Fullstack Engineer at KalaOps",
      location: "Jakarta, ID",
      projectId: "kalaops-cockpit",
    },
    {
      period: "2019 — 2021",
      title: "Frontend & 2D Interactive Developer at Studio Arka",
      location: "Bandung, ID",
      projectId: "devtown-engine",
    },
  ],

  projects: [
    {
      id: "nusapay-ledger",
      year: "2025",
      index: "2025 · Architecture",
      title: "NusaPay Core Ledger Migration",
      summary: "Event-driven Go + Kafka settlement ledger cutting p99 latency from 480ms to 38ms across 3 squads.",
      problem: "End-of-day batch reconciliation stalled during peak traffic, causing merchant payout delays and noisy alerts.",
      architecture: "Event-sourced double-entry ledger with outbox pattern, Redis idempotency keys, and zero-downtime shadow reads.",
      outcome: "Sustained 1.2M+ daily transactions at 99.98% SLA and halved cross-squad release conflicts.",
      stack: ["Go", "Kafka", "PostgreSQL", "Redis", "Kubernetes"],
      diagramSvg: `
        <svg viewBox="0 0 280 110" fill="none" aria-hidden="true">
          <rect x="10" y="34" width="62" height="38" rx="5" stroke="#181c24" stroke-width="2" stroke-dasharray="4 2"/>
          <text x="41" y="57" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="9" fill="#181c24">Gateway</text>
          <path d="M74 53 H108" stroke="#1e56d9" stroke-width="2.2" stroke-linecap="round"/>
          <polygon points="106,49 114,53 106,57" fill="#1e56d9"/>
          <rect x="115" y="20" width="68" height="28" rx="5" stroke="#1e56d9" stroke-width="2"/>
          <text x="149" y="38" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="9" fill="#1e56d9">Kafka Bus</text>
          <rect x="115" y="62" width="68" height="28" rx="5" stroke="#197b52" stroke-width="2"/>
          <text x="149" y="80" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="9" fill="#197b52">Idempotency</text>
          <path d="M185 34 L212 48 M185 76 L212 58" stroke="#c93628" stroke-width="2" stroke-linecap="round"/>
          <rect x="212" y="34" width="58" height="38" rx="5" stroke="#181c24" stroke-width="2"/>
          <text x="241" y="57" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="9" fill="#181c24">Ledger DB</text>
        </svg>
      `,
      gallery: [
        {
          caption: "01 — Event-driven settlement topology (Gateway → Kafka → Ledger DB)",
          svg: `
            <svg viewBox="0 0 420 200" fill="none" aria-hidden="true">
              <rect x="24" y="68" width="88" height="58" rx="8" stroke="#181c24" stroke-width="2" stroke-dasharray="5 3" fill="#fff"/>
              <text x="68" y="101" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="11" fill="#181c24">API Gateway</text>
              <path d="M114 97 H156" stroke="#1e56d9" stroke-width="2.4" stroke-linecap="round"/>
              <polygon points="154,92 164,97 154,102" fill="#1e56d9"/>
              <rect x="166" y="40" width="100" height="44" rx="8" stroke="#1e56d9" stroke-width="2" fill="#fff"/>
              <text x="216" y="66" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="11" fill="#1e56d9">Kafka Bus</text>
              <rect x="166" y="112" width="100" height="44" rx="8" stroke="#197b52" stroke-width="2" fill="#fff"/>
              <text x="216" y="138" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="11" fill="#197b52">Redis Keys</text>
              <path d="M268 62 L308 88 M268 134 L308 108" stroke="#c93628" stroke-width="2" stroke-linecap="round"/>
              <rect x="310" y="68" width="86" height="58" rx="8" stroke="#181c24" stroke-width="2" fill="#fff"/>
              <text x="353" y="101" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="11" fill="#181c24">Ledger DB</text>
            </svg>
          `,
        },
        {
          caption: "02 — Zero-downtime dual-write & shadow read reconciliation (0.00% drift)",
          svg: `
            <svg viewBox="0 0 420 200" fill="none" aria-hidden="true">
              <rect x="28" y="74" width="84" height="50" rx="8" stroke="#181c24" stroke-width="2" fill="#fff"/>
              <text x="70" y="103" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="11" fill="#181c24">Traffic 100%</text>
              <path d="M114 90 L166 56 M114 108 L166 140" stroke="#181c24" stroke-width="2" stroke-linecap="round"/>
              <rect x="168" y="34" width="106" height="42" rx="8" stroke="#6d6d6d" stroke-width="1.8" stroke-dasharray="4 3" fill="#fff"/>
              <text x="221" y="59" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="10.5" fill="#6d6d6d">Legacy Monolith</text>
              <rect x="168" y="120" width="106" height="42" rx="8" stroke="#1e56d9" stroke-width="2" fill="#fff"/>
              <text x="221" y="145" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="10.5" fill="#1e56d9">Shadow Ledger</text>
              <path d="M276 55 L312 86 M276 141 L312 110" stroke="#197b52" stroke-width="2" stroke-linecap="round"/>
              <rect x="314" y="72" width="80" height="54" rx="8" stroke="#197b52" stroke-width="2" fill="#fff"/>
              <text x="354" y="96" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="10.5" fill="#197b52">Parity Diff</text>
              <text x="354" y="112" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="9.5" fill="#197b52">0.00% drift</text>
            </svg>
          `,
        },
        {
          caption: "03 — Settlement p99 latency drop after cutover (480ms → 38ms @ 1.2M tx/day)",
          svg: `
            <svg viewBox="0 0 420 200" fill="none" aria-hidden="true">
              <line x1="56" y1="32" x2="56" y2="164" stroke="#d5d8de" stroke-width="1.5"/>
              <line x1="56" y1="164" x2="386" y2="164" stroke="#d5d8de" stroke-width="1.5"/>
              <text x="48" y="48" text-anchor="end" font-family="IBM Plex Mono, monospace" font-size="9.5" fill="#6d6d6d">480ms</text>
              <text x="48" y="152" text-anchor="end" font-family="IBM Plex Mono, monospace" font-size="9.5" fill="#197b52">38ms</text>
              <path d="M64 46 L140 50 L185 48 L226 146 L300 150 L376 148" stroke="#1e56d9" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
              <line x1="205" y1="30" x2="205" y2="164" stroke="#c93628" stroke-width="1.5" stroke-dasharray="4 3"/>
              <text x="213" y="44" font-family="IBM Plex Mono, monospace" font-size="9.5" fill="#c93628">Cutover</text>
              <circle cx="376" cy="148" r="4.5" fill="#197b52"/>
            </svg>
          `,
        },
        {
          caption: "04 — Multi-squad canary rollout & automated rollback gates",
          svg: `
            <svg viewBox="0 0 420 200" fill="none" aria-hidden="true">
              <rect x="34" y="42" width="104" height="114" rx="8" stroke="#e5e5e5" stroke-width="1.5" fill="#fff"/>
              <text x="86" y="64" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="10" fill="#181c24">Squad Core</text>
              <rect x="48" y="80" width="76" height="22" rx="4" fill="#eef3ff" stroke="#1e56d9" stroke-width="1.2"/>
              <text x="86" y="95" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="9" fill="#1e56d9">Canary 5%</text>
              <rect x="48" y="112" width="76" height="22" rx="4" fill="#edf8f2" stroke="#197b52" stroke-width="1.2"/>
              <text x="86" y="127" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="9" fill="#197b52">SLA Passed</text>

              <rect x="158" y="42" width="104" height="114" rx="8" stroke="#e5e5e5" stroke-width="1.5" fill="#fff"/>
              <text x="210" y="64" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="10" fill="#181c24">Squad Payout</text>
              <rect x="172" y="80" width="76" height="22" rx="4" fill="#eef3ff" stroke="#1e56d9" stroke-width="1.2"/>
              <text x="210" y="95" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="9" fill="#1e56d9">Canary 50%</text>
              <rect x="172" y="112" width="76" height="22" rx="4" fill="#edf8f2" stroke="#197b52" stroke-width="1.2"/>
              <text x="210" y="127" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="9" fill="#197b52">Zero Drift</text>

              <rect x="282" y="42" width="104" height="114" rx="8" stroke="#e5e5e5" stroke-width="1.5" fill="#fff"/>
              <text x="334" y="64" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="10" fill="#181c24">Squad Ops</text>
              <rect x="296" y="80" width="76" height="22" rx="4" fill="#edf8f2" stroke="#197b52" stroke-width="1.2"/>
              <text x="334" y="95" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="9" fill="#197b52">Full 100%</text>
              <rect x="296" y="112" width="76" height="22" rx="4" fill="#f6f6f6" stroke="#181c24" stroke-width="1.2"/>
              <text x="334" y="127" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="9" fill="#181c24">Live Audit</text>
            </svg>
          `,
        },
      ],
    },
    {
      id: "kalaops-cockpit",
      year: "2024",
      index: "2024 · Fullstack",
      title: "KalaOps Release Cockpit",
      summary: "Real-time CI/CD health, sprint capacity, and incident timeline dashboard for 45 engineers.",
      problem: "PMs and tech leads chased status across four disconnected tools before every weekly release train.",
      architecture: "TypeScript + React frontend backed by Node.js webhooks, Postgres materialized views, and live SSE streams.",
      outcome: "Trimmed release-readiness syncs from 45 minutes to an async 5-minute board check (-42% deploy friction).",
      stack: ["TypeScript", "React", "Node.js", "PostgreSQL", "SSE"],
      diagramSvg: `
        <svg viewBox="0 0 280 110" fill="none" aria-hidden="true">
          <circle cx="34" cy="30" r="16" stroke="#181c24" stroke-width="2"/>
          <text x="34" y="33" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="8" fill="#181c24">CI</text>
          <circle cx="34" cy="78" r="16" stroke="#181c24" stroke-width="2"/>
          <text x="34" y="81" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="8" fill="#181c24">Git</text>
          <path d="M52 34 L106 50 M52 74 L106 58" stroke="#197b52" stroke-width="2" stroke-linecap="round"/>
          <rect x="108" y="30" width="76" height="48" rx="6" stroke="#197b52" stroke-width="2"/>
          <text x="146" y="52" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="9" fill="#197b52">SSE Hub</text>
          <text x="146" y="65" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="8" fill="#6d7482">Node + PG</text>
          <path d="M186 54 H212" stroke="#1e56d9" stroke-width="2" stroke-linecap="round"/>
          <rect x="214" y="28" width="56" height="52" rx="6" stroke="#1e56d9" stroke-width="2"/>
          <line x1="223" y1="42" x2="261" y2="42" stroke="#1e56d9" stroke-width="2"/>
          <line x1="223" y1="54" x2="255" y2="54" stroke="#181c24" stroke-width="2"/>
          <line x1="223" y1="66" x2="248" y2="66" stroke="#c93628" stroke-width="2"/>
        </svg>
      `,
    },
    {
      id: "devtown-engine",
      year: "2023",
      index: "2023 · 2D Game R&D",
      title: "DevTown 2D Overworld Engine",
      summary: "Zero-dependency 60fps HTML5 Canvas 2D tilemap engine with collision and dialogue state machine.",
      problem: "Built a tactile handheld-RPG portfolio experiment without shipping a multi-megabyte game runtime.",
      architecture: "Fixed-timestep Canvas loop, spatial tile grid collision, keyboard + touch D-pad, and SVG mail motion.",
      outcome: "Ships in 16KB gzipped and holds steady 60fps on mid-range mobile devices.",
      stack: ["HTML5 Canvas", "TypeScript", "GSAP", "SVG Motion"],
      diagramSvg: `
        <svg viewBox="0 0 280 110" fill="none" aria-hidden="true">
          <rect x="16" y="18" width="96" height="72" rx="6" stroke="#181c24" stroke-width="2"/>
          <path d="M16 42 H112 M16 66 H112 M48 18 V90 M80 18 V90" stroke="#181c24" stroke-opacity="0.2" stroke-width="1.2"/>
          <circle cx="64" cy="54" r="9" fill="#c93628" fill-opacity="0.16" stroke="#c93628" stroke-width="2"/>
          <path d="M114 54 C136 54, 134 32, 162 32" stroke="#c93628" stroke-width="2" stroke-dasharray="4 3"/>
          <rect x="164" y="18" width="98" height="28" rx="4" stroke="#1e56d9" stroke-width="2"/>
          <text x="213" y="36" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="9" fill="#1e56d9">60fps Loop</text>
          <rect x="164" y="60" width="98" height="28" rx="4" stroke="#197b52" stroke-width="2"/>
          <text x="213" y="78" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="9" fill="#197b52">Dialogue FSM</text>
        </svg>
      `,
    },
  ],

  education: [
    {
      period: "2015 — 2019",
      title: "B.Sc. in Informatics Engineering, Institut Teknologi Bandung",
      location: "Bandung, ID",
      logoUrl: "",
      logoSvg: `
        <svg viewBox="0 0 180 100" fill="none" aria-hidden="true">
          <rect x="62" y="14" width="56" height="68" rx="28" stroke="#1e56d9" stroke-width="2" fill="#f8faff"/>
          <path d="M74 44 L90 28 L106 44 L90 60 Z" stroke="#181c24" stroke-width="1.8" fill="#ffffff"/>
          <circle cx="90" cy="44" r="5" fill="#1e56d9"/>
          <text x="90" y="94" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="9.5" fill="#181c24">ITB · BANDUNG</text>
        </svg>
      `,
    },
  ],

  contact: [
    { label: "LinkedIn", value: "in/rakapratama", href: "https://www.linkedin.com" },
    { label: "GitHub", value: "@SandroHub013", href: "https://github.com/SandroHub013" },
    { label: "Email", value: "raka@pratama.studio", href: "mailto:raka@pratama.studio" },
  ],
};

/** @type {any} */
const s = sheetsData || {};

const defaultEduLogo = DEFAULT_DATA.education[0].logoSvg;

export const BOARD_DATA = {
  profile: {
    ...DEFAULT_DATA.profile,
    ...(s.profile || {}),
  },
  experience: Array.isArray(s.experience) && s.experience.length ? s.experience : DEFAULT_DATA.experience,
  projects:
    Array.isArray(s.projects) && s.projects.length
      ? s.projects.map((/** @type {any} */ p, /** @type {number} */ idx) => ({
          ...p,
          diagramSvg: p.diagramSvg || DEFAULT_DATA.projects[idx % DEFAULT_DATA.projects.length]?.diagramSvg || "",
        }))
      : DEFAULT_DATA.projects,
  education:
    Array.isArray(s.education) && s.education.length
      ? s.education.map((/** @type {any} */ edu) => ({
          ...edu,
          logoSvg: edu.logoSvg || defaultEduLogo,
        }))
      : DEFAULT_DATA.education,
  contact: Array.isArray(s.contact) && s.contact.length ? s.contact : DEFAULT_DATA.contact,
};
