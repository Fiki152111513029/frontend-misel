<script setup lang="ts">
import { MapPin, Pause, Play, Plus, X } from 'lucide-vue-next'
import { ApiError } from '~/types/api'
import {
  cancelCustomTaskRun,
  fetchActiveManualTasks,
  fetchManualTaskOptions,
  releaseManualTask,
} from '~/services/custom-task.service'
import { controlRobot } from '~/services/robot.service'
import type {
  ActiveManualTask,
  ManualTaskProcess,
  ManualTaskRobot,
} from '~/types/custom-task'
import type { RouteOption } from '~/types/control-task'

definePageMeta({ layout: 'dashboard' })
useHead({ title: 'Manual Task — Ichii' })

// Send an AMR somewhere nobody registered a task for, and watch what you
// sent.
//
// Custom Task only offers the routes an admin set up in advance, which is
// right for the work that repeats. This is for the work that does not: a
// rack left in the wrong aisle, a one-off move, trying a route out before
// committing it to a Control Task.
//
// It is NOT a way around the bin rules. Once the route is settled the
// server runs the same code as for a registered task — see
// dispatch-task.ts — so a hand-built route waits for its drop slot
// exactly as a registered one does.
const toast = useToast()
const { hasPermission } = useAuth()

const canSend = computed(() => hasPermission('manual-task.create'))
// Cancelling and pausing are other pages' powers, borrowed here rather
// than reissued under this page's own permission: cancelling a run is
// cancelling a Custom Task run, and pausing an AMR is controlling a robot.
// A role that may do neither still gets the form and the table, just
// without the buttons.
const canCancel = computed(() => hasPermission('custom-task.update'))
const canControlRobot = computed(() => hasPermission('robot.update'))

/* ------------------------------------------------------- the form */

const production = ref<RouteOption[]>([])
const warehouse = ref<RouteOption[]>([])
const processes = ref<ManualTaskProcess[]>([])
const robots = ref<ManualTaskRobot[]>([])
const loadingOptions = ref(true)

const modelCodeProcessId = ref('')
// Empty means "let RCS choose", which is the normal case — naming a
// robot is for when the operator has a reason to, not the default.
const robotId = ref('')
// Starts as one pair, which is the common case. "Double shelf" is two,
// added with the button under them.
const routes = ref([{ start: '', end: '' }])
const sending = ref(false)

const MAX_ROUTES = 4

const allPoints = computed(() => [...production.value, ...warehouse.value])

const processName = computed(
  () =>
    processes.value.find(p => p.id === modelCodeProcessId.value)?.name ?? '-',
)

const robotName = computed(
  () =>
    robots.value.find(robot => robot.id === robotId.value)?.name
    ?? 'Otomatis (RCS)',
)

/** Pairs with both ends chosen — the only ones worth sending or showing. */
const filledRoutes = computed(() =>
  routes.value.filter(leg => leg.start && leg.end),
)

function addRoute() {
  if (routes.value.length >= MAX_ROUTES) return
  routes.value.push({ start: '', end: '' })
}

function removeRoute(index: number) {
  // Never down to none: the form with no pair at all has nothing to fill
  // in, and an empty pair is how it starts anyway.
  if (routes.value.length <= 1) return
  routes.value.splice(index, 1)
}

async function loadOptions() {
  try {
    const options = await fetchManualTaskOptions()
    production.value = options.production
    warehouse.value = options.warehouse
    processes.value = options.modelCodeProcesses
    robots.value = options.robots
    // A robot that has since picked up a task drops off this list, and a
    // stale selection would be sent as a choice RCS has to refuse.
    if (!robots.value.some(robot => robot.id === robotId.value)) {
      robotId.value = ''
    }
    if (processes.value.length === 1) {
      modelCodeProcessId.value = processes.value[0]!.id
    }
  } catch (e) {
    toast.error(e instanceof ApiError ? e.message : 'Gagal memuat pilihan')
  } finally {
    loadingOptions.value = false
  }
}

async function send() {
  if (sending.value) return
  if (!modelCodeProcessId.value) {
    toast.error('Pilih Task Type dulu')
    return
  }
  if (filledRoutes.value.length === 0) {
    toast.error('Isi Start Point dan End Point')
    return
  }
  sending.value = true
  try {
    const sent = await releaseManualTask({
      routes: filledRoutes.value,
      modelCodeProcessId: modelCodeProcessId.value,
      // Omitted rather than sent empty: an empty string is a robot named
      // "", not an absence of preference.
      ...(robotId.value ? { robotId: robotId.value } : {}),
    })
    toast.success(
      sent.queued
        ? `Diantrikan — menunggu titik ${sent.waitingForCode}`
        : `Terkirim ke RCS (${sent.orderId})`,
    )
    routes.value = [{ start: '', end: '' }]
    // The AMR just handed a task is no longer idle, so the dropdown has
    // to be re-read rather than left offering it again.
    robotId.value = ''
    await Promise.all([loadActive(), loadOptions()])
  } catch (e) {
    toast.error(e instanceof ApiError ? e.message : 'Gagal mengirim task')
  } finally {
    sending.value = false
  }
}

/* ------------------------------------------- the task management */

const active = ref<ActiveManualTask[]>([])
const busyRunId = ref<string | null>(null)

async function loadActive() {
  try {
    active.value = await fetchActiveManualTasks()
  } catch {
    // Non-fatal: the form above is the page's real job, and a failed
    // refresh must not take it down with it.
  }
}

/** The first and last leg of the whole journey, for the row's summary. */
function endpointsOf(task: ActiveManualTask) {
  const legs = task.taskPath.split(',')
  return { from: legs[0] ?? '-', to: legs[legs.length - 1] ?? '-' }
}

function statusLabel(task: ActiveManualTask): string {
  if (task.waitingForBinAt) return 'Waiting'
  return task.status === 'IN_PROGRESS' ? 'InTask' : 'Pending'
}

async function control(task: ActiveManualTask, controlWay: 0 | 1) {
  if (!task.robot || busyRunId.value) return
  busyRunId.value = task.id
  try {
    await controlRobot(task.robot.id, controlWay)
    toast.success(
      controlWay === 0
        ? `${task.robot.name} dijeda`
        : `${task.robot.name} dilanjutkan`,
    )
  } catch (e) {
    toast.error(e instanceof ApiError ? e.message : 'Perintah gagal dikirim')
  } finally {
    busyRunId.value = null
  }
}

async function cancel(task: ActiveManualTask) {
  if (busyRunId.value) return
  busyRunId.value = task.id
  try {
    await cancelCustomTaskRun(task.id)
    toast.success(`Task ${task.orderId} dibatalkan`)
    await loadActive()
  } catch (e) {
    toast.error(e instanceof ApiError ? e.message : 'Gagal membatalkan task')
  } finally {
    busyRunId.value = null
  }
}

onMounted(() => {
  loadOptions()
  loadActive()
})

// The table follows the RCS task-status webhook rather than a timer of its
// own, the same way the Custom Task queue cards do.
useRealtime(['tasks', 'custom-tasks'], () => loadActive())
</script>

<template>
  <div class="animate-fade-in mx-auto w-full max-w-6xl space-y-6">
    <!-- ============================================ Task Assignment -->
    <section class="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-sm">
      <div class="border-b border-[#0B2A6B] bg-[#0E3270] px-5 py-3.5">
        <h2 class="text-base font-bold text-white">Task Assignment</h2>
        <p class="mt-0.5 text-xs font-medium text-sky-200/90">
          Configure and assign new tasks to robots
        </p>
      </div>

      <div v-if="loadingOptions" class="p-10 text-center text-sm text-slate-400">
        Memuat pilihan...
      </div>

      <!-- The form on the left, what it adds up to on the right. The
           summary is not decoration: a mis-ordered pair sends an AMR
           across the floor for nothing, and reading the routes back in
           order is the only check against it. -->
      <div v-else class="grid gap-5 p-5 lg:grid-cols-[2fr_1fr]">
        <div class="space-y-4">
          <div class="grid gap-4 sm:grid-cols-2">
            <div>
              <label class="mb-1.5 block text-sm font-semibold text-[#0F1F52]">
                Task Type <span class="text-red-500">*</span>
              </label>
              <select
                v-model="modelCodeProcessId"
                class="w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2.5 text-sm font-medium text-[#0F1F52] outline-none focus:border-[#01ADEF]"
                :disabled="sending"
              >
                <option value="" disabled>Pilih task type</option>
                <option v-for="process in processes" :key="process.id" :value="process.id">
                  {{ process.name }}
                </option>
              </select>
            </div>

            <!-- Optional, and genuinely so: left blank the payload goes
                 without deviceNum and RCS assigns an AMR itself. Only
                 idle robots are listed — offering a busy one would be
                 offering a choice RCS has to refuse. -->
            <div>
              <label class="mb-1.5 block text-sm font-semibold text-[#0F1F52]">
                Robot (Optional)
              </label>
              <select
                v-model="robotId"
                class="w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2.5 text-sm font-medium text-[#0F1F52] outline-none focus:border-[#01ADEF]"
                :disabled="sending"
              >
                <option value="">Otomatis — RCS yang memilih</option>
                <option v-for="robot in robots" :key="robot.id" :value="robot.id">
                  {{ robot.name }} - {{ robot.status ?? 'Idle' }}
                  <template v-if="robot.battery !== null">
                    ({{ robot.battery }}%)
                  </template>
                </option>
              </select>
              <p class="mt-1 text-[11px] leading-snug text-slate-400">
                {{ robots.length === 0
                  ? 'Tidak ada AMR idle saat ini — biarkan RCS yang memilih'
                  : 'Kosongkan kalau tidak masalah AMR mana yang jalan' }}
              </p>
            </div>
          </div>

          <!-- One row per shelf being moved. Two of them is what the mock
               calls "Double Shelf Transport": one order, two journeys. -->
          <div
            v-for="(leg, index) in routes"
            :key="index"
            class="grid gap-4 sm:grid-cols-2"
          >
            <div>
              <label class="mb-1.5 block text-sm font-semibold text-[#0F1F52]">
                Start Point {{ index === 0 ? '' : index + 1 }}
                <span class="text-red-500">*</span>
              </label>
              <div class="flex gap-2">
                <select
                  v-model="leg.start"
                  class="min-w-0 flex-1 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2.5 text-sm font-medium text-[#0F1F52] outline-none focus:border-[#01ADEF]"
                  :disabled="sending"
                >
                  <option value="" disabled>Pilih titik</option>
                  <option
                    v-for="point in allPoints"
                    :key="point.iRaypleLocationCode"
                    :value="point.iRaypleLocationCode"
                  >
                    {{ point.iRaypleLocationCode }} — {{ point.name }}
                  </option>
                </select>
                <NuxtLink
                  to="/dashboard/live-map"
                  target="_blank"
                  title="Buka Live Map"
                  class="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-lg border border-[#E2E8F0] text-[#2F6FED] transition-colors hover:border-[#01ADEF] hover:text-[#01ADEF]"
                >
                  <MapPin class="h-4 w-4" />
                </NuxtLink>
              </div>
            </div>

            <div>
              <div class="mb-1.5 flex items-center justify-between">
                <label class="block text-sm font-semibold text-[#0F1F52]">
                  End Point {{ index === 0 ? '' : index + 1 }}
                  <span class="text-red-500">*</span>
                </label>
                <button
                  v-if="routes.length > 1"
                  type="button"
                  class="text-xs font-semibold text-red-500 hover:underline"
                  @click="removeRoute(index)"
                >
                  Hapus route {{ index + 1 }}
                </button>
              </div>
              <div class="flex gap-2">
                <select
                  v-model="leg.end"
                  class="min-w-0 flex-1 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2.5 text-sm font-medium text-[#0F1F52] outline-none focus:border-[#01ADEF]"
                  :disabled="sending"
                >
                  <option value="" disabled>Pilih titik</option>
                  <option
                    v-for="point in allPoints"
                    :key="point.iRaypleLocationCode"
                    :value="point.iRaypleLocationCode"
                  >
                    {{ point.iRaypleLocationCode }} — {{ point.name }}
                  </option>
                </select>
                <NuxtLink
                  to="/dashboard/live-map"
                  target="_blank"
                  title="Buka Live Map"
                  class="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-lg border border-[#E2E8F0] text-[#2F6FED] transition-colors hover:border-[#01ADEF] hover:text-[#01ADEF]"
                >
                  <MapPin class="h-4 w-4" />
                </NuxtLink>
              </div>
            </div>
          </div>

          <button
            v-if="routes.length < MAX_ROUTES"
            type="button"
            class="inline-flex items-center gap-1.5 text-sm font-semibold text-[#01ADEF] hover:underline"
            @click="addRoute"
          >
            <Plus class="h-4 w-4" />
            Tambah route
          </button>

          <button
            type="button"
            class="w-full rounded-xl bg-gradient-to-r from-[#2F6FED] to-[#1D4FD8] py-3 text-sm font-bold text-white shadow-sm transition-all hover:from-[#2660D9] hover:to-[#173FB0] hover:shadow-md disabled:cursor-not-allowed disabled:opacity-50"
            :disabled="!canSend || sending || filledRoutes.length === 0"
            @click="send"
          >
            {{ sending ? 'Mengirim...' : 'Assign Task' }}
          </button>
          <p v-if="!canSend" class="text-xs text-red-500">
            Role Anda tidak punya izin mengirim Manual Task
          </p>
        </div>

        <aside class="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
          <p class="text-sm font-bold text-[#0F1F52]">Task Summary</p>

          <dl class="mt-3 space-y-3 text-xs">
            <div>
              <dt class="font-medium text-slate-400">Task Type</dt>
              <dd class="mt-0.5 font-semibold text-[#0F1F52]">{{ processName }}</dd>
            </div>
            <div>
              <dt class="font-medium text-slate-400">Robot</dt>
              <dd class="mt-0.5 font-semibold text-[#0F1F52]">{{ robotName }}</dd>
            </div>
            <div v-for="(leg, index) in filledRoutes" :key="index">
              <dt class="font-medium text-slate-400">Route {{ index + 1 }}</dt>
              <dd class="mt-0.5 break-all font-mono font-semibold text-[#2F6FED]">
                {{ leg.start }} → {{ leg.end }}
              </dd>
            </div>
            <p v-if="filledRoutes.length === 0" class="text-slate-400">
              Belum ada route yang lengkap
            </p>
          </dl>
        </aside>
      </div>
    </section>

    <!-- =========================================== Task Management -->
    <section class="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-sm">
      <div class="border-b border-[#0B2A6B] bg-[#0E3270] px-5 py-3.5">
        <h2 class="text-base font-bold text-white">Task Management</h2>
        <p class="mt-0.5 text-xs font-medium text-sky-200/90">
          Monitor and control active tasks
        </p>
      </div>

      <div v-if="active.length === 0" class="p-10 text-center text-sm text-slate-400">
        Belum ada Manual Task yang berjalan
      </div>

      <table v-else class="w-full text-left">
        <thead>
          <tr class="border-b border-[#E6EEF9] text-xs font-semibold uppercase tracking-wide text-slate-500">
            <th class="px-5 py-3">Robot</th>
            <th class="px-5 py-3">Status</th>
            <th class="px-5 py-3">Actions</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="task in active"
            :key="task.id"
            class="border-b border-[#F3F7FD] align-top last:border-0"
          >
            <td class="px-5 py-4">
              <p class="text-sm font-bold text-[#0F1F52]">
                {{ task.robot?.name ?? 'Belum ditugaskan' }}
              </p>
              <p class="mt-0.5 text-xs text-slate-500">
                From {{ endpointsOf(task).from }} to {{ endpointsOf(task).to }}
              </p>
              <p class="mt-0.5 break-all font-mono text-[11px] text-slate-400">
                (orderid: {{ task.orderId }})
              </p>
            </td>

            <td class="px-5 py-4">
              <span
                class="inline-flex rounded-md px-2.5 py-1 text-xs font-semibold"
                :class="task.waitingForBinAt
                  ? 'bg-amber-50 text-amber-700'
                  : 'bg-emerald-50 text-emerald-600'"
              >
                {{ statusLabel(task) }}
              </span>
              <p v-if="task.waitingForBinAt" class="mt-1 text-[11px] text-amber-700">
                Menunggu titik {{ task.waitingForCode }}
              </p>
            </td>

            <td class="px-5 py-4">
              <div class="flex flex-wrap items-center gap-2">
                <!-- Pause and Resume are both offered because nothing
                     tells us which one a robot needs: RCS reports no
                     suspended flag, so the operator picks. -->
                <button
                  type="button"
                  class="inline-flex items-center gap-1 rounded-md bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-800 transition-colors hover:bg-amber-200 disabled:cursor-not-allowed disabled:opacity-40"
                  :disabled="!canControlRobot || !task.robot || busyRunId !== null"
                  @click="control(task, 0)"
                >
                  <Pause class="h-3 w-3" />
                  Pause
                </button>
                <button
                  type="button"
                  class="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-200 disabled:cursor-not-allowed disabled:opacity-40"
                  :disabled="!canControlRobot || !task.robot || busyRunId !== null"
                  @click="control(task, 1)"
                >
                  <Play class="h-3 w-3" />
                  Resume
                </button>
                <button
                  type="button"
                  class="inline-flex items-center gap-1 rounded-md bg-red-100 px-2.5 py-1 text-xs font-semibold text-red-700 transition-colors hover:bg-red-200 disabled:cursor-not-allowed disabled:opacity-40"
                  :disabled="!canCancel || busyRunId !== null"
                  @click="cancel(task)"
                >
                  <X class="h-3 w-3" />
                  Cancel
                </button>

                <!-- Greyed out, as in the mock, and for a reason rather
                     than as a placeholder: this RCS integration exposes no
                     charging command. Shown rather than dropped so it is
                     clear the control is missing, not forgotten. -->
                <button
                  type="button"
                  disabled
                  title="RCS pada integrasi ini tidak menyediakan perintah charging"
                  class="cursor-not-allowed rounded-md bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-400"
                >
                  Go Charging
                </button>
                <button
                  type="button"
                  disabled
                  title="RCS pada integrasi ini tidak menyediakan perintah charging"
                  class="cursor-not-allowed rounded-md bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-400"
                >
                  Stop Charging
                </button>

                <NuxtLink
                  to="/dashboard/live-map"
                  target="_blank"
                  class="rounded-md bg-[#2F6FED]/10 px-2.5 py-1 text-xs font-semibold text-[#2F6FED] transition-colors hover:bg-[#2F6FED]/20"
                >
                  View Map
                </NuxtLink>
              </div>

              <p v-if="!task.robot" class="mt-1.5 text-[11px] text-slate-400">
                Kontrol robot aktif setelah RCS menugaskan AMR
              </p>
            </td>
          </tr>
        </tbody>
      </table>
    </section>
  </div>
</template>
