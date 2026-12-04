<script setup lang="ts">
const props = defineProps<{ cart: CartData, zoneName?: string }>()
const { applyCode, removeCode, busy } = useCart()
const code = ref('')
const codeError = ref('')
async function apply() {
  codeError.value = (await applyCode(code.value.trim())) ?? ''
  if (!codeError.value) code.value = ''
}
const t = computed(() => props.cart.totals)
</script>

<template>
  <aside
    class="sum"
    aria-label="Order summary"
  >
    <div class="eyebrow">
      Order summary
    </div>
    <div
      v-for="l in cart.lines"
      :key="l.id"
      class="r small"
    >
      <span>{{ l.productName }} <span class="mute">× {{ l.quantity }}</span><br><span class="mute">{{ l.variantLabel }}</span></span>
      <span>{{ formatNaira(l.unitPriceKobo * l.quantity) }}</span>
    </div>
    <form
      class="f"
      style="display:flex;gap:8px;margin-top:6px"
      @submit.prevent="apply"
    >
      <label
        class="sr-only"
        for="sum-code"
      >Discount code</label>
      <input
        id="sum-code"
        v-model="code"
        placeholder="Discount code"
        autocapitalize="characters"
        autocomplete="off"
        maxlength="32"
        style="min-height:48px"
        :aria-invalid="Boolean(codeError)"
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
      class="field-err"
      role="alert"
    >
      {{ codeError }}
    </p>
    <div
      v-if="cart.discount"
      class="r small"
    >
      <span>Code {{ cart.discount.code }} <button
        type="button"
        class="link mute"
        @click="removeCode"
      >Remove</button></span>
      <span v-if="cart.discount.valid">−{{ formatNaira(t.discountKobo) }}</span>
    </div>
    <p
      v-if="cart.discount && !cart.discount.valid"
      class="field-err"
    >
      {{ cart.discount.message }}
    </p>
    <div class="r small">
      <span class="mute">Subtotal</span><span>{{ formatNaira(t.subtotalKobo) }}</span>
    </div>
    <div class="r small">
      <span class="mute">Insured delivery{{ zoneName ? ` · ${zoneName}` : '' }}</span><span>{{ t.freeDelivery ? 'Free' : zoneName ? formatNaira(t.shippingKobo) : 'Choose an area' }}</span>
    </div>
    <div class="r tot">
      <span>Total</span><span>{{ formatNaira(t.totalKobo) }}</span>
    </div>
    <p class="small mute">
      Includes {{ formatNaira(t.vatKobo) }} VAT. No other fees.
    </p>
  </aside>
</template>
