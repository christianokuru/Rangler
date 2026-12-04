<script setup lang="ts">
useSeoMeta({ title: 'Contact a jeweller', description: 'Speak to a Ringler jeweller in Lagos on WhatsApp, by phone or email.' })
</script>

<template>
  <div
    class="wrap"
    style="max-width:820px"
  >
    <div class="page-h">
      <h1 class="h-l">
        Talk to a <em>jeweller</em>
      </h1>
      <p class="body mute">
        Questions about a size, a diamond or a surprise? We answer privately, usually within the hour (9am–7pm, Monday to Saturday).
      </p>
    </div>
    <div
      class="svc"
      style="border-top:1px solid var(--line)"
    >
      <div>
        <span class="num">i.</span><b>WhatsApp</b><a
          :href="CONTACT.whatsappUrl"
          class="link"
          target="_blank"
          rel="noopener"
        >{{ CONTACT.phone }}</a>
      </div>
      <div>
        <span class="num">ii.</span><b>Email</b><a
          :href="`mailto:${CONTACT.email}`"
          class="link"
        >{{ CONTACT.email }}</a>
      </div>
      <div><span class="num">iii.</span><b>Where we are</b><span class="small mute">{{ CONTACT.city }}. Private appointments by arrangement.</span></div>
    </div>
    <p
      class="draft"
      style="margin-top:32px"
    >
      Placeholder contact details for this concept store
    </p>
    <div style="height:96px" />
  </div>
</template>
