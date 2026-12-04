<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: 'admin' })
useSeoMeta({ title: 'Products', robots: 'noindex' })
const { call } = useAdminApi()
const q = ref('')
type Row = { id: string, name: string, slug: string, status: string, fromPriceKobo: number, stock: number, category: string, image: string | null, updatedAt: string }
const rows = ref<Row[]>([])
const cursor = ref<string | null>(null)
const loading = ref(false)

async function load(reset = true) {
  loading.value = true
  const page = await call(api('/api/admin/products', { query: { q: q.value || undefined, cursor: reset ? undefined : cursor.value ?? undefined, limit: 25 } }))
  loading.value = false
  if (!page) return
  rows.value = reset ? page.items : [...rows.value, ...page.items]
  cursor.value = page.nextCursor
}
onMounted(load)
let t: ReturnType<typeof setTimeout>
watch(q, () => {
  clearTimeout(t)
  t = setTimeout(load, 300)
})
</script>

<template>
  <UDashboardPanel>
    <template #header>
      <UDashboardNavbar title="Products">
        <template #right>
          <UButton
            to="/admin/products/new"
            icon="i-lucide-plus"
            label="New product"
          />
        </template>
      </UDashboardNavbar>
    </template>
    <template #body>
      <UInput
        v-model="q"
        icon="i-lucide-search"
        placeholder="Search by name or slug"
        class="max-w-sm"
      />
      <div class="overflow-x-auto">
        <table class="w-full text-sm">
          <thead class="text-left text-muted">
            <tr>
              <th class="py-2 pr-3" /><th class="py-2 pr-3">
                Name
              </th><th class="pr-3">
                Category
              </th><th class="pr-3">
                Status
              </th><th class="pr-3 text-right">
                From
              </th><th class="text-right">
                Stock
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="r in rows"
              :key="r.id"
              class="border-t border-default"
            >
              <td class="py-2 pr-3 w-12">
                <img
                  v-if="r.image"
                  :src="imageUrl(r.image, 80)"
                  alt=""
                  class="w-10 h-12 object-cover"
                >
              </td>
              <td class="pr-3">
                <NuxtLink
                  :to="`/admin/products/${r.id}`"
                  class="font-medium hover:underline"
                >{{ r.name }}</NuxtLink><div class="text-muted text-xs">
                  {{ r.slug }}
                </div>
              </td>
              <td class="pr-3">
                {{ r.category }}
              </td>
              <td class="pr-3">
                <UBadge
                  :color="r.status === 'active' ? 'success' : 'neutral'"
                  variant="subtle"
                  :label="r.status"
                />
              </td>
              <td class="pr-3 text-right tabular-nums">
                {{ formatNaira(r.fromPriceKobo) }}
              </td>
              <td
                class="text-right tabular-nums"
                :class="r.stock === 0 ? 'text-error' : ''"
              >
                {{ r.stock }}
              </td>
            </tr>
          </tbody>
        </table>
        <p
          v-if="!loading && !rows.length"
          class="text-sm text-muted py-6"
        >
          No products found.
        </p>
      </div>
      <UButton
        v-if="cursor"
        variant="outline"
        color="neutral"
        :loading="loading"
        label="Load more"
        class="self-start"
        @click="load(false)"
      />
    </template>
  </UDashboardPanel>
</template>
