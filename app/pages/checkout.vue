<script setup lang="ts">
import { checkoutSchema } from '#shared/schemas/store'

definePageMeta({ layout: 'checkout' })
useSeoMeta({ title: 'Checkout', robots: 'noindex' })

const { cart, refresh } = useCart()
const session = ref<{ name: string, email: string } | null>(null)
const savedAddresses = ref<{ id: string, fullName: string, phone: string, line1: string, line2: string | null, area: string, landmark: string | null, zone: string }[]>([])

const form = reactive({
  email: '',
  fullName: '',
  phone: '',
  line1: '',
  line2: '',
  area: '',
  landmark: '',
  zone: '' as string,
  plainPackaging: true,
  marketingOptIn: false,
  saveAddress: true,
})
const errors = ref<Record<string, string>>({})
const banner = ref<{ kind: 'err' | 'warn', text: string, link?: boolean } | null>(null)
const submitting = ref(false)

onMounted(async () => {
  await refresh()
  session.value = await api('/api/session').catch(() => null)
  if (session.value) {
    form.email = session.value.email
    savedAddresses.value = await api('/api/account/addresses').catch(() => [])
    const first = savedAddresses.value[0]
    if (first) useAddress(first)
  }
  useAnalytics().track('begin_checkout', { valueKobo: cart.value?.totals.subtotalKobo })
})

function useAddress(a: (typeof savedAddresses.value)[number]) {
  Object.assign(form, { fullName: a.fullName, phone: a.phone, line1: a.line1, line2: a.line2 ?? '', area: a.area, landmark: a.landmark ?? '', zone: a.zone, saveAddress: false })
  refresh(a.zone)
}
watch(() => form.zone, zone => zone && refresh(zone))

const totals = computed(() => cart.value?.totals)
const zone = computed(() => findZone(form.zone))

/** One idempotency key per (cart contents + total), kept across refreshes, so a retry can never create a second order. */
function idempotencyKey(): string {
  const signature = JSON.stringify([cart.value?.lines.map(l => [l.variantId, l.quantity, l.unitPriceKobo]), totals.value?.totalKobo, form.email])
  const stored = JSON.parse(sessionStorage.getItem('rg_checkout_key') ?? 'null') as { key: string, signature: string } | null
  if (stored?.signature === signature) return stored.key
  const key = crypto.randomUUID()
  sessionStorage.setItem('rg_checkout_key', JSON.stringify({ key, signature }))
  return key
}

async function pay() {
  if (submitting.value || !cart.value || !totals.value) return
  banner.value = null
  const payload = {
    email: form.email,
    address: { fullName: form.fullName, phone: form.phone, line1: form.line1, line2: form.line2 || undefined, area: form.area, landmark: form.landmark || undefined, zone: form.zone },
    saveAddress: Boolean(session.value) && form.saveAddress,
    plainPackaging: form.plainPackaging,
    marketingOptIn: form.marketingOptIn,
    acceptTerms: true as const,
    expectedTotalKobo: totals.value.totalKobo,
    idempotencyKey: idempotencyKey(),
  }
  const parsed = checkoutSchema.safeParse(payload)
  if (!parsed.success) {
    errors.value = Object.fromEntries(parsed.error.issues.map(i => [i.path.join('.').replace('address.', ''), i.message]))
    await nextTick()
    document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
    return
  }
  errors.value = {}
  submitting.value = true
  try {
    const result = await api('/api/checkout', { method: 'POST', body: payload })
    sessionStorage.setItem(`rg_order_${result.orderId}`, result.accessToken)
    window.location.assign(result.authorizationUrl)
  }
  catch (error) {
    submitting.value = false
    if (!(error instanceof ApiError)) return
    if (error.data.code === 'PRICE_CHANGED') {
      await refresh(form.zone)
      banner.value = { kind: 'warn', text: `Your total is now ${formatNaira(cart.value?.totals.totalKobo ?? 0)}. Please check it, then pay again.` }
    }
    else if (error.data.code === 'OUT_OF_STOCK' || error.data.code === 'CART_EMPTY' || error.data.code === 'DISCOUNT_INVALID') {
      await refresh(form.zone)
      banner.value = { kind: 'err', text: error.message, link: true }
    }
    else if (error.data.fields) {
      errors.value = Object.fromEntries(Object.entries(error.data.fields).map(([k, v]) => [k.replace('address.', ''), v]))
    }
    else {
      banner.value = { kind: 'err', text: error.message }
    }
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
}

const err = (key: string) => errors.value[key]
</script>

<template>
  <ClientOnly>
    <div
      v-if="cart && !cart.count"
      class="done"
    >
      <h1 class="h-l">
        Your bag is empty
      </h1>
      <NuxtLink
        to="/rings/engagement-rings"
        class="btn btn-p"
      >Browse engagement rings</NuxtLink>
    </div>
    <div
      v-else-if="cart && totals"
      class="ck"
    >
      <details
        class="lg-hide-sum"
        style="border-bottom:1px solid var(--line)"
      >
        <summary
          class="small"
          style="list-style:none;display:flex;justify-content:space-between;align-items:center;min-height:56px;padding:0 20px;letter-spacing:.12em;text-transform:uppercase"
        >
          Show order summary <span
            class="serif"
            style="font-size:18px;text-transform:none;letter-spacing:0"
          >{{ formatNaira(totals.totalKobo) }}</span>
        </summary>
        <OrderSummary
          :cart="cart"
          :zone-name="zone?.name"
        />
      </details>

      <form
        class="form"
        novalidate
        @submit.prevent="pay"
      >
        <ol
          class="stepl"
          aria-label="Checkout steps"
        >
          <li class="on">
            1 Details
          </li><li>2 Payment</li><li>3 Confirmation</li>
        </ol>
        <h1 class="h-m">
          Where should it go?
        </h1>
        <div
          v-if="banner"
          class="alert"
          :class="banner.kind"
          role="alert"
        >
          <UIcon
            name="i-lucide-circle-alert"
            class="ic"
          />
          <span>{{ banner.text }} <NuxtLink
            v-if="banner.link"
            to="/bag"
            class="link"
          >Review your bag</NuxtLink></span>
        </div>
        <p
          v-if="!session"
          class="small mute"
        >
          Checking out as a guest. <NuxtLink
            to="/sign-in?redirect=/checkout"
            class="link"
          >Sign in</NuxtLink> to use saved addresses.
        </p>

        <FormField
          id="email"
          label="Email"
          :error="err('email')"
          hint="For your receipt and delivery updates."
        >
          <input
            id="email"
            v-model="form.email"
            type="email"
            autocomplete="email"
            inputmode="email"
            maxlength="254"
            required
            :aria-invalid="Boolean(err('email'))"
          >
        </FormField>

        <div
          v-if="savedAddresses.length"
          class="f"
        >
          <span class="label">Saved addresses</span>
          <div class="opts">
            <button
              v-for="a in savedAddresses"
              :key="a.id"
              type="button"
              class="chip"
              @click="useAddress(a)"
            >
              {{ a.line1 }}, {{ a.area }}
            </button>
          </div>
        </div>

        <FormField
          id="fullName"
          label="Full name"
          :error="err('fullName')"
        >
          <input
            id="fullName"
            v-model="form.fullName"
            autocomplete="name"
            maxlength="120"
            required
            :aria-invalid="Boolean(err('fullName'))"
          >
        </FormField>
        <FormField
          id="phone"
          label="Phone"
          :error="err('phone')"
          hint="Our rider calls before arriving."
        >
          <input
            id="phone"
            v-model="form.phone"
            type="tel"
            autocomplete="tel"
            inputmode="tel"
            placeholder="0803 123 4567"
            maxlength="20"
            required
            :aria-invalid="Boolean(err('phone'))"
          >
        </FormField>

        <fieldset
          class="f"
          style="border:0;padding:0;margin:0"
          :aria-invalid="Boolean(err('zone'))"
        >
          <legend class="label">
            Delivery area in Lagos
          </legend>
          <div class="zone">
            <label
              v-for="z in DELIVERY_ZONES"
              :key="z.code"
              :class="{ on: form.zone === z.code }"
            >
              <input
                v-model="form.zone"
                type="radio"
                name="zone"
                :value="z.code"
              >
              <span><span style="display:block">{{ z.name }}</span><span
                class="small mute"
                style="font-weight:300"
              >{{ z.areas }} · {{ z.eta }}</span></span>
              <span class="pz">{{ totals.freeDelivery ? 'Free' : formatNaira(z.priceKobo) }}</span>
            </label>
          </div>
          <p
            v-if="err('zone')"
            class="field-err"
            role="alert"
          >
            {{ err('zone') }}
          </p>
        </fieldset>

        <FormField
          id="line1"
          label="Street address"
          :error="err('line1')"
        >
          <input
            id="line1"
            v-model="form.line1"
            autocomplete="address-line1"
            maxlength="200"
            required
            :aria-invalid="Boolean(err('line1'))"
          >
        </FormField>
        <FormField
          id="line2"
          label="Flat, estate or building (optional)"
          :error="err('line2')"
        >
          <input
            id="line2"
            v-model="form.line2"
            autocomplete="address-line2"
            maxlength="200"
          >
        </FormField>
        <div class="two">
          <FormField
            id="area"
            label="Area"
            :error="err('area')"
          >
            <input
              id="area"
              v-model="form.area"
              autocomplete="address-level2"
              placeholder="e.g. Ikoyi"
              maxlength="80"
              required
              :aria-invalid="Boolean(err('area'))"
            >
          </FormField>
          <FormField
            id="landmark"
            label="Landmark (optional)"
            :error="err('landmark')"
          >
            <input
              id="landmark"
              v-model="form.landmark"
              maxlength="120"
            >
          </FormField>
        </div>

        <label class="chk"><input
          v-model="form.plainPackaging"
          type="checkbox"
        > <span>Deliver in plain outer packaging (recommended for surprises)</span></label>
        <label
          v-if="session"
          class="chk"
        ><input
          v-model="form.saveAddress"
          type="checkbox"
        > <span>Save this address to my account</span></label>
        <label class="chk"><input
          v-model="form.marketingOptIn"
          type="checkbox"
        > <span>Email me about new collections. Optional; unsubscribe at any time.</span></label>

        <div class="lg-hide-sum">
          <div
            class="r tot"
            style="border-top:1px solid var(--line);padding-top:16px;font-family:var(--serif);font-size:26px"
          >
            <span>Total</span><span>{{ formatNaira(totals.totalKobo) }}</span>
          </div>
          <p class="small mute">
            Includes {{ formatNaira(totals.vatKobo) }} VAT{{ zone ? ` and ${totals.shippingKobo ? formatNaira(totals.shippingKobo) : 'free'} delivery` : '' }}. No other fees.
          </p>
        </div>
        <p class="small mute">
          By paying you agree to our <NuxtLink
            to="/legal/terms"
            class="link"
            target="_blank"
          >Terms of sale</NuxtLink> and <NuxtLink
            to="/legal/returns"
            class="link"
            target="_blank"
          >Returns policy</NuxtLink>. See how we use your details in our <NuxtLink
            to="/legal/privacy"
            class="link"
            target="_blank"
          >Privacy policy</NuxtLink>.
        </p>
        <button
          type="submit"
          class="btn btn-p btn-block"
          style="min-height:60px"
          :disabled="submitting || cart.blocked"
        >
          {{ submitting ? 'Opening secure payment…' : `Pay ${formatNaira(totals.totalKobo)}` }}
        </button>
        <p
          class="small mute"
          style="text-align:center"
        >
          You’ll complete payment on {{ $config.public.paymentsMode === 'paystack' ? 'Paystack’s secure page: card, bank transfer or USSD' : 'a demo payment page (no real money)' }}.
        </p>
      </form>
      <div class="lg-show-sum">
        <OrderSummary
          :cart="cart"
          :zone-name="zone?.name"
        />
      </div>
    </div>
    <div
      v-else
      class="form"
    >
      <div
        class="skeleton"
        style="height:420px"
      />
    </div>
  </ClientOnly>
</template>

<style scoped>
.label { display: block; font-size: 12px; letter-spacing: .14em; text-transform: uppercase; margin-bottom: 8px }
.lg-show-sum { display: none }
@media (min-width: 1024px) {
  .lg-hide-sum { display: none }
  .lg-show-sum { display: block }
}
</style>
