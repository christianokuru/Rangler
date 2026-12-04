<script setup lang="ts">
useSeoMeta({ title: 'Your account', robots: 'noindex' })
type Tab = 'orders' | 'addresses' | 'emails' | 'privacy'
const tab = ref<Tab>('orders')
const me = ref<{ user: { name: string, email: string }, marketing: boolean } | null>(null)
const orders = ref<{ id: string, number: string, status: OrderStatus, totalKobo: number, createdAt: string }[]>([])
const addresses = ref<{ id: string, fullName: string, line1: string, area: string, zone: string, phone: string }[]>([])
const notice = useNotice()

onMounted(async () => {
  try {
    me.value = await api('/api/account/me')
  }
  catch {
    return navigateTo('/sign-in?redirect=/account', { replace: true })
  }
  const [o, a] = await Promise.all([api('/api/account/orders'), api('/api/account/addresses')])
  orders.value = o.items
  addresses.value = a
})

async function toggleMarketing() {
  if (!me.value) return
  const next = !me.value.marketing
  try {
    await api('/api/account/marketing', { method: 'PUT', body: { subscribed: next } })
    me.value.marketing = next
    notice.add(next ? 'You’re subscribed to news from Ringler' : 'You’re unsubscribed. Order emails will still arrive.')
  }
  catch (e) {
    notice.add(errorMessage(e), 'error')
  }
}

async function removeAddress(id: string) {
  await api(`/api/account/addresses/${id}`, { method: 'DELETE' }).catch(e => notice.add(errorMessage(e), 'error'))
  addresses.value = addresses.value.filter(a => a.id !== id)
}

const deleteOpen = ref(false)
const confirmText = ref('')
const deleting = ref(false)
async function deleteAccount() {
  deleting.value = true
  try {
    await api('/api/account/delete', { method: 'POST', body: { confirm: confirmText.value } })
    window.location.assign('/?deleted=1')
  }
  catch (e) {
    notice.add(errorMessage(e), 'error')
    deleting.value = false
  }
}

async function signOut() {
  const client = await useAuthClient()
  await client.signOut()
  window.location.assign('/')
}
const dateFmt = new Intl.DateTimeFormat('en-NG', { dateStyle: 'medium', timeZone: STORE_TIMEZONE })
</script>

<template>
  <div
    class="wrap"
    style="max-width:900px"
  >
    <div class="page-h">
      <h1 class="h-l">
        Your account
      </h1>
      <p
        v-if="me"
        class="body mute"
      >
        Signed in as {{ me.user.email }} · <button
          class="link"
          @click="signOut"
        >
          Sign out
        </button>
      </p>
    </div>
    <div
      v-if="!me"
      class="skeleton"
      style="height:200px"
    />
    <template v-else>
      <div
        class="tabs"
        role="tablist"
      >
        <button
          v-for="t in (['orders', 'addresses', 'emails', 'privacy'] as Tab[])"
          :key="t"
          role="tab"
          :aria-selected="tab === t"
          :class="{ on: tab === t }"
          @click="tab = t"
        >
          {{ { orders: 'Orders', addresses: 'Addresses', emails: 'Email preferences', privacy: 'Privacy' }[t] }}
        </button>
      </div>

      <section
        v-if="tab === 'orders'"
        style="padding:24px 0"
      >
        <p
          v-if="!orders.length"
          class="small mute"
        >
          No orders yet. Orders you placed as a guest with {{ me.user.email }} appear here automatically.
        </p>
        <ul v-else>
          <li
            v-for="o in orders"
            :key="o.id"
            class="r"
            style="padding:18px 0;border-bottom:1px solid var(--line);align-items:center"
          >
            <div>
              <NuxtLink
                :to="`/order/${o.id}`"
                class="serif"
                style="font-size:20px"
              >{{ o.number }}</NuxtLink><p class="small mute">
                {{ dateFmt.format(new Date(o.createdAt)) }} · {{ ORDER_STATUS_LABELS[o.status] }}
              </p>
            </div>
            <span>{{ formatNaira(o.totalKobo) }}</span>
          </li>
        </ul>
      </section>

      <section
        v-if="tab === 'addresses'"
        style="padding:24px 0"
      >
        <p
          v-if="!addresses.length"
          class="small mute"
        >
          No saved addresses. You can save one at checkout.
        </p>
        <ul
          v-else
          style="display:grid;gap:12px"
        >
          <li
            v-for="a in addresses"
            :key="a.id"
            class="card r"
          >
            <span class="small">{{ a.fullName }}<br>{{ a.line1 }}, {{ a.area }}<br><span class="mute">{{ findZone(a.zone)?.name }} · {{ a.phone }}</span></span>
            <button
              class="link small"
              @click="removeAddress(a.id)"
            >
              Remove
            </button>
          </li>
        </ul>
      </section>

      <section
        v-if="tab === 'emails'"
        style="padding:24px 0;display:flex;flex-direction:column;gap:16px;max-width:560px"
      >
        <label class="chk"><input
          type="checkbox"
          :checked="me.marketing"
          @change="toggleMarketing"
        > <span>Email me about new collections and offers. You can change this at any time.</span></label>
        <p class="small mute">
          Order confirmations, delivery updates and sign-in links are always sent; they’re needed to provide the service.
        </p>
      </section>

      <section
        v-if="tab === 'privacy'"
        style="padding:24px 0;display:flex;flex-direction:column;gap:20px;max-width:620px"
      >
        <div>
          <h2 class="h-m">
            Your data
          </h2>
          <p
            class="small mute"
            style="margin-top:8px"
          >
            Download everything we hold about you as a file (profile, addresses, orders and email choices).
          </p>
          <a
            href="/api/account/export"
            class="btn btn-o"
            style="margin-top:12px"
            download
          >Download my data</a>
        </div>
        <div>
          <h2 class="h-m">
            Delete my account
          </h2>
          <p
            class="small mute"
            style="margin-top:8px"
          >
            We delete your account, addresses and saved bag. Orders must be kept for 6 years for tax, so we keep them with your name, email and address removed.
          </p>
          <button
            class="btn btn-o"
            style="margin-top:12px"
            @click="deleteOpen = true"
          >
            Delete my account
          </button>
        </div>
      </section>
    </template>

    <UModal
      v-model:open="deleteOpen"
      title="Delete your account?"
      :ui="{ content: 'store' }"
    >
      <template #body>
        <p class="small">
          This can’t be undone. Type <strong>DELETE</strong> to confirm.
        </p>
        <div
          class="f"
          style="margin-top:12px"
        >
          <label
            for="confirm-delete"
            class="sr-only"
          >Type DELETE</label><input
            id="confirm-delete"
            v-model="confirmText"
            autocomplete="off"
          >
        </div>
      </template>
      <template #footer>
        <button
          class="btn btn-o"
          @click="deleteOpen = false"
        >
          Keep my account
        </button>
        <button
          class="btn btn-p"
          :disabled="confirmText !== 'DELETE' || deleting"
          @click="deleteAccount"
        >
          Delete
        </button>
      </template>
    </UModal>
    <div style="height:96px" />
  </div>
</template>
