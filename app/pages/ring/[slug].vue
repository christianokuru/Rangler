<script setup lang="ts">
const route = useRoute()
const slug = computed(() => String(route.params.slug))
const { data, error } = await useApi(() => `/api/catalogue/products/${slug.value}`, { key: () => `product-${slug.value}` })
// Fail loudly: a 5xx is never put in the SWR edge cache, while an empty 200 page would be (for 5 minutes).
if (error.value && (error.value.statusCode ?? 500) >= 500) throw createError({ statusCode: 503, statusMessage: 'The store is briefly unavailable. Please try again.', fatal: true })
if (error.value || !data.value) throw createError({ statusCode: 404, statusMessage: 'This ring is no longer available', fatal: true })

const product = computed(() => data.value!.product)
type Variant = (typeof product.value.variants)[number]

const metals = computed(() => METALS.filter(m => product.value.variants.some(v => v.metal === m.code)))
const carats = computed(() => [...new Set(product.value.variants.map(v => v.caratLabel).filter((c): c is string => Boolean(c)))].sort((a, b) => Number(a) - Number(b)))
const sizes = computed(() => RING_SIZES.filter(s => product.value.variants.some(v => v.size === s)))

const metal = ref(metals.value[0]?.code ?? '')
const carat = ref<string | null>(carats.value.includes('1.5') ? '1.5' : carats.value[Math.floor((carats.value.length - 1) / 2)] ?? null)
const size = ref<string | null>(null)

const match = (v: Variant, s: string | null) => v.metal === metal.value && v.caratLabel === carat.value && v.size === s
const selected = computed<Variant | undefined>(() => product.value.variants.find(v => match(v, size.value)))
/** Price for the chosen metal/carat (size doesn't change price). */
const displayPrice = computed(() => product.value.variants.find(v => v.metal === metal.value && v.caratLabel === carat.value)?.priceKobo ?? product.value.fromPriceKobo)
const caratDelta = (c: string) => {
  const base = product.value.variants.find(v => v.metal === metal.value && v.caratLabel === carat.value)?.priceKobo ?? 0
  const other = product.value.variants.find(v => v.metal === metal.value && v.caratLabel === c)?.priceKobo ?? 0
  return other - base
}
const sizeState = (s: string) => product.value.variants.find(v => match(v, s))?.stock ?? 'out_of_stock'
const metalLabel = computed(() => METALS.find(m => m.code === metal.value)?.label ?? '')

const { add, busy } = useCart()
const sizeError = ref('')
async function addToBag() {
  if (!size.value) {
    sizeError.value = 'Choose a ring size. Not sure? Pick your best guess: one resize is free within 60 days.'
    document.getElementById('size-select')?.focus()
    return
  }
  if (!selected.value || selected.value.stock === 'out_of_stock') {
    sizeError.value = 'That size is sold out in this metal. Try another size or metal.'
    return
  }
  sizeError.value = ''
  await add(selected.value.id, 1, { productId: product.value.id, valueKobo: selected.value.priceKobo })
}

// Gallery progress + sticky add-to-cart on mobile.
const track = ref<HTMLElement>()
const progress = ref(0)
function onScroll() {
  const el = track.value
  if (el && el.scrollWidth > el.clientWidth) progress.value = el.scrollLeft / (el.scrollWidth - el.clientWidth)
}
const mainAtc = ref<HTMLElement>()
const showSticky = ref(false)
onMounted(() => {
  useAnalytics().track('view_product', { productId: product.value.id })
  if (!mainAtc.value) return
  const observer = new IntersectionObserver(([entry]) => {
    showSticky.value = !entry!.isIntersecting && entry!.boundingClientRect.top < 0
  })
  observer.observe(mainAtc.value)
  onBeforeUnmount(() => observer.disconnect())
})

const site = useRuntimeConfig().public.siteUrl
useSeoMeta({
  title: () => `${product.value.name}, ${product.value.subtitle ?? ''}`,
  description: () => product.value.description.slice(0, 155),
  ogTitle: () => product.value.name,
  ogDescription: () => product.value.subtitle ?? '',
  ogImage: () => imageUrl(product.value.images[0]?.src, 1200, 0.525),
  ogType: 'website',
})
useHead(() => ({
  link: [{ rel: 'canonical', href: `${site}/ring/${product.value.slug}` }],
  script: [{
    type: 'application/ld+json',
    innerHTML: JSON.stringify([
      {
        '@context': 'https://schema.org',
        '@type': 'Product',
        'name': product.value.name,
        'description': product.value.description,
        'image': product.value.images.map(i => imageUrl(i.src, 1200)),
        'brand': { '@type': 'Brand', 'name': 'Ringler' },
        'offers': {
          '@type': 'AggregateOffer',
          'priceCurrency': 'NGN',
          'lowPrice': (Math.min(...product.value.variants.map(v => v.priceKobo)) / 100).toFixed(2),
          'highPrice': (Math.max(...product.value.variants.map(v => v.priceKobo)) / 100).toFixed(2),
          'availability': product.value.variants.some(v => v.stock !== 'out_of_stock') ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
        },
        ...(product.value.rating.count ? { aggregateRating: { '@type': 'AggregateRating', 'ratingValue': product.value.rating.average, 'reviewCount': product.value.rating.count } } : {}),
      },
      {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        'itemListElement': [
          { '@type': 'ListItem', 'position': 1, 'name': 'Home', 'item': `${site}/` },
          { '@type': 'ListItem', 'position': 2, 'name': product.value.category.name, 'item': `${site}/rings/${product.value.category.slug}` },
          { '@type': 'ListItem', 'position': 3, 'name': product.value.name },
        ],
      },
    ]),
  }],
}))
</script>

<template>
  <div class="has-satc">
    <div class="pdp">
      <div class="gal">
        <div
          ref="track"
          class="track"
          tabindex="0"
          role="region"
          :aria-label="`${product.name} photos`"
          @scroll.passive="onScroll"
        >
          <RImg
            v-for="(img, i) in product.images"
            :key="img.id"
            :src="img.src"
            :alt="img.alt"
            :width="i === 0 ? 1100 : 800"
            :priority="i === 0"
            sizes="(min-width: 1024px) 58vw, 100vw"
            :widths="[480, 720, 960, 1200]"
          />
        </div>
        <div
          v-if="product.images.length > 1"
          class="prog"
          aria-hidden="true"
        >
          <i :style="{ left: `${progress * (100 - 100 / product.images.length)}%`, width: `${100 / product.images.length}%` }" />
        </div>
      </div>

      <div class="info">
        <div>
          <nav
            class="crumbs"
            aria-label="Breadcrumb"
          >
            <NuxtLink to="/">Home</NuxtLink><span aria-hidden="true">/</span><NuxtLink :to="`/rings/${product.category.slug}`">{{ product.category.name }}</NuxtLink>
          </nav>
          <h1
            class="h-l"
            style="margin-top:14px"
          >
            {{ product.name }}
          </h1>
          <p
            class="body mute"
            style="margin-top:8px"
          >
            {{ product.subtitle }}
          </p>
          <a
            v-if="product.rating.count"
            href="#reviews"
            class="small"
            style="display:inline-flex;gap:8px;margin-top:8px"
          ><span
            class="stars"
            aria-hidden="true"
          >{{ '★'.repeat(Math.round(product.rating.average ?? 0)) }}</span>{{ product.rating.average }} · {{ product.rating.count }} reviews</a>
        </div>
        <div>
          <div
            class="serif"
            style="font-size:30px"
            aria-live="polite"
          >
            {{ formatNaira(selected?.priceKobo ?? displayPrice) }}
          </div>
          <p
            class="small mute"
            style="margin-top:4px"
          >
            Includes VAT. Insured Lagos delivery from {{ formatNaira(DELIVERY_ZONES[0].priceKobo) }}, free over {{ formatNaira(FREE_DELIVERY_THRESHOLD_KOBO) }}.
          </p>
        </div>
        <hr class="goldrule">

        <fieldset
          v-if="metals.length"
          style="border:0;padding:0;margin:0"
        >
          <legend
            class="opt-l"
            style="width:100%"
          >
            <span>Metal</span><span>{{ metal === 'platinum' ? 'Platinum' : `18k ${metalLabel.toLowerCase()}` }}</span>
          </legend>
          <div class="opts">
            <button
              v-for="m in metals"
              :key="m.code"
              :class="{ on: metal === m.code }"
              :aria-pressed="metal === m.code"
              @click="metal = m.code"
            >
              <i :style="{ background: m.swatch }" />{{ m.label }}
            </button>
          </div>
        </fieldset>

        <fieldset
          v-if="carats.length > 1"
          style="border:0;padding:0;margin:0"
        >
          <legend
            class="opt-l"
            style="width:100%"
          >
            <span>Centre stone</span><span>{{ carat }} ct {{ product.shape ?? '' }}</span>
          </legend>
          <div class="opts">
            <button
              v-for="c in carats"
              :key="c"
              :class="{ on: carat === c }"
              :aria-pressed="carat === c"
              @click="carat = c"
            >
              {{ c }} ct <small v-if="caratDelta(c) !== 0">{{ caratDelta(c) > 0 ? '+' : '−' }}{{ formatNaira(Math.abs(caratDelta(c))) }}</small>
            </button>
          </div>
        </fieldset>

        <div class="f">
          <div class="opt-l">
            <label
              for="size-select"
              style="margin:0"
            >Ring size (US)</label><NuxtLink
              to="/size-guide"
              class="link"
              style="text-transform:none;letter-spacing:0;font-size:14px"
            >Size guide</NuxtLink>
          </div>
          <select
            id="size-select"
            v-model="size"
            class="sel"
            :aria-invalid="Boolean(sizeError)"
            aria-describedby="size-help"
            @change="sizeError = ''"
          >
            <option
              :value="null"
              disabled
            >
              Choose a size
            </option>
            <option
              v-for="s in sizes"
              :key="s"
              :value="s"
              :disabled="sizeState(s) === 'out_of_stock'"
            >
              US {{ s }}{{ sizeState(s) === 'out_of_stock' ? ' (sold out)' : '' }}
            </option>
          </select>
          <p
            v-if="sizeError"
            id="size-help"
            class="field-err"
            role="alert"
          >
            {{ sizeError }}
          </p>
          <p
            v-else-if="selected?.lowStockCount"
            id="size-help"
            class="hint"
            style="color:var(--gold-ink)"
          >
            Only {{ selected.lowStockCount }} left in this size.
          </p>
          <p
            v-else
            id="size-help"
            class="hint"
          >
            Not sure of her size? Choose your best guess: one resize is free within {{ FREE_RESIZE_DAYS }} days.
          </p>
        </div>

        <div ref="mainAtc">
          <button
            class="btn btn-p btn-block"
            :disabled="busy"
            @click="addToBag"
          >
            {{ busy ? 'Adding…' : 'Add to bag' }}
          </button>
        </div>

        <div style="display:flex;flex-direction:column;gap:14px">
          <div class="note">
            <UIcon
              name="i-lucide-package"
              class="ic"
            /><span>Delivered to you in plain packaging, insured and signed for. <span class="mute">1–4 business days anywhere in Lagos.</span></span>
          </div>
          <div class="note">
            <UIcon
              name="i-lucide-message-circle"
              class="ic"
            /><span>Questions before you buy? <a
              class="link"
              :href="CONTACT.whatsappUrl"
              target="_blank"
              rel="noopener"
            >Speak to a jeweller on WhatsApp</a></span>
          </div>
          <div class="note">
            <UIcon
              name="i-lucide-shield-check"
              class="ic"
            /><span>Secure payment by Paystack: card, bank transfer or USSD.</span>
          </div>
        </div>

        <div v-if="product.details.length || carat">
          <div class="opt-l">
            <span>The details</span>
          </div>
          <table class="spec">
            <tbody>
              <tr v-if="product.shape">
                <td class="mute">
                  Shape
                </td><td style="text-transform:capitalize">
                  {{ product.shape }}
                </td>
              </tr>
              <tr v-if="carat">
                <td class="mute">
                  Carat
                </td><td>{{ carat }} ct</td>
              </tr>
              <tr
                v-for="d in product.details"
                :key="d.label"
              >
                <td class="mute">
                  {{ d.label }}
                </td><td>{{ d.value }}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div>
          <details
            class="acc"
            open
          >
            <summary>
              Description <UIcon
                name="i-lucide-plus"
                class="ic"
                style="width:16px;height:16px"
              />
            </summary><p>{{ product.description || 'A ring made by hand in Lagos.' }}</p>
          </details>
          <details class="acc">
            <summary>
              Resizing and returns <UIcon
                name="i-lucide-plus"
                class="ic"
                style="width:16px;height:16px"
              />
            </summary><p>
              One free resize within {{ FREE_RESIZE_DAYS }} days. Unworn rings in their original packaging can be returned within {{ RETURNS_DAYS }} days for a full refund. <NuxtLink
                to="/legal/returns"
                class="link"
              >Returns policy</NuxtLink>
            </p>
          </details>
          <details class="acc">
            <summary>
              Delivery <UIcon
                name="i-lucide-plus"
                class="ic"
                style="width:16px;height:16px"
              />
            </summary><p>
              Insured delivery across Lagos, from {{ formatNaira(DELIVERY_ZONES[0].priceKobo) }} (free over {{ formatNaira(FREE_DELIVERY_THRESHOLD_KOBO) }}). You choose your area at checkout and see the exact price before paying. <NuxtLink
                to="/legal/delivery"
                class="link"
              >Delivery details</NuxtLink>
            </p>
          </details>
          <details class="acc">
            <summary>
              Care <UIcon
                name="i-lucide-plus"
                class="ic"
                style="width:16px;height:16px"
              />
            </summary><p>Warm water, a drop of washing-up liquid and a soft brush. Take it off for the gym and the pool.</p>
          </details>
        </div>
      </div>
    </div>

    <section
      id="reviews"
      class="sec"
      style="padding-bottom:0"
    >
      <div class="wrap">
        <div class="sec-h">
          <div>
            <div class="num">
              Reviews
            </div><h2
              class="h-m"
              style="margin-top:10px"
            >
              What customers say
            </h2>
          </div>
        </div>
        <p
          v-if="!data!.reviews.length"
          class="small mute"
        >
          No reviews yet. Reviews come only from customers whose ring has been delivered.
        </p>
        <ul
          v-else
          style="display:grid;gap:24px"
        >
          <li
            v-for="r in data!.reviews"
            :key="r.id"
            style="border-top:1px solid var(--line);padding-top:18px"
          >
            <div
              class="stars"
              :aria-label="`${r.rating} out of 5`"
            >
              {{ '★'.repeat(r.rating) }}{{ '☆'.repeat(5 - r.rating) }}
            </div>
            <p style="font-weight:500;margin-top:6px">
              {{ r.title }}
            </p>
            <p
              class="small"
              style="margin-top:6px;font-weight:300"
            >
              {{ r.body }}
            </p>
            <p
              class="small mute"
              style="margin-top:6px"
            >
              {{ r.authorName }} · verified purchase
            </p>
          </li>
        </ul>
      </div>
    </section>

    <section
      v-if="product.pair"
      class="sec"
      style="padding-bottom:0"
    >
      <div class="wrap">
        <div class="sec-h">
          <div>
            <div class="num">
              Complete the pair
            </div><h2
              class="h-m"
              style="margin-top:10px"
            >
              Made to be worn <em>together</em>
            </h2>
          </div>
        </div>
        <div class="pgrid">
          <ProductCard :product="product.pair" />
        </div>
      </div>
    </section>

    <section
      v-if="data!.related.length"
      class="sec"
    >
      <div class="wrap">
        <div class="sec-h">
          <div>
            <div class="num">
              You may also like
            </div><h2
              class="h-m"
              style="margin-top:10px"
            >
              More from {{ product.category.name.toLowerCase() }}
            </h2>
          </div>
        </div>
        <div class="row4">
          <ProductCard
            v-for="p in data!.related"
            :key="p.slug"
            :product="p"
          />
        </div>
      </div>
    </section>

    <div
      class="satc lg-hide"
      :class="{ hide: !showSticky }"
      :aria-hidden="!showSticky"
    >
      <div>
        <div class="small mute">
          {{ product.name }}
        </div><div
          class="serif"
          style="font-size:18px"
        >
          {{ formatNaira(selected?.priceKobo ?? displayPrice) }}
        </div>
      </div>
      <button
        class="btn btn-p"
        :disabled="busy"
        :tabindex="showSticky ? 0 : -1"
        @click="addToBag"
      >
        Add to bag
      </button>
    </div>
  </div>
</template>

<style scoped>
@media (min-width: 1024px) { .lg-hide { display: none } }
</style>
