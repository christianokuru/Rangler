import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: {
    alias: { '#shared': fileURLToPath(new URL('./shared', import.meta.url)) },
  },
  test: {
    environment: 'node',
    setupFiles: ['dotenv/config'],
    // Service tests share one test database, so files run one at a time.
    fileParallelism: false,
    include: process.env.API_BASE_URL ? ['tests/api/**/*.test.ts'] : ['tests/unit/**/*.test.ts', 'tests/services/**/*.test.ts'],
    testTimeout: 20_000,
  },
})
