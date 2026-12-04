<script setup lang="ts">
useSeoMeta({ title: 'Lab-grown diamonds, explained', description: 'How lab-grown diamonds are made, how they are graded, and why they cost less than mined diamonds.' })
</script>

<template>
  <div>
    <div
      class="wrap"
      style="max-width:900px"
    >
      <div class="page-h">
        <div class="eyebrow">
          The diamond
        </div>
        <h1 class="h-xl">
          Grown, not <em>mined.</em>
        </h1>
        <p class="body mute">
          A lab-grown diamond is a real diamond: carbon atoms in the same crystal structure, with the same hardness and fire. Only its origin differs.
        </p>
      </div>
      <div class="steps">
        <div><span class="num">i.</span><b>How it’s made</b><span class="small mute">A tiny diamond “seed” is placed in a chamber with carbon-rich gas. Over several weeks, carbon builds up layer by layer (CVD), growing a rough diamond.</span></div>
        <div><span class="num">ii.</span><b>How it’s graded</b><span class="small mute">Every centre stone is graded by IGI on the same 4Cs as a mined diamond: cut, colour, clarity and carat. The report number is laser-inscribed on the stone’s edge.</span></div>
        <div><span class="num">iii.</span><b>Why it costs less</b><span class="small mute">No mining, a shorter supply chain. The same budget buys a larger, better diamond.</span></div>
        <div><span class="num">iv.</span><b>How we describe it</b><span class="small mute">Always as “lab-grown”. No vague words like “cultured” or “created”, and never as mined.</span></div>
      </div>
      <div style="margin:48px 0 96px">
        <NuxtLink
          to="/rings/engagement-rings"
          class="btn btn-p"
        >See engagement rings</NuxtLink>
      </div>
    </div>
  </div>
</template>
