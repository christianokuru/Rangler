import 'dotenv/config'
import { defineConfig } from 'drizzle-kit'

// Migrations use the DIRECT Neon URL (never Hyperdrive). See docs/architecture.md.
const url = process.env.DATABASE_URL
if (!url) throw new Error('DATABASE_URL is not set (direct Neon URL, used for migrations only)')

export default defineConfig({
  out: './server/db/migrations',
  schema: './server/db/schema',
  dialect: 'postgresql',
  dbCredentials: { url },
  strict: true,
  verbose: true,
})
