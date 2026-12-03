<script setup lang="ts">
/**
 * The fleet's live state as a ring, with the headcount in the middle.
 *
 * Drawn as plain SVG rather than through the charting library the rest of
 * the dashboard uses. A donut this small has no axes, no tooltip and no
 * interaction — all the library would add is a client-only boundary, a
 * loading fallback, and a few hundred kilobytes, for five arcs.
 */
const props = defineProps<{
  slices: { label: string, value: number, color: string }[]
  total: number
  /** Shown under the number in the middle. */
  unit: string
}>()

// Geometry in a 100x100 box, scaled by the SVG's own viewBox.
const RADIUS = 38
const STROKE = 16
const CIRCUMFERENCE = 2 * Math.PI * RADIUS

/**
 * Each slice as a dash pattern plus an offset, laid end to end.
 *
 * stroke-dasharray draws one visible run then a gap; rotating each slice
 * by the total of everything before it puts them around the ring without
 * any path maths.
 */
const arcs = computed(() => {
  const total = props.total
  if (total <= 0) return []
  let offset = 0
  return props.slices
    .filter(slice => slice.value > 0)
    .map((slice) => {
      const fraction = slice.value / total
      const length = fraction * CIRCUMFERENCE
      const arc = {
        key: slice.label,
        color: slice.color,
        dash: `${length} ${CIRCUMFERENCE - length}`,
        // -90 starts the ring at twelve o'clock instead of three.
        rotation: -90 + (offset / total) * 360,
      }
      offset += slice.value
      return arc
    })
})
</script>

<template>
  <svg viewBox="0 0 100 100" class="h-full w-full">
    <!-- The track, so an empty or part-filled fleet still reads as a ring
         rather than as a few floating arcs. -->
    <circle
      cx="50"
      cy="50"
      :r="RADIUS"
      fill="none"
      stroke="#E6EEF9"
      :stroke-width="STROKE"
    />

    <circle
      v-for="arc in arcs"
      :key="arc.key"
      cx="50"
      cy="50"
      :r="RADIUS"
      fill="none"
      :stroke="arc.color"
      :stroke-width="STROKE"
      :stroke-dasharray="arc.dash"
      :transform="`rotate(${arc.rotation} 50 50)`"
    />

    <text
      x="50"
      y="46"
      text-anchor="middle"
      dominant-baseline="central"
      class="fill-[#0F1F52] font-extrabold"
      font-size="22"
    >{{ props.total }}</text>
    <text
      x="50"
      y="62"
      text-anchor="middle"
      dominant-baseline="central"
      class="fill-slate-400 font-semibold"
      font-size="10"
    >{{ props.unit }}</text>
  </svg>
</template>
