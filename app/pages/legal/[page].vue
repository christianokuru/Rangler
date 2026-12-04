<script setup lang="ts">
const route = useRoute()
const page = computed(() => LEGAL_PAGES[String(route.params.page)])
if (!page.value) throw createError({ statusCode: 404, statusMessage: 'Page not found', fatal: true })
useSeoMeta({ title: () => page.value!.title })
</script>

<template>
  <div class="wrap">
    <div class="page-h">
      <p class="draft">
        Draft – needs review by a qualified lawyer
      </p>
      <h1 class="h-l">
        {{ page!.title }}
      </h1>
      <p class="small mute">
        Last updated {{ page!.updated }}
      </p>
    </div>
    <article class="prose-legal">
      <section
        v-for="s in page!.sections"
        :key="s.heading"
      >
        <h2>{{ s.heading }}</h2>
        <p
          v-for="(p, i) in s.body"
          :key="i"
        >
          {{ p }}
        </p>
      </section>
      <p style="margin-top:32px">
        Other policies: <NuxtLink to="/legal/privacy">Privacy</NuxtLink> · <NuxtLink to="/legal/cookies">Cookies</NuxtLink> · <NuxtLink to="/legal/terms">Terms of sale</NuxtLink> · <NuxtLink to="/legal/returns">Returns</NuxtLink> · <NuxtLink to="/legal/delivery">Delivery</NuxtLink> · <NuxtLink to="/contact">Contact</NuxtLink>
      </p>
    </article>
    <div style="height:96px" />
  </div>
</template>
