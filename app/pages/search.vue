<script setup lang="ts">
const route = useRoute()
const term = computed(() => (typeof route.query.q === 'string' ? route.query.q.slice(0, 80) : ''))
const { data, status } = await useApi('/api/search', { query: computed(() => ({ q: term.value, limit: 12 })), immediate: Boolean(term.value), key: () => `search-${term.value}` })
const input = ref(term.value)
useSeoMeta({ title: () => (term.value ? `Search: ${term.value}` : 'Search'), robots: 'noindex' })
</script>

<template>
  <div class="wrap">
    <div class="page-h">
      <h1 class="h-l">
        Search
      </h1>
      <form
        role="search"
        @submit.prevent="navigateTo({ query: { q: input.trim() } })"
      >
        <label class="searchbox"><span class="sr-only">Search rings</span><UIcon
          name="i-lucide-search"
          class="ic"
        /><input
          v-model="input"
          type="search"
          maxlength="80"
          placeholder="Search rings"
          enterkeyhint="search"
        ></label>
      </form>
    </div>
    <p
      v-if="term && status !== 'pending'"
      class="small mute"
      role="status"
      style="margin-bottom:24px"
    >
      {{ data?.items.length ?? 0 }} results for “{{ term }}”
    </p>
    <div
      v-if="data?.items.length"
      class="pgrid"
    >
      <ProductCard
        v-for="p in data.items"
        :key="p.slug"
        :product="p"
      />
    </div>
    <div
      v-else-if="term && status !== 'pending'"
      class="empty"
    >
      <p class="h-m">
        Nothing matched “{{ term }}”
      </p>
      <p class="small mute">
        Try “oval”, “band” or “eternity”, or browse everything.
      </p>
      <NuxtLink
        to="/rings"
        class="btn btn-o"
      >Browse all rings</NuxtLink>
    </div>
    <div style="height:96px" />
  </div>
</template>
