<script setup lang="ts">
const { cart, acknowledge, removeCode, applyCode, busy } = useCart()
const code = ref('')
const codeError = ref('')
const hasPriceChange = computed(() => cart.value?.lines.some(l => l.issue === 'price_changed'))
async function apply() {
  codeError.value = (await applyCode(code.value.trim())) ?? ''
  if (!codeError.value) code.value = ''
}
useSeoMeta({ title: 'Your bag', robots: 'noindex' })
</script>

<template>
  <div
    class="wrap"
    style="max-width:1100px"
  >
    <div class="page-h">
      <h1 class="h-l">
        Your bag
      </h1>
    </div>
    <ClientOnly>
      <div
        v-if="!cart"
        class="skeleton"
        style="height:240px"
      />
      <div
        v-else-if="!cart.count"
        class="empty"
      >
        <p class="h-m">
          Your bag is empty
        </p>
        <p class="small mute">
          The right ring is closer than you think.
        </p>
        <NuxtLink
          to="/rings/engagement-rings"
          class="btn btn-p"
        >Browse engagement rings</NuxtLink>
      </div>
      <div
        v-else
        class="ck"
        style="min-height:0"
      >
        <div>
          <div
            v-if="hasPriceChange"
            class="alert warn"
            role="status"
            style="margin-bottom:12px"
          >
            <UIcon
              name="i-lucide-info"
              class="ic"
            /><span>Some prices changed since you added them. <button
              class="link"
              @click="acknowledge"
            >OK, got it</button></span>
          </div>
          <CartLines />
        </div>
        <aside
          class="sum"
          style="background:transparent;border:0"
        >
          <div class="eyebrow">
            Summary
          </div>
          <form
            class="f"
            style="display:flex;gap:8px"
            @submit.prevent="apply"
          >
            <label
              class="sr-only"
              for="bag-code"
            >Discount code</label>
            <input
              id="bag-code"
              v-model="code"
              placeholder="Discount code"
              autocomplete="off"
              autocapitalize="characters"
              maxlength="32"
              style="min-height:48px"
              :aria-invalid="Boolean(codeError)"
              aria-describedby="bag-code-err"
            >
            <button
              class="btn btn-o"
              style="min-height:48px;padding:0 18px"
              :disabled="busy || !code.trim()"
            >
              Apply
            </button>
          </form>
          <p
            v-if="codeError"
            id="bag-code-err"
            class="field-err"
            role="alert"
            style="margin-top:-6px"
          >
            {{ codeError }}
          </p>
          <div
            v-if="cart.discount"
            class="r small"
          >
            <span>Code {{ cart.discount.code }} <button
              class="link mute"
              style="margin-left:6px"
              @click="removeCode"
            >Remove</button></span>
            <span v-if="cart.discount.valid">−{{ formatNaira(cart.totals.discountKobo) }}</span>
          </div>
          <p
            v-if="cart.discount && !cart.discount.valid"
            class="field-err"
          >
            {{ cart.discount.message }}
          </p>
          <div class="r small">
            <span class="mute">Subtotal</span><span>{{ formatNaira(cart.totals.subtotalKobo) }}</span>
          </div>
          <div class="r small">
            <span class="mute">Insured delivery</span><span>{{ cart.totals.freeDelivery ? 'Free' : `From ${formatNaira(DELIVERY_ZONES[0].priceKobo)}` }}</span>
          </div>
          <FreeDeliveryBar
            :to-free-kobo="cart.totals.toFreeDeliveryKobo"
            :subtotal-kobo="cart.totals.subtotalKobo"
          />
          <div class="r tot">
            <span>Total</span><span>{{ formatNaira(cart.totals.totalKobo) }}</span>
          </div>
          <p class="small mute">
            Includes VAT. Your delivery price is shown at checkout before you pay. No other fees.
          </p>
          <div
            v-if="cart.blocked"
            class="alert err"
            role="alert"
          >
            <UIcon
              name="i-lucide-circle-alert"
              class="ic"
            />Please fix the highlighted items before checking out.
          </div>
          <NuxtLink
            v-else
            to="/checkout"
            class="btn btn-p btn-block"
          >Checkout securely</NuxtLink>
          <p
            class="small mute"
            style="text-align:center"
          >
            Guest checkout. No account needed.
          </p>
        </aside>
      </div>
    </ClientOnly>
    <div style="height:96px" />
  </div>
</template>
