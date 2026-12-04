import { z } from 'zod'
import { getCategory } from '../../../services/catalogue'

export default defineCachedEventHandler(withErrors(async (event) => {
  const category = await getCategory(useDb(event), paramValid(event, 'slug', z.string().max(60).regex(/^[a-z0-9-]+$/)))
  return { slug: category.slug, name: category.name, description: category.description }
}), { maxAge: 300, swr: true, name: 'catalogue-category', getKey: event => getRouterParam(event, 'slug')?.slice(0, 60) ?? '' })
