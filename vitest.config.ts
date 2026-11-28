import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: { include: ['{app,shared,adapters/*}/**/*.test.ts'], passWithNoTests: true },
});
