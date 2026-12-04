import { releaseExpiredReservations } from '../../services/orders'

export default defineTask({
  meta: { name: 'orders:release-reservations', description: 'Cancel unpaid orders after 30 minutes and release their stock' },
  async run({ context }) {
    const { db, env, close } = taskDeps(context as Parameters<typeof taskDeps>[0])
    try {
      const released = await releaseExpiredReservations(db, env)
      return { result: { released } }
    }
    finally {
      await close()
    }
  },
})
