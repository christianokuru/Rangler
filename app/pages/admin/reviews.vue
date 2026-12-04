<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: 'admin' })
useSeoMeta({ title: 'Reviews', robots: 'noindex' })
const { call } = useAdminApi()
const status = ref<'pending' | 'approved' | 'rejected'>('pending')
const rows = ref<{ id: string, authorName: string, rating: number, title: string, body: string, createdAt: string }[]>([])
const load = async () => {
  rows.value = (await call(api('/api/admin/reviews', { query: { status: status.value } }))) ?? []
}
onMounted(load)
watch(status, load)
async function moderate(id: string, next: 'approved' | 'rejected') {
  if (await call(api(`/api/admin/reviews/${id}`, { method: 'PATCH', body: { status: next } }), next === 'approved' ? 'Published' : 'Rejected')) rows.value = rows.value.filter(r => r.id !== id)
}
</script>

<template>
  <UDashboardPanel>
    <template #header>
      <UDashboardNavbar title="Reviews" />
    </template>
    <template #body>
      <USelect
        v-model="status"
        :items="['pending', 'approved', 'rejected']"
        aria-label="Show reviews"
        class="w-40"
      />
      <p
        v-if="!rows.length"
        class="text-sm text-muted"
      >
        No {{ status }} reviews.
      </p>
      <UCard
        v-for="r in rows"
        :key="r.id"
      >
        <p class="text-primary-600">
          {{ '★'.repeat(r.rating) }}
        </p>
        <p class="font-medium">
          {{ r.title }}
        </p>
        <p class="text-sm mt-1 whitespace-pre-line">
          {{ r.body }}
        </p>
        <p class="text-xs text-muted mt-2">
          {{ r.authorName }} · {{ adminDate.format(new Date(r.createdAt)) }}
        </p>
        <div
          v-if="status === 'pending'"
          class="flex gap-2 mt-3"
        >
          <UButton
            size="sm"
            label="Publish"
            @click="moderate(r.id, 'approved')"
          />
          <UButton
            size="sm"
            variant="outline"
            color="neutral"
            label="Reject"
            @click="moderate(r.id, 'rejected')"
          />
        </div>
      </UCard>
    </template>
  </UDashboardPanel>
</template>
