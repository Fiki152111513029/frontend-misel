<script setup lang="ts">
import { Maximize2, Minimize2 } from 'lucide-vue-next'

definePageMeta({ layout: 'dashboard' })
useHead({ title: 'Dashboard — YAZAKI' })

// Same control as Live Map and Control Board: takes the page edge to
// edge, past the sidebar and the browser chrome, for leaving it up on a
// display.
//
// Unlike those two the Dashboard still scrolls fullscreen. They are
// boards sized to one screen with nothing below the fold; this page is
// read by scrolling and pinning it to the viewport height would only hide
// the lower half of it.
const shellRef = ref<HTMLElement | null>(null)
const { isFullscreen, toggleFullscreen } = useFullscreen(shellRef)
</script>

<template>
  <!-- Full-bleed: the supplied backdrop runs edge to edge, so the page
       cancels the layout's padding and lays its own back on top.
       Fullscreen it owns the viewport outright, where those negative
       margins would only push the content off the top-left corner. -->
  <div
    ref="shellRef"
    class="yz-board animate-fade-in space-y-4 p-4 md:p-6"
    :class="isFullscreen
      ? 'h-screen overflow-y-auto'
      : '-m-4 min-h-full md:-m-6'"
  >
    <div class="flex flex-wrap items-center justify-between gap-3">
      <DashboardStatsBar />

      <button
        type="button"
        class="inline-flex items-center gap-2 rounded-xl border border-[#E2E8F0] bg-white px-4 py-2 text-sm font-semibold text-[#0F1F52] transition-colors hover:border-[#01ADEF] hover:text-[#01ADEF]"
        :aria-label="isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'"
        @click="toggleFullscreen"
      >
        <component :is="isFullscreen ? Minimize2 : Maximize2" class="h-4 w-4" />
        {{ isFullscreen ? 'Exit Fullscreen' : 'Fullscreen' }}
      </button>
    </div>

    <div class="grid grid-cols-1 gap-4 2xl:grid-cols-3">
      <div class="rounded-2xl shadow-xl shadow-slate-300/70 2xl:col-span-2">
        <DashboardFactoryMap />
      </div>

      <div class="2xl:col-span-1">
        <DashboardPerformancePanel />
      </div>
    </div>

    <!-- The fleet row: who is on the floor, where they can charge, and
         what is still waiting to be sent — three abreast, equal width.
         The table gives up the extra column it used to have so the three
         read as one row; its cells are nowrap inside an overflow-x-auto
         box, so a narrow screen scrolls it sideways rather than crushing
         the columns together. -->
    <div class="grid grid-cols-1 gap-4 xl:grid-cols-3">
      <div class="rounded-2xl shadow-xl shadow-slate-300/70">
        <DashboardFleetStatusTable />
      </div>

      <DashboardPanelsChargerStatus />
      <DashboardPanelsRequestQueue />
    </div>
  </div>
</template>
