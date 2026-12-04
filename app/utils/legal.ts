/**
 * Legal page copy. Written to match what the site actually does (docs/privacy.md).
 * DRAFT: needs review by a qualified Nigerian lawyer before real trading.
 */
export interface LegalPage {
  title: string
  updated: string
  sections: { heading: string, body: string[] }[]
}

const D = '4 December 2026'

export const LEGAL_PAGES: Record<string, LegalPage> = {
  privacy: {
    title: 'Privacy policy',
    updated: D,
    sections: [
      { heading: 'Who we are', body: ['Ringler is a concept online jewellery store based in Lagos, Nigeria. Registered business name, RC number and address will be added before trading. Contact: hello@ringler.example.', 'We process personal data under the Nigeria Data Protection Act 2023 and the NDPC General Application and Implementation Directive 2025.'] },
      { heading: 'What we collect and why', body: ['To deliver your order: your name, email, phone number and delivery address (contract).', 'To let you sign in: your email, and your Google name and picture if you use Google sign-in (contract).', 'For marketing emails: your email and a record of when and where you agreed, only if you tick the box (consent).', 'Anonymous visit counts (product viewed, added to bag, checkout started, purchase), only if you accept analytics cookies. We store no IP address, no cookie ID and nothing that identifies you (consent).', 'We never see or store your card details: payment happens on Paystack’s secure page.'] },
      { heading: 'Who we share it with', body: ['Paystack (payments), Resend (sending email), Cloudflare (hosting, images), Neon (our database, hosted in London, UK) and our delivery riders (name, phone, address only). Each is bound by a data-processing agreement. Transfers outside Nigeria rely on the safeguards described in our records.'] },
      { heading: 'How long we keep it', body: ['Orders and invoices: 6 years (tax law), then anonymised. Guest bags: 30 days. Account bags: 180 days. Anonymous analytics: 13 months. Sent-email records: 90 days. Admin audit log: 2 years. A daily job deletes data when its time is up.'] },
      { heading: 'Your rights', body: ['You can access, correct, export or delete your data, withdraw consent, and object to processing. Signed-in customers can download their data and delete their account from the account page. Anyone can email hello@ringler.example; we reply within 30 days. You may also complain to the Nigeria Data Protection Commission.', 'Deleting an account removes your profile, addresses and bag. Orders we must keep for tax are kept with your name, email and address removed.'] },
    ],
  },
  cookies: {
    title: 'Cookie policy',
    updated: D,
    sections: [
      { heading: 'Essential cookies (always on)', body: ['rg_cart: remembers your bag for 30 days. better-auth.session_token and better-auth.session_data: keep you signed in. rg_consent: remembers your cookie choice for 6 months. These are needed for the store to work.'] },
      { heading: 'Analytics (only if you accept)', body: ['If you choose “Accept all”, the site sends anonymous counts of four steps (product viewed, added to bag, checkout started, purchase). No analytics cookie is set and no third-party script loads. “Reject all” is just as easy, and you can change your choice any time from “Cookie settings” in the footer.'] },
    ],
  },
  terms: {
    title: 'Terms of sale',
    updated: D,
    sections: [
      { heading: 'This is a concept store', body: ['Ringler is a demonstration store. Orders are not fulfilled and payments are in test mode. These terms show how a live store would work.'] },
      { heading: 'Ordering', body: ['You must be 18 or over to buy. Prices are in naira and include 7.5% VAT. The total, including delivery, is shown before you pay; there are no other fees. A contract is formed when we confirm your payment by email.', 'If a price on the site is clearly wrong, or a ring sells out while you pay, we will tell you and refund you in full.'] },
      { heading: 'Delivery', body: ['We deliver within Lagos only. See the delivery page for areas, prices and times. Someone must sign for the parcel.'] },
      { heading: 'Returns, resizing and faults', body: ['See our returns policy. Your rights under the Federal Competition and Consumer Protection Act 2018 are not affected.'] },
      { heading: 'Lab-grown diamonds', body: ['All our diamonds are laboratory-grown and come with an IGI grading report. They are chemically and physically diamond; we describe them clearly as lab-grown.'] },
    ],
  },
  returns: {
    title: 'Returns and resizing',
    updated: D,
    sections: [
      { heading: '14-day returns', body: ['Unworn rings in their original packaging, with the IGI report, can be returned within 14 days of delivery for a full refund to your original payment method. Message us first and we will arrange collection in Lagos. You pay the collection fee unless the ring is faulty.', 'Rings made to a size outside our standard range, engraved, or resized at your request can’t be returned unless faulty.'] },
      { heading: 'One free resize within 60 days', body: ['Not sure of her size? Choose your best guess. We will resize once, free, within 60 days of delivery (up to two sizes; full eternity rings can’t be resized).'] },
      { heading: 'Faults', body: ['If something is wrong with your ring, tell us and we will repair, replace or refund it.'] },
      { heading: 'Refunds', body: ['Refunds go back to the card or account you paid with. Banks usually show them within 5–10 business days.'] },
    ],
  },
  delivery: {
    title: 'Delivery in Lagos',
    updated: D,
    sections: [
      { heading: 'Areas and prices', body: [...DELIVERY_ZONES.map(z => `${z.name} (${z.areas}): ${formatNaira(z.priceKobo)}, ${z.eta}.`), `Delivery is free on orders over ${formatNaira(FREE_DELIVERY_THRESHOLD_KOBO)}.`] },
      { heading: 'How it works', body: ['Every ring is insured in transit and must be signed for. Our rider calls before arriving. You can choose plain outer packaging at checkout, so nobody can guess what’s inside.'] },
    ],
  },
}
