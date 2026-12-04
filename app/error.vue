<script setup lang="ts">
import type { NuxtError } from '#app'

const props = defineProps<{ error: NuxtError }>()
const notFound = computed(() => props.error.statusCode === 404)
const unavailable = computed(() => props.error.statusCode === 503)
useHead({ title: notFound.value ? 'Not found' : 'Something went wrong' })
</script>

<template>
  <div class="store">
    <header class="ckh">
      <span /><NuxtLink
        to="/"
        class="mark"
      >Ringler</NuxtLink><span />
    </header>
    <main class="done">
      <div class="eyebrow">
        {{ error.statusCode }}
      </div>
      <h1 class="h-l">
        {{ notFound ? 'We couldn’t find that page' : unavailable ? 'We’ll be right back' : 'Something went wrong' }}
      </h1>
      <p class="body mute">
        <template v-if="notFound">
          The ring or page may have moved. Your bag is saved.
        </template>
        <template v-else-if="unavailable">
          The store is having trouble reaching its database. Nothing was charged and your bag is saved. Please try again in a minute.
        </template>
        <template v-else>
          Please try again. If it keeps happening, message us on WhatsApp and a jeweller will help.
        </template>
      </p>
      <button
        class="btn btn-p"
        @click="clearError({ redirect: '/' })"
      >
        Back to the store
      </button>
    </main>
  </div>
</template>
