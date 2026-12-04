<script setup lang="ts">
definePageMeta({ layout: false })
useSeoMeta({ title: 'Demo payment', robots: 'noindex' })
const route = useRoute()
const reference = String(route.params.reference)
const info = ref<{ number: string, amountKobo: number, status: string, orderStatus: string } | null>(null)
const error = ref('')
const busy = ref(false)

onMounted(async () => {
  try {
    info.value = await api(`/api/pay/demo/${encodeURIComponent(reference)}`)
  }
  catch (e) {
    error.value = errorMessage(e)
  }
})

async function finish(outcome: 'success' | 'failed') {
  busy.value = true
  try {
    const { redirectUrl } = await api(`/api/pay/demo/${encodeURIComponent(reference)}`, { method: 'POST', body: { outcome } })
    window.location.assign(redirectUrl)
  }
  catch (e) {
    error.value = errorMessage(e)
    busy.value = false
  }
}
</script>

<template>
  <div class="store">
    <main
      class="done"
      style="max-width:480px"
    >
      <div class="eyebrow">
        Demo payment page
      </div>
      <h1 class="h-m">
        Test checkout
      </h1>
      <p class="demo-note">
        This concept store isn’t connected to a live payment provider. No money moves and no card details are asked for. Choose an outcome to test the order flow.
      </p>
      <p
        v-if="error"
        class="alert err"
        role="alert"
      >
        {{ error }}
      </p>
      <template v-if="info">
        <p class="body">
          Order {{ info.number }}
        </p>
        <p
          class="serif"
          style="font-size:40px"
        >
          {{ formatNaira(info.amountKobo) }}
        </p>
        <template v-if="info.status === 'pending'">
          <button
            class="btn btn-p btn-block"
            :disabled="busy"
            @click="finish('success')"
          >
            Pay {{ formatNaira(info.amountKobo) }} (test)
          </button>
          <button
            class="btn btn-o btn-block"
            :disabled="busy"
            @click="finish('failed')"
          >
            Decline payment (test a failure)
          </button>
        </template>
        <p
          v-else
          class="body mute"
        >
          This payment was already {{ info.status === 'success' ? 'completed' : 'declined' }}.
        </p>
      </template>
    </main>
  </div>
</template>
