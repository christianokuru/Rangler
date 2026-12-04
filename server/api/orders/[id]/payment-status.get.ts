/**
 * For the confirmation page while an order is still awaiting payment: asks the provider whether the
 * payment failed, so we can offer a retry. It never marks anything paid (only the webhook does).
 */
export default defineApiHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const order = await requireOrderAccess(event)
  if (order.status !== 'pending_payment') return { status: order.status, payment: 'settled' as const }
  await rateLimit(event, 'payment-status', { max: 40, windowSeconds: 60 })
  const verified = await usePaymentProvider(event).verify(order.paymentReference).catch(() => null)
  const payment = verified?.status === 'failed' || verified?.status === 'abandoned' ? 'failed' as const : 'processing' as const
  return { status: order.status, payment, expiresAt: order.reservationExpiresAt }
})
