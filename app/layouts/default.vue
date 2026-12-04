<script setup lang="ts">
const { refresh, open } = useCart()
onMounted(() => refresh())
// The drawer's code loads on first open, not on every page view.
const drawerLoaded = ref(false)
watch(open, (v) => {
  if (v) drawerLoaded.value = true
}, { immediate: true })
</script>

<template>
  <div class="store">
    <a
      href="#main"
      class="skip"
    >Skip to content</a>
    <SiteHeader />
    <main
      id="main"
      tabindex="-1"
    >
      <slot />
    </main>
    <SiteFooter />
    <LazyCartDrawer v-if="drawerLoaded" />
    <CookieBanner />
  </div>
</template>
