<script setup lang="ts">
useSeoMeta({ title: 'Email preferences', robots: 'noindex' })
const route = useRoute()
const token = typeof route.query.token === 'string' ? route.query.token : ''
const state = ref<'working' | 'unsubscribed' | 'resubscribed' | 'error'>('working')
const message = ref('')

async function apply(action: 'unsubscribe' | 'resubscribe') {
  try {
    await api('/api/unsubscribe', { method: 'POST', body: { token, action } })
    state.value = action === 'unsubscribe' ? 'unsubscribed' : 'resubscribed'
  }
  catch (e) {
    message.value = errorMessage(e)
    state.value = 'error'
  }
}
onMounted(() => (token ? apply('unsubscribe') : (state.value = 'error', message.value = 'This link is incomplete.')))
</script>

<template>
  <div class="done">
    <p
      v-if="state === 'working'"
      class="body mute"
      role="status"
    >
      Updating your preferences…
    </p>
    <template v-else-if="state === 'unsubscribed'">
      <h1 class="h-l">
        You’re unsubscribed
      </h1>
      <p class="body mute">
        You won’t get marketing emails from us any more. Emails about orders you place will still arrive.
      </p>
      <button
        class="tlink"
        @click="apply('resubscribe')"
      >
        That was a mistake, resubscribe me
      </button>
    </template>
    <template v-else-if="state === 'resubscribed'">
      <h1 class="h-l">
        You’re subscribed again
      </h1>
      <p class="body mute">
        Thanks for staying. You can unsubscribe from any email.
      </p>
    </template>
    <template v-else>
      <h1 class="h-l">
        We couldn’t use this link
      </h1>
      <p class="body mute">
        {{ message }}
      </p>
    </template>
    <NuxtLink
      to="/"
      class="btn btn-o"
    >Back to the store</NuxtLink>
  </div>
</template>
