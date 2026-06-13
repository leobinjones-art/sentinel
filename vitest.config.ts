import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    include: ['packages/sentinel/src/__tests__/**/*.test.ts', 'e2e/**/*.test.ts'],
    testTimeout: 10000,
  },
})
