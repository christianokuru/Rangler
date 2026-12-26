// https://nuxt.com/docs/api/configuration/nuxt-config
const buildId = process.env.BUILD_ID ?? Date.now().toString(36)

export default defineNuxtConfig({
  modules: ['@nuxt/ui', '@nuxt/image', '@nuxt/eslint', '@nuxt/scripts', '@nuxt/test-utils/module'],

  components: [{ path: '~/components', pathPrefix: false }],

  devtools: { enabled: true },

  app: {
    head: {
      htmlAttrs: { lang: 'en-NG' },
      titleTemplate: '%s · Ringler',
      meta: [
        { name: 'theme-color', content: '#f7f3ec' },
        { name: 'format-detection', content: 'telephone=no' },
        { name: 'mobile-web-app-capable', content: 'yes' },
        { name: 'apple-mobile-web-app-title', content: 'Ringler' },
        { name: 'apple-mobile-web-app-status-bar-style', content: 'default' },
      ],
      link: [
        { rel: 'icon', href: '/favicon.svg', type: 'image/svg+xml' },
        { rel: 'manifest', href: '/manifest.webmanifest' },
        // Catalogue photos are hosted on Pexels: open the connection early (LCP on mobile).
        { rel: 'preconnect', href: 'https://images.pexels.com' },
        { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' },
      ],
    },
  },

  css: ['~/assets/css/main.css'],

  ui: {
    // Light theme only (D5): also removes the colour-mode inline script, which keeps the CSP simpler.
    colorMode: false,
    theme: { colors: ['primary', 'neutral', 'error', 'success', 'warning', 'info'] },
  },

  runtimeConfig: {
    public: {
      siteUrl: 'http://localhost:3100',
      turnstileSiteKey: '',
      paymentsMode: 'mock',
      googleEnabled: false,
    },
  },

  // Catalogue pages are served stale-while-revalidate from the edge cache (KV). Personal pages are never cached.
  routeRules: {
    '/': { swr: 300 },
    '/rings': { swr: 300 },
    '/rings/**': { swr: 300 },
    '/ring/**': { swr: 300 },
    '/lab-grown': { swr: 3600 },
    '/legal/**': { swr: 3600 },
    '/size-guide': { swr: 3600 },
    '/contact': { swr: 3600 },
    '/account': { ssr: false },
    '/account/**': { ssr: false },
    '/sign-in': { ssr: false },
    '/admin': { ssr: false },
    '/checkout': { ssr: false },
    '/admin/**': { ssr: false },
    '/order/**': { ssr: false, headers: { 'cache-control': 'private, no-store' } },
    '/pay/**': { ssr: false },
    '/unsubscribe': { ssr: false },
    '/_fonts/**': { headers: { 'cache-control': 'public, max-age=31536000, immutable' } },
  },

  sourcemap: { server: false, client: false },

  compatibilityDate: '2025-07-15',

  nitro: {
    preset: 'cloudflare_module',
    cloudflare: { deployConfig: true, nodeCompat: true },
    experimental: { tasks: true },
    // node-postgres optionally requires its native add-on; it can't run on Workers, so it's stubbed out.
    alias: { 'pg-native': 'unenv/mock/empty' },
    // Scheduled jobs are OFF (Dec 26) to save Neon free compute hours; must match wrangler.jsonc triggers.
    // To turn back on: { '0 */6 * * *': ['orders:release-reservations', 'email:outbox'], '17 3 * * *': ['privacy:retention'] }
    scheduledTasks: {},
    storage: {
      // Per-build prefix: after a deploy, cached HTML from the old build (which points at deleted JS chunks)
      // is never served. Old entries simply expire.
      cache: { driver: 'cloudflare-kv-binding', binding: 'KV', base: `b${buildId}` },
    },
    devStorage: {
      cache: { driver: 'memory' },
    },
  },

  typescript: { strict: true, typeCheck: false },

  eslint: { config: { stylistic: true } },

  fonts: {
    defaults: { subsets: ['latin'] },
    families: [
      { name: 'Cormorant Garamond', provider: 'google', weights: [300, 400, 500, 600], styles: ['normal', 'italic'], global: true },
      { name: 'Jost', provider: 'google', weights: [300, 400, 500], styles: ['normal'], global: true },
    ],
  },

  icon: {
    // Icons are bundled; nothing is fetched from the Iconify API at runtime (CSP connect-src 'self').
    // No server bundle: the client bundle (scanned, ~64 icons) serves SSR too, instead of the whole lucide set.
    serverBundle: false,
    clientBundle: { scan: true, sizeLimitKb: 80 },
    fallbackToApi: false,
    provider: 'none',
  },

  image: { provider: 'none' },
})
