import { CONSENT_COOKIE } from '#shared/utils/constants'

export type ConsentChoice = 'analytics' | 'essential'

/** Cookie choices. Essential only until the visitor opts in; "Reject" is as easy as "Accept". */
export function useConsent() {
  const cookie = useCookie<ConsentChoice | null>(CONSENT_COOKIE, { maxAge: 60 * 60 * 24 * 180, sameSite: 'lax', default: () => null })
  const settingsOpen = useState('consent-settings', () => false)
  const analyticsAllowed = computed(() => cookie.value === 'analytics')
  function choose(choice: ConsentChoice) {
    cookie.value = choice
    settingsOpen.value = false
  }
  return { choice: cookie, analyticsAllowed, settingsOpen, choose }
}
