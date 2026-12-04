import { searchQuery } from '#shared/schemas/store'
import { searchProducts } from '../services/catalogue'

export default defineCachedEventHandler(withErrors(async (event) => {
  const { q, limit } = queryValid(event, searchQuery)
  return { items: await searchProducts(useDb(event), q, limit) }
}), {
  maxAge: 60,
  swr: true,
  name: 'search',
  getKey: (event) => {
    const parsed = searchQuery.safeParse(getQuery(event))
    return parsed.success ? `${parsed.data.q.toLowerCase()}|${parsed.data.limit}` : 'invalid'
  },
})
