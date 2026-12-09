import fs from "node:fs";
import path from "node:path";
import { defineConfig } from "astro/config";
import svelte from "@astrojs/svelte";
import sitemap from "@astrojs/sitemap";

function resolveSiteUrl() {
  const envSite = (process.env.ASTRO_SITE || "").trim();
  if (envSite) return envSite;

  try {
    const raw = fs.readFileSync(path.resolve("src/data/sheets.json"), "utf8");
    const parsed = JSON.parse(raw);
    const domain = String(parsed?.profile?.domain || "").trim();
    if (domain) {
      return /^https?:\/\//i.test(domain) ? domain : `https://${domain}`;
    }
  } catch {
    // Use default production domain fallback
  }

  return "https://ayysz.my.id";
}

export default defineConfig({
  integrations: [
    svelte(),
    sitemap({
      filter: (page) => !/\/(400|404|500)\/?$/.test(new URL(page).pathname),
    }),
  ],
  output: "static",
  site: resolveSiteUrl(),
  base: process.env.BASE_PATH || "/",
  server: {
    host: "127.0.0.1",
    port: 4173,
  },
});
