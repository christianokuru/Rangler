<script setup lang="ts">
useSeoMeta({ title: 'Ring size guide', description: 'Find her ring size without asking, and how our free resize works.' })
const rows = [['4.5', '15.3', '48'], ['5', '15.7', '49'], ['5.5', '16.1', '51'], ['6', '16.5', '52'], ['6.5', '16.9', '53'], ['7', '17.3', '54'], ['7.5', '17.7', '56'], ['8', '18.1', '57'], ['8.5', '18.5', '58'], ['9', '19.0', '60'], ['10', '19.8', '62'], ['11', '20.6', '65'], ['12', '21.4', '67']]
</script>

<template>
  <div
    class="wrap"
    style="max-width:820px"
  >
    <div class="page-h">
      <h1 class="h-l">
        Finding her size, <em>quietly</em>
      </h1>
      <p class="body mute">
        Most people guess, and that’s fine: one resize is free within {{ FREE_RESIZE_DAYS }} days. If you can, borrow a ring she wears on her ring finger and measure the inside diameter.
      </p>
    </div>
    <table
      class="spec"
      style="max-width:560px"
    >
      <caption class="sr-only">
        Ring sizes
      </caption>
      <thead>
        <tr>
          <th
            scope="col"
            class="small"
            style="text-align:left;padding:12px 0"
          >
            US size
          </th><th
            scope="col"
            class="small"
            style="text-align:left"
          >
            Inside diameter (mm)
          </th><th
            scope="col"
            class="small"
            style="text-align:right"
          >
            Circumference (mm)
          </th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="r in rows"
          :key="r[0]"
        >
          <td>{{ r[0] }}</td><td>{{ r[1] }}</td><td>{{ r[2] }}</td>
        </tr>
      </tbody>
    </table>
    <div
      class="steps"
      style="max-width:560px"
    >
      <div><span class="num">i.</span><b>Average sizes</b><span class="small mute">Most women in Nigeria wear US 6 to 7; most men US 9 to 10.</span></div>
      <div><span class="num">ii.</span><b>Between sizes?</b><span class="small mute">Choose the larger one. It’s easier to make a ring smaller.</span></div>
    </div>
    <div style="height:96px" />
  </div>
</template>
