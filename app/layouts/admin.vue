<script setup lang="ts">
import type { NavigationMenuItem } from '@nuxt/ui'

const items: NavigationMenuItem[] = [
  { label: 'Dashboard', icon: 'i-lucide-layout-dashboard', to: '/admin', exact: true },
  { label: 'Orders', icon: 'i-lucide-receipt', to: '/admin/orders' },
  { label: 'Products', icon: 'i-lucide-gem', to: '/admin/products' },
  { label: 'Discounts', icon: 'i-lucide-ticket-percent', to: '/admin/discounts' },
  { label: 'Reviews', icon: 'i-lucide-message-square-quote', to: '/admin/reviews' },
  { label: 'Audit log', icon: 'i-lucide-scroll-text', to: '/admin/audit' },
  { label: 'Security', icon: 'i-lucide-shield-check', to: '/admin/security' },
]

async function signOut() {
  const client = await useAuthClient()
  await client.signOut()
  window.location.assign('/admin/sign-in')
}
</script>

<template>
  <UDashboardGroup>
    <UDashboardSidebar
      collapsible
      :ui="{ footer: 'border-t border-default' }"
    >
      <template #header>
        <NuxtLink
          to="/admin"
          class="font-serif text-xl tracking-[.3em] uppercase"
        >Ringler</NuxtLink>
      </template>
      <UNavigationMenu
        :items="items"
        orientation="vertical"
      />
      <template #footer>
        <div class="flex flex-col gap-1 w-full">
          <UButton
            to="/"
            target="_blank"
            variant="ghost"
            color="neutral"
            icon="i-lucide-external-link"
            label="View store"
            block
            class="justify-start"
          />
          <UButton
            variant="ghost"
            color="neutral"
            icon="i-lucide-log-out"
            label="Sign out"
            block
            class="justify-start"
            @click="signOut"
          />
        </div>
      </template>
    </UDashboardSidebar>
    <main class="contents">
      <slot />
    </main>
  </UDashboardGroup>
</template>
