/** Admin API helper: shows errors as toasts and sends admins without 2FA to the security page. */
export function useAdminApi() {
  const toast = useToast()
  async function call<T>(promise: Promise<T>, success?: string): Promise<T | null> {
    try {
      const result = await promise
      if (success) toast.add({ title: success, color: 'success', icon: 'i-lucide-check' })
      return result
    }
    catch (error) {
      if (error instanceof ApiError && error.data.needsTwoFactor) {
        await navigateTo('/admin/security')
        return null
      }
      toast.add({ title: errorMessage(error), color: 'error', icon: 'i-lucide-circle-alert' })
      return null
    }
  }
  return { call }
}

export const adminDate = new Intl.DateTimeFormat('en-NG', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Lagos' })

export const STATUS_COLORS: Record<string, 'neutral' | 'warning' | 'success' | 'info' | 'error' | 'primary'> = {
  pending_payment: 'warning',
  paid: 'primary',
  fulfilled: 'info',
  shipped: 'info',
  delivered: 'success',
  cancelled: 'neutral',
  refunded: 'error',
}
