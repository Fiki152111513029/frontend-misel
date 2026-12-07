<script setup lang="ts">
import { updateAppSettings } from '~/services/app-setting.service'

definePageMeta({ layout: 'dashboard' })
useHead({ title: 'Settings — Ichii' })

// Wording the floor keeps wanting reworded. Editable here so a rename is
// not a code change and a deploy — see app-setting.keys.ts on the server
// for how a new setting gets added to this list.
const { settings, load: loadSettings } = useAppSettings()
const { hasPermission } = useAuth()
const toast = useToast()

const fullLabel = ref('')
const emptyLabel = ref('')
const finishGoodLabel = ref('')
const labelRunningLh = ref('')
const labelRunningRh = ref('')
const labelChangeLh = ref('')
const labelChangeRh = ref('')
const saving = ref(false)

async function reload() {
  await loadSettings({ force: true })
  fullLabel.value = settings.value['bin.label.full']
  emptyLabel.value = settings.value['bin.label.empty']
  finishGoodLabel.value = settings.value['bin.label.finishGood']
  labelRunningLh.value = settings.value['line.label.runningLh']
  labelRunningRh.value = settings.value['line.label.runningRh']
  labelChangeLh.value = settings.value['line.label.changeLh']
  labelChangeRh.value = settings.value['line.label.changeRh']
}

onMounted(reload)

const canEdit = computed(() => hasPermission('setting.update'))
const dirty = computed(
  () =>
    fullLabel.value !== settings.value['bin.label.full']
    || emptyLabel.value !== settings.value['bin.label.empty']
    || finishGoodLabel.value !== settings.value['bin.label.finishGood']
    || labelRunningLh.value !== settings.value['line.label.runningLh']
    || labelRunningRh.value !== settings.value['line.label.runningRh']
    || labelChangeLh.value !== settings.value['line.label.changeLh']
    || labelChangeRh.value !== settings.value['line.label.changeRh'],
)

async function save() {
  if (
    !fullLabel.value.trim()
    || !emptyLabel.value.trim()
    || !finishGoodLabel.value.trim()
    || !labelRunningLh.value.trim()
    || !labelRunningRh.value.trim()
    || !labelChangeLh.value.trim()
    || !labelChangeRh.value.trim()
  ) {
    toast.error('All labels are required')
    return
  }
  saving.value = true
  try {
    settings.value = await updateAppSettings({
      'bin.label.full': fullLabel.value.trim(),
      'bin.label.empty': emptyLabel.value.trim(),
      'bin.label.finishGood': finishGoodLabel.value.trim(),
      'line.label.runningLh': labelRunningLh.value.trim(),
      'line.label.runningRh': labelRunningRh.value.trim(),
      'line.label.changeLh': labelChangeLh.value.trim(),
      'line.label.changeRh': labelChangeRh.value.trim(),
    })
    toast.success('Settings saved')
  } catch (e) {
    toast.error(e instanceof Error ? e.message : 'Failed to save settings')
  }
  saving.value = false
}
</script>

<template>
  <div class="animate-fade-in mx-auto w-full max-w-2xl">
    <div class="mb-6">
      <h1 class="text-2xl font-extrabold text-[#0F1F52]">Settings</h1>
      <p class="font-medium mt-1 text-sm text-slate-500">
        Wording used across the app, changeable without a release
      </p>
    </div>

    <UiBaseCard class="space-y-5">
      <div>
        <h2 class="text-base font-bold text-[#0F1F52]">Bin Status Labels</h2>
        <p class="mt-1 text-xs leading-relaxed text-slate-500">
          RCS calls a bin holding a rack "full" and one without "empty",
          which reads backwards on the floor — a full bin is one with an
          empty rack standing ready. These are the words Checking Area shows
          instead. They change what is displayed only; nothing about how
          tasks behave.
        </p>
      </div>

      <div>
        <UiBaseInput
          v-model="fullLabel"
          label="Bin holds a rack (RCS: full)"
          placeholder="Rak Kosong Ready"
          :disabled="!canEdit"
        />
        <p class="mt-1 text-xs text-slate-500">nodeStatus 2</p>
      </div>

      <div>
        <UiBaseInput
          v-model="emptyLabel"
          label="Bin has no rack (RCS: empty)"
          placeholder="Rak Kosong Belum Ready"
          :disabled="!canEdit"
        />
        <p class="mt-1 text-xs text-slate-500">nodeStatus 0</p>
      </div>

      <div>
        <UiBaseInput
          v-model="finishGoodLabel"
          label="Finished goods delivered here"
          placeholder="Finish Good Ready"
          :disabled="!canEdit"
        />
        <p class="mt-1 text-xs text-slate-500">
          RCS has no state for this — it still reports the node as empty,
          because its "full" means an empty rack is waiting to be collected.
          Tracked separately so the two are never confused.
        </p>
      </div>

      <div class="border-t border-[#E2E8F0] pt-5">
        <h2 class="text-base font-bold text-[#0F1F52]">Line Status Buttons</h2>
        <p class="mt-1 text-xs leading-relaxed text-slate-500">
          The four buttons in Custom Task, word for word. The same text is
          what the Checking Area board shows after the line's name.
        </p>
        <p class="mt-1 text-xs leading-relaxed text-slate-500">
          This is the factory-wide wording — what a group says when it has
          not been given its own. A line that calls its sides something
          else overrides any of the four under Customize Control Task,
          where the buttons are switched on.
        </p>
        <p class="mt-1 text-xs leading-relaxed text-slate-500">
          Each one is its own setting, so renaming "RH" on a request button
          leaves the running button alone. Wording only: still four
          buttons, still their colours, and nothing already stored changes.
        </p>
      </div>

      <div class="grid gap-4 sm:grid-cols-2">
        <div>
          <UiBaseInput
            v-model="labelRunningLh"
            label="Running, first side"
            placeholder="SAAT INI RUNNING LH"
            :disabled="!canEdit"
          />
          <p class="mt-1 text-xs text-slate-500">Shown in blue</p>
        </div>

        <div>
          <UiBaseInput
            v-model="labelRunningRh"
            label="Running, second side"
            placeholder="SAAT INI RUNNING RH"
            :disabled="!canEdit"
          />
          <p class="mt-1 text-xs text-slate-500">Shown in red</p>
        </div>

        <div>
          <UiBaseInput
            v-model="labelChangeLh"
            label="Request change, first side"
            placeholder="REQUEST GANTI LH"
            :disabled="!canEdit"
          />
          <p class="mt-1 text-xs text-slate-500">Shown in blue</p>
        </div>

        <div>
          <UiBaseInput
            v-model="labelChangeRh"
            label="Request change, second side"
            placeholder="REQUEST GANTI RH"
            :disabled="!canEdit"
          />
          <p class="mt-1 text-xs text-slate-500">Shown in red</p>
        </div>
      </div>

      <div v-if="canEdit" class="flex items-center gap-3">
        <UiBaseButton
          variant="gradient"
          :loading="saving"
          :disabled="!dirty"
          @click="save"
        >
          Save
        </UiBaseButton>
        <UiBaseButton v-if="dirty" variant="secondary" @click="reload">
          Reset
        </UiBaseButton>
      </div>
      <p v-else class="text-xs font-medium text-slate-400">
        You do not have permission to change settings.
      </p>
    </UiBaseCard>
  </div>
</template>
