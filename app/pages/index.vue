<script setup lang="ts">
const { data, error } = await useApi('/api/catalogue/home', { key: 'home' })
// Fail loudly: a 5xx is never put in the SWR edge cache, while an empty 200 page would be (for 5 minutes).
if (error.value) throw createError({ statusCode: 503, statusMessage: 'The store is briefly unavailable. Please try again.', fatal: true })
const featured = computed(() => data.value?.featured ?? [])
const hero = computed(() => featured.value[0])

const PX = 'https://images.pexels.com/photos/'
const photos = {
  hero: `${PX}30541178/pexels-photo-30541178.jpeg`,
  man: `${PX}6657705/pexels-photo-6657705.jpeg`,
  diamond: `${PX}34551568/pexels-photo-34551568.jpeg`,
  drama: `${PX}30541171/pexels-photo-30541171.jpeg`,
  box: `${PX}19525067/pexels-photo-19525067.jpeg`,
}

useSeoMeta({
  title: 'Lab-grown diamond engagement rings in Lagos',
  description: 'IGI-certified lab-grown diamond engagement rings, set by hand in 18k gold and delivered discreetly anywhere in Lagos.',
  ogTitle: 'Ringler: lab-grown diamond engagement rings',
  ogDescription: 'Ask the question. We’ll handle the diamond.',
  ogImage: imageUrl(photos.hero, 1200, 0.525),
})
useHead({
  titleTemplate: 'Ringler · %s',
  // LCP: start the hero download before CSS/JS are parsed (same srcset/sizes as the <img>).
  link: [{ rel: 'preload', as: 'image', href: imageUrl(photos.hero, 900, 1.25), imagesrcset: imageSrcset(photos.hero, [480, 720, 900], 1.25), imagesizes: '(min-width: 1024px) 40vw, 100vw', fetchpriority: 'high' }],
})
</script>

<template>
  <div>
    <section class="h2">
      <div class="h2-img">
        <div class="arch">
          <RImg
            :src="photos.hero"
            alt="An oval diamond ring in yellow gold on a white plinth"
            :width="900"
            priority
            sizes="(min-width: 1024px) 40vw, 100vw"
            :widths="[480, 720, 900]"
          />
        </div>
        <div
          class="badge"
          aria-hidden="true"
        >
          <svg viewBox="0 0 120 120"><defs><path
            id="badge-c"
            d="M60,60 m-44,0 a44,44 0 1,1 88,0 a44,44 0 1,1 -88,0"
          /></defs><text><textPath href="#badge-c">IGI CERTIFIED · LAB-GROWN · 18K GOLD ·</textPath></text></svg>
          <span class="gem">R</span>
        </div>
        <NuxtLink
          v-if="hero"
          :to="`/ring/${hero.slug}`"
          class="float"
        >
          <RImg
            :src="hero.image?.src ?? hero.hoverImage?.src"
            alt=""
            :width="120"
            :widths="[120]"
            sizes="58px"
          />
          <div style="flex:1">
            <div
              class="eyebrow"
              style="font-size:10px"
            >Featured</div>
            <div class="serif">{{ hero.name }}</div>
            <div class="small mute">From {{ formatNaira(hero.fromPriceKobo) }}</div>
          </div>
          <UIcon
            name="i-lucide-arrow-up-right"
            class="ic"
          />
        </NuxtLink>
      </div>
      <div style="display:flex;flex-direction:column;gap:26px;padding-bottom:8px">
        <div class="eyebrow">
          Lab-grown diamonds · Lagos
        </div>
        <h1 class="h-xl">
          Ask the <span class="inl"><RImg
            :src="photos.man"
            alt=""
            :width="200"
            :aspect="0.55"
            :widths="[200]"
            sizes="80px"
          /></span> question.
          <em>We’ll handle</em> the <span class="inl"><RImg
            :src="photos.diamond"
            alt=""
            :width="200"
            :aspect="0.55"
            :widths="[200]"
            sizes="80px"
          /></span> <em>diamond.</em>
        </h1>
        <p
          class="body mute"
          style="max-width:460px"
        >
          Engagement rings with IGI-certified lab-grown diamonds, set by hand in 18k gold, and delivered discreetly to you anywhere in Lagos.
        </p>
        <div style="display:flex;gap:24px;align-items:center;flex-wrap:wrap">
          <NuxtLink
            to="/rings/engagement-rings"
            class="btn btn-p"
          >Find the ring</NuxtLink>
          <NuxtLink
            to="/lab-grown"
            class="tlink"
          >How lab-grown works</NuxtLink>
        </div>
        <div class="stats">
          <div><b>IGI</b><span>Certified</span></div>
          <div><b>18k</b><span>Solid gold</span></div>
          <div><b>{{ FREE_RESIZE_DAYS }}</b><span>Days free resize</span></div>
        </div>
      </div>
    </section>

    <section class="sec">
      <div class="manifesto">
        <div class="num">
          Our promise
        </div>
        <p class="q">
          A diamond should mark the moment, not empty the account. Ours are grown, certified and set by hand, so the only thing you have to get right is the question.
        </p>
        <span class="sig">— Ringler, Lagos</span>
      </div>
    </section>

    <section
      class="sec"
      style="padding-top:0"
    >
      <div class="wrap">
        <div class="sec-h">
          <div>
            <div class="num">
              No. 01
            </div><h2
              class="h-l"
              style="margin-top:8px"
            >
              The edit
            </h2>
          </div>
          <NuxtLink
            to="/rings/engagement-rings"
            class="tlink"
          >All engagement rings <UIcon
            name="i-lucide-arrow-right"
            class="ic"
            style="width:16px;height:16px"
          /></NuxtLink>
        </div>
        <div class="row4">
          <ProductCard
            v-for="p in featured.slice(0, 4)"
            :key="p.slug"
            :product="p"
          />
        </div>
      </div>
    </section>

    <section
      class="sec"
      style="padding-top:0"
    >
      <div class="wrap collage">
        <div class="col-img">
          <div class="big">
            <RImg
              :src="photos.drama"
              alt="A diamond ring in dramatic light"
              :width="1100"
              :aspect="0.8"
              sizes="(min-width: 1024px) 55vw, 100vw"
              :widths="[480, 800, 1100]"
            />
          </div>
          <div class="sm">
            <RImg
              :src="photos.box"
              alt="An engagement ring in an open black box"
              :width="500"
              sizes="(min-width: 1024px) 20vw, 42vw"
              :widths="[300, 500]"
            />
          </div>
        </div>
        <div style="display:flex;flex-direction:column;gap:20px">
          <div class="num">
            No. 02
          </div>
          <h2 class="h-l">
            In a box worth <em>kneeling</em> for.
          </h2>
          <p class="body mute">
            Every ring arrives in our hand-finished presentation box with its IGI report and a care card. The outer parcel is plain, so nobody guesses what’s inside.
          </p>
          <NuxtLink
            v-if="hero"
            :to="`/ring/${hero.slug}`"
            class="tlink"
            style="align-self:flex-start"
          >See {{ hero.name }} <UIcon
            name="i-lucide-arrow-right"
            class="ic"
            style="width:16px;height:16px"
          /></NuxtLink>
        </div>
      </div>
    </section>

    <section class="sec band">
      <div class="wrap split">
        <div>
          <div class="num">
            No. 03
          </div>
          <h2
            class="h-l"
            style="margin-top:10px"
          >
            Grown, not mined.<br><em>Identical where it counts.</em>
          </h2>
          <p
            class="body"
            style="margin-top:22px;color:var(--noir-mute);max-width:520px"
          >
            A lab-grown diamond is pure carbon crystal, like a mined one: the same hardness, the same fire, graded on the same scale. The difference is where it began, and what it costs.
          </p>
          <table
            class="cmp"
            style="margin-top:32px"
          >
            <caption class="sr-only">
              Mined and lab-grown diamonds compared
            </caption>
            <thead>
              <tr>
                <th scope="col">
                  1.5 ct oval · F · VS1
                </th><th scope="col">
                  Mined
                </th><th scope="col">
                  Ringler
                </th>
              </tr>
            </thead>
            <tbody>
              <tr><td>Material</td><td>Carbon</td><td>Carbon</td></tr>
              <tr><td>Hardness (Mohs)</td><td>10</td><td>10</td></tr>
              <tr><td>Grading report</td><td>GIA / IGI</td><td>IGI</td></tr>
              <tr class="big">
                <td>Typical price</td><td style="color:var(--noir-mute)">
                  ₦4,800,000
                </td><td>₦1,250,000</td>
              </tr>
            </tbody>
          </table>
          <p
            class="small"
            style="color:var(--noir-mute);margin-top:12px;font-weight:300"
          >
            Illustrative figures for this concept store.
          </p>
        </div>
        <div
          class="arch"
          style="aspect-ratio:4/5"
        >
          <RImg
            :src="photos.diamond"
            alt="A solitaire diamond ring on black"
            :width="900"
            sizes="(min-width: 1024px) 45vw, 100vw"
            :widths="[480, 720, 900]"
          />
        </div>
      </div>
    </section>

    <section class="sec">
      <div class="wrap">
        <div class="sec-h">
          <div>
            <div class="num">
              No. 04
            </div><h2
              class="h-l"
              style="margin-top:8px"
            >
              Choose by shape
            </h2>
          </div>
          <p
            class="small mute"
            style="max-width:320px"
          >
            Not sure which she’d choose? Oval and round are the most loved, and the easiest to wear every day.
          </p>
        </div>
        <div class="shapes">
          <NuxtLink
            v-for="s in SHAPES"
            :key="s"
            :to="{ path: '/rings/engagement-rings', query: { shape: s } }"
            class="shape"
          >
            <ShapeIcon :shape="s" />{{ s }}
          </NuxtLink>
        </div>
      </div>
    </section>

    <section class="sec espresso">
      <div class="wrap">
        <div class="sec-h">
          <div>
            <div class="num">
              No. 05
            </div><h2
              class="h-l"
              style="margin-top:8px"
            >
              Planning a <em>surprise?</em>
            </h2>
          </div>
          <p
            class="small"
            style="max-width:360px;color:var(--noir-mute)"
          >
            Most of our rings are bought by one person, in secret. We built everything around that.
          </p>
        </div>
        <div class="svc">
          <div>
            <span class="num">i.</span><b style="font-weight:500">Don’t know her size?</b><span
              class="small"
              style="color:var(--noir-mute);font-weight:300"
            >Order your best guess. One resize is on us, within {{ FREE_RESIZE_DAYS }} days.</span>
          </div>
          <div>
            <span class="num">ii.</span><b style="font-weight:500">It comes to you, not her</b><span
              class="small"
              style="color:var(--noir-mute);font-weight:300"
            >Plain outer packaging, insured, and signed for by you.</span>
          </div>
          <div>
            <span class="num">iii.</span><b style="font-weight:500">Talk to a jeweller first</b><span
              class="small"
              style="color:var(--noir-mute);font-weight:300"
            >Privately, on WhatsApp, before you spend a naira.</span>
          </div>
        </div>
        <div style="margin-top:48px">
          <a
            :href="CONTACT.whatsappUrl"
            target="_blank"
            rel="noopener"
            class="btn btn-gold"
          >Message a jeweller</a>
        </div>
      </div>
    </section>
  </div>
</template>
