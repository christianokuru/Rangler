<script setup lang="ts">
const props = defineProps<{ orderId: string, productId: string, productName: string }>()

const open = ref(false)
const rating = ref(0)
const title = ref('')
const body = ref('')
const busy = ref(false)
const error = ref('')
const sent = ref(false)
const uid = `rv-${props.productId.slice(0, 8)}`

async function submit() {
  error.value = ''
  if (!rating.value) return (error.value = 'Choose a star rating.')
  if (!title.value.trim()) return (error.value = 'Add a short title.')
  if (body.value.trim().length < 10) return (error.value = 'Tell us a little more (at least 10 characters).')
  busy.value = true
  try {
    await api('/api/account/reviews', { method: 'POST', body: { orderId: props.orderId, productId: props.productId, rating: rating.value, title: title.value.trim(), body: body.value.trim() } })
    sent.value = true
  }
  catch (e) {
    error.value = errorMessage(e)
  }
  finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="rv">
    <p
      v-if="sent"
      class="small"
      role="status"
    >
      Thank you. Your review of {{ productName }} will appear once we’ve checked it.
    </p>
    <button
      v-else-if="!open"
      class="btn btn-o"
      @click="open = true"
    >
      Review {{ productName }}
    </button>
    <form
      v-else
      novalidate
      @submit.prevent="submit"
    >
      <fieldset class="stars">
        <legend class="small">
          Your rating for {{ productName }}
        </legend>
        <label
          v-for="n in 5"
          :key="n"
          :class="{ on: n <= rating }"
        >
          <input
            v-model="rating"
            type="radio"
            :name="`${uid}-rating`"
            :value="n"
            class="sr-only"
          ><span aria-hidden="true">★</span><span class="sr-only">{{ n }} star{{ n > 1 ? 's' : '' }}</span>
        </label>
      </fieldset>
      <FormField
        :id="`${uid}-title`"
        label="Title"
      >
        <input
          :id="`${uid}-title`"
          v-model="title"
          maxlength="80"
          autocomplete="off"
        >
      </FormField>
      <FormField
        :id="`${uid}-body`"
        label="Your review"
      >
        <textarea
          :id="`${uid}-body`"
          v-model="body"
          rows="4"
          maxlength="1500"
        />
      </FormField>
      <p
        v-if="error"
        class="field-err"
        role="alert"
      >
        {{ error }}
      </p>
      <button
        class="btn btn-p"
        :disabled="busy"
      >
        {{ busy ? 'Sending…' : 'Send review' }}
      </button>
    </form>
  </div>
</template>

<style scoped>
.rv { padding: 6px 0 12px; text-align: left; }
.rv form { display: grid; gap: 12px; }
.stars { border: 0; padding: 0; margin: 0; display: flex; gap: 4px; align-items: center; flex-wrap: wrap; }
.stars legend { width: 100%; margin-bottom: 4px; }
.stars label { font-size: 26px; line-height: 1; cursor: pointer; color: var(--line); padding: 4px 2px; }
.stars label.on { color: var(--gold-ink); }
.stars label:focus-within { outline: 2px solid var(--gold-ink); outline-offset: 2px; }
.rv textarea, .rv input:not([type=radio]) { width: 100%; }
</style>
