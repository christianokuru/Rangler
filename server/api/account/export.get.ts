import { exportUserData } from '../../services/privacy'

export default defineApiHandler(async (event) => {
  const sessionUser = await requireUser(event)
  await rateLimit(event, 'export', { max: 5, windowSeconds: 3600, key: sessionUser.id })
  const data = await exportUserData(useDb(event), sessionUser.id)
  setResponseHeaders(event, {
    'Cache-Control': 'private, no-store',
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Disposition': `attachment; filename="ringler-my-data-${new Date().toISOString().slice(0, 10)}.json"`,
  })
  return JSON.stringify(data, null, 2)
})
