import type { H3Event } from 'h3'
import { paymentProvider } from '../services/payments'
import type { KVBinding } from '../types/cloudflare'

export function usePaymentProvider(event: H3Event) {
  return paymentProvider(useEnv(event), cloudflareEnv(event).KV as KVBinding | undefined)
}
