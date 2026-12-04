<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: 'admin' })
useSeoMeta({ title: 'Audit log', robots: 'noindex' })
const { call } = useAdminApi()
const rows = ref<{ id: string, actorEmail: string | null, action: string, entityType: string, entityId: string | null, changes: unknown, createdAt: string }[]>([])
const cursor = ref<string | null>(null)
async function load(reset = true) {
  const page = await call(api('/api/admin/audit', { query: { cursor: reset ? undefined : cursor.value ?? undefined, limit: 50 } }))
  if (!page) return
  rows.value = reset ? page.items : [...rows.value, ...page.items]
  cursor.value = page.nextCursor
}
onMounted(load)
</script>

<template>
  <UDashboardPanel>
    <template #header>
      <UDashboardNavbar title="Audit log" />
    </template>
    <template #body>
      <table class="w-full text-sm">
        <thead class="text-left text-muted">
          <tr>
            <th class="py-2 pr-3">
              When
            </th><th class="pr-3">
              Who
            </th><th class="pr-3">
              Action
            </th><th>Changes</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="r in rows"
            :key="r.id"
            class="border-t border-default align-top"
          >
            <td class="py-2 pr-3 whitespace-nowrap">
              {{ adminDate.format(new Date(r.createdAt)) }}
            </td>
            <td class="pr-3">
              {{ r.actorEmail }}
            </td>
            <td class="pr-3 font-mono text-xs">
              {{ r.action }}
            </td>
            <td><pre class="text-xs whitespace-pre-wrap max-w-xl">{{ JSON.stringify(r.changes) }}</pre></td>
          </tr>
        </tbody>
      </table>
      <p
        v-if="!rows.length"
        class="text-sm text-muted"
      >
        Nothing logged yet.
      </p>
      <UButton
        v-if="cursor"
        variant="outline"
        color="neutral"
        label="Load more"
        class="self-start"
        @click="load(false)"
      />
    </template>
  </UDashboardPanel>
</template>
