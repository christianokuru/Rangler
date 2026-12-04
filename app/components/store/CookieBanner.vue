<script setup lang="ts">
const { choice, settingsOpen, choose } = useConsent()
const visible = computed(() => import.meta.client && (choice.value === null || settingsOpen.value))
const mounted = ref(false)
onMounted(() => {
  mounted.value = true
})
</script>

<template>
  <div
    v-if="mounted && visible"
    class="cookie"
    role="dialog"
    aria-modal="false"
    aria-labelledby="cookie-title"
  >
    <p
      id="cookie-title"
      class="small"
      style="font-weight:300"
    >
      We use essential cookies to run the store (your bag and sign-in). With your permission we’d also count visits anonymously, with no tracking cookies.
      <NuxtLink
        to="/legal/cookies"
        class="link"
        style="color:#f3efe6"
      >Cookie policy</NuxtLink>
    </p>
    <p
      v-if="settingsOpen && choice"
      class="small"
      style="margin-top:8px;color:var(--noir-mute)"
    >
      Current choice: {{ choice === 'analytics' ? 'anonymous visit counts allowed' : 'essential cookies only' }}.
    </p>
    <div class="row">
      <button
        class="btn btn-o"
        @click="choose('essential')"
      >
        Reject all
      </button>
      <button
        class="btn btn-o"
        @click="choose('analytics')"
      >
        Accept all
      </button>
    </div>
  </div>
</template>
