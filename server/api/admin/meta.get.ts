import { listAllCategories, listProductOptions } from '../../services/admin-catalogue'

export default defineApiHandler(async (event) => {
  await requireAdminActor(event)
  const db = useDb(event)
  const [categories, products] = await Promise.all([listAllCategories(db), listProductOptions(db)])
  return { categories, products }
})
