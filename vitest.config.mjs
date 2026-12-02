import { defineConfig } from "vitest/config";

// Unit tests voor de logica (scheduler, opslag) en de vragenbank.
// De browser-tests (Playwright) staan apart in e2e/ en draaien met `npm run test:e2e`.
export default defineConfig({
  test: {
    include: ["tests/**/*.test.js"],
    environment: "node",
    coverage: {
      provider: "v8",
      include: ["js/scheduler.js", "js/storage.js"],
      reporter: ["text", "html"],
      reportsDirectory: "coverage",
      // Rem voor wijzigingen (ook door een AI-agent): zakt de dekking onder deze grens, dan faalt de testrun.
      thresholds: {
        lines: 90,
        functions: 90,
        branches: 85,
        statements: 90,
      },
    },
  },
});
