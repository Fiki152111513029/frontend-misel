<script setup lang="ts">
import brandLogoSrc from '~/assets/images/bisaantar.jpeg'

definePageMeta({ layout: 'dashboard' })
useHead({ title: 'Control Board — YAZAKI' })

// The wall board. One dark bar across the top, the factory map at full
// width under it, and the five figures the floor is actually read by in a
// single row along the foot.
//
// Why this shape rather than the map-with-panels-beside-it Live Map uses:
// this one is read from across the floor. The map gets the whole width so
// a specific aisle can be picked out of it, and the five panels sit on one
// line at eye level, so finding one is a left-to-right scan instead of a
// hunt around two edges.
//
// Every panel here is the same component the Dashboard and Live Map embed,
// and each fetches and subscribes to realtime on its own. This page adds no
// fetching of its own, so three boards can be open at once and none of them
// can disagree with the others.
//
// Nothing is scrolled by hand. Panels holding more rows than they have room
// for turn their own pages — see useAutoPager.
const shellRef = ref<HTMLElement | null>(null)
const { isFullscreen, toggleFullscreen } = useFullscreen(shellRef)

/**
 * What the bar across the top says.
 *
 * Kept as constants at the top of the page rather than written into the
 * markup because they are the one thing that differs between installs —
 * the board itself is the same board at every plant.
 */
const BOARD_TITLE = 'AMR CONTROL BOARD'
const BRAND_ALT = 'Bisa Antar'

/**
 * The box each of the five panels along the foot sits in.
 *
 * Above xl it takes its share of the row and scrolls inside itself, which
 * is what lets the board end flush with the bottom of the screen. Below
 * that the board stacks and nothing is setting a height any more, so each
 * panel needs one of its own.
 */
const PANEL_BOX = 'rounded-2xl shadow-lg shadow-[#1D4FD8]/10 h-[280px] xl:h-auto xl:min-h-0'
</script>

<template>
  <!-- -m-* cancels the dashboard layout's padding so the board reaches the
       edges; the p-* below puts back the margin the board itself wants.

       One arrangement in both modes, because a board that rearranges
       itself when you press Fullscreen is a different board. The two
       differ only in where the height comes from: fullscreen owns the
       screen, so h-screen; otherwise the page sits under the 64px topbar,
       so calc(100vh-4rem).

       Light behind the cards, with the dark weight spent on the header bar
       instead. The map's own artwork is dark-on-white, so a light frame is
       the one that does not fight it, and one dark band at the top is what
       makes the eye start there. -->
  <div
    ref="shellRef"
    class="animate-fade-in -m-4 flex flex-col gap-3 bg-[#EEF3FB] md:-m-6"
    :class="isFullscreen
      ? 'h-screen overflow-hidden p-3'
      : 'p-4 md:p-6 xl:h-[calc(100vh-4rem)] xl:overflow-hidden'"
  >
    <DashboardControlBoardHeader
      :title="BOARD_TITLE"
      :logo-src="brandLogoSrc"
      :logo-alt="BRAND_ALT"
      :is-fullscreen="isFullscreen"
      @toggle-fullscreen="toggleFullscreen"
    />

    <!-- The map. Three fifths of what is left under the bar against the
         panel row's two: it is the reason to look at this board at all,
         and below about half the aisles stop being tellable apart.

         Not wrapped in a panel shell like its neighbours — it already
         draws its own card, with the map picker in the header and the
         legend along the foot. plain-header swaps that card's red title
         strip for the light one the rest of this board uses, so the five
         panels and the map read as one surface rather than two designs.

         Sized by height, not width: it is as wide as the board, and the
         map fits its own drawing to whatever box it is given. -->
    <div class="h-[420px] overflow-hidden rounded-2xl shadow-lg shadow-[#1D4FD8]/10 sm:h-[520px] xl:h-auto xl:min-h-0 xl:flex-[3]">
      <DashboardFactoryMap fill plain-header />
    </div>

    <!-- The foot: what is queued, who is driving it, where they charge,
         what is wrong, and how the day has gone — in that order, which is
         the order someone works the question out in.

         Five across only once there is room for five readable columns.
         One up on a phone, two on a tablet, five from xl. -->
    <div class="grid gap-3 sm:grid-cols-2 xl:min-h-0 xl:flex-[2] xl:grid-cols-5">
      <div :class="PANEL_BOX">
        <DashboardPanelsRequestQueue standalone surface="white" />
      </div>
      <div :class="PANEL_BOX">
        <DashboardFleetStatusTable compact surface="white" />
      </div>
      <div :class="PANEL_BOX">
        <DashboardPanelsChargerStatus standalone surface="white" />
      </div>
      <div :class="PANEL_BOX">
        <DashboardPanelsAbnormality standalone />
      </div>
      <div :class="PANEL_BOX">
        <DashboardPanelsPerformance standalone surface="white" />
      </div>
    </div>
  </div>
</template>
