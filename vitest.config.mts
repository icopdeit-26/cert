import path from "node:path";
import { defineConfig } from "vitest/config";
export default defineConfig({
  resolve: { alias: { "@": path.resolve("src"), "server-only": path.resolve("tests/server-only.ts") } },
  test: { include: ["tests/**/*.test.ts"], globalSetup: ["tests/global-setup.ts"], setupFiles: ["tests/env.ts"], fileParallelism: false, testTimeout: 60_000, hookTimeout: 120_000 },
});
