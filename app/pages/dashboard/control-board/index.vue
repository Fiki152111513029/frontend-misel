<script setup lang="ts">
import { Gauge, Maximize2, Minimize2 } from 'lucide-vue-next'

definePageMeta({ layout: 'dashboard' })
useHead({ title: 'Control Board — YAZAKI' })

// The second wall board. Live Map sets the map as a square with two
// columns of panels beside it; this one gives the map the full width of
// the upper two-thirds and wraps the panels along the foot and down the
// right-hand side.
//
// Both exist because they answer different questions. Live Map is read
// standing at the board — the square map is the subject and the panels
// annotate it. This one is read from across the floor: the map is wide
// enough to pick a specific aisle out of, and the figures sit where the
// eye lands last.
//
// Every panel here is the same component the Dashboard and Live Map
// embed, and each fetches and subscribes to realtime on its own. This
// page adds no fetching of its own, so three boards can be open at once
// and none of them can disagree with the others.
//
// Nothing is scrolled by hand. Panels holding more rows than they have
// room for turn their own pages — see useAutoPager.
const shellRef = ref<HTMLElement | null>(null)
const isFullscreen = ref(false)

function syncFullscreen() {
  isFullscreen.value = !!document.fullscreenElement
}

async function toggleFullscreen() {
  try {
    if (document.fullscreenElement) {
      await document.exitFullscreen()
    } else {
      await shellRef.value?.requestFullscreen()
    }
  } catch {
    // Blocked by the browser (no user gesture, or disallowed in an
    // iframe). Nothing to recover — the page is still perfectly usable
    // unmaximised.
  }
}

/**
 * The box each panel along the foot and down the side sits in.
 *
 * Above xl it takes its share of the row or column it is in and scrolls
 * inside itself, which is what lets the board end flush with the bottom
 * of the screen. Below that the board stacks into one column and nothing
 * is setting a height any more, so each panel needs one of its own.
 */
const PANEL_BOX = 'h-[260px] xl:h-auto xl:min-h-0 xl:flex-1'

onMounted(() => document.addEventListener('fullscreenchange', syncFullscreen))
onBeforeUnmount(() => document.removeEventListener('fullscreenchange', syncFullscreen))
</script>

<template>
  <!-- -m-* cancels the dashboard layout's padding so the board reaches the
       edges; the p-* below puts back the margin the board itself wants.

       One arrangement in both modes, because a board that rearranges
       itself when you press Fullscreen is a different board. The two
       differ only in where the height comes from: fullscreen owns the
       screen, so h-screen; otherwise the page sits under the 64px topbar,
       so calc(100vh-4rem).

       Light, not the dark backdrop Live Map uses. Two boards side by side
       on a wall want telling apart at a glance, and this is the one with
       the big map — the map's own artwork is dark-on-white, so a light
       frame around it is also the one that does not fight it. -->
  <div
    ref="shellRef"
    class="animate-fade-in -m-4 flex flex-col bg-[#EEF3FB] md:-m-6"
    :class="isFullscreen
      ? 'h-screen overflow-hidden p-3'
      : 'p-4 md:p-6 xl:h-[calc(100vh-4rem)] xl:overflow-hidden'"
  >
    <div class="mb-3 flex shrink-0 items-center justify-between gap-3">
      <div class="flex min-w-0 items-center gap-3">
        <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0E3270] text-white">
          <Gauge class="h-5 w-5" />
        </span>
        <div class="min-w-0 leading-tight">
          <p class="truncate text-xl font-extrabold tracking-tight text-[#0F1F52]">
            Control Board
          </p>
          <p class="mt-0.5 truncate text-xs font-semibold tracking-wide text-slate-500">
            Factory map, fleet and alarms on one screen
          </p>
        </div>
      </div>

      <button
        type="button"
        class="inline-flex shrink-0 items-center gap-2 rounded-xl border border-[#E2E8F0] bg-white px-4 py-2.5 text-sm font-semibold text-[#0F1F52] transition-colors hover:border-[#01ADEF] hover:text-[#01ADEF]"
        :aria-label="isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'"
        @click="toggleFullscreen"
      >
        <component :is="isFullscreen ? Minimize2 : Maximize2" class="h-4 w-4" />
        {{ isFullscreen ? 'Exit Fullscreen' : 'Fullscreen' }}
      </button>
    </div>

    <!-- Two columns above xl: the map and its row of three on the left,
         the fleet and the chargers down the right. Below xl the whole
         thing stacks into one scrolling column — three panels under a
         full-width map need about 1280px before any of them is wide
         enough to read.

         Written as static responsive classes rather than bound ones:
         flex-col and flex-row set the same property, so deciding between
         them inside a :class expression would come down to the order
         Tailwind happens to emit them in. Fullscreen needs no say here —
         a fullscreen window is always past xl. -->
    <div class="flex flex-col gap-4 xl:min-h-0 xl:flex-1 xl:flex-row xl:items-stretch">
      <div class="flex min-w-0 flex-col gap-4 xl:min-h-0 xl:flex-1">
        <!-- The map takes seven tenths of the column against the row's
             three. It is the reason to look at this board at all, and
             below about two-thirds the aisles stop being tellable apart.

             Not wrapped in a PanelShell like its neighbours: it already
             draws its own card, with the area picker in the header and
             the legend along the foot. A shell around it would mean two
             headers both reading "Factory Map", and the drawing squeezed
             into what was left under them.

             Sized by height here, not width: it is as wide as the column
             it is in, and the map fits its own drawing to whatever box it
             is given. -->
        <div class="h-[420px] overflow-hidden rounded-2xl shadow-lg shadow-[#1D4FD8]/10 sm:h-[520px] xl:h-auto xl:min-h-0 xl:flex-[7]">
          <DashboardFactoryMap fill />
        </div>

        <!-- The foot: what is queued, what is wrong, and how the day has
             gone. Two to a row on a tablet, three once there is room. -->
        <div class="grid gap-4 sm:grid-cols-2 xl:min-h-0 xl:flex-[3] xl:grid-cols-3">
          <div class="rounded-2xl shadow-lg shadow-[#1D4FD8]/10" :class="PANEL_BOX">
            <DashboardPanelsRequestQueue standalone />
          </div>
          <div class="rounded-2xl shadow-lg shadow-[#1D4FD8]/10" :class="PANEL_BOX">
            <DashboardPanelsAbnormality standalone />
          </div>
          <div class="rounded-2xl shadow-lg shadow-[#1D4FD8]/10" :class="PANEL_BOX">
            <DashboardPanelsPerformance standalone />
          </div>
        </div>
      </div>

      <!-- The right-hand strip: the fleet itself, and where it charges.
           A fixed width rather than a share of the row, because both are
           narrow tables whose columns do not benefit from more room —
           anything extra is better spent on the map. -->
      <div class="flex flex-col gap-4 xl:min-h-0 xl:w-[320px] xl:shrink-0">
        <div class="rounded-2xl shadow-lg shadow-[#1D4FD8]/10" :class="PANEL_BOX">
          <DashboardFleetStatusTable compact />
        </div>
        <div class="rounded-2xl shadow-lg shadow-[#1D4FD8]/10" :class="PANEL_BOX">
          <DashboardPanelsChargerStatus standalone />
        </div>
      </div>
    </div>
  </div>
</template>
