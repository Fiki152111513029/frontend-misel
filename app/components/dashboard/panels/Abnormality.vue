<script setup lang="ts">
// Real alarm counts from RCS's device-alarm webhook, grouped by zone
// (areaId, an opaque RCS zone number with no local name mapping — see
// backend/prisma/schema.prisma's RobotAlarm model). Based on alarmStatus
// (0=active, 1=resolved), not a time window — an alarm stays counted here
// from the moment it's reported active until RCS reports it resolved,
// however long that takes; a zone only drops out once every one of its
// alarms has actually been resolved. percent scales relative to the busiest
// zone right now, not an absolute rate, since there's no fixed "total
// possible alarms" denominator to divide by.
//
// An alarm carries its own areaId, so this scopes straight to the map's
// areaNumber rather than going through node codes the way Charger Status
// and Request Queue have to.
const props = withDefaults(
  defineProps<{ standalone?: boolean, last?: boolean }>(),
  { standalone: false, last: false },
)

const dashboardFilters = useDashboardFiltersStore()
const { fetchDashboardStats } = useRobotAlarms()

const MAX_ALARMS_SHOWN_PER_ZONE = 3
interface ZoneAlarmEntry { deviceNum: string, alarmType: number | null, alarmDesc: string }

/** One line of the flat list the board shows: what, on which AMR, how long ago. */
interface AlarmLine {
  key: string
  device: string
  desc: string
  grade: number | null
  receivedAt: string
}
interface ZoneError { label: string, percent: number, alarms: ZoneAlarmEntry[], moreCount: number }
const zones = ref<ZoneError[]>([])

// How many AMRs on THIS map currently carry an alarm, and which ones.
//
// Counted here rather than taken from the server's affectedRobotCount:
// that one counts the whole site, and this panel only ever describes the
// map on screen. The server's figure is still the right one for a
// site-wide view, which is why it is sent.
const affectedRobots = ref<string[]>([])
// The flat list, newest first — what Live Map shows instead of the
// per-zone bars. The bars answer "where is it worst", which is a question
// for the Dashboard; a board is read for "what is wrong right now".
const alarmLines = ref<AlarmLine[]>([])
// Ticks so "2 min ago" keeps up without re-asking the server. One second
// is finer than the text ever needs, but it costs nothing and means the
// first minute does not sit on "just now" for 59 seconds.
const now = ref(Date.now())
let agoTimer: ReturnType<typeof setInterval> | null = null

function timeAgo(iso: string): string {
  const seconds = Math.max(0, Math.round((now.value - new Date(iso).getTime()) / 1000))
  if (seconds < 60) return 'baru saja'
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes} min lalu`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} jam lalu`
  return `${Math.floor(hours / 24)} hari lalu`
}

/** Red for an Emergency (RCS grade 3), amber for an Alert, grey otherwise. */
function dotColor(grade: number | null): string {
  if (grade === 3) return 'bg-red-500'
  if (grade === 2) return 'bg-amber-400'
  return 'bg-slate-300'
}

async function loadAlarmStats() {
  const stats = await fetchDashboardStats()
  if (!stats) return
  // A map with no areaNumber matches no alarm, same as it draws no robots.
  const areaNumber = dashboardFilters.areaNumber
  const byZone = stats.byZone.filter(zone => zone.areaId === areaNumber)
  const maxCount = Math.max(...byZone.map(zone => zone.count), 0)
  // By device, not by alarm: one robot carrying three alarms is one
  // robot in trouble.
  const names = new Set<string>()
  for (const alarm of stats.activeAlarms) {
    if (alarm.areaId !== areaNumber) continue
    const name = alarm.deviceName ?? alarm.deviceNum
    if (name) names.add(name)
  }
  affectedRobots.value = [...names].sort()

  alarmLines.value = stats.activeAlarms
    .filter(alarm => alarm.areaId === areaNumber)
    .slice()
    .sort((a, b) => new Date(b.receivedAt).getTime() - new Date(a.receivedAt).getTime())
    .map((alarm, index) => ({
      key: `${alarm.deviceName ?? alarm.deviceNum ?? '?'}-${alarm.alarmType ?? '?'}-${index}`,
      device: alarm.deviceName ?? alarm.deviceNum ?? '-',
      desc: alarm.alarmDesc ?? 'Alarm',
      grade: alarm.alarmGrade,
      receivedAt: alarm.receivedAt,
    }))

  zones.value = byZone.slice(0, 5).map((zone) => {
    const alarmsInZone = stats.activeAlarms.filter(alarm => alarm.areaId === zone.areaId)
    return {
      label: `Zone ${zone.areaId}`,
      percent: maxCount > 0 ? Math.round((zone.count / maxCount) * 100) : 0,
      alarms: alarmsInZone.slice(0, MAX_ALARMS_SHOWN_PER_ZONE).map(alarm => ({
        deviceNum: alarm.deviceNum ?? alarm.deviceName ?? '-',
        alarmType: alarm.alarmType,
        alarmDesc: alarm.alarmDesc ?? '-',
      })),
      moreCount: Math.max(0, alarmsInZone.length - MAX_ALARMS_SHOWN_PER_ZONE),
    }
  })
}

function barColor(percent: number) {
  if (percent >= 40) return 'bg-red-500'
  if (percent >= 20) return 'bg-[#01ADEF]'
  return 'bg-[#2F6FED]'
}

// Standalone the panel is one tile on a board nobody touches, so it shows
// two zones at a time and turns the page itself. Stacked on the Dashboard
// it is scrolled by hand and shows the lot — pageSize there is the whole
// list, which useAutoPager reads as a single page and leaves alone.
const ZONES_PER_PAGE = 2
const { page, pageCount, pagedItems: pagedZones, step: stepPage } = useAutoPager(
  zones,
  {
    pageSize: props.standalone ? ZONES_PER_PAGE : Number.MAX_SAFE_INTEGER,
    intervalMs: props.standalone ? 5000 : 0,
  },
)

// The flat list has its own pager, because it is a different list with a
// different length — four alarms in one zone is one page of bars but two
// pages of lines.
const LINES_PER_PAGE = 4
const {
  page: linePage,
  pageCount: linePageCount,
  pagedItems: pagedLines,
  step: stepLinePage,
} = useAutoPager(alarmLines, {
  pageSize: props.standalone ? LINES_PER_PAGE : Number.MAX_SAFE_INTEGER,
  intervalMs: props.standalone ? 5000 : 0,
})

onMounted(() => {
  void loadAlarmStats()
  if (props.standalone) {
    agoTimer = setInterval(() => {
      now.value = Date.now()
    }, 1000)
  }
})

onBeforeUnmount(() => {
  if (agoTimer) clearInterval(agoTimer)
  agoTimer = null
})
useRealtime('alarms', loadAlarmStats)
watch(() => dashboardFilters.areaNumber, loadAlarmStats)
</script>

<template>
  <DashboardPanelsPanelShell
    :standalone="props.standalone"
    :last="props.last"
    :title="props.standalone ? 'Alarm / Abnormality' : 'Abnormality'"
    :tone="props.standalone ? 'alert' : 'default'"
  >
    <template #icon>
      <svg class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="1.75" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
      </svg>
    </template>

    <template #subtitle>
      <p class="font-medium mt-0.5 text-xs text-slate-400">
        Error density by zone<template v-if="dashboardFilters.mapName"> · {{ dashboardFilters.mapName }}</template>
      </p>
    </template>

    <template #badge>
      <svg v-if="!props.standalone" class="h-5 w-5 text-red-500" fill="none" stroke="currentColor" stroke-width="1.75" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
      </svg>
      <DashboardPanelsPageStepper
        v-else
        :page="linePage"
        :page-count="linePageCount"
        @step="stepLinePage"
      />
    </template>

    <!-- How many robots are affected, before the per-zone breakdown.
         Shown on Live Map only: the Dashboard's stacked card is read in
         detail, while a board is read at a glance and this is the one
         number someone walking past needs. -->
    <div
      v-if="props.standalone"
      class="mb-3 flex items-center gap-3 rounded-xl border px-3 py-2.5"
      :class="affectedRobots.length > 0
        ? 'border-red-200 bg-red-50'
        : 'border-emerald-200 bg-emerald-50'"
    >
      <span
        class="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg text-sm font-extrabold text-white"
        :class="affectedRobots.length > 0 ? 'bg-red-500' : 'bg-emerald-500'"
      >
        {{ affectedRobots.length }}
      </span>
      <div class="min-w-0">
        <p
          class="text-xs font-bold"
          :class="affectedRobots.length > 0 ? 'text-red-700' : 'text-emerald-700'"
        >
          {{ affectedRobots.length > 0 ? 'AMR kena alarm' : 'Semua AMR normal' }}
        </p>
        <p
          v-if="affectedRobots.length > 0"
          class="truncate text-[11px] font-medium text-red-600"
          :title="affectedRobots.join(', ')"
        >
          {{ affectedRobots.join(', ') }}
        </p>
      </div>
    </div>

    <!-- Live Map: the headline count, then what is actually wrong, newest
         first. The per-zone bars stay on the Dashboard, where there is
         room to read them. -->
    <template v-if="props.standalone">
      <div class="mb-2 flex items-baseline justify-between border-b border-[#F3F7FD] pb-2">
        <p class="text-sm font-bold text-[#0F1F52]">
          Total : {{ alarmLines.length }}
        </p>
        <p class="text-sm font-bold text-red-600">
          {{ zones[0]?.percent ?? 0 }}%
        </p>
      </div>

      <p v-if="alarmLines.length === 0" class="py-4 text-center text-xs text-slate-400">
        {{ dashboardFilters.areaNumber === null
          ? 'Peta ini belum punya area number.'
          : 'Tidak ada alarm aktif.' }}
      </p>

      <ul v-else class="space-y-2">
        <li
          v-for="line in pagedLines"
          :key="line.key"
          class="flex items-start gap-2 text-[11px]"
        >
          <span class="mt-1 h-2 w-2 flex-shrink-0 rounded-full" :class="dotColor(line.grade)" />
          <!-- Two lines, device first (deviceName from the RCS webhook,
               falling back to deviceNum), then what is wrong under it —
               a board is read at a glance, and "which AMR" is the part
               someone walking past looks for first. -->
          <span class="min-w-0 flex-1">
            <span class="block truncate font-bold text-[#0F1F52]">{{ line.device }}</span>
            <span class="block truncate font-medium text-slate-500">{{ line.desc }}</span>
          </span>
          <span class="mt-0.5 flex-shrink-0 font-medium text-slate-400">
            {{ timeAgo(line.receivedAt) }}
          </span>
        </li>
      </ul>
    </template>

    <div v-else-if="zones.length === 0" class="text-center text-xs text-slate-400" :class="props.standalone ? 'py-6' : 'mt-4'">
      {{ dashboardFilters.areaNumber === null
        ? 'This map has no area number, so no alarms are linked to it.'
        : 'No active alarms on this map right now.' }}
    </div>
    <div v-else class="space-y-4" :class="props.standalone ? '' : 'mt-4'">
      <div v-for="zone in pagedZones" :key="zone.label">
        <div class="mb-1.5 flex items-center justify-between text-xs">
          <span class="text-slate-500">{{ zone.label }}</span>
          <span class="font-medium text-[#0F1F52]">{{ zone.percent }}%</span>
        </div>
        <div class="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
          <div
            class="h-full rounded-full transition-all duration-300"
            :class="barColor(zone.percent)"
            :style="{ width: `${zone.percent}%` }"
          />
        </div>

        <div class="mt-1.5 space-y-1">
          <div
            v-for="(alarm, index) in zone.alarms"
            :key="index"
            class="flex items-center gap-1.5 text-[11px] text-slate-400"
          >
            <span class="truncate font-mono text-slate-500">{{ alarm.deviceNum }}</span>
            <span class="truncate">— {{ alarm.alarmDesc }}</span>
            <span
              v-if="alarm.alarmType !== null"
              class="ml-auto flex-shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-slate-400"
            >
              Type {{ alarm.alarmType }}
            </span>
          </div>
          <p v-if="zone.moreCount > 0" class="text-[11px] text-slate-400">
            +{{ zone.moreCount }} more
          </p>
        </div>
      </div>
    </div>
  </DashboardPanelsPanelShell>
</template>
