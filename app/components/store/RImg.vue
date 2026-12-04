<script setup lang="ts">
/** Responsive product image: explicit size (no layout shift), srcset, lazy unless it's the LCP image. */
const props = withDefaults(defineProps<{
  src?: string | null
  alt: string
  width?: number
  aspect?: number
  sizes?: string
  widths?: number[]
  priority?: boolean
}>(), { width: 600, aspect: 1.25, sizes: '(min-width: 1024px) 25vw, 50vw', widths: () => [320, 480, 640, 960] })

const url = computed(() => imageUrl(props.src, props.width, props.aspect))
const srcset = computed(() => imageSrcset(props.src, props.widths, props.aspect))
const failed = ref(false)
</script>

<template>
  <img
    v-if="url && !failed"
    :src="url"
    :srcset="srcset || undefined"
    :sizes="srcset ? sizes : undefined"
    :alt="alt"
    :width="width"
    :height="Math.round(width * aspect)"
    :loading="priority ? 'eager' : 'lazy'"
    :fetchpriority="priority ? 'high' : 'auto'"
    decoding="async"
    @error="failed = true"
  >
  <div
    v-else
    class="img-fallback"
    role="img"
    :aria-label="alt"
  >
    <UIcon
      name="i-lucide-gem"
      class="ic"
    />
  </div>
</template>

<style scoped>
.img-fallback { width: 100%; height: 100%; min-height: 80px; display: flex; align-items: center; justify-content: center; background: #eeeae3; color: var(--gold) }
</style>
