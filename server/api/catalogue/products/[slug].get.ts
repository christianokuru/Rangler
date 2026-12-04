import { z } from 'zod'
import { getProduct, listApprovedReviews, relatedProducts } from '../../../services/catalogue'

const slugSchema = z.string().min(1).max(100).regex(/^[a-z0-9-]+$/)

export default defineCachedEventHandler(withErrors(async (event) => {
  const db = useDb(event)
  const product = await getProduct(db, paramValid(event, 'slug', slugSchema))
  const [related, reviews] = await Promise.all([relatedProducts(db, product.id), listApprovedReviews(db, product.id)])
  return { product, related, reviews }
}), { maxAge: 60, swr: true, name: 'catalogue-product', getKey: event => getRouterParam(event, 'slug')?.slice(0, 100) ?? '' })
