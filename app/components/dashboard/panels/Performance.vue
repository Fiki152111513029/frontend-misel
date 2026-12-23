<script setup lang="ts">
import { fetchFleetStatus } from '~/services/robot.service'
import { fetchTaskStatusSummary } from '~/services/webhook-log.service'

// The selected day's task breakdown read straight off RCS's task-status
// webhook payloads, not our own TrolleyActivity table. The bucket comes from
// the payload's `status` (RCS's order-status code, the same one Tasks/Alarm
// Logs label via utils/taskStatus.ts), not subTaskStatus, which only
// describes the step within a task. One order counts once, under whichever
// status its most recent webhook call that day reported, so an order
// reported repeatedly as it progresses is not counted twice. Orders whose
// latest call carried no recognized `status` are left out entirely (the
// backend reports them separately as `unknown`).
//
// Scoped by the robot that ran the order (the webhook payload's deviceCode,
// resolved to an areaId server-side). The only panel scoped to the day
// picker too — the other three are live readings with no history behind them.
const props = withDefaults(
  defineProps<{
    standalone?: boolean
    last?: boolean
    /**
     * Header colour while standalone.
     *
     * Live Map's board keeps the dark strip it has always had; the
     * Control Board is a light board under one dark header bar of its
     * own, where a second dark strip on every panel would read as five
     * competing headers instead of one board.
     */
    surface?: 'white' | 'blue'
  }>(),
  { standalone: false, last: false, surface: 'blue' },
)

const { isDark } = useTheme()
const dashboardFilters = useDashboardFiltersStore()

interface StatusItem { label: string, value: number, color: string }
const STATUS_COLORS = {
  notStarted: '#0991F3',
  inProgress: '#F6AE2D',
  completed: '#014091',
  failed: '#EF4444',
  cancelled: '#94A3B8',
} as const
const statuses = ref<StatusItem[]>([
  { label: 'Not Start', value: 0, color: STATUS_COLORS.notStarted },
  { label: 'In Progress', value: 0, color: STATUS_COLORS.inProgress },
  { label: 'Completed', value: 0, color: STATUS_COLORS.completed },
  { label: 'Failed', value: 0, color: STATUS_COLORS.failed },
  { label: 'Cancelled', value: 0, color: STATUS_COLORS.cancelled },
])

async function loadTaskStatus() {
  if (!dashboardFilters.isAreaResolved) return
  if (dashboardFilters.areaNumber == null) {
    statuses.value = statuses.value.map(status => ({ ...status, value: 0 }))
    return
  }
  try {
    const summary = await fetchTaskStatusSummary(
      dashboardFilters.areaNumber,
      dashboardFilters.selectedDate,
    )
    statuses.value = [
      { label: 'Not Start', value: summary.notStarted, color: STATUS_COLORS.notStarted },
      { label: 'In Progress', value: summary.inProgress, color: STATUS_COLORS.inProgress },
      { label: 'Completed', value: summary.completed, color: STATUS_COLORS.completed },
      { label: 'Failed', value: summary.failed, color: STATUS_COLORS.failed },
      { label: 'Cancelled', value: summary.cancelled, color: STATUS_COLORS.cancelled },
    ]
  } catch {
    // Non-fatal — keep showing the last known counts if a refresh tick fails.
  }
}

// ---- the fleet ring (standalone only) ----------------------------------
//
// The card shows two different things on purpose, and they answer the two
// questions a board is actually asked: how are the robots right now, and
// how much work went through today. The ring is the fleet; the three
// figures under it are the day.
//
// Only on Live Map. The Dashboard keeps the bar chart it has always had,
// which breaks the day down further than three figures can.
const FLEET_COLORS = {
  running: '#16A34A',
  idle: '#38BDF8',
  charging: '#F6AE2D',
  offline: '#94A3B8',
  error: '#EF4444',
} as const

const fleetCounts = ref({
  running: 0,
  idle: 0,
  charging: 0,
  offline: 0,
  error: 0,
})

/**
 * Buckets the free-text state the telemetry API reports.
 *
 * The wording and casing vary between firmware versions (Idle,
 * Initializing, In task, Fault, Offline, Charging, Upgrading), so this
 * matches on substrings rather than on an exact list, and anything it does
 * not recognise counts as idle rather than being dropped — a robot
 * missing from the ring would make the headcount wrong.
 */
function fleetBucket(state: string | null): keyof typeof FLEET_COLORS {
  const value = state?.toLowerCase() ?? ''
  if (value.includes('fault') || value.includes('error')) return 'error'
  if (value.includes('offline') || !value) return 'offline'
  if (value.includes('charg')) return 'charging'
  if (value.includes('task')) return 'running'
  return 'idle'
}

async function loadFleet() {
  if (!props.standalone) return
  if (!dashboardFilters.isAreaResolved) return
  if (dashboardFilters.areaNumber == null) {
    fleetCounts.value = { running: 0, idle: 0, charging: 0, offline: 0, error: 0 }
    return
  }
  try {
    const rows = await fetchFleetStatus(dashboardFilters.areaNumber)
    const next = { running: 0, idle: 0, charging: 0, offline: 0, error: 0 }
    for (const row of rows) next[fleetBucket(row.status)] += 1
    fleetCounts.value = next
  } catch {
    // Non-fatal — keep the last known fleet rather than blanking the ring.
  }
}

const fleetSlices = computed(() => [
  { label: 'Running', value: fleetCounts.value.running, color: FLEET_COLORS.running },
  { label: 'Idle', value: fleetCounts.value.idle, color: FLEET_COLORS.idle },
  { label: 'Charging', value: fleetCounts.value.charging, color: FLEET_COLORS.charging },
  { label: 'Offline', value: fleetCounts.value.offline, color: FLEET_COLORS.offline },
  { label: 'Error', value: fleetCounts.value.error, color: FLEET_COLORS.error },
])

const fleetTotal = computed(() =>
  fleetSlices.value.reduce((sum, slice) => sum + slice.value, 0),
)

/** The day's figures, as the three tiles under the ring. */
const taskTiles = computed(() => {
  const by = (label: string) =>
    statuses.value.find(status => status.label === label)?.value ?? 0
  return [
    { key: 'completed', label: 'Task Completed', value: by('Completed') },
    { key: 'inProgress', label: 'In Progress', value: by('In Progress') },
    { key: 'pending', label: 'Pending', value: by('Not Start') },
  ]
})

const total = computed(() => statuses.value.reduce((sum, status) => sum + status.value, 0))
function percentOf(value: number) {
  return total.value === 0 ? 0 : Math.round((value / total.value) * 100)
}

const series = computed(() => [{ name: 'Tasks', data: statuses.value.map(status => status.value) }])
const chartOptions = computed<ApexCharts.ApexOptions>(() => ({
  chart: { type: 'bar', background: 'transparent', toolbar: { show: false } },
  theme: { mode: isDark.value ? 'dark' : 'light' },
  plotOptions: { bar: { borderRadius: 6, columnWidth: '55%', distributed: true } },
  colors: statuses.value.map(status => status.color),
  labels: statuses.value.map(status => status.label),
  xaxis: {
    categories: statuses.value.map(status => status.label),
    labels: { show: false },
    axisBorder: { show: false },
    axisTicks: { show: false },
  },
  yaxis: { labels: { show: false } },
  grid: { show: false, padding: { left: 0, right: 0 } },
  dataLabels: { enabled: false },
  legend: { show: false },
  tooltip: { theme: isDark.value ? 'dark' : 'light' },
}))

onMounted(() => {
  void loadTaskStatus()
  void loadFleet()
})
useRealtime('tasks', loadTaskStatus)
// The ring follows the robots, which move far more often than the day's
// totals change — so it listens on its own signal rather than sharing one.
useRealtime(['robots', 'tasks'], loadFleet)
// Switching map or day must re-scope immediately, not on the next tick.
watch(
  () => [dashboardFilters.areaNumber, dashboardFilters.isAreaResolved, dashboardFilters.selectedDate],
  () => {
    void loadTaskStatus()
    void loadFleet()
  },
)
</script>

<template>
  <DashboardPanelsPanelShell
    :standalone="props.standalone"
    :last="props.last"
    :title="props.standalone ? 'AMR Performance' : 'Performance'"
    :surface="props.standalone ? props.surface : 'white'"
  >
    <template #icon>
      <svg class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="1.75" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" d="M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 013 19.875v-6.75zM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V8.625zM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V4.125z" />
      </svg>
    </template>

    <template #subtitle>
      <p class="font-medium mt-0.5 text-xs text-slate-400">
        {{ dashboardFilters.isToday ? 'Today' : dashboardFilters.selectedDate }}<template v-if="dashboardFilters.mapName"> · {{ dashboardFilters.mapName }}</template>
      </p>
    </template>

    <template #badge>
      <p
        class="whitespace-nowrap text-xs font-semibold"
        :class="props.standalone && props.surface === 'blue' ? 'text-sky-200' : 'text-slate-500'"
      >
        Total : {{ props.standalone ? fleetTotal : total }}
      </p>
    </template>

    <!-- Live Map: the fleet as a ring, its breakdown beside it, and the
         day's three headline figures underneath. -->
    <template v-if="props.standalone">
      <div class="flex items-center gap-4">
        <div class="h-28 w-28 flex-shrink-0">
          <DashboardPanelsFleetDonut
            :slices="fleetSlices"
            :total="fleetTotal"
            unit="AMR"
          />
        </div>

        <div class="min-w-0 flex-1 space-y-1.5">
          <div
            v-for="slice in fleetSlices"
            :key="slice.label"
            class="flex items-center gap-2 text-xs"
          >
            <span
              class="h-3 w-3 flex-shrink-0 rounded-[3px]"
              :style="{ backgroundColor: slice.color }"
            />
            <span class="truncate font-medium text-slate-600">{{ slice.label }}</span>
            <span class="ml-auto font-bold text-[#0F1F52]">{{ slice.value }}</span>
          </div>
        </div>
      </div>

      <div class="mt-4 grid grid-cols-3 gap-2">
        <div
          v-for="tile in taskTiles"
          :key="tile.key"
          class="rounded-xl border border-[#E6EEF9] bg-[#F8FBFF] px-2 py-3 text-center"
        >
          <p class="text-[11px] font-medium leading-tight text-slate-500">
            {{ tile.label }}
          </p>
          <p class="mt-1 text-xl font-extrabold text-[#0F1F52]">{{ tile.value }}</p>
        </div>
      </div>
    </template>

    <!-- Dashboard: the bar chart, unchanged. It breaks the day down
         further than three figures can, which is what that page is for. -->
    <template v-else>
      <div class="mt-3">
        <ClientOnly>
          <apexchart type="bar" :series="series" :options="chartOptions" height="130" />
          <template #fallback>
            <div class="flex h-[130px] items-center justify-center text-sm text-slate-400">
              Loading chart...
            </div>
          </template>
        </ClientOnly>
      </div>

      <div class="mt-4 grid grid-cols-2 gap-x-6 gap-y-2">
        <div v-for="status in statuses" :key="status.label" class="flex items-center gap-2 text-xs">
          <span class="h-2.5 w-2.5 flex-shrink-0 rounded-sm" :style="{ backgroundColor: status.color }" />
          <span class="text-slate-500">{{ status.label }}</span>
          <span class="ml-auto text-slate-400">{{ percentOf(status.value) }}%</span>
          <span class="w-5 text-right font-medium text-[#0F1F52]">{{ status.value }}</span>
        </div>
      </div>
    </template>
  </DashboardPanelsPanelShell>
</template>
