<script setup lang="ts">
const open = defineModel<boolean>('open', { default: false })
</script>

<template>
  <USlideover
    v-model:open="open"
    side="left"
    title="Menu"
    :ui="{ content: 'store max-w-sm', header: 'border-b border-[var(--line)]', body: 'p-5' }"
  >
    <template #body>
      <nav
        class="menu-list"
        aria-label="Mobile"
      >
        <NuxtLink to="/rings/engagement-rings">Engagement rings <UIcon
          name="i-lucide-arrow-right"
          class="ic"
        /></NuxtLink>
        <NuxtLink to="/rings/wedding-bands">Wedding bands <UIcon
          name="i-lucide-arrow-right"
          class="ic"
        /></NuxtLink>
        <NuxtLink to="/rings/eternity-rings">Eternity rings <UIcon
          name="i-lucide-arrow-right"
          class="ic"
        /></NuxtLink>
        <NuxtLink to="/rings/couple-sets">Couple sets <UIcon
          name="i-lucide-arrow-right"
          class="ic"
        /></NuxtLink>
        <NuxtLink to="/rings/promise-rings">Promise rings <UIcon
          name="i-lucide-arrow-right"
          class="ic"
        /></NuxtLink>
        <NuxtLink to="/lab-grown">The diamond <UIcon
          name="i-lucide-arrow-right"
          class="ic"
        /></NuxtLink>
      </nav>
      <div
        style="display:flex;flex-direction:column;gap:6px;margin-top:28px"
        class="small"
      >
        <NuxtLink
          to="/account"
          class="tbtn"
        >Your account</NuxtLink>
        <NuxtLink
          to="/size-guide"
          class="tbtn"
        >Ring size guide</NuxtLink>
        <NuxtLink
          to="/contact"
          class="tbtn"
        >Contact a jeweller</NuxtLink>
      </div>
    </template>
  </USlideover>
</template>
