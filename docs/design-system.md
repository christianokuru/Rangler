# Design system: Ringler (editorial luxury)

Chosen by the owner from sample 2 (`mockups/index.html`, D-22/D-23). DESIGN.md (Shop) no longer drives the look (D-20).
Audience: a man buying an expensive surprise engagement ring, mostly on a phone. Differentiator: IGI-certified lab-grown diamonds.

## 1. Tokens (`app/assets/css/main.css`)

| Token | Value | Use |
|---|---|---|
| `--paper` | `#f7f3ec` | Page background (warm ivory) |
| `--white` | `#ffffff` | Cards, inputs, chips |
| `--ink` | `#161410` | Text, primary buttons |
| `--stone` | `#6b645a` | Muted text (5.5:1 on paper) |
| `--hair` | `#e6e0d4` | Hairline rules, card borders |
| `--field` | `#8c8577` | Input borders (3.45:1, meets non-text 3:1) |
| `--gold` | `#b08d57` | Decorative only: rules, icons, stars, progress |
| `--gold-ink` | `#7a5c22` | Gold **text** (5.85:1), focus ring, eyebrows |
| `--gold-lt` | `#c9a96a` | Gold on dark bands |
| `--noir` / `--noir-2` | `#1a140f` / `#251d17` | Espresso bands, footer, cookie banner |
| `--err` / `--ok` | `#a1261f` / `#2f6b45` | Errors / success |
| Radius | `0` (`--ui-radius: 0rem`) | Square everything |

Nuxt UI (`app.config.ts`): `primary = gold` (a custom `--color-gold-*` palette, 700 = gold-ink), `neutral = stone`. Used as-is in the admin.

**Type**: Cormorant Garamond (300–600, roman + italic) for display; Jost (300–500) for text and UI. Self-hosted by `@nuxt/fonts`, latin subset, `font-display: swap`. Two families only.

| Class | Mobile | Desktop (≥1024px) |
|---|---|---|
| `.h-xl` | 50px / 1.0 | 88px |
| `.h-l` | 40px / 1.05 | 62px |
| `.h-m` | 30px / 1.12 | 38px |
| `.body` | 16px / 1.65, weight 300 | 17px |
| `.eyebrow` | 12px, 0.2em tracking, uppercase, gold-ink | same |
| `.num` | italic serif numerals ("No. 01", "i.") | same |

Text floor 12px; touch targets ≥ 44px; inputs 16px (no iOS zoom).

## 2. Components

| Store component | Built on | Notes |
|---|---|---|
| `SiteHeader` | custom + `USlideover` (menu), `UModal` (search) | Mobile: menu · wordmark · search · bag. Desktop: nav · wordmark · Search/Account/Bag(n) |
| `ProductCard`, `RImg` | native `<img>` with srcset | 4:5 crop, explicit size, lazy except LCP |
| `CartDrawer`, `CartLines`, `FreeDeliveryBar` | `USlideover` (focus trap, Esc) | Upsell slot, price-change and stock warnings per line |
| `OrderSummary`, `FormField` | native inputs | Inline errors with `role="alert"`, `aria-invalid` |
| `CookieBanner` | custom | Reject and Accept are equal buttons |
| `ShapeIcon` | inline SVG | Gold line drawings |
| Admin | `UDashboardGroup`, `UDashboardSidebar`, `UDashboardPanel`, `UCard`, `UInput`, `USelect`, `UModal`, `UBadge` | Nuxt UI's own look, gold primary |

Buttons: `.btn-p` (ink, gold-ink on hover), `.btn-o` (outline), `.btn-gold` (on dark), `.tlink` (text link with gold underline). All 54px tall, uppercase, 0.18em tracking.

## 3. Page layouts (mobile first → desktop)

- **Home**: arch-framed hero photo with rotating IGI badge and floating featured card → headline with inline photos → stats (IGI / 18k / 60 days) → promise paragraph → "The edit" (2 cols → 4) → collage → espresso "Grown, not mined" comparison → shapes grid (3 → 6) → "Planning a surprise?" services → footer. Desktop: hero is a 5/6 grid.
- **Collection** (`/rings/[category]`): title + intro → sticky-ish filter bar (Filter sheet from the bottom with shape/metal/price chips; sort select) → 2-col grid (3 on tablet/desktop) → "Show more" (cursor pagination). Empty state with "Clear filters".
- **Product**: swipeable gallery with progress line (desktop: 2-col image grid, sticky info column) → name, price, VAT/delivery note → metal / carat / size → Add to bag → delivery, WhatsApp, payment notes → details table → accordions → reviews → Complete the pair → related. Mobile sticky "Add to bag" bar appears once the main button scrolls away.
- **Bag drawer / bag page**: lines with qty stepper and warnings → free-delivery bar → subtotal → Checkout. Bag page adds the code field and full summary.
- **Checkout** (own minimal header): mobile collapsible summary on top; one-page form (email, name, phone, Lagos zone radio cards with prices, address, plain packaging, optional marketing) → total incl. VAT → Pay. Desktop: form left, summary right.
- **Order**: seal icon → status headline (processing / failed + retry / thank you) → timeline → items card.
- **Account**: tabs (Orders, Addresses, Email preferences, Privacy: download data / delete account).
- **Legal**: draft banner → long-form text, max 720px.
- **Admin**: sidebar (Dashboard, Orders, Products, Discounts, Reviews, Audit log, Security); tables collapse to horizontal scroll on mobile.

## 4. Interaction patterns

Image zoom on hover (desktop), slow 0.8s ease; badge rotates (28s); all motion disabled under `prefers-reduced-motion`. Drawers and sheets slide in (Nuxt UI). Toasts bottom-centre for cart errors. No countdowns, no fake scarcity: "Only N left" only when real stock ≤ 3.

## 5. Accessibility notes

- Contrast: muted and gold text darkened to pass 4.5:1 (see tokens). Pure `--gold` is never used for text on ivory.
- Visible focus: 2px gold-ink outline with offset.
- Skip link, landmarks, breadcrumbs with `aria-current`, `aria-live` price and order status, `role="alert"` on errors.
- Gallery is a focusable scroll region with a label.

## 6. Deviations from sample 2

- Bodoni/Noir product page variant (sample 1) dropped; product page uses ivory.
- The mock's "Not sure" size option is replaced with a required size select plus the free-resize hint (a variant must have a size for stock to be correct).
