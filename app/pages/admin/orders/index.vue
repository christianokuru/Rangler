<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: 'admin' })
useSeoMeta({ title: 'Orders', robots: 'noindex' })
const route = useRoute()
const { call } = useAdminApi()
const status = ref<OrderStatus | undefined>(typeof route.query.status === 'string' && (ORDER_STATUSES as readonly string[]).includes(route.query.status) ? route.query.status as OrderStatus : undefined)
const q = ref('')
type Row = { id: string, number: string, status: OrderStatus, email: string, name: string, totalKobo: number, createdAt: string, zone: string }
const rows = ref<Row[]>([])
const cursor = ref<string | null>(null)
const loading = ref(false)
async function load(reset = true) {
  loading.value = true
  const page = await call(api('/api/admin/orders', { query: { status: status.value as OrderStatus | undefined, q: q.value || undefined, cursor: reset ? undefined : cursor.value ?? undefined } }))
  loading.value = false
  if (!page) return
  rows.value = reset ? page.items : [...rows.value, ...page.items]
  cursor.value = page.nextCursor
}
onMounted(load)
let t: ReturnType<typeof setTimeout>
watch([q, status], () => {
  clearTimeout(t)
  t = setTimeout(load, 250)
})
const statusItems = [{ label: 'All statuses', value: undefined }, ...ORDER_STATUSES.map(s => ({ label: ORDER_STATUS_LABELS[s], value: s }))]
</script>

<template>
  <UDashboardPanel>
    <template #header>
      <UDashboardNavbar title="Orders" />
    </template>
    <template #body>
      <div class="flex flex-wrap gap-2">
        <UInput
          v-model="q"
          icon="i-lucide-search"
          placeholder="Order number or email"
          class="w-64"
        />
        <USelect
          v-model="status"
          :items="statusItems"
          aria-label="Filter by status"
          class="w-48"
        />
      </div>
      <div class="overflow-x-auto">
        <table class="w-full text-sm">
          <thead class="text-left text-muted">
            <tr>
              <th class="py-2 pr-3">
                Order
              </th><th class="pr-3">
                Customer
              </th><th class="pr-3">
                Status
              </th><th class="pr-3">
                Zone
              </th><th class="pr-3">
                Placed
              </th><th class="text-right">
                Total
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="r in rows"
              :key="r.id"
              class="border-t border-default"
            >
              <td class="py-2 pr-3">
                <NuxtLink
                  :to="`/admin/orders/${r.id}`"
                  class="font-medium hover:underline"
                >{{ r.number }}</NuxtLink>
              </td>
              <td class="pr-3">
                {{ r.name }}<div class="text-muted text-xs">
                  {{ r.email }}
                </div>
              </td>
              <td class="pr-3">
                <UBadge
                  :color="STATUS_COLORS[r.status]"
                  variant="subtle"
                  :label="ORDER_STATUS_LABELS[r.status]"
                />
              </td>
              <td class="pr-3">
                {{ findZone(r.zone)?.name }}
              </td>
              <td class="pr-3">
                {{ adminDate.format(new Date(r.createdAt)) }}
              </td>
              <td class="text-right tabular-nums">
                {{ formatNaira(r.totalKobo) }}
              </td>
            </tr>
          </tbody>
        </table>
        <p
          v-if="!loading && !rows.length"
          class="text-sm text-muted py-6"
        >
          No orders match.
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
