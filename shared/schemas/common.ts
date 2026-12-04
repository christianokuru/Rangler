import { z } from 'zod'

// Control characters, zero-width and bidi-override characters (written as escapes: some are line terminators).
// eslint-disable-next-line no-control-regex -- matching control characters is the purpose of this pattern
const CONTROL_CHARS = new RegExp('[\\u0000-\\u001F\\u007F-\\u009F\\u200B-\\u200F\\u2028-\\u202E\\u2066-\\u2069]', 'g')

/** Strips control characters (keeps emoji and any script), trims, collapses inner whitespace. */
export function cleanText(value: string): string {
  return value.replace(CONTROL_CHARS, ' ').replace(/\s+/g, ' ').trim()
}

export const text = (max: number, min = 1) =>
  z.string().max(max * 4).transform(cleanText).pipe(z.string().min(min, min === 1 ? 'Required' : `At least ${min} characters`).max(max, `At most ${max} characters`))

export const optionalText = (max: number) =>
  z.string().max(max * 4).transform(cleanText).pipe(z.string().max(max, `At most ${max} characters`)).optional().transform(v => v || undefined)

export const emailSchema = z.string().trim().toLowerCase().max(254).pipe(z.email('Enter a valid email address'))

/** Nigerian phone numbers: 0803 123 4567, +234 803 123 4567, 234-803-123-4567. Normalised to E.164. */
export const phoneSchema = z.string().max(40).transform((raw, ctx) => {
  const digits = raw.replace(/[\s\-().]/g, '')
  const match = /^(?:\+?234|0)([789][01]\d{8})$/.exec(digits)
  if (!match) {
    ctx.addIssue({ code: 'custom', message: 'Enter a Nigerian mobile number, like 0803 123 4567' })
    return z.NEVER
  }
  return `+234${match[1]}`
})

export const uuidSchema = z.uuid()

export const cursorQuery = z.object({
  cursor: z.string().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(48).default(12),
})
