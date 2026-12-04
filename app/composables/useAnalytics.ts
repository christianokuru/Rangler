import type { AnalyticsEvent } from '#shared/utils/constants'

/** First-party funnel events. Nothing is sent unless the visitor accepted analytics. */
export function useAnalytics() {
  const { analyticsAllowed } = useConsent()
  function track(event: AnalyticsEvent, data: { productId?: string, valueKobo?: number } = {}) {
    if (import.meta.server || !analyticsAllowed.value) return
    $fetch('/api/analytics', { method: 'POST', body: { event, ...data } }).catch(() => {})
  }
  return { track }
}
