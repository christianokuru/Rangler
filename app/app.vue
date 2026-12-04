<script setup lang="ts">
// Nuxt UI's app shell (toasts, tooltips) is only needed by the admin; the storefront skips it to stay light.
const route = useRoute()
const isAdmin = computed(() => route.path === '/admin' || route.path.startsWith('/admin/'))
</script>

<template>
  <LazyUApp
    v-if="isAdmin"
    :toaster="{ position: 'bottom-center', duration: 4000 }"
  >
    <NuxtRouteAnnouncer />
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
  </LazyUApp>
  <template v-else>
    <NuxtRouteAnnouncer />
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
    <StoreNotices />
  </template>
</template>
