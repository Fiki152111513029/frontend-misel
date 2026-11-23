<script setup lang="ts">
import type {
  CreateProductionLocationInput,
  ProductionLocation,
} from '~/types/production-location'

interface Props {
  modelValue: boolean
  productionLocation?: ProductionLocation | null
  submitting?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  productionLocation: null,
  submitting: false,
})

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  submit: [input: CreateProductionLocationInput]
  cancel: []
}>()

const name = ref('')
const iRaypleLocationCode = ref('')
const isActive = ref(true)
const groupLineId = ref('')
const errors = reactive<{ name?: string; iRaypleLocationCode?: string }>({})

// Only active groups are offered: an inactive one is not drawn on the map,
// so assigning a location to it would look like nothing happened.
const { items: groupLines, fetchGroupLines } = useGroupLines()
const activeGroupLines = computed(() => groupLines.value.filter(group => group.isActive))

function resetFields() {
  name.value = props.productionLocation?.name ?? ''
  iRaypleLocationCode.value = props.productionLocation?.iRaypleLocationCode ?? ''
  isActive.value = props.productionLocation?.isActive ?? true
  groupLineId.value = props.productionLocation?.groupLineId ?? ''
  errors.name = undefined
  errors.iRaypleLocationCode = undefined
}

watch(
  () => props.modelValue,
  (isOpen) => {
    if (isOpen) {
      resetFields()
      fetchGroupLines({ limit: 100 })
    }
  },
  { immediate: true },
)

const isEditMode = computed(() => !!props.productionLocation)

function validate(): boolean {
  errors.name = undefined
  errors.iRaypleLocationCode = undefined

  if (!name.value.trim()) {
    errors.name = 'Name is required'
  } else if (name.value.trim().length > 100) {
    errors.name = 'Name must be at most 100 characters'
  }

  if (!iRaypleLocationCode.value.trim()) {
    errors.iRaypleLocationCode = 'iRayple Location Code is required'
  }

  return !errors.name && !errors.iRaypleLocationCode
}

function handleSubmit() {
  if (!validate()) return
  emit('submit', {
    name: name.value.trim(),
    iRaypleLocationCode: iRaypleLocationCode.value.trim(),
    isActive: isActive.value,
    // null, not undefined: on an edit, undefined would leave an existing
    // group in place, so picking None could never ungroup a location.
    groupLineId: groupLineId.value || null,
  })
}

function handleCancel() {
  emit('cancel')
}
</script>

<template>
  <UiBaseModal
    :model-value="modelValue"
    :title="isEditMode ? 'Edit Production Location' : 'Add Production Location'"
    size="sm"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div class="space-y-4">
      <UiBaseInput v-model="name" label="Name" required :error="errors.name" />
      <UiBaseInput
        v-model="iRaypleLocationCode"
        label="iRayple Location Code"
        required
        :error="errors.iRaypleLocationCode"
      />
      <div class="space-y-1.5">
        <label class="block text-sm font-medium text-slate-700">Group Line</label>
        <select
          v-model="groupLineId"
          class="w-full rounded-xl border border-[#E2E8F0] bg-white px-4 py-3 text-sm text-[#0F1F52] outline-none focus:border-[#01ADEF] focus:ring-2 focus:ring-[#01ADEF]/15"
        >
          <option value="">None</option>
          <option v-for="group in activeGroupLines" :key="group.id" :value="group.id">
            {{ group.name }}
          </option>
        </select>
        <p class="text-xs text-slate-500">
          Locations in the same group are drawn as one labelled block on the
          Factory Map. Leave as None to draw this one on its own.
        </p>
      </div>

      <UiBaseCheckbox v-model="isActive" label="Active" />
    </div>

    <template #footer>
      <UiBaseButton variant="secondary" @click="handleCancel">Cancel</UiBaseButton>
      <UiBaseButton variant="gradient" :loading="submitting" @click="handleSubmit">
        Save
      </UiBaseButton>
    </template>
  </UiBaseModal>
</template>
