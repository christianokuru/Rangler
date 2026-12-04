<template>
  <div class="store">
    <header class="ckh">
      <NuxtLink
        to="/bag"
        class="small mute"
        style="display:flex;gap:6px;align-items:center;min-height:44px"
      >
        <UIcon
          name="i-lucide-arrow-left"
          class="ic"
          style="width:16px;height:16px"
          aria-hidden="true"
        /><span class="lg-only">Back to bag</span><span class="sm-only sr-only">Back to bag</span>
      </NuxtLink>
      <NuxtLink
        to="/"
        class="mark"
        aria-label="Ringler home"
      >Ringler</NuxtLink>
      <span
        class="small mute"
        style="display:flex;gap:6px;align-items:center;justify-content:flex-end"
      >
        <UIcon
          name="i-lucide-lock"
          class="ic"
          style="width:15px;height:15px"
        /><span class="lg-only">Secure checkout</span>
      </span>
    </header>
    <main id="main">
      <slot />
    </main>
    <CookieBanner />
  </div>
</template>
