<script setup lang="ts">
/**
 * The Dashboard's right-hand column, beside the map: how today is going,
 * what is wrong, and how the robots spent their time.
 *
 * Charger Status and Request Queue are not here — they answer "what is
 * the fleet doing right now", which is the bottom row's question, so they
 * sit next to AMR Fleet Real-time Status instead.
 *
 * The panels themselves live in components/dashboard/panels/ and each
 * fetches and subscribes on its own. This file is only the column — Live
 * Map takes the same panels and spreads them across its board instead,
 * which is why none of them knows anything about where it is being shown.
 *
 * `fill` lets the column stretch to whatever height its parent gives it,
 * instead of the fixed cap it uses beside the Dashboard's map.
 */
const props = withDefaults(defineProps<{ fill?: boolean }>(), { fill: false })
</script>

<template>
  <!-- Separate cards with air between them, not one box with rules: each
       panel's red title strip is what separates it from the next.

       The cap is the map card's full height next door (its header, its
       460/600px body and its legend), so the two columns end level. The
       chart at the foot of this one wants more than is left over, so the
       column scrolls rather than pushing the row past the map. -->
  <div
    class="flex h-full flex-col gap-4 overflow-y-auto pr-0.5"
    :class="props.fill ? 'min-h-0' : 'max-h-[560px] 2xl:max-h-[700px]'"
  >
    <DashboardPanelsPerformance />
    <DashboardPanelsAbnormality />
    <RobotsPerformanceChart />
  </div>
</template>
