/**
 * Storefront motion: Lenis smooth scrolling + AOS reveal-on-scroll.
 * - Skipped entirely for reduced-motion users and in /admin.
 * - Elements are tagged for AOS here, on the client, and only below the fold: server HTML stays fully visible
 *   (no-JS, crawlers, LCP) and nothing above the fold flickers.
 * - Lenis pauses while a dialog (bag, menu, search) locks body scroll, so the panel scrolls natively.
 */
import Lenis from 'lenis'
import AOS from 'aos'

/** [selector inside <main>, animation]. Children of grids get a small stagger. */
const TARGETS: [string, 'fade-up' | 'fade', boolean?][] = [
  ['.sec-h', 'fade-up'],
  ['.manifesto', 'fade-up'],
  ['.collage > *', 'fade-up', true],
  ['.split > *', 'fade-up', true],
  ['.row4 > *', 'fade-up', true],
  ['.pgrid > *', 'fade-up', true],
  ['.shapes', 'fade-up'],
  ['.svc', 'fade-up'],
]

export default defineNuxtPlugin((nuxtApp) => {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const router = useRouter()
  const isAdmin = () => router.currentRoute.value.path.startsWith('/admin')

  let lenis: Lenis | null = null
  const startLenis = () => {
    if (lenis || isAdmin()) return
    lenis = new Lenis({ autoRaf: true, lerp: 0.09, anchors: true })
  }
  const stopLenis = () => {
    lenis?.destroy()
    lenis = null
  }

  // Dialogs lock scroll with `overflow: hidden` on <body>; pause Lenis meanwhile.
  new MutationObserver(() => {
    if (!lenis) return
    if (getComputedStyle(document.body).overflow === 'hidden') lenis.stop()
    else lenis.start()
  }).observe(document.body, { attributes: true, attributeFilter: ['style'] })

  function tag() {
    const main = document.getElementById('main')
    if (!main || isAdmin()) return
    const fold = window.innerHeight
    for (const [selector, anim, stagger] of TARGETS) {
      main.querySelectorAll<HTMLElement>(selector).forEach((el) => {
        if (el.dataset.aos || el.getBoundingClientRect().top < fold) return
        el.dataset.aos = anim
        if (stagger) {
          const i = Array.prototype.indexOf.call(el.parentElement?.children ?? [], el) % 4
          el.style.setProperty('--aos-delay', `${i * 90}ms`)
        }
      })
    }
  }

  let started = false
  nuxtApp.hook('page:finish', () => {
    if (isAdmin()) return stopLenis()
    startLenis()
    lenis?.resize()
    requestAnimationFrame(() => {
      tag()
      if (!started) {
        AOS.init({ once: true, offset: 60, duration: 0, disableMutationObserver: true })
        started = true
      }
      else {
        AOS.refreshHard()
      }
    })
  })
})
