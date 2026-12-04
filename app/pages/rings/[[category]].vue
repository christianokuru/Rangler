<script setup lang="ts">
const route = useRoute()
const router = useRouter()
const categorySlug = computed(() => (route.params.category as string | undefined) || undefined)

const PRICE_BANDS = [
  { label: 'Under ₦500,000', min: undefined, max: 500_000_00 },
  { label: '₦500,000 – ₦1,000,000', min: 500_000_00, max: 1_000_000_00 },
  { label: '₦1,000,000 – ₦2,000,000', min: 1_000_000_00, max: 2_000_000_00 },
  { label: 'Over ₦2,000,000', min: 2_000_000_00, max: undefined },
] as const
const SORT_LABELS = { 'featured': 'Featured', 'price-asc': 'Price: low to high', 'price-desc': 'Price: high to low', 'newest': 'Newest' } as const
type Sort = keyof typeof SORT_LABELS

const q = (key: string) => (typeof route.query[key] === 'string' ? route.query[key] as string : undefined)
const filters = computed(() => ({
  category: categorySlug.value,
  shape: q('shape'),
  metal: q('metal'),
  minPrice: q('minPrice'),
  maxPrice: q('maxPrice'),
  sort: (q('sort') ?? 'featured') as Sort,
}))

const { data: category, error: categoryError } = await useApi(() => `/api/catalogue/categories/${categorySlug.value}`, {
  key: () => `cat-${categorySlug.value}`,
  immediate: Boolean(categorySlug.value),
  watch: false,
})
// Fail loudly: a 5xx is never put in the SWR edge cache, while an empty 200 page would be (for 5 minutes).
if (categoryError.value && (categoryError.value.statusCode ?? 500) >= 500) throw createError({ statusCode: 503, statusMessage: 'The store is briefly unavailable. Please try again.', fatal: true })
if (categorySlug.value && !category.value) throw createError({ statusCode: 404, statusMessage: 'Collection not found', fatal: true })

const { data, status, error: listError } = await useApi('/api/catalogue/products', {
  query: computed(() => ({ ...filters.value, limit: 12 })),
  key: () => `list-${JSON.stringify(filters.value)}`,
})
if (listError.value && (listError.value.statusCode ?? 500) >= 500) throw createError({ statusCode: 503, statusMessage: 'The store is briefly unavailable. Please try again.', fatal: true })

const extra = ref<NonNullable<typeof data.value>['items']>([])
const nextCursor = ref<string | null>(null)
watch(data, (d) => {
  extra.value = []
  nextCursor.value = d?.nextCursor ?? null
}, { immediate: true })
const items = computed(() => [...(data.value?.items ?? []), ...extra.value])
const loadingMore = ref(false)

async function more() {
  if (!nextCursor.value) return
  loadingMore.value = true
  try {
    const page = await api('/api/catalogue/products', { query: { ...filters.value, limit: 12, cursor: nextCursor.value } })
    extra.value.push(...page.items)
    nextCursor.value = page.nextCursor
  }
  finally {
    loadingMore.value = false
  }
}

function setFilter(patch: Record<string, string | number | undefined>) {
  const merged: Record<string, unknown> = { ...route.query, ...patch }
  router.replace({ query: Object.fromEntries(Object.entries(merged).filter(([, v]) => v !== undefined && v !== '')) as Record<string, string> })
}
const activeCount = computed(() => ['shape', 'metal', 'minPrice', 'maxPrice'].filter(k => route.query[k]).length)
const sheetOpen = ref(false)
const title = computed(() => category.value?.name ?? 'All rings')

useSeoMeta({
  title: () => title.value,
  description: () => category.value?.description ?? 'Lab-grown diamond rings in 18k gold, delivered across Lagos.',
})
const siteUrl = useRuntimeConfig().public.siteUrl
useHead(() => ({
  script: [{
    type: 'application/ld+json',
    innerHTML: JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      'itemListElement': [
        { '@type': 'ListItem', 'position': 1, 'name': 'Home', 'item': `${siteUrl}/` },
        { '@type': 'ListItem', 'position': 2, 'name': title.value },
      ],
    }),
  }],
}))
</script>

<template>
  <div>
    <div class="wrap">
      <div class="cathead">
        <div>
          <nav
            class="crumbs"
            aria-label="Breadcrumb"
          >
            <NuxtLink to="/">Home</NuxtLink><span aria-hidden="true">/</span><span aria-current="page">{{ title }}</span>
          </nav>
          <h1
            class="h-xl"
            style="margin-top:16px"
          >
            <template v-if="category">
              {{ category.name.split(' ')[0] }} <em>{{ category.name.split(' ').slice(1).join(' ') }}</em>
            </template>
            <template v-else>
              All <em>rings</em>
            </template>
          </h1>
        </div>
        <p class="body mute">
          {{ category?.description ?? 'Every diamond is lab-grown with its own IGI report, set by hand in 18k gold.' }} Prices include VAT.
        </p>
      </div>
    </div>

    <div class="filters">
      <button
        :aria-expanded="sheetOpen"
        @click="sheetOpen = true"
      >
        <UIcon
          name="i-lucide-sliders-horizontal"
          class="ic"
          style="width:14px;height:14px"
        />Filter<span v-if="activeCount"> ({{ activeCount }})</span>
      </button>
      <NuxtLink
        v-if="!categorySlug"
        to="/rings/engagement-rings"
        class="lg-flex"
        style="align-items:center;font-size:12px;letter-spacing:.16em;text-transform:uppercase"
      >Engagement</NuxtLink>
      <span class="sp" />
      <label style="display:inline-flex;align-items:center;gap:6px;font-size:12px;letter-spacing:.16em;text-transform:uppercase;min-height:56px">
        <span>Sort</span>
        <select
          :value="filters.sort"
          aria-label="Sort rings"
          style="border:0;background:transparent;text-transform:none;letter-spacing:0;font-size:14px"
          @change="setFilter({ sort: ($event.target as HTMLSelectElement).value === 'featured' ? undefined : ($event.target as HTMLSelectElement).value })"
        >
          <option
            v-for="(label, key) in SORT_LABELS"
            :key="key"
            :value="key"
          >{{ label }}</option>
        </select>
      </label>
    </div>

    <div class="wrap">
      <p
        class="small mute"
        role="status"
        style="margin-bottom:20px"
      >
        {{ data?.total ?? 0 }} {{ data?.total === 1 ? 'ring' : 'rings' }}<template v-if="activeCount">
          · <button
            class="link"
            @click="setFilter({ shape: undefined, metal: undefined, minPrice: undefined, maxPrice: undefined })"
          >
            Clear filters
          </button>
        </template>
      </p>
      <div
        v-if="status === 'pending' && !items.length"
        class="pgrid"
        aria-busy="true"
      >
        <div
          v-for="n in 6"
          :key="n"
          class="p"
        >
          <div class="im skeleton" />
        </div>
      </div>
      <div
        v-else-if="!items.length"
        class="empty"
      >
        <p class="h-m">
          No rings match those filters
        </p>
        <p class="small mute">
          Try another shape or metal, or speak to a jeweller who can make it for you.
        </p>
        <button
          class="btn btn-o"
          @click="setFilter({ shape: undefined, metal: undefined, minPrice: undefined, maxPrice: undefined })"
        >
          Clear filters
        </button>
      </div>
      <div
        v-else
        class="pgrid"
      >
        <ProductCard
          v-for="(p, i) in items"
          :key="p.slug"
          :product="p"
          :priority="i < 2"
          sizes="(min-width: 1024px) 30vw, 50vw"
        />
      </div>
      <div
        v-if="nextCursor"
        style="display:flex;flex-direction:column;align-items:center;gap:14px;padding:72px 0 0"
      >
        <p class="small mute">
          Showing {{ items.length }} of {{ data?.total }}
        </p>
        <button
          class="btn btn-o"
          :disabled="loadingMore"
          @click="more"
        >
          {{ loadingMore ? 'Loading…' : 'Show more' }}
        </button>
      </div>
    </div>
    <div style="height:96px" />

    <USlideover
      v-model:open="sheetOpen"
      side="bottom"
      title="Filter"
      :ui="{ content: 'store max-h-[88dvh] lg:max-w-md lg:ml-auto', body: 'px-5 py-4', footer: 'px-5 py-4 border-t border-[var(--line)]' }"
    >
      <template #body>
        <fieldset style="border:0;padding:0;margin:0 0 24px">
          <legend
            class="opt-l"
            style="width:100%"
          >
            <span>Shape</span>
          </legend>
          <div class="opts">
            <button
              v-for="s in SHAPES"
              :key="s"
              class="chip"
              :class="{ on: filters.shape === s }"
              :aria-pressed="filters.shape === s"
              style="text-transform:capitalize"
              @click="setFilter({ shape: filters.shape === s ? undefined : s })"
            >
              {{ s }}
            </button>
          </div>
        </fieldset>
        <fieldset style="border:0;padding:0;margin:0 0 24px">
          <legend
            class="opt-l"
            style="width:100%"
          >
            <span>Metal</span>
          </legend>
          <div class="opts">
            <button
              v-for="m in METALS"
              :key="m.code"
              class="chip"
              :class="{ on: filters.metal === m.code }"
              :aria-pressed="filters.metal === m.code"
              @click="setFilter({ metal: filters.metal === m.code ? undefined : m.code })"
            >
              <i :style="{ background: m.swatch, width: '14px', height: '14px', borderRadius: '50%', border: '1px solid rgb(0 0 0/.15)' }" />{{ m.label }}
            </button>
          </div>
        </fieldset>
        <fieldset style="border:0;padding:0;margin:0">
          <legend
            class="opt-l"
            style="width:100%"
          >
            <span>Price</span>
          </legend>
          <div class="opts">
            <button
              v-for="b in PRICE_BANDS"
              :key="b.label"
              class="chip"
              :class="{ on: filters.minPrice === (b.min?.toString()) && filters.maxPrice === (b.max?.toString()) }"
              @click="setFilter({ minPrice: b.min, maxPrice: b.max })"
            >
              {{ b.label }}
            </button>
          </div>
        </fieldset>
      </template>
      <template #footer>
        <button
          class="btn btn-p btn-block"
          @click="sheetOpen = false"
        >
          Show {{ data?.total ?? 0 }} rings
        </button>
      </template>
    </USlideover>
  </div>
</template>
