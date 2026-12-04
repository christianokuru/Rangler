import { describe, expect, it } from 'vitest'
import { hmacHex, sealJson, signValue, unsealJson, unsignValue } from '../../server/utils/crypto'
import { signWebhook, verifyWebhookSignature } from '../../server/services/payments'
import { createUnsubscribeToken, readUnsubscribeToken } from '../../server/services/unsubscribe'
import { buildCsp } from '../../server/utils/csp'
import { fakeProvider, testEnv } from '../helpers/db'

describe('signed values', () => {
  it('round-trips and rejects tampering or reuse for another purpose', async () => {
    const signed = await signValue('k'.repeat(32), 'cart', 'abc')
    expect(await unsignValue('k'.repeat(32), 'cart', signed)).toBe('abc')
    expect(await unsignValue('k'.repeat(32), 'cart', signed.replace('abc', 'abd'))).toBeNull()
    expect(await unsignValue('k'.repeat(32), 'order', signed)).toBeNull()
    expect(await unsignValue('k'.repeat(32), 'cart', 'garbage')).toBeNull()
  })
  it('seals JSON so it is unreadable and tamper-evident', async () => {
    const token = await sealJson('s'.repeat(32), { e: 'a@b.c' })
    expect(token).not.toContain('a@b.c')
    expect(await unsealJson('s'.repeat(32), token)).toEqual({ e: 'a@b.c' })
    const flipped = token.slice(0, -2) + (token.endsWith('A') ? 'B' : 'A') + token.slice(-1)
    expect(await unsealJson('s'.repeat(32), flipped)).toBeNull()
    expect(await unsealJson('x'.repeat(32), token)).toBeNull()
  })
})

describe('unsubscribe tokens', () => {
  it('carry no readable email and cannot be forged', async () => {
    const token = await createUnsubscribeToken(testEnv, 'Buyer@Example.com')
    expect(token).not.toMatch(/buyer|example/i)
    expect(await readUnsubscribeToken(testEnv, token)).toBe('buyer@example.com')
    const forged = await sealJson('wrong-secret-wrong-secret-wrong-secret', { p: 'mkt-unsub', e: 'victim@example.com', i: Date.now() / 1000 })
    expect(await readUnsubscribeToken(testEnv, forged)).toBeNull()
    const otherPurpose = await sealJson(testEnv.UNSUBSCRIBE_TOKEN_SECRET, { p: 'login', e: 'victim@example.com', i: Date.now() / 1000 })
    expect(await readUnsubscribeToken(testEnv, otherPurpose)).toBeNull()
  })
})

describe('Paystack webhook signatures', () => {
  const body = JSON.stringify({ event: 'charge.success', data: { reference: 'R1', amount: 100 } })
  const { provider } = fakeProvider()

  it('accepts a fresh signature in the new format', async () => {
    expect(await verifyWebhookSignature(provider, body, { signature: await signWebhook('whsec_test', body) })).toBe(true)
  })
  it('rejects a modified body, wrong secret, or stale timestamp (replay)', async () => {
    const sig = await signWebhook('whsec_test', body)
    expect(await verifyWebhookSignature(provider, body.replace('100', '1'), { signature: sig })).toBe(false)
    expect(await verifyWebhookSignature(provider, body, { signature: await signWebhook('whsec_other', body) })).toBe(false)
    expect(await verifyWebhookSignature(provider, body, { signature: await signWebhook('whsec_test', body, Date.now() - 10 * 60_000) })).toBe(false)
    expect(await verifyWebhookSignature(provider, body, {})).toBe(false)
  })
  it('accepts any of several v1 signatures during secret rotation', async () => {
    const good = await signWebhook('whsec_test', body)
    const t = good.split(',')[0]
    const combined = `${t},v1=whk_old:${'0'.repeat(128)},${good.split(',')[1]}`
    expect(await verifyWebhookSignature(provider, body, { signature: combined })).toBe(true)
  })
  it('supports the legacy x-paystack-signature header', async () => {
    expect(await verifyWebhookSignature(provider, body, { legacy: await hmacHex('sk_test_legacy', body, 'SHA-512') })).toBe(true)
    expect(await verifyWebhookSignature(provider, body, { legacy: 'ab'.repeat(64) })).toBe(false)
  })
})

describe('CSP', () => {
  it('locks scripts to hashes and forbids framing', () => {
    const csp = buildCsp(['abc='], { turnstile: false, production: true })
    expect(csp).toContain(`script-src 'self' 'sha256-abc='`)
    expect(csp).toContain(`frame-ancestors 'none'`)
    expect(csp).not.toContain('unsafe-eval')
    expect(csp).toContain('upgrade-insecure-requests')
  })
})
