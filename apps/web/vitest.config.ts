import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
  test: {
    include: ["test/**/*.test.ts"],
    fileParallelism: false,
    setupFiles: ["test/setup.ts"],
    env: {
      NODE_ENV: "test",
      DATABASE_URL: process.env.TEST_DATABASE_URL ?? "postgres://fronteira:fronteira@localhost:5432/fronteira_test",
      OSM_GRAPH_PATH: "test/fixtures/grid.osm.json",
      OSM_GRAPH_KIND: "simulated",
      SHOW_UNVALIDATED_ACCESSES: "false",
      LOG_LEVEL: "warn",
      SESSION_SECRET: "test-secret-test-secret-test-secret-123456",
    },
  },
});
