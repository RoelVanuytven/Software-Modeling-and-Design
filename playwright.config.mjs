import { defineConfig } from "@playwright/test";

// End-to-end tests: de echte pagina in Google Chrome, geopend als bestand (geen server nodig).
// Gebruikt de geïnstalleerde Chrome (channel "chrome"), dus geen extra browser-download.
export default defineConfig({
  testDir: "e2e",
  testMatch: "**/*.spec.mjs",
  fullyParallel: true,
  reporter: [["list"]],
  use: {
    channel: "chrome",
    viewport: { width: 1280, height: 900 },
  },
});
