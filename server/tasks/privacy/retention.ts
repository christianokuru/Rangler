import { runRetention } from '../../services/privacy'

export default defineTask({
  meta: { name: 'privacy:retention', description: 'Delete or anonymise data past its retention period (docs/privacy.md)' },
  async run({ context }) {
    const { db, close } = taskDeps(context as Parameters<typeof taskDeps>[0])
    try {
      const result = await runRetention(db)
      console.info('[retention]', JSON.stringify(result))
      return { result }
    }
    finally {
      await close()
    }
  },
})
