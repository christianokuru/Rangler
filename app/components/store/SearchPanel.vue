<script setup lang="ts">
const open = defineModel<boolean>('open', { default: false })
const q = ref('')
const results = ref<{ slug: string, name: string, subtitle: string | null, fromPriceKobo: number, image: { src: string, alt: string } | null }[]>([])
const loading = ref(false)
let timer: ReturnType<typeof setTimeout> | undefined

watch(q, (value) => {
  clearTimeout(timer)
  const term = value.trim()
  if (term.length < 2) {
    results.value = []
    return
  }
  timer = setTimeout(async () => {
    loading.value = true
    try {
      results.value = (await api('/api/search', { query: { q: term, limit: 6 } })).items
    }
    catch {
      results.value = []
    }
    finally {
      loading.value = false
    }
  }, 220)
})

function submit() {
  if (q.value.trim()) navigateTo({ path: '/search', query: { q: q.value.trim() } })
  open.value = false
}
</script>

<template>
  <UModal
    v-model:open="open"
    title="Search"
    fullscreen
    :ui="{ content: 'store', header: 'hidden', body: 'p-0 sm:p-0' }"
  >
    <template #body>
      <div
        class="wrap"
        style="padding-top:24px;padding-bottom:48px"
      >
        <div style="display:flex;justify-content:flex-end">
          <button
            class="tbtn"
            aria-label="Close search"
            @click="open = false"
          >
            <UIcon
              name="i-lucide-x"
              class="ic"
            />
          </button>
        </div>
        <form
          role="search"
          @submit.prevent="submit"
        >
          <label class="searchbox">
            <span class="sr-only">Search rings</span>
            <UIcon
              name="i-lucide-search"
              class="ic"
            />
            <input
              v-model="q"
              type="search"
              placeholder="Search rings"
              autocomplete="off"
              enterkeyhint="search"
              maxlength="80"
              autofocus
            >
          </label>
        </form>
        <p
          v-if="q.trim().length >= 2 && !loading && !results.length"
          class="small mute"
          style="margin-top:24px"
        >
          Nothing matched “{{ q.trim() }}”. Try “oval”, “band” or “eternity”.
        </p>
        <div
          v-if="results.length"
          class="row4"
          style="margin-top:32px"
        >
          <ProductCard
            v-for="p in results"
            :key="p.slug"
            :product="p"
            @click="open = false"
          />
        </div>
        <div
          v-if="!q"
          style="margin-top:28px;display:flex;gap:8px;flex-wrap:wrap"
        >
          <button
            v-for="s in ['Oval', 'Round', 'Eternity', 'Men’s band', 'Promise']"
            :key="s"
            class="chip"
            @click="q = s"
          >
            {{ s }}
          </button>
        </div>
      </div>
    </template>
  </UModal>
</template>
