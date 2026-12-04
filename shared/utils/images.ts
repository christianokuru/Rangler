/**
 * Image URLs. Uploaded images live in R2 as `r2:<base>` with three WebP widths (`<base>-480.webp`,
 * `-960`, `-1600`) and are served by `/img/**`. Seed photography is hot-linked from the Pexels CDN
 * (allow-listed in the CSP), which resizes via query parameters.
 */
export const R2_WIDTHS = [480, 960, 1600] as const
const PEXELS = 'https://images.pexels.com/'

export function isAllowedRemoteImage(src: string): boolean {
  return src.startsWith(PEXELS)
}

export function imageUrl(src: string | null | undefined, width: number, aspect = 1.25): string {
  if (!src) return ''
  if (src.startsWith('r2:')) {
    const base = src.slice(3)
    const w = R2_WIDTHS.find(x => x >= width) ?? R2_WIDTHS[R2_WIDTHS.length - 1]
    return `/img/${base}-${w}.webp`
  }
  if (isAllowedRemoteImage(src)) {
    const url = new URL(src)
    url.search = ''
    url.searchParams.set('auto', 'compress')
    url.searchParams.set('cs', 'tinysrgb')
    url.searchParams.set('w', String(width))
    url.searchParams.set('h', String(Math.round(width * aspect)))
    url.searchParams.set('fit', 'crop')
    return url.toString()
  }
  return ''
}

export function imageSrcset(src: string | null | undefined, widths: number[], aspect = 1.25): string {
  if (!src) return ''
  if (src.startsWith('r2:')) {
    const base = src.slice(3)
    return R2_WIDTHS.map(w => `/img/${base}-${w}.webp ${w}w`).join(', ')
  }
  return widths.map(w => `${imageUrl(src, w, aspect)} ${w}w`).join(', ')
}
