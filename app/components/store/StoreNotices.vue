<script setup lang="ts">
const { notices, dismiss } = useNotice()
</script>

<template>
  <div
    class="notices"
    role="status"
    aria-live="polite"
  >
    <div
      v-for="n in notices"
      :key="n.id"
      class="notice"
      :class="n.tone"
    >
      <span>{{ n.title }}</span>
      <button
        aria-label="Dismiss"
        @click="dismiss(n.id)"
      >
        <UIcon
          name="i-lucide-x"
          class="ic"
          style="width:16px;height:16px"
        />
      </button>
    </div>
  </div>
</template>

<style scoped>
.notices { position: fixed; left: 50%; bottom: 20px; transform: translateX(-50%); z-index: 80; display: flex; flex-direction: column; gap: 8px; width: min(440px, calc(100vw - 24px)) }
.notice { display: flex; gap: 12px; align-items: center; justify-content: space-between; background: var(--noir); color: #f3efe6; padding: 12px 14px 12px 18px; font-size: 14px; box-shadow: 0 8px 24px rgb(0 0 0 / .2) }
.notice.error { border-left: 3px solid #e07a6f }
.notice.success { border-left: 3px solid var(--gold-lt) }
.notice button { min-width: 44px; min-height: 36px; display: flex; align-items: center; justify-content: center }
</style>
