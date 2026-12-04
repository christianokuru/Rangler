<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: 'admin' })
useSeoMeta({ title: 'Order', robots: 'noindex' })
const route = useRoute()
const id = String(route.params.id)
const { call } = useAdminApi()
type Order = Awaited<ReturnType<typeof fetchOrder>>
const fetchOrder = () => api(`/api/admin/orders/${id}`)
const order = ref<Order | null>(null)
const busy = ref(false)
async function load() {
  order.value = await call(fetchOrder())
}
onMounted(load)

const next = computed(() => {
  const s = order.value?.status as OrderStatus | undefined
  return s ? ORDER_TRANSITIONS[s].filter((t): t is 'fulfilled' | 'shipped' | 'delivered' => ['fulfilled', 'shipped', 'delivered'].includes(t)) : []
})
const note = ref('')
async function move(status: 'fulfilled' | 'shipped' | 'delivered') {
  busy.value = true
  if (await call(api(`/api/admin/orders/${id}/status`, { method: 'POST', body: { status, note: note.value || undefined } }), status === 'shipped' ? 'Marked shipped. The customer has been emailed.' : 'Status updated')) {
    note.value = ''
    await load()
  }
  busy.value = false
}

const refundOpen = ref(false)
const refund = reactive({ naira: 0, reason: '', restock: {} as Record<string, number> })
const remaining = computed(() => (order.value ? order.value.totalKobo - order.value.refundedKobo : 0))
function openRefund() {
  refund.naira = remaining.value / 100
  refund.reason = ''
  refund.restock = {}
  refundOpen.value = true
}
async function doRefund() {
  busy.value = true
  const restockItems = Object.entries(refund.restock).filter(([, q]) => q > 0).map(([orderItemId, quantity]) => ({ orderItemId, quantity }))
  if (await call(api(`/api/admin/orders/${id}/refund`, { method: 'POST', body: { amountKobo: Math.round(refund.naira * 100), reason: refund.reason, restockItems } }), 'Refund issued')) {
    refundOpen.value = false
    await load()
  }
  busy.value = false
}

const cancelOpen = ref(false)
const cancelReason = ref('')
async function doCancel() {
  busy.value = true
  if (await call(api(`/api/admin/orders/${id}/cancel`, { method: 'POST', body: { reason: cancelReason.value } }), 'Order cancelled')) {
    cancelOpen.value = false
    await load()
  }
  busy.value = false
}
const canCancel = computed(() => order.value && ORDER_TRANSITIONS[order.value.status as OrderStatus].includes('cancelled'))
const canRefund = computed(() => order.value && ['paid', 'fulfilled', 'shipped', 'delivered'].includes(order.value.status) && remaining.value > 0)
</script>

<template>
  <UDashboardPanel>
    <template #header>
      <UDashboardNavbar :title="order?.number ?? 'Order'">
        <template #leading>
          <UButton
            to="/admin/orders"
            icon="i-lucide-arrow-left"
            variant="ghost"
            color="neutral"
            aria-label="Back to orders"
          />
        </template>
        <template #right>
          <UBadge
            v-if="order"
            :color="STATUS_COLORS[order.status]"
            variant="subtle"
            :label="ORDER_STATUS_LABELS[order.status as OrderStatus]"
          />
        </template>
      </UDashboardNavbar>
    </template>
    <template #body>
      <USkeleton
        v-if="!order"
        class="h-64"
      />
      <div
        v-else
        class="grid gap-6 xl:grid-cols-[2fr_1fr]"
      >
        <div class="flex flex-col gap-6">
          <UCard>
            <template #header>
              <p class="font-medium">
                Items
              </p>
            </template>
            <table class="w-full text-sm">
              <tbody>
                <tr
                  v-for="i in order.items"
                  :key="i.id"
                  class="border-t border-default first:border-0"
                >
                  <td class="py-2">
                    {{ i.productName }}<div class="text-muted text-xs">
                      {{ i.variantLabel }} · {{ i.sku }}<span v-if="i.restockedQuantity"> · {{ i.restockedQuantity }} restocked</span>
                    </div>
                  </td>
                  <td class="text-right">
                    × {{ i.quantity }}
                  </td>
                  <td class="text-right tabular-nums">
                    {{ formatNaira(i.lineTotalKobo) }}
                  </td>
                </tr>
              </tbody>
            </table>
            <dl class="grid grid-cols-2 gap-1 text-sm mt-4 max-w-xs ml-auto">
              <dt class="text-muted">
                Subtotal
              </dt><dd class="text-right">
                {{ formatNaira(order.subtotalKobo) }}
              </dd>
              <template v-if="order.discountKobo">
                <dt class="text-muted">
                  Discount {{ order.discountCode }}
                </dt><dd class="text-right">
                  −{{ formatNaira(order.discountKobo) }}
                </dd>
              </template>
              <dt class="text-muted">
                Delivery
              </dt><dd class="text-right">
                {{ formatNaira(order.shippingKobo) }}
              </dd>
              <dt class="font-medium">
                Total
              </dt><dd class="text-right font-medium">
                {{ formatNaira(order.totalKobo) }}
              </dd>
              <template v-if="order.refundedKobo">
                <dt class="text-error">
                  Refunded
                </dt><dd class="text-right text-error">
                  {{ formatNaira(order.refundedKobo) }}
                </dd>
              </template>
            </dl>
          </UCard>
          <UCard>
            <template #header>
              <p class="font-medium">
                History
              </p>
            </template>
            <ul class="text-sm flex flex-col gap-2">
              <li
                v-for="e in order.events"
                :key="e.id"
              >
                <span class="text-muted">{{ adminDate.format(new Date(e.createdAt)) }}</span> · {{ ORDER_STATUS_LABELS[e.toStatus as OrderStatus] }} <span class="text-muted">by {{ e.actor }}</span><div
                  v-if="e.note"
                  class="text-muted"
                >
                  {{ e.note }}
                </div>
              </li>
              <li
                v-for="r in order.refunds"
                :key="r.id"
              >
                <span class="text-muted">{{ adminDate.format(new Date(r.createdAt)) }}</span> · Refund {{ formatNaira(r.amountKobo) }} <span class="text-muted">by {{ r.actor }}: {{ r.reason }}</span>
              </li>
            </ul>
          </UCard>
        </div>
        <div class="flex flex-col gap-6">
          <UCard>
            <template #header>
              <p class="font-medium">
                Actions
              </p>
            </template>
            <div class="flex flex-col gap-3">
              <UTextarea
                v-if="next.length"
                v-model="note"
                placeholder="Note for the customer (optional, e.g. rider ETA)"
                :rows="2"
                maxlength="300"
              />
              <UButton
                v-for="s in next"
                :key="s"
                :loading="busy"
                :label="`Mark ${ORDER_STATUS_LABELS[s].toLowerCase()}`"
                block
                @click="move(s)"
              />
              <UButton
                v-if="canRefund"
                variant="outline"
                color="neutral"
                label="Refund…"
                block
                @click="openRefund"
              />
              <UButton
                v-if="canCancel"
                variant="outline"
                color="error"
                label="Cancel order…"
                block
                @click="cancelOpen = true"
              />
              <p
                v-if="!next.length && !canRefund && !canCancel"
                class="text-sm text-muted"
              >
                No actions available.
              </p>
            </div>
          </UCard>
          <UCard>
            <template #header>
              <p class="font-medium">
                Customer
              </p>
            </template>
            <p class="text-sm">
              {{ order.shippingAddress.fullName }}<br>{{ order.email }}<br>{{ order.shippingAddress.phone }}
            </p>
            <p class="text-sm mt-3">
              {{ order.shippingAddress.line1 }}<template v-if="order.shippingAddress.line2">
                <br>{{ order.shippingAddress.line2 }}
              </template><br>{{ order.shippingAddress.area }} · {{ findZone(order.zone)?.name }}<template v-if="order.shippingAddress.landmark">
                <br>Landmark: {{ order.shippingAddress.landmark }}
              </template>
            </p>
            <UBadge
              v-if="order.plainPackaging"
              class="mt-3"
              color="warning"
              variant="subtle"
              label="Plain packaging (surprise)"
            />
            <p class="text-xs text-muted mt-3">
              Payment ref {{ order.paymentReference }}
            </p>
          </UCard>
        </div>
      </div>

      <UModal
        v-model:open="refundOpen"
        title="Refund"
      >
        <template #body>
          <div class="flex flex-col gap-3">
            <UFormField :label="`Amount (₦, up to ${formatNaira(remaining)})`">
              <UInput
                v-model.number="refund.naira"
                type="number"
                :max="remaining / 100"
                min="1"
                class="w-full"
              />
            </UFormField>
            <UFormField label="Reason (sent to the customer)">
              <UTextarea
                v-model="refund.reason"
                :rows="2"
                maxlength="300"
                class="w-full"
              />
            </UFormField>
            <p class="text-sm font-medium">
              Put back into stock
            </p>
            <div
              v-for="i in order?.items ?? []"
              :key="i.id"
              class="flex items-center justify-between gap-2 text-sm"
            >
              <span>{{ i.productName }} <span class="text-muted">({{ i.variantLabel }})</span></span>
              <UInput
                v-model.number="refund.restock[i.id]"
                type="number"
                min="0"
                :max="i.quantity - i.restockedQuantity"
                size="sm"
                class="w-20"
                :aria-label="`Restock ${i.productName}`"
              />
            </div>
          </div>
        </template>
        <template #footer>
          <UButton
            variant="outline"
            color="neutral"
            label="Cancel"
            @click="refundOpen = false"
          />
          <UButton
            :loading="busy"
            :disabled="!refund.reason || refund.naira <= 0"
            :label="`Refund ${formatNaira(Math.round(refund.naira * 100))}`"
            @click="doRefund"
          />
        </template>
      </UModal>
      <UModal
        v-model:open="cancelOpen"
        title="Cancel this order?"
        :description="order?.status === 'pending_payment' ? 'The held stock is released.' : 'The customer is refunded in full and everything goes back into stock.'"
      >
        <template #body>
          <UFormField label="Reason">
            <UTextarea
              v-model="cancelReason"
              :rows="2"
              maxlength="300"
              class="w-full"
            />
          </UFormField>
        </template>
        <template #footer>
          <UButton
            variant="outline"
            color="neutral"
            label="Keep order"
            @click="cancelOpen = false"
          />
          <UButton
            color="error"
            :loading="busy"
            :disabled="!cancelReason"
            label="Cancel order"
            @click="doCancel"
          />
        </template>
      </UModal>
    </template>
  </UDashboardPanel>
</template>
