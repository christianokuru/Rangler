<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: 'admin' })
useSeoMeta({ title: 'Discounts', robots: 'noindex' })
const { call } = useAdminApi()
type Row = { id: string, code: string, type: 'percent' | 'fixed', value: number, minSubtotalKobo: number, maxRedemptions: number | null, redemptionCount: number, endsAt: string | null, active: boolean }
const rows = ref<Row[]>([])
const load = async () => {
  rows.value = (await call(api('/api/admin/discounts'))) ?? []
}
onMounted(load)
const form = reactive({ code: '', type: 'percent' as 'percent' | 'fixed', value: 10, minNaira: 0, maxRedemptions: null as number | null, endsAt: '' })
async function create() {
  const body = { code: form.code, type: form.type, value: form.type === 'fixed' ? Math.round(form.value * 100) : form.value, minSubtotalKobo: Math.round(form.minNaira * 100), maxRedemptions: form.maxRedemptions || null, startsAt: null, endsAt: form.endsAt ? new Date(form.endsAt).toISOString() : null, active: true }
  if (await call(api('/api/admin/discounts', { method: 'POST', body }), `Code ${form.code.toUpperCase()} created`)) {
    form.code = ''
    await load()
  }
}
async function toggle(r: Row) {
  const updated = await call(api(`/api/admin/discounts/${r.id}`, { method: 'PATCH', body: { active: !r.active } }))
  if (updated) r.active = updated.active
}
</script>

<template>
  <UDashboardPanel>
    <template #header>
      <UDashboardNavbar title="Discount codes" />
    </template>
    <template #body>
      <UCard>
        <form
          class="flex flex-wrap gap-3 items-end"
          @submit.prevent="create"
        >
          <UFormField label="Code">
            <UInput
              v-model="form.code"
              placeholder="SUMMER10"
              maxlength="32"
            />
          </UFormField>
          <UFormField label="Type">
            <USelect
              v-model="form.type"
              :items="[{ label: 'Percent', value: 'percent' }, { label: 'Fixed amount (₦)', value: 'fixed' }]"
              class="w-44"
            />
          </UFormField>
          <UFormField :label="form.type === 'percent' ? 'Percent off' : 'Naira off'">
            <UInput
              v-model.number="form.value"
              type="number"
              min="1"
              class="w-28"
            />
          </UFormField>
          <UFormField label="Minimum subtotal (₦)">
            <UInput
              v-model.number="form.minNaira"
              type="number"
              min="0"
              class="w-36"
            />
          </UFormField>
          <UFormField label="Max uses">
            <UInput
              v-model.number="form.maxRedemptions"
              type="number"
              min="1"
              placeholder="Unlimited"
              class="w-28"
            />
          </UFormField>
          <UFormField label="Ends">
            <UInput
              v-model="form.endsAt"
              type="datetime-local"
            />
          </UFormField>
          <UButton
            type="submit"
            icon="i-lucide-plus"
            label="Create"
          />
        </form>
      </UCard>
      <table class="w-full text-sm">
        <thead class="text-left text-muted">
          <tr>
            <th class="py-2">
              Code
            </th><th>Discount</th><th>Minimum</th><th>Used</th><th>Ends</th><th>Active</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="r in rows"
            :key="r.id"
            class="border-t border-default"
          >
            <td class="py-2 font-mono">
              {{ r.code }}
            </td>
            <td>{{ r.type === 'percent' ? `${r.value}%` : formatNaira(r.value) }}</td>
            <td>{{ r.minSubtotalKobo ? formatNaira(r.minSubtotalKobo) : '–' }}</td>
            <td>{{ r.redemptionCount }}{{ r.maxRedemptions ? ` / ${r.maxRedemptions}` : '' }}</td>
            <td>{{ r.endsAt ? adminDate.format(new Date(r.endsAt)) : '–' }}</td>
            <td>
              <USwitch
                :model-value="r.active"
                :aria-label="`${r.code} active`"
                @update:model-value="toggle(r)"
              />
            </td>
          </tr>
        </tbody>
      </table>
    </template>
  </UDashboardPanel>
</template>
