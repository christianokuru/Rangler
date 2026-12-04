import { dashboard } from '../../services/admin-reports'

export default defineApiHandler(async (event) => {
  await requireAdminActor(event)
  return dashboard(useDb(event))
})
