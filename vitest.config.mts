import { fileURLToPath } from "node:url";
import { loadEnv } from "vite";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./", import.meta.url)),
      "server-only": fileURLToPath(new URL("./test/server-only.ts", import.meta.url)),
    },
  },
  test: {
    include: ["lib/**/*.test.ts"],
    environment: "node",
    // Only FLOCK_SCHEDULE from .env.local, so tests can check the demo questions
    // never overlap the real schedule on a machine that has it.
    env: { FLOCK_SCHEDULE: loadEnv("development", process.cwd(), "FLOCK_").FLOCK_SCHEDULE ?? "" },
  },
});
