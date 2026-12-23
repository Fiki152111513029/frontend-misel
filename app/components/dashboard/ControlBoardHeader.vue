<script setup lang="ts">
import { AlertTriangle, Bot, Clock3, Maximize2, Minimize2 } from 'lucide-vue-next'
import { fetchFleetStatus } from '~/services/robot.service'
import { fetchAlarmDashboardStats } from '~/services/robot-alarm.service'
import { fetchAllShifts, fetchCurrentShiftId } from '~/services/shift.service'

/**
 * The dark bar across the top of the Control Board.
 *
 * It carries the three things someone walking past the board needs before
 * they read a single panel: whose plant this is, what time it is now, and
 * whether the fleet is actually being driven. Everything below it is a
 * detail of one of those three.
 *
 * It fetches its own figures, exactly as every panel on the board does, so
 * the page underneath stays a layout and nothing more — and so two boards
 * open at once cannot disagree about what they are showing.
 */
const props = withDefaults(
  defineProps<{
    /** The board's name, set large in the middle. */
    title: string
    /** The plant's mark, left of the title. */
    logoSrc: string
    logoAlt: string
    isFullscreen?: boolean
  }>(),
  { isFullscreen: false },
)

const emit = defineEmits<{ toggleFullscreen: [] }>()

const dashboardFilters = useDashboardFiltersStore()
const { hasPermission } = useAuth()

/*
 * The clock.
 *
 * Filled on mount rather than up front, because the server renders this
 * page at one second and the browser hydrates it at another — printing a
 * time during SSR is a hydration mismatch by construction. An empty line
 * that fills itself a tick later is the same height, so nothing moves.
 */
const clock = ref('')
let clockTimer: ReturnType<typeof setInterval> | null = null

function tickClock() {
  const now = new Date()
  const date = now.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
  const time = now.toLocaleTimeString('en-GB', { hour12: false })
  clock.value = `${date} at ${time}`
}

/* The chips. */
const amrCount = ref(0)
const alarmCount = ref(0)
/*
 * "Is RCS answering?" — read off the fleet rows rather than asked for
 * separately, because a robot's live state is merged in from RCS
 * telemetry. Rows that all come back stateless mean the fleet is in the
 * database but nothing is driving it, which is precisely the thing this
 * light is for. Null until the first reply, so the board never claims
 * either way before it knows.
 */
const rcsOnline = ref<boolean | null>(null)

const shiftLabel = ref<string | null>(null)

async function loadFleet() {
  if (!dashboardFilters.isAreaResolved) return
  if (dashboardFilters.areaNumber == null) {
    amrCount.value = 0
    return
  }
  try {
    const rows = await fetchFleetStatus(dashboardFilters.areaNumber)
    amrCount.value = rows.length
    rcsOnline.value = rows.some(row => (row.status ?? '').trim() !== '')
  } catch {
    // A refresh tick that learned nothing — the backend itself is the
    // thing that failed, so say the link is down rather than keep the
    // last green light showing.
    rcsOnline.value = false
  }
}

async function loadAlarms() {
  try {
    const stats = await fetchAlarmDashboardStats()
    const areaNumber = dashboardFilters.areaNumber
    alarmCount.value = stats.activeAlarms.filter(alarm => alarm.areaId === areaNumber).length
  } catch {
    // Silent on purpose: Abnormality.vue sits on this same board and
    // already reports an alarm fetch that failed. Two toasts for one
    // outage is noise.
  }
}

async function loadShift() {
  if (!hasPermission('shift.read')) return
  try {
    const [shifts, currentId] = await Promise.all([fetchAllShifts(), fetchCurrentShiftId()])
    const current = shifts.find(shift => shift.id === currentId)
    shiftLabel.value = current?.name ?? null
  } catch {
    shiftLabel.value = null
  }
}

onMounted(() => {
  tickClock()
  clockTimer = setInterval(tickClock, 1000)
  void loadFleet()
  void loadAlarms()
  void loadShift()
})

onBeforeUnmount(() => {
  if (clockTimer) clearInterval(clockTimer)
  clockTimer = null
})

useRealtime(['robots', 'tasks'], loadFleet)
useRealtime('alarms', loadAlarms)
watch(
  () => [dashboardFilters.areaNumber, dashboardFilters.isAreaResolved],
  () => {
    void loadFleet()
    void loadAlarms()
  },
)

/* One chip shape, so the row reads as a set rather than four badges. */
const CHIP = 'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold text-white ring-1 ring-inset ring-white/20'
</script>

<template>
  <!-- The gradient is written as a style rather than an arbitrary Tailwind
       value: it is one declaration used in one place, and spelling a
       three-stop gradient inside a class name hides it from anyone
       scanning the file for the board's colours. -->
  <header
    class="flex flex-shrink-0 flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl px-4 py-3 shadow-lg shadow-[#0B2A63]/20 md:px-5"
    style="background-image: linear-gradient(100deg, #0C4F57 0%, #0D3C68 48%, #0B2A63 100%)"
  >
    <!-- The plant's mark, on a white tile so a logo drawn in dark ink is
         still legible against the bar. -->
    <div class="flex min-w-0 flex-shrink-0 items-center">
      <img
        :src="props.logoSrc"
        :alt="props.logoAlt"
        class="h-10 w-auto max-w-[140px] rounded-xl bg-white object-contain px-2 py-1"
      >
    </div>

    <!-- The board's name and the time under it. Centred from md up; below
         that it drops to its own full-width line rather than squeezing
         the chips, because the chips are the part that has to stay
         readable on a tablet. -->
    <div class="order-last w-full min-w-0 text-center md:order-none md:w-auto md:flex-1">
      <p class="truncate text-xl font-extrabold uppercase tracking-[0.18em] text-white md:text-2xl">
        {{ props.title }}
      </p>
      <!-- Reserves its line while empty (see clock above) so the bar does
           not jump a few pixels taller a second after it loads. -->
      <p class="mt-0.5 h-4 truncate text-[11px] font-medium tracking-wide text-white/70">
        {{ clock }}
      </p>
    </div>

    <div class="flex flex-1 flex-wrap items-center justify-end gap-2 md:flex-none">
      <span v-if="shiftLabel" :class="CHIP">
        <Clock3 class="h-3.5 w-3.5 text-white/70" />
        {{ shiftLabel }}
      </span>

      <span :class="CHIP">
        <Bot class="h-3.5 w-3.5 text-white/70" />
        AMR {{ amrCount }}
      </span>

      <!-- Amber only while something is actually wrong. A warning colour
           that is always on is decoration, and a board read from across
           the floor has to be able to trust it. -->
      <span
        class="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold ring-1 ring-inset"
        :class="alarmCount > 0
          ? 'bg-amber-400/20 text-amber-100 ring-amber-300/40'
          : 'bg-white/10 text-white ring-white/20'"
      >
        <AlertTriangle class="h-3.5 w-3.5" :class="alarmCount > 0 ? 'text-amber-300' : 'text-white/70'" />
        Alarm {{ alarmCount }}
      </span>

      <span :class="CHIP">
        <span
          class="h-2 w-2 flex-shrink-0 rounded-full"
          :class="rcsOnline === null
            ? 'bg-slate-300'
            : rcsOnline
              ? 'bg-emerald-400 ring-2 ring-emerald-400/30'
              : 'bg-red-400 ring-2 ring-red-400/30'"
        />
        RCS {{ rcsOnline === null ? 'checking' : rcsOnline ? 'online' : 'offline' }}
      </span>

      <button
        type="button"
        class="inline-flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-white/10 text-white ring-1 ring-inset ring-white/20 transition-colors hover:bg-white/20"
        :aria-label="props.isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'"
        :title="props.isFullscreen ? 'Exit fullscreen' : 'Fullscreen'"
        @click="emit('toggleFullscreen')"
      >
        <component :is="props.isFullscreen ? Minimize2 : Maximize2" class="h-4 w-4" />
      </button>
    </div>
  </header>
</template>
