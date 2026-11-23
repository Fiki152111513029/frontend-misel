<script setup lang="ts">
import type { CreateGroupLineInput, GroupLine } from '~/types/group-line'

interface Props {
  modelValue: boolean
  groupLine?: GroupLine | null
  submitting?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  groupLine: null,
  submitting: false,
})

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  submit: [input: CreateGroupLineInput]
  cancel: []
}>()

const DEFAULT_COLOR = '#22C55E'

// A short palette rather than only the native picker: the point of the
// colour is telling two blocks apart on the map, and a row of swatches
// makes that choice in one click. The picker is still there underneath
// for anyone matching an existing floor convention.
const PRESETS = [
  '#22C55E',
  '#01ADEF',
  '#F59E0B',
  '#EF4444',
  '#8B5CF6',
  '#64748B',
]

const name = ref('')
const color = ref(DEFAULT_COLOR)
const isActive = ref(true)
const errors = reactive<{ name?: string }>({})

function resetFields() {
  name.value = props.groupLine?.name ?? ''
  color.value = props.groupLine?.color ?? DEFAULT_COLOR
  isActive.value = props.groupLine?.isActive ?? true
  errors.name = undefined
}

watch(
  () => props.modelValue,
  (isOpen) => {
    if (isOpen) resetFields()
  },
  { immediate: true },
)

const isEditMode = computed(() => !!props.groupLine)

function validate(): boolean {
  errors.name = undefined
  if (!name.value.trim()) {
    errors.name = 'Name is required'
  } else if (name.value.trim().length > 100) {
    errors.name = 'Name must be at most 100 characters'
  }
  return !errors.name
}

function handleSubmit() {
  if (!validate()) return
  emit('submit', {
    name: name.value.trim(),
    color: color.value,
    isActive: isActive.value,
  })
}
</script>

<template>
  <UiBaseModal
    :model-value="modelValue"
    :title="isEditMode ? 'Edit Group Line' : 'Add Group Line'"
    size="sm"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div class="space-y-4">
      <UiBaseInput v-model="name" label="Name" required :error="errors.name" />

      <div class="space-y-1.5">
        <label class="block text-sm font-medium text-slate-700">Colour</label>
        <div class="flex flex-wrap items-center gap-2">
          <button
            v-for="preset in PRESETS"
            :key="preset"
            type="button"
            class="h-8 w-8 rounded-lg border-2 transition-transform hover:scale-105"
            :class="color.toLowerCase() === preset.toLowerCase()
              ? 'border-[#0F1F52]'
              : 'border-transparent'"
            :style="{ backgroundColor: preset }"
            :aria-label="`Use ${preset}`"
            @click="color = preset"
          />
          <input
            v-model="color"
            type="color"
            class="h-8 w-12 cursor-pointer rounded-lg border border-[#E2E8F0] bg-white"
            aria-label="Pick a custom colour"
          >
        </div>
        <p class="text-xs text-slate-500">
          The fill of this group's block on the Factory Map. It is drawn
          translucent, so the nodes underneath stay readable.
        </p>
      </div>

      <UiBaseCheckbox v-model="isActive" label="Active" />
      <p class="-mt-2 text-xs text-slate-500">
        An inactive group is kept, but its block is not drawn on the map.
      </p>
    </div>

    <template #footer>
      <UiBaseButton variant="secondary" @click="emit('cancel')">Cancel</UiBaseButton>
      <UiBaseButton variant="gradient" :loading="submitting" @click="handleSubmit">
        Save
      </UiBaseButton>
    </template>
  </UiBaseModal>
</template>
