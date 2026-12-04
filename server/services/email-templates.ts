/**
 * Email templates: small, table-free HTML that renders in Gmail/Apple Mail, plus a plain-text part.
 * Every dynamic value goes through `esc()`, so names or addresses can't inject HTML.
 */
import { CONTACT, ORDER_STATUS_LABELS, STORE_NAME, type OrderStatus } from '../../shared/utils/constants'
import { formatNaira } from '../../shared/utils/money'

export interface RenderedEmail {
  subject: string
  html: string
  text: string
}

export function esc(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', '\'': '&#39;' })[c] as string)
}

interface LayoutOptions {
  preheader: string
  body: string
  siteUrl: string
  unsubscribeUrl?: string
}

function layout({ preheader, body, siteUrl, unsubscribeUrl }: LayoutOptions): string {
  const legal = `<a href="${esc(siteUrl)}/legal/privacy" style="color:#6b645a">Privacy</a> · <a href="${esc(siteUrl)}/legal/terms" style="color:#6b645a">Terms of sale</a> · <a href="${esc(siteUrl)}/legal/returns" style="color:#6b645a">Returns</a>`
  const unsub = unsubscribeUrl
    ? `<p style="margin:12px 0 0">You're receiving this because you asked for news from ${STORE_NAME}. <a href="${esc(unsubscribeUrl)}" style="color:#161410">Unsubscribe</a></p>`
    : ''
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${STORE_NAME}</title></head>
<body style="margin:0;background:#f7f3ec;color:#161410;font-family:Helvetica,Arial,sans-serif">
<span style="display:none;max-height:0;overflow:hidden">${esc(preheader)}</span>
<div style="max-width:560px;margin:0 auto;padding:40px 24px">
<p style="font-family:Georgia,serif;font-size:22px;letter-spacing:.3em;text-transform:uppercase;margin:0 0 32px;text-align:center">${STORE_NAME}</p>
${body}
<hr style="border:0;border-top:1px solid #e6e0d4;margin:40px 0 20px">
<div style="font-size:12px;line-height:1.6;color:#6b645a">
<p style="margin:0">${STORE_NAME} · ${CONTACT.city} · ${CONTACT.email} · ${CONTACT.phone}</p>
<p style="margin:8px 0 0">${legal}</p>${unsub}
<p style="margin:8px 0 0">A concept store. No real orders are fulfilled.</p>
</div></div></body></html>`
}

const h1 = (text: string) => `<h1 style="font-family:Georgia,serif;font-weight:400;font-size:30px;line-height:1.15;margin:0 0 16px">${text}</h1>`
const p = (text: string) => `<p style="font-size:15px;line-height:1.6;margin:0 0 16px">${text}</p>`
const button = (href: string, label: string) => `<p style="margin:28px 0"><a href="${esc(href)}" style="display:inline-block;background:#161410;color:#f7f3ec;text-decoration:none;padding:16px 28px;font-size:13px;letter-spacing:.16em;text-transform:uppercase">${esc(label)}</a></p>`

export interface OrderEmailData {
  number: string
  customerName: string
  viewUrl: string
  items: { name: string, variant: string, quantity: number, lineTotalKobo: number }[]
  subtotalKobo: number
  discountKobo: number
  shippingKobo: number
  totalKobo: number
  vatKobo: number
  addressLines: string[]
  plainPackaging: boolean
}

function orderTable(o: OrderEmailData): string {
  const rows = o.items.map(i => `<tr><td style="padding:10px 0;border-bottom:1px solid #e6e0d4">${esc(i.name)}<br><span style="color:#6b645a;font-size:13px">${esc(i.variant)} · Qty ${i.quantity}</span></td><td style="padding:10px 0;border-bottom:1px solid #e6e0d4;text-align:right">${formatNaira(i.lineTotalKobo)}</td></tr>`).join('')
  const line = (label: string, value: string, strong = false) => `<tr><td style="padding:6px 0;${strong ? 'font-size:17px' : 'color:#6b645a'}">${label}</td><td style="padding:6px 0;text-align:right;${strong ? 'font-size:17px' : ''}">${value}</td></tr>`
  return `<table role="presentation" width="100%" style="border-collapse:collapse;font-size:14px;margin:8px 0 24px">${rows}
${line('Subtotal', formatNaira(o.subtotalKobo))}${o.discountKobo ? line('Discount', `−${formatNaira(o.discountKobo)}`) : ''}
${line('Insured delivery', o.shippingKobo ? formatNaira(o.shippingKobo) : 'Free')}${line('Total', formatNaira(o.totalKobo), true)}
<tr><td colspan="2" style="color:#6b645a;font-size:12px;padding-top:4px">Includes ${formatNaira(o.vatKobo)} VAT.</td></tr></table>`
}

export function magicLinkEmail(url: string, siteUrl: string): RenderedEmail {
  return {
    subject: `Your ${STORE_NAME} sign-in link`,
    html: layout({ siteUrl, preheader: 'Your sign-in link (valid for 10 minutes)', body: `${h1('Sign in to Ringler')}${p('Tap the button to sign in. The link works once and expires in 10 minutes.')}${button(url, 'Sign in')}${p('If you didn’t ask for this, you can ignore this email.')}` }),
    text: `Sign in to ${STORE_NAME}: ${url}\n\nThe link works once and expires in 10 minutes. If you didn't ask for this, ignore this email.`,
  }
}

export function orderConfirmationEmail(o: OrderEmailData, siteUrl: string): RenderedEmail {
  const packaging = o.plainPackaging ? ' It will arrive in plain outer packaging.' : ''
  return {
    subject: `Order ${o.number} confirmed`,
    html: layout({ siteUrl, preheader: `Thank you. Order ${o.number} is confirmed.`, body: `${h1(`Thank you, ${esc(o.customerName)}.`)}${p(`Your payment is confirmed and we’ve started on your order <strong>${esc(o.number)}</strong>.${packaging}`)}${orderTable(o)}${p(`<strong>Delivering to</strong><br>${o.addressLines.map(esc).join('<br>')}`)}${button(o.viewUrl, 'Track your order')}${p(`Returns: unworn rings within 14 days. One free resize within 60 days. <a href="${esc(siteUrl)}/legal/returns" style="color:#161410">Returns policy</a>.`)}` }),
    text: `Thank you, ${o.customerName}. Order ${o.number} is confirmed.\n\n${o.items.map(i => `${i.name} (${i.variant}) x${i.quantity}: ${formatNaira(i.lineTotalKobo)}`).join('\n')}\nTotal: ${formatNaira(o.totalKobo)} (includes ${formatNaira(o.vatKobo)} VAT)\n\nTrack your order: ${o.viewUrl}\nReturns policy: ${siteUrl}/legal/returns`,
  }
}

const STATUS_LEADS: Partial<Record<OrderStatus, string>> = {
  fulfilled: 'your ring is set, checked and boxed. We’ll let you know as soon as it leaves the workshop.',
  shipped: 'good news: your order is on its way. Our rider will call before arriving, and someone will need to sign for it.',
  delivered: 'your order has been delivered. We hope it was everything you hoped for. If you have a moment, tell other customers how it feels: you can leave a review from your order page once you’re signed in.',
}

export function orderStatusEmail(o: { number: string, customerName: string, viewUrl: string, status: OrderStatus, note?: string }, siteUrl: string): RenderedEmail {
  const label = ORDER_STATUS_LABELS[o.status]
  const lead = STATUS_LEADS[o.status] ?? `your order’s status is now “${label}”.`
  const cta = o.status === 'delivered' ? 'Review your ring' : 'View your order'
  return {
    subject: `Order ${o.number}: ${label}`,
    html: layout({ siteUrl, preheader: `${label}: order ${o.number}`, body: `${h1(esc(label))}${p(`Hi ${esc(o.customerName)}, ${lead}`)}${o.note ? p(`<strong>Note from us:</strong> ${esc(o.note)}`) : ''}${button(o.viewUrl, cta)}` }),
    text: `Hi ${o.customerName}, ${lead}\n${o.note ? `Note from us: ${o.note}\n` : ''}${cta}: ${o.viewUrl}`,
  }
}

export function refundEmail(o: { number: string, customerName: string, amountKobo: number, reason: string, viewUrl: string }, siteUrl: string): RenderedEmail {
  return {
    subject: `Refund for order ${o.number}`,
    html: layout({ siteUrl, preheader: `We've refunded ${formatNaira(o.amountKobo)}`, body: `${h1('Your refund is on its way')}${p(`Hi ${esc(o.customerName)}, we’ve refunded <strong>${formatNaira(o.amountKobo)}</strong> for order ${esc(o.number)} to your original payment method.`)}${o.reason ? p(`<strong>Reason:</strong> ${esc(o.reason)}`) : ''}${p('Banks usually show it within 5–10 business days.')}${button(o.viewUrl, 'View your order')}` }),
    text: `Hi ${o.customerName}, we've refunded ${formatNaira(o.amountKobo)} for order ${o.number} to your original payment method.${o.reason ? `\nReason: ${o.reason}` : ''}\nBanks usually show it within 5–10 business days.\nView your order: ${o.viewUrl}`,
  }
}

export function abandonedCartEmail(o: { checkoutUrl: string, items: string[] }, siteUrl: string, unsubscribeUrl: string): RenderedEmail {
  return {
    subject: 'Still deciding?',
    html: layout({ siteUrl, unsubscribeUrl, preheader: 'Your bag is saved. A jeweller can help if you have questions.', body: `${h1('Still deciding?')}${p(`You left ${o.items.map(esc).join(', ')} in your bag. It’s saved for you.`)}${p(`Questions about size or the diamond? A jeweller can help on <a href="${CONTACT.whatsappUrl}" style="color:#161410">WhatsApp</a>.`)}${button(o.checkoutUrl, 'Return to your bag')}` }),
    text: `You left ${o.items.join(', ')} in your bag. Return to it: ${o.checkoutUrl}\n\nUnsubscribe: ${unsubscribeUrl}`,
  }
}
