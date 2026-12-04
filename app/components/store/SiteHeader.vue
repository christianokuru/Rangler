<script setup lang="ts">
const { count, open: cartOpen } = useCart()
const menuOpen = ref(false)
const searchOpen = useState('search-open', () => false)
const route = useRoute()
watch(() => route.fullPath, () => {
  menuOpen.value = false
})
// Dialog code (menu, search) is only downloaded the first time it's opened, keeping catalogue JS small.
const menuLoaded = ref(false)
const searchLoaded = ref(false)
watch(menuOpen, (v) => {
  if (v) menuLoaded.value = true
})
watch(searchOpen, (v) => {
  if (v) searchLoaded.value = true
}, { immediate: true })
const NAV = [
  { to: '/rings/engagement-rings', label: 'Engagement' },
  { to: '/rings/wedding-bands', label: 'Wedding bands' },
  { to: '/lab-grown', label: 'The diamond' },
]
</script>

<template>
  <div class="hdr-wrap">
    <div class="ann">
      <span class="lg-only">Lab-grown diamonds · IGI certified · Insured delivery in Lagos</span>
      <span class="sm-only">IGI certified · Insured Lagos delivery</span>
    </div>
    <header class="hdr">
      <div class="hdr-in">
        <nav
          class="nav lg-flex"
          aria-label="Main"
        >
          <NuxtLink
            v-for="item in NAV"
            :key="item.to"
            :to="item.to"
          >{{ item.label }}</NuxtLink>
        </nav>
        <div class="sm-flex">
          <button
            class="tbtn"
            aria-label="Open menu"
            :aria-expanded="menuOpen"
            @click="menuOpen = true"
          >
            <UIcon
              name="i-lucide-menu"
              class="ic"
            />
          </button>
        </div>
        <NuxtLink
          to="/"
          class="mark"
          aria-label="Ringler home"
        >Ringler</NuxtLink>
        <div class="nav r">
          <button
            class="tbtn"
            aria-label="Search"
            @click="searchOpen = true"
          >
            <UIcon
              name="i-lucide-search"
              class="ic sm-only-i"
            /><span class="lg-only">Search</span>
          </button>
          <NuxtLink
            to="/account"
            class="tbtn lg-flex"
          >Account</NuxtLink>
          <button
            class="tbtn"
            :aria-label="`Bag, ${count} ${count === 1 ? 'item' : 'items'}`"
            @click="cartOpen = true"
          >
            <span class="bag-ic">
              <UIcon
                name="i-lucide-shopping-bag"
                class="ic"
              />
              <ClientOnly><span
                v-if="count"
                class="bag-n"
                aria-hidden="true"
              >{{ count }}</span></ClientOnly>
            </span>
          </button>
        </div>
      </div>
    </header>

    <LazyMobileMenu
      v-if="menuLoaded"
      v-model:open="menuOpen"
    />
    <LazySearchPanel
      v-if="searchLoaded"
      v-model:open="searchOpen"
    />
  </div>
</template>
