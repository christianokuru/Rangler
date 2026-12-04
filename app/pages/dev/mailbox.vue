<script setup lang="ts">
/** Local development helper: emails that would have been sent. The API refuses on any https deploy. */
definePageMeta({ layout: false })
useSeoMeta({ robots: 'noindex' })
const { data, refresh, error } = await useApi('/api/dev/mailbox', { server: false })
watch(error, (e) => {
  if (e) showError({ statusCode: 404, statusMessage: 'Not found' })
})
const open = ref<string | null>(null)
</script>

<template>
  <div style="padding:24px;font-family:system-ui;max-width:900px;margin:0 auto">
    <h1 style="font-size:22px;margin-bottom:12px">
      Dev mailbox
    </h1>
    <p v-if="error">
      Not available.
    </p>
    <button
      style="border:1px solid #999;padding:6px 12px;margin-bottom:12px"
      @click="refresh()"
    >
      Refresh
    </button>
    <div
      v-for="m in data ?? []"
      :key="m.id"
      style="border:1px solid #ddd;margin-bottom:8px"
    >
      <button
        style="display:block;width:100%;text-align:left;padding:10px"
        @click="open = open === m.id ? null : m.id"
      >
        <strong>{{ m.subject }}</strong> → {{ m.to }} <small>({{ m.kind }}, {{ m.status }}, {{ new Date(m.createdAt).toLocaleString() }})</small>
      </button>
      <!-- Sandboxed: email HTML never runs scripts or touches this page. -->
      <iframe
        v-if="open === m.id"
        :srcdoc="m.html"
        sandbox="allow-popups allow-popups-to-escape-sandbox"
        style="width:100%;height:600px;border:0;border-top:1px solid #ddd"
        :title="m.subject"
      />
      <pre
        v-if="open === m.id"
        style="font-size:11px;padding:8px;white-space:pre-wrap"
      >{{ m.headers }}</pre>
    </div>
  </div>
</template>
