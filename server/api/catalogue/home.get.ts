import { listCategories, listFeatured } from '../../services/catalogue'

export default defineCachedEventHandler(withErrors(async (event) => {
  const db = useDb(event)
  const [featured, categories] = await Promise.all([listFeatured(db, 8), listCategories(db)])
  return { featured, categories }
}), { maxAge: 60, swr: true, name: 'catalogue-home', getKey: () => 'home' })
