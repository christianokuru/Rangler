<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: 'admin' })
useSeoMeta({ title: 'Dashboard', robots: 'noindex' })
const { call } = useAdminApi()
type Dashboard = Awaited<ReturnType<typeof load>>
const data = ref<Dashboard | null>(null)
const load = () => api('/api/admin/dashboard')
onMounted(async () => {
  data.value = await call(load())
})
const maxDay = computed(() => Math.max(1, ...(data.value?.daily.map(d => d.revenueKobo) ?? [1])))
const funnelMax = computed(() => Math.max(1, ...(data.value?.funnel.map(f => f.count) ?? [1])))
const FUNNEL_LABELS: Record<string, string> = { view_product: 'Viewed a ring', add_to_cart: 'Added to bag', begin_checkout: 'Started checkout', purchase: 'Purchased' }
</script>

<template>
  <UDashboardPanel>
    <template #header>
      <UDashboardNavbar title="Dashboard" />
    </template>
    <template #body>
      <div
        v-if="!data"
        class="grid gap-4 sm:grid-cols-3"
      >
        <USkeleton
          v-for="n in 3"
          :key="n"
          class="h-24"
        />
      </div>
      <div
        v-else
        class="flex flex-col gap-6"
      >
        <div class="grid gap-4 sm:grid-cols-3">
          <UCard
            v-for="(s, k) in { 'Today': data.sales.today, 'Last 7 days': data.sales.week, 'Last 30 days': data.sales.month }"
            :key="k"
          >
            <p class="text-sm text-muted">
              {{ k }}
            </p>
            <p class="text-2xl font-serif mt-1">
              {{ formatNaira(s.revenueKobo) }}
            </p>
            <p class="text-sm text-muted">
              {{ s.orders }} paid {{ s.orders === 1 ? 'order' : 'orders' }}
            </p>
          </UCard>
        </div>
        <div class="grid gap-4 lg:grid-cols-2">
          <UCard>
            <template #header>
              <p class="font-medium">
                Revenue, last 14 days
              </p>
            </template>
            <p
              v-if="!data.daily.length"
              class="text-sm text-muted"
            >
              No paid orders yet.
            </p>
            <ul
              v-else
              class="flex flex-col gap-2"
            >
              <li
                v-for="d in data.daily"
                :key="d.day"
                class="grid grid-cols-[90px_1fr_110px] items-center gap-3 text-sm"
              >
                <span class="text-muted">{{ d.day.slice(5) }}</span>
                <span
                  class="h-2 bg-primary-500"
                  :style="{ width: `${(d.revenueKobo / maxDay) * 100}%` }"
                />
                <span class="text-right tabular-nums">{{ formatNaira(d.revenueKobo) }}</span>
              </li>
            </ul>
          </UCard>
          <UCard>
            <template #header>
              <p class="font-medium">
                Funnel, last 30 days <span class="text-muted text-sm">(visitors who accepted analytics)</span>
              </p>
            </template>
            <ul class="flex flex-col gap-3">
              <li
                v-for="f in data.funnel"
                :key="f.event"
                class="text-sm"
              >
                <div class="flex justify-between">
                  <span>{{ FUNNEL_LABELS[f.event] }}</span><span class="tabular-nums">{{ f.count }}</span>
                </div>
                <div class="h-2 bg-elevated mt-1">
                  <div
                    class="h-2 bg-primary-500"
                    :style="{ width: `${(f.count / funnelMax) * 100}%` }"
                  />
                </div>
              </li>
            </ul>
          </UCard>
          <UCard>
            <template #header>
              <p class="font-medium">
                Orders by status
              </p>
            </template>
            <div class="flex flex-wrap gap-2">
              <NuxtLink
                v-for="(n, s) in data.byStatus"
                :key="s"
                :to="`/admin/orders?status=${s}`"
              ><UBadge
                :color="STATUS_COLORS[s]"
                variant="subtle"
                :label="`${ORDER_STATUS_LABELS[s as OrderStatus]}: ${n}`"
              /></NuxtLink>
            </div>
          </UCard>
          <UCard>
            <template #header>
              <p class="font-medium">
                Low stock
              </p>
            </template>
            <p
              v-if="!data.lowStock.length"
              class="text-sm text-muted"
            >
              Nothing is running low.
            </p>
            <ul
              v-else
              class="text-sm flex flex-col gap-1"
            >
              <li
                v-for="v in data.lowStock"
                :key="v.sku"
                class="flex justify-between"
              >
                <NuxtLink
                  :to="`/admin/products/${v.productId}`"
                  class="hover:underline"
                >{{ v.product }} · {{ v.sku }}</NuxtLink><span :class="v.stock === 0 ? 'text-error' : ''">{{ v.stock }}</span>
              </li>
            </ul>
          </UCard>
        </div>
      </div>
    </template>
  </UDashboardPanel>
</template>
