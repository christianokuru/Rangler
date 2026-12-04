<script setup lang="ts">
const { cart, open, count } = useCart()
const upsell = ref<{ slug: string, name: string, subtitle: string | null, fromPriceKobo: number, image: { src: string, alt: string } | null }[]>([])

watch(open, async (isOpen) => {
  if (!isOpen || upsell.value.length) return
  const home = await api('/api/catalogue/home').catch(() => null)
  const inBag = new Set(cart.value?.lines.map(l => l.productSlug))
  upsell.value = (home?.featured ?? []).filter(p => !inBag.has(p.slug)).slice(0, 2)
})
</script>

<template>
  <USlideover
    v-model:open="open"
    title="Your bag"
    :description="`${count} ${count === 1 ? 'item' : 'items'}`"
    :ui="{ overlay: 'cart-overlay lg:backdrop-blur-[6px]', content: 'store cart-drawer sm:max-w-[480px]', header: 'border-b border-[var(--line)] px-5 lg:px-9 py-5', title: 'serif text-[30px] font-normal', body: 'px-5 lg:px-9 py-1', footer: 'border-t border-[var(--line)] px-5 lg:px-9 py-5 flex-col items-stretch gap-3' }"
  >
    <template #body>
      <div
        v-if="!count"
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
          @click="open = false"
        >Browse engagement rings</NuxtLink>
      </div>
      <template v-else>
        <CartLines />
        <div
          class="note"
          style="margin-top:22px"
        >
          <UIcon
            name="i-lucide-gift"
            class="ic"
          /><span>Every ring arrives in our presentation box with its IGI report.</span>
        </div>
        <div
          v-if="upsell.length"
          style="margin-top:32px"
        >
          <div class="eyebrow">
            You may also like
          </div>
          <div
            class="row4"
            style="margin-top:16px"
          >
            <ProductCard
              v-for="p in upsell"
              :key="p.slug"
              :product="p"
              sizes="200px"
              @click="open = false"
            />
          </div>
        </div>
      </template>
    </template>
    <template
      v-if="count"
      #footer
    >
      <FreeDeliveryBar
        :to-free-kobo="cart!.totals.toFreeDeliveryKobo"
        :subtotal-kobo="cart!.totals.subtotalKobo"
      />
      <div class="r">
        <span
          class="small"
          style="letter-spacing:.14em;text-transform:uppercase"
        >Subtotal</span><span
          class="serif"
          style="font-size:22px"
        >{{ formatNaira(cart!.totals.subtotalKobo) }}</span>
      </div>
      <p class="small mute">
        Includes VAT. Delivery from {{ formatNaira(DELIVERY_ZONES[0].priceKobo) }} is shown before you pay.
      </p>
      <NuxtLink
        to="/checkout"
        class="btn btn-p btn-block"
        :aria-disabled="cart!.blocked"
        @click="open = false"
      >Checkout securely</NuxtLink>
      <NuxtLink
        to="/bag"
        class="tlink"
        style="align-self:center"
        @click="open = false"
      >View bag</NuxtLink>
    </template>
  </USlideover>
</template>
