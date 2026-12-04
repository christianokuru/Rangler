<script setup lang="ts">
definePageMeta({ layout: false })
useSeoMeta({ title: 'Admin sign-in', robots: 'noindex' })
const route = useRoute()
const step = ref<'password' | 'totp'>('password')
const email = ref('')
const password = ref('')
const code = ref('')
const useBackup = ref(false)
const error = ref('')
const busy = ref(false)
const redirect = computed(() => safeRedirect(route.query.redirect, '/admin'))

async function signIn() {
  busy.value = true
  error.value = ''
  const client = await useAuthClient()
  const { data, error: e } = await client.signIn.email({ email: email.value, password: password.value })
  busy.value = false
  if (e) {
    error.value = e.status === 429 ? 'Too many attempts. Wait a few minutes.' : 'Email or password is incorrect.'
    return
  }
  if ((data as { twoFactorRedirect?: boolean } | null)?.twoFactorRedirect) step.value = 'totp'
  else window.location.assign('/admin/security') // First sign-in: two-factor must be set up before anything else.
}

async function verify() {
  busy.value = true
  error.value = ''
  const client = await useAuthClient()
  const { error: e } = useBackup.value
    ? await client.twoFactor.verifyBackupCode({ code: code.value.trim() })
    : await client.twoFactor.verifyTotp({ code: code.value.replace(/\s/g, '') })
  busy.value = false
  if (e) error.value = e.status === 429 ? 'Too many attempts. Wait a few minutes.' : 'That code didn’t work. Check your authenticator app and try again.'
  else window.location.assign(redirect.value)
}
</script>

<template>
  <main class="min-h-dvh flex items-center justify-center bg-[#f7f3ec] p-4">
    <UCard class="w-full max-w-sm">
      <template #header>
        <p class="font-serif text-2xl tracking-[.3em] uppercase text-center">
          Ringler
        </p>
        <h1 class="text-center text-sm text-muted mt-1">
          Admin sign-in
        </h1>
      </template>
      <form
        v-if="step === 'password'"
        class="flex flex-col gap-4"
        @submit.prevent="signIn"
      >
        <UFormField
          label="Email"
          name="email"
        >
          <UInput
            v-model="email"
            type="email"
            autocomplete="username"
            required
            class="w-full"
          />
        </UFormField>
        <UFormField
          label="Password"
          name="password"
        >
          <UInput
            v-model="password"
            type="password"
            autocomplete="current-password"
            required
            class="w-full"
          />
        </UFormField>
        <UAlert
          v-if="error"
          color="error"
          variant="subtle"
          :title="error"
        />
        <UButton
          type="submit"
          block
          :loading="busy"
          label="Continue"
        />
      </form>
      <form
        v-else
        class="flex flex-col gap-4"
        @submit.prevent="verify"
      >
        <UFormField
          :label="useBackup ? 'Backup code' : '6-digit code from your authenticator app'"
          name="code"
        >
          <UInput
            v-model="code"
            :inputmode="useBackup ? 'text' : 'numeric'"
            autocomplete="one-time-code"
            required
            autofocus
            class="w-full"
          />
        </UFormField>
        <UAlert
          v-if="error"
          color="error"
          variant="subtle"
          :title="error"
        />
        <UButton
          type="submit"
          block
          :loading="busy"
          label="Verify"
        />
        <UButton
          variant="link"
          color="neutral"
          :label="useBackup ? 'Use authenticator code' : 'Use a backup code'"
          @click="useBackup = !useBackup"
        />
      </form>
    </UCard>
  </main>
</template>
