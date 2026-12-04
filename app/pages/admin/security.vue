<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: 'admin' })
useSeoMeta({ title: 'Security', robots: 'noindex' })
const enabled = ref<boolean | null>(null)
const password = ref('')
const totpUri = ref('')
const backupCodes = ref<string[]>([])
const code = ref('')
const error = ref('')
const busy = ref(false)
const secret = computed(() => (totpUri.value ? new URL(totpUri.value).searchParams.get('secret') ?? '' : ''))

onMounted(async () => {
  const client = await useAuthClient()
  const { data } = await client.getSession()
  enabled.value = Boolean((data?.user as { twoFactorEnabled?: boolean } | undefined)?.twoFactorEnabled)
})

async function start() {
  busy.value = true
  error.value = ''
  const client = await useAuthClient()
  const { data, error: e } = await client.twoFactor.enable({ password: password.value })
  busy.value = false
  if (e || !data || !('totpURI' in data)) {
    error.value = 'Password is incorrect.'
    return
  }
  totpUri.value = data.totpURI
  backupCodes.value = data.backupCodes
}

async function confirm() {
  busy.value = true
  error.value = ''
  const client = await useAuthClient()
  const { error: e } = await client.twoFactor.verifyTotp({ code: code.value.replace(/\s/g, '') })
  busy.value = false
  if (e) error.value = 'That code didn’t match. Check the time on your phone and try again.'
  else window.location.assign('/admin')
}
</script>

<template>
  <UDashboardPanel>
    <template #header>
      <UDashboardNavbar title="Security" />
    </template>
    <template #body>
      <div class="max-w-xl flex flex-col gap-6">
        <UAlert
          v-if="enabled"
          color="success"
          variant="subtle"
          icon="i-lucide-shield-check"
          title="Two-factor authentication is on"
          description="You'll need a code from your authenticator app each time you sign in."
        />
        <template v-else-if="enabled === false">
          <UAlert
            color="warning"
            variant="subtle"
            icon="i-lucide-shield-alert"
            title="Set up two-factor authentication"
            description="Admin access stays locked until two-factor authentication is set up."
          />
          <form
            v-if="!totpUri"
            class="flex flex-col gap-4"
            @submit.prevent="start"
          >
            <UFormField label="Confirm your password">
              <UInput
                v-model="password"
                type="password"
                autocomplete="current-password"
                required
                class="w-full"
              />
            </UFormField>
            <UButton
              type="submit"
              :loading="busy"
              label="Start setup"
            />
          </form>
          <div
            v-else
            class="flex flex-col gap-4"
          >
            <p class="text-sm">
              1. In your authenticator app (Google Authenticator, 1Password, Authy…), add an account with this setup key:
            </p>
            <code class="block p-3 bg-elevated text-sm break-all select-all">{{ secret }}</code>
            <p class="text-sm">
              2. Save these backup codes somewhere safe. Each works once if you lose your phone.
            </p>
            <code class="block p-3 bg-elevated text-sm whitespace-pre select-all">{{ backupCodes.join('\n') }}</code>
            <form
              class="flex flex-col gap-3"
              @submit.prevent="confirm"
            >
              <UFormField label="3. Enter the 6-digit code from the app">
                <UInput
                  v-model="code"
                  inputmode="numeric"
                  autocomplete="one-time-code"
                  required
                  class="w-full"
                />
              </UFormField>
              <UButton
                type="submit"
                :loading="busy"
                label="Turn on two-factor"
              />
            </form>
          </div>
          <UAlert
            v-if="error"
            color="error"
            variant="subtle"
            :title="error"
          />
        </template>
      </div>
    </template>
  </UDashboardPanel>
</template>
