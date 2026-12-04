<script setup lang="ts">
const props = defineProps<{ toFreeKobo: number, subtotalKobo: number }>()
const pct = computed(() => Math.min(100, Math.round(((FREE_DELIVERY_THRESHOLD_KOBO - props.toFreeKobo) / FREE_DELIVERY_THRESHOLD_KOBO) * 100)))
</script>

<template>
  <div>
    <p class="small">
      <template v-if="toFreeKobo <= 0">
        Insured delivery in Lagos is <strong>free</strong> on this order.
      </template>
      <template v-else>
        Add {{ formatNaira(toFreeKobo) }} more for free insured delivery.
      </template>
    </p>
    <div
      class="freebar"
      role="progressbar"
      :aria-valuenow="pct"
      aria-valuemin="0"
      aria-valuemax="100"
      aria-label="Progress to free delivery"
    >
      <i :style="{ width: `${pct}%` }" />
    </div>
  </div>
</template>
