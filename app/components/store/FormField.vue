<script setup lang="ts">
defineProps<{ id: string, label: string, error?: string, hint?: string }>()
</script>

<template>
  <div
    class="f"
    :class="{ bad: error }"
  >
    <label :for="id">{{ label }}</label>
    <slot />
    <p
      v-if="error"
      :id="`${id}-error`"
      class="field-err"
      role="alert"
    >
      {{ error }}
    </p>
    <p
      v-else-if="hint"
      class="hint"
    >
      {{ hint }}
    </p>
  </div>
</template>
