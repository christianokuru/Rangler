<script setup lang="ts">
type El = ['circle' | 'ellipse' | 'path' | 'rect', Record<string, string | number>]
const SHAPE_ELEMENTS: Record<string, El[]> = {
  round: [['circle', { cx: 23, cy: 29, r: 18 }], ['path', { d: 'M23 11v36M5 29h36M10 16l26 26M36 16 10 42' }], ['circle', { cx: 23, cy: 29, r: 8 }]],
  oval: [['ellipse', { cx: 23, cy: 29, rx: 14, ry: 22 }], ['ellipse', { cx: 23, cy: 29, rx: 6, ry: 11 }]],
  pear: [['path', { d: 'M23 6C32 18 38 27 38 36a15 15 0 0 1-30 0c0-9 6-18 15-30Z' }], ['path', { d: 'M23 22c4 5 6 9 6 13a6 6 0 0 1-12 0c0-4 2-8 6-13Z' }]],
  emerald: [['path', { d: 'M14 7h18l8 8v28l-8 8H14l-8-8V15Z' }], ['path', { d: 'M17 15h12l3 3v22l-3 3H17l-3-3V18Z' }]],
  cushion: [['rect', { x: 6, y: 10, width: 34, height: 38, rx: 10 }], ['rect', { x: 14, y: 19, width: 18, height: 20, rx: 5 }]],
  marquise: [['path', { d: 'M23 4c11 9 15 17 15 25s-4 16-15 25C12 45 8 37 8 29S12 13 23 4Z' }], ['path', { d: 'M23 18c4 4 6 7 6 11s-2 7-6 11c-4-4-6-7-6-11s2-7 6-11Z' }]],
}
const props = defineProps<{ shape: string }>()
const elements = computed(() => SHAPE_ELEMENTS[props.shape] ?? SHAPE_ELEMENTS.round!)
</script>

<template>
  <svg
    viewBox="0 0 46 58"
    aria-hidden="true"
  >
    <component
      :is="tag"
      v-for="([tag, attrs], i) in elements"
      :key="i"
      v-bind="attrs"
    />
  </svg>
</template>
