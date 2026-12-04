import { catalogueQuery } from '#shared/schemas/store'
import { listProducts } from '../../../services/catalogue'

export default defineCachedEventHandler(withErrors(async (event) => {
  return listProducts(useDb(event), queryValid(event, catalogueQuery))
}), {
  maxAge: 60,
  swr: true,
  name: 'catalogue-products',
  // Key on the validated query only, so junk parameters can't fill the cache.
  getKey: (event) => {
    const parsed = catalogueQuery.safeParse(getQuery(event))
    return parsed.success ? JSON.stringify(parsed.data) : 'invalid'
  },
})
