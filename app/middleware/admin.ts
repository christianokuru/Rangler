/** UX only: the server checks the admin role and 2FA on every admin API call. */
export default defineNuxtRouteMiddleware(async (to) => {
  if (import.meta.server) return
  const session = await $fetch('/api/session').catch(() => null)
  if (session?.role !== 'admin') return navigateTo(`/admin/sign-in?redirect=${encodeURIComponent(to.fullPath)}`)
})
