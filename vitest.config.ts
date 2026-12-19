import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["app/tests/**/*.test.ts", "tests/**/*.test.ts"],
    coverage: {
      provider: "v8",
      include: ["app/**/*.ts"],
      exclude: ["app/tests/**"],
      reporter: ["text", "html"],
      thresholds: {
        lines: 80,
        functions: 80,
        branches: 80,
        statements: 80,
      },
    },
  },
});
