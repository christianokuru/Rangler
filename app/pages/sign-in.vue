<script setup lang="ts">
import { emailSchema } from '#shared/schemas/common'

useSeoMeta({ title: 'Sign in', robots: 'noindex' })
const route = useRoute()
const config = useRuntimeConfig()
const redirect = computed(() => safeRedirect(route.query.redirect))
const email = ref('')
const sent = ref(false)
const busy = ref(false)
const error = ref(route.query.error ? 'That sign-in link has expired or was already used. Request a new one below.' : '')

async function sendLink() {
  const parsed = emailSchema.safeParse(email.value)
  if (!parsed.success) {
    error.value = 'Enter a valid email address'
    return
  }
  busy.value = true
  error.value = ''
  const client = await useAuthClient()
  const { error: e } = await client.signIn.magicLink({ email: parsed.data, callbackURL: redirect.value, errorCallbackURL: '/sign-in?error=link' })
  busy.value = false
  if (e) error.value = e.status === 429 ? 'Too many sign-in emails. Please wait a few minutes and try again.' : 'We couldn’t send the email. Please try again.'
  else sent.value = true
}

async function google() {
  const client = await useAuthClient()
  await client.signIn.social({ provider: 'google', callbackURL: redirect.value })
}
</script>

<template>
  <div
    class="wrap"
    style="max-width:520px"
  >
    <div class="page-h">
      <h1 class="h-l">
        Sign in
      </h1>
      <p class="body mute">
        No password needed. We’ll email you a link that signs you in. Checking out doesn’t need an account.
      </p>
    </div>
    <div
      v-if="sent"
      class="alert ok"
      role="status"
    >
      <UIcon
        name="i-lucide-mail-check"
        class="ic"
      />
      <span>If {{ email }} can receive email, a sign-in link is on its way. It works once and expires in 10 minutes. Check your spam folder if it doesn’t arrive.</span>
    </div>
    <form
      v-else
      novalidate
      style="display:flex;flex-direction:column;gap:16px"
      @submit.prevent="sendLink"
    >
      <FormField
        id="signin-email"
        label="Email"
        :error="error"
      >
        <input
          id="signin-email"
          v-model="email"
          type="email"
          autocomplete="email"
          inputmode="email"
          maxlength="254"
          required
          :aria-invalid="Boolean(error)"
        >
      </FormField>
      <button
        class="btn btn-p btn-block"
        :disabled="busy"
      >
        {{ busy ? 'Sending…' : 'Email me a sign-in link' }}
      </button>
      <template v-if="config.public.googleEnabled">
        <div
          class="small mute"
          style="text-align:center"
        >
          or
        </div>
        <button
          type="button"
          class="btn btn-o btn-block"
          @click="google"
        >
          Continue with Google
        </button>
      </template>
    </form>
    <p
      class="small mute"
      style="margin-top:24px"
    >
      By signing in you agree to our <NuxtLink
        to="/legal/terms"
        class="link"
      >Terms</NuxtLink> and <NuxtLink
        to="/legal/privacy"
        class="link"
      >Privacy policy</NuxtLink>.
    </p>
    <div style="height:96px" />
  </div>
</template>
