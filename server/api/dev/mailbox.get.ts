import { desc } from 'drizzle-orm'
import { emailOutbox } from '../../db/schema'

/** Local development only: read emails that would have been sent. Never available on an https deploy. */
export default defineApiHandler(async (event) => {
  const env = useEnv(event)
  if (!env.DEV_MAILBOX || env.isProduction) throw new AppError('NOT_FOUND', 'Not found')
  return useDb(event).select({ id: emailOutbox.id, to: emailOutbox.toEmail, kind: emailOutbox.kind, template: emailOutbox.template, subject: emailOutbox.subject, html: emailOutbox.html, headers: emailOutbox.headers, status: emailOutbox.status, createdAt: emailOutbox.createdAt })
    .from(emailOutbox).orderBy(desc(emailOutbox.createdAt)).limit(30)
})
