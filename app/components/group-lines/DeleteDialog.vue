<script setup lang="ts">
import type { GroupLine } from '~/types/group-line'

interface Props {
  modelValue: boolean
  groupLine: GroupLine | null
  deleting?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  deleting: false,
})

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  confirm: []
  cancel: []
}>()

// Deleting a group does not delete its locations, and the dialog has to
// say so — "cannot be undone" next to a count of locations reads as if
// they are about to go too.
const releases = computed(() => props.groupLine?.locationCount ?? 0)
</script>

<template>
  <UiBaseModal
    :model-value="modelValue"
    title="Delete Group Line"
    size="sm"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <p class="font-medium text-sm text-slate-600">
      Are you sure you want to delete <strong>{{ groupLine?.name }}</strong>? This
      action cannot be undone.
    </p>
    <p v-if="releases > 0" class="mt-2 text-sm font-medium text-slate-500">
      <strong>{{ releases }}</strong> location(s) will stop being grouped and go
      back to being drawn on their own. They are not deleted.
    </p>

    <template #footer>
      <UiBaseButton variant="secondary" @click="emit('cancel')">Cancel</UiBaseButton>
      <UiBaseButton variant="primary" :loading="deleting" @click="emit('confirm')">
        Delete
      </UiBaseButton>
    </template>
  </UiBaseModal>
</template>
