import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    name: "domain-integration",
    environment: "node",
    passWithNoTests: true,
    fileParallelism: false,
    testTimeout: 30_000,
  },
});
