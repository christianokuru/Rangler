<script setup lang="ts">
defineProps<{ compact?: boolean }>()
const { cart, update, remove, busy } = useCart()

function issueText(line: CartLineData): string | null {
  switch (line.issue) {
    case 'unavailable': return 'This ring is no longer available. Please remove it to continue.'
    case 'out_of_stock': return 'This size has just sold out. Please remove it or choose another size.'
    case 'insufficient_stock': return `Only ${line.available} left. Reduce the quantity to continue.`
    case 'price_changed': return `The price changed from ${formatNaira(line.priceSeenKobo)} since you added this. You’ll see the final total before paying.`
    default: return null
  }
}
</script>

<template>
  <ul>
    <li
      v-for="line in cart?.lines ?? []"
      :key="line.id"
      class="line"
    >
      <NuxtLink
        :to="`/ring/${line.productSlug}`"
        style="width:88px;height:110px;overflow:hidden;display:block"
      >
        <RImg
          :src="line.imageSrc"
          :alt="line.productName"
          :width="176"
          sizes="88px"
          :widths="[176]"
        />
      </NuxtLink>
      <div>
        <div class="r">
          <NuxtLink
            :to="`/ring/${line.productSlug}`"
            class="serif"
            style="font-size:19px"
          >{{ line.productName }}</NuxtLink>
          <span class="small">{{ formatNaira(line.unitPriceKobo * line.quantity) }}</span>
        </div>
        <p
          class="small mute"
          style="margin-top:4px"
        >
          {{ line.variantLabel }}
        </p>
        <p
          v-if="issueText(line)"
          class="warn"
          role="status"
        >
          {{ issueText(line) }}
        </p>
        <div
          class="r"
          style="align-items:center"
        >
          <div
            class="qty"
            role="group"
            :aria-label="`Quantity of ${line.productName}`"
          >
            <button
              :disabled="busy || line.quantity <= 1"
              aria-label="Decrease quantity"
              @click="update(line.id, line.quantity - 1)"
            >
              <UIcon
                name="i-lucide-minus"
                class="ic"
                style="width:14px;height:14px"
              />
            </button>
            <span aria-live="polite">{{ line.quantity }}</span>
            <button
              :disabled="busy || line.quantity >= Math.min(MAX_QTY_PER_LINE, line.available)"
              aria-label="Increase quantity"
              @click="update(line.id, line.quantity + 1)"
            >
              <UIcon
                name="i-lucide-plus"
                class="ic"
                style="width:14px;height:14px"
              />
            </button>
          </div>
          <button
            class="small link"
            style="min-height:44px"
            :disabled="busy"
            @click="remove(line.id)"
          >
            Remove
          </button>
        </div>
      </div>
    </li>
  </ul>
</template>
