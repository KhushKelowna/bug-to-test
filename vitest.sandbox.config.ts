import { defineConfig } from "vitest/config";

// Needs Docker and the prepared copies (npm run prepare:bugs -- --only kit-case-id).
export default defineConfig({
  test: { include: ["src/**/*.sandbox.test.ts"], testTimeout: 180_000, hookTimeout: 180_000 },
});
