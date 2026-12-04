import { sitemapEntries } from '../services/catalogue'

const STATIC = ['/', '/rings', '/lab-grown', '/legal/delivery', '/legal/returns', '/legal/privacy', '/legal/terms', '/legal/cookies', '/contact', '/size-guide']

export default defineCachedEventHandler(async (event) => {
  const site = useEnv(event).NUXT_PUBLIC_SITE_URL
  const { products, categories } = await sitemapEntries(useDb(event))
  const urls = [
    ...STATIC.map(p => `<url><loc>${site}${p}</loc></url>`),
    ...categories.map(c => `<url><loc>${site}/rings/${c.slug}</loc></url>`),
    ...products.map(p => `<url><loc>${site}/ring/${p.slug}</loc><lastmod>${p.updatedAt.toISOString()}</lastmod></url>`),
  ]
  setResponseHeader(event, 'Content-Type', 'application/xml; charset=utf-8')
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join('')}</urlset>`
}, { maxAge: 3600, swr: true, name: 'sitemap', getKey: () => 'sitemap' })
