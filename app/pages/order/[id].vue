<script setup lang="ts">
definePageMeta({ layout: 'checkout' })
useSeoMeta({ title: 'Your order', robots: 'noindex' })

type OrderData = Awaited<ReturnType<typeof load>>
const route = useRoute()
const id = String(route.params.id)
const token = ref<string | undefined>(typeof route.query.t === 'string' ? route.query.t : undefined)
const order = ref<OrderData | null>(null)
const payment = ref<'processing' | 'failed' | 'settled'>('processing')
const notFound = ref(false)
const retrying = ref(false)
const retryError = ref('')
let timer: ReturnType<typeof setTimeout> | undefined
let polls = 0

function load() {
  return api(`/api/orders/${id}`, { query: token.value ? { t: token.value } : {} })
}

async function poll() {
  try {
    order.value = await load()
    if (order.value.status === 'pending_payment') {
      // Ask the provider only every few polls: it can tell us a payment failed, never that it succeeded.
      if (polls % 3 === 2) payment.value = (await api(`/api/orders/${id}/payment-status`, { query: { t: token.value } })).payment
      polls++
      if (payment.value !== 'failed' && polls < 60) timer = setTimeout(poll, polls < 10 ? 2000 : 5000)
    }
    else {
      payment.value = 'settled'
      if (order.value.status === 'paid' && !sessionStorage.getItem(`rg_purchase_${id}`)) {
        sessionStorage.setItem(`rg_purchase_${id}`, '1')
        useAnalytics().track('purchase', { valueKobo: order.value.totalKobo })
        useCart().refresh()
      }
    }
  }
  catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound.value = true
    else timer = setTimeout(poll, 5000)
  }
}

onMounted(() => {
  token.value ??= sessionStorage.getItem(`rg_order_${id}`) ?? undefined
  // Keep the secret token out of the address bar (and out of screenshots / shared links) once read.
  if (route.query.t) {
    sessionStorage.setItem(`rg_order_${id}`, String(route.query.t))
    history.replaceState(history.state, '', `/order/${id}`)
  }
  poll()
})
onBeforeUnmount(() => clearTimeout(timer))

async function retry() {
  retrying.value = true
  retryError.value = ''
  try {
    const { authorizationUrl } = await api(`/api/orders/${id}/retry-payment`, { method: 'POST', query: { t: token.value } })
    window.location.assign(authorizationUrl)
  }
  catch (error) {
    retryError.value = errorMessage(error)
    retrying.value = false
  }
}

const name = computed(() => order.value?.shippingAddress.fullName.split(' ')[0] ?? '')
const steps = computed(() => {
  const s = order.value?.status
  const reached = (list: string[]) => Boolean(s && list.includes(s))
  return [
    { label: 'Order placed', state: 'ok' },
    { label: 'Payment confirmed', state: reached(['paid', 'fulfilled', 'shipped', 'delivered']) ? 'ok' : 'cur' },
    { label: 'Setting your diamond', state: reached(['fulfilled', 'shipped', 'delivered']) ? 'ok' : s === 'paid' ? 'cur' : '' },
    { label: 'Out for delivery', state: reached(['delivered']) ? 'ok' : s === 'shipped' ? 'cur' : '' },
    { label: 'Delivered', state: s === 'delivered' ? 'ok' : '' },
  ]
})
</script>

<template>
  <div class="done">
    <template v-if="notFound">
      <h1 class="h-l">
        We couldn’t open this order
      </h1>
      <p class="body mute">
        Use the link in your confirmation email, or sign in with the email you ordered with to see your orders.
      </p>
      <NuxtLink
        to="/account"
        class="btn btn-p"
      >Go to my account</NuxtLink>
    </template>
    <template v-else-if="!order">
      <div class="seal">
        <UIcon
          name="i-lucide-loader"
          class="ic spin"
        />
      </div>
      <p
        class="body mute"
        role="status"
      >
        Loading your order…
      </p>
    </template>
    <template v-else>
      <div
        class="seal"
        aria-hidden="true"
      >
        <UIcon
          v-if="order.status === 'pending_payment' && payment !== 'failed'"
          name="i-lucide-loader"
          class="ic spin"
          style="width:28px;height:28px"
        />
        <UIcon
          v-else-if="['cancelled', 'refunded'].includes(order.status) || payment === 'failed'"
          name="i-lucide-x"
          class="ic"
          style="width:28px;height:28px"
        />
        <UIcon
          v-else
          name="i-lucide-check"
          class="ic"
          style="width:30px;height:30px"
        />
      </div>
      <div class="eyebrow">
        Order {{ order.number }}
      </div>

      <div
        role="status"
        aria-live="polite"
        style="display:contents"
      >
        <template v-if="order.status === 'pending_payment' && payment === 'failed'">
          <h1 class="h-l">
            Your payment didn’t go through
          </h1>
          <p class="body mute">
            Nothing was charged. Your rings are held for you until {{ order.reservationExpiresAt ? new Date(order.reservationExpiresAt).toLocaleTimeString('en-NG', { hour: 'numeric', minute: '2-digit', timeZone: STORE_TIMEZONE }) : 'shortly' }}, and your bag is saved.
          </p>
          <button
            class="btn btn-p"
            :disabled="retrying"
            @click="retry"
          >
            {{ retrying ? 'Opening payment…' : 'Try payment again' }}
          </button>
          <p
            v-if="retryError"
            class="field-err"
            role="alert"
          >
            {{ retryError }} <NuxtLink
              to="/bag"
              class="link"
            >Back to your bag</NuxtLink>
          </p>
        </template>
        <template v-else-if="order.status === 'pending_payment'">
          <h1 class="h-l">
            Confirming your payment
          </h1>
          <p class="body mute">
            This usually takes a few seconds. You can keep this page open; we’ll also email you at {{ order.email }}.
          </p>
        </template>
        <template v-else-if="order.status === 'cancelled'">
          <h1 class="h-l">
            This order was cancelled
          </h1>
          <p class="body mute">
            {{ order.refundedKobo ? `We refunded ${formatNaira(order.refundedKobo)} to your original payment method.` : 'No payment was taken. Your bag is still saved.' }}
          </p>
          <NuxtLink
            to="/bag"
            class="btn btn-o"
          >Go to your bag</NuxtLink>
        </template>
        <template v-else-if="order.status === 'refunded'">
          <h1 class="h-l">
            This order was refunded
          </h1>
          <p class="body mute">
            We refunded {{ formatNaira(order.refundedKobo) }} to your original payment method. Banks usually show it within 5–10 business days.
          </p>
        </template>
        <template v-else>
          <h1 class="h-l">
            Thank you, {{ name }}.
          </h1>
          <p class="body mute">
            Your payment is confirmed and your receipt is on its way to {{ order.email }}. {{ order.plainPackaging ? 'It will come to you in plain packaging.' : '' }}
          </p>
        </template>
      </div>

      <div class="tl">
        <div
          v-for="s in steps"
          :key="s.label"
          :class="s.state"
        >
          <i class="d" />{{ s.label }}
        </div>
      </div>

      <div
        class="card"
        style="width:100%;text-align:left"
      >
        <div
          v-for="i in order.items"
          :key="i.id"
          class="r small"
          style="padding:8px 0"
        >
          <span>{{ i.productName }} × {{ i.quantity }}<br><span class="mute">{{ i.variantLabel }}</span></span><span>{{ formatNaira(i.lineTotalKobo) }}</span>
        </div>
        <hr
          class="rule"
          style="margin:10px 0"
        >
        <div
          v-if="order.discountKobo"
          class="r small"
        >
          <span class="mute">Discount</span><span>−{{ formatNaira(order.discountKobo) }}</span>
        </div>
        <div class="r small">
          <span class="mute">Delivery</span><span>{{ order.shippingKobo ? formatNaira(order.shippingKobo) : 'Free' }}</span>
        </div>
        <div
          class="r"
          style="margin-top:8px"
        >
          <span>Total</span><span
            class="serif"
            style="font-size:22px"
          >{{ formatNaira(order.totalKobo) }}</span>
        </div>
        <p class="small mute">
          Includes {{ formatNaira(order.vatKobo) }} VAT.
        </p>
        <p
          v-if="order.refundedKobo && !['cancelled', 'refunded'].includes(order.status)"
          class="small"
          style="margin-top:8px"
        >
          {{ formatNaira(order.refundedKobo) }} has been refunded to your original payment method.
        </p>
        <p
          class="small"
          style="margin-top:12px"
        >
          {{ order.status === 'delivered' ? 'Delivered to' : 'Delivering to' }} {{ order.shippingAddress.fullName }}, {{ order.shippingAddress.line1 }}, {{ order.shippingAddress.area }}.
        </p>
      </div>
      <section
        v-if="order.status === 'delivered' && (order.reviewable.length || order.reviewSignIn)"
        class="card"
        style="width:100%;text-align:left"
        aria-label="Review your rings"
      >
        <h2
          class="serif"
          style="font-size:22px;margin-bottom:6px"
        >
          How does it feel?
        </h2>
        <p
          v-if="order.reviewSignIn"
          class="small mute"
        >
          <NuxtLink
            to="/sign-in"
            class="link"
          >Sign in</NuxtLink> with {{ order.email }} to review your ring.
        </p>
        <template v-else>
          <p class="small mute">
            Reviews come only from customers whose ring has been delivered. We show your first name only.
          </p>
          <OrderReview
            v-for="i in order.items.filter((it, n, all) => it.productId && order!.reviewable.includes(it.productId) && all.findIndex(x => x.productId === it.productId) === n)"
            :key="i.id"
            :order-id="order.id"
            :product-id="i.productId!"
            :product-name="i.productName"
          />
        </template>
      </section>
      <p class="small mute">
        Questions? <a
          :href="CONTACT.whatsappUrl"
          class="link"
          target="_blank"
          rel="noopener"
        >WhatsApp a jeweller</a> · <NuxtLink
          to="/legal/returns"
          class="link"
        >Returns</NuxtLink>
      </p>
    </template>
  </div>
</template>
