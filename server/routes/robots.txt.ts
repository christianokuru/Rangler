export default defineEventHandler((event) => {
  setResponseHeader(event, 'Content-Type', 'text/plain; charset=utf-8')
  const site = useEnv(event).NUXT_PUBLIC_SITE_URL
  return `User-agent: *\nDisallow: /admin\nDisallow: /account\nDisallow: /checkout\nDisallow: /order/\nDisallow: /api/\nDisallow: /pay/\nAllow: /\n\nSitemap: ${site}/sitemap.xml\n`
})
