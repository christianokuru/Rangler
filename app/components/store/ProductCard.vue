<script setup lang="ts">
interface Card {
  slug: string
  name: string
  subtitle: string | null
  fromPriceKobo: number
  featured?: boolean
  image: { src: string, alt: string } | null
}
defineProps<{ product: Card, priority?: boolean, sizes?: string }>()
</script>

<template>
  <NuxtLink
    :to="`/ring/${product.slug}`"
    class="p"
  >
    <div class="im">
      <RImg
        :src="product.image?.src"
        :alt="product.image?.alt ?? product.name"
        :priority="priority"
        :sizes="sizes"
      />
    </div>
    <div>
      <div class="nm">{{ product.name }}</div>
      <div
        v-if="product.subtitle"
        class="sp"
      >{{ product.subtitle }}</div>
      <div class="pr">
        <span v-if="product.fromPriceKobo">From {{ formatNaira(product.fromPriceKobo) }}</span>
      </div>
    </div>
  </NuxtLink>
</template>
