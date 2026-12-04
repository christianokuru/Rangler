import { processOutbox } from '../../services/email'

export default defineTask({
  meta: { name: 'email:outbox', description: 'Send or retry queued emails' },
  async run({ context }) {
    const { db, env, close } = taskDeps(context as Parameters<typeof taskDeps>[0])
    try {
      return { result: await processOutbox(db, env, 50) }
    }
    finally {
      await close()
    }
  },
})
