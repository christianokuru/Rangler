/**
 * Creates (or promotes) an admin account. Admins can't sign up through the site.
 *
 *   npm run admin:create -- owner@example.com "Owner Name"
 *
 * The password is read from the ADMIN_PASSWORD environment variable, or typed at a hidden prompt.
 * On first sign-in at /admin the admin must set up two-factor authentication before anything else.
 */
import 'dotenv/config'
import { drizzle } from 'drizzle-orm/node-postgres'
import pg from 'pg'
import * as schema from '../server/db/schema'
import { createAdmin } from './seed'

async function promptHidden(question: string): Promise<string> {
  process.stdout.write(question)
  const stdin = process.stdin
  stdin.setRawMode?.(true)
  stdin.resume()
  stdin.setEncoding('utf8')
  return new Promise((resolve) => {
    let value = ''
    stdin.on('data', (chunk: string) => {
      for (const ch of chunk) {
        if (ch === '\r' || ch === '\n') {
          stdin.setRawMode?.(false)
          stdin.pause()
          process.stdout.write('\n')
          resolve(value)
          return
        }
        if (ch === '\u0003') process.exit(1)
        value = ch === '\u007f' ? value.slice(0, -1) : value + ch
      }
    })
  })
}

async function main() {
  const [email, name = 'Admin'] = process.argv.slice(2)
  if (!email || !/^[^@\s]+@[^@\s]+$/.test(email)) throw new Error('Usage: npm run admin:create -- <email> ["Full name"]')
  const url = process.env.DATABASE_URL
  if (!url) throw new Error('DATABASE_URL is not set (use the direct Neon URL for the target branch)')
  const password = process.env.ADMIN_PASSWORD ?? await promptHidden('Password (min 12 characters): ')
  const pool = new pg.Pool({ connectionString: url })
  try {
    await createAdmin(drizzle({ client: pool, schema }), email, password, name)
    console.log(`Admin ready: ${email.toLowerCase()}. Sign in at /admin and set up two-factor authentication.`)
  }
  finally {
    await pool.end()
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
})
