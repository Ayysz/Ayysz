import { defineConfig } from "astro/config";
import svelte from "@astrojs/svelte";

export default defineConfig({
  integrations: [svelte()],
  output: "static",
  site: process.env.ASTRO_SITE || undefined,
  base: process.env.BASE_PATH || "/",
  server: {
    host: "127.0.0.1",
    port: 4173,
  },
});
