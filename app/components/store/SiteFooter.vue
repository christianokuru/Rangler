<script setup lang="ts">
const { settingsOpen } = useConsent()
</script>

<template>
  <footer class="foot">
    <div class="wrap">
      <div class="mark">
        Ringler
      </div>
      <p
        class="small"
        style="color:var(--noir-mute);margin-top:16px;max-width:360px;font-weight:300"
      >
        Lab-grown diamonds, set in 18k gold and delivered across Lagos.
      </p>
      <div class="cols">
        <div
          class="small"
          style="display:flex;flex-direction:column;gap:10px;color:var(--noir-mute);font-weight:300"
        >
          <span>Private appointments by WhatsApp</span>
          <a
            :href="CONTACT.whatsappUrl"
            style="color:#f3efe6"
            rel="noopener"
            target="_blank"
          >{{ CONTACT.phone }}</a>
          <a
            :href="`mailto:${CONTACT.email}`"
            style="color:#f3efe6"
          >{{ CONTACT.email }}</a>
          <span>{{ CONTACT.city }}</span>
        </div>
        <div>
          <h2 class="fh">
            Shop
          </h2>
          <ul>
            <li><NuxtLink to="/rings/engagement-rings">Engagement rings</NuxtLink></li>
            <li><NuxtLink to="/rings/wedding-bands">Wedding bands</NuxtLink></li>
            <li><NuxtLink to="/rings/couple-sets">Couple sets</NuxtLink></li>
            <li><NuxtLink to="/size-guide">Ring size guide</NuxtLink></li>
          </ul>
        </div>
        <div>
          <h2 class="fh">
            Care
          </h2>
          <ul>
            <li><NuxtLink to="/legal/delivery">Delivery in Lagos</NuxtLink></li>
            <li><NuxtLink to="/legal/returns">Returns and resizing</NuxtLink></li>
            <li><NuxtLink to="/account">Track an order</NuxtLink></li>
            <li><NuxtLink to="/contact">Contact</NuxtLink></li>
          </ul>
        </div>
        <div>
          <h2 class="fh">
            Legal
          </h2>
          <ul>
            <li><NuxtLink to="/legal/privacy">Privacy</NuxtLink></li>
            <li><NuxtLink to="/legal/terms">Terms of sale</NuxtLink></li>
            <li><NuxtLink to="/legal/cookies">Cookies</NuxtLink></li>
            <li>
              <button
                class="link"
                style="color:#f3efe6;min-height:32px"
                @click="settingsOpen = true"
              >
                Cookie settings
              </button>
            </li>
          </ul>
        </div>
      </div>
      <hr
        class="rule"
        style="margin:48px 0 20px"
      >
      <p
        class="small"
        style="color:var(--noir-mute);font-weight:300"
      >
        © {{ new Date().getFullYear() }} Ringler. A concept store: no real orders are fulfilled. Secure payments by Paystack.
      </p>
    </div>
  </footer>
</template>

<style scoped>
.fh { font-size: 11px; letter-spacing: .2em; text-transform: uppercase; color: var(--gold-lt); font-weight: 500; margin-bottom: 14px }
.foot li a:hover { color: #f3efe6 }
</style>
