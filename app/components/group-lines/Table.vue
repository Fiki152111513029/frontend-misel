<script setup lang="ts">
import { ChevronDown, ChevronUp, Pencil, Trash2 } from 'lucide-vue-next'
import type {
  GroupLine,
  GroupLineSortBy,
  GroupLineSortOrder,
} from '~/types/group-line'

export type GroupLineSortKey = GroupLineSortBy | 'color' | 'locationCount' | 'status'

interface Props {
  items: GroupLine[]
  loading: boolean
  sortBy?: GroupLineSortKey
  sortOrder?: GroupLineSortOrder
}

const props = defineProps<Props>()

const emit = defineEmits<{
  edit: [groupLine: GroupLine]
  delete: [groupLine: GroupLine]
  sort: [patch: { sortBy: GroupLineSortKey, sortOrder: GroupLineSortOrder }]
}>()

const { hasPermission } = useAuth()

const columns = [
  { key: 'name', label: 'Name' },
  { key: 'color', label: 'Colour', width: '120px' },
  { key: 'locationCount', label: 'Locations', width: '110px' },
  { key: 'status', label: 'Status', width: '110px' },
  { key: 'actions', label: 'Actions', width: '120px' },
]

const sortableColumns = columns.filter(col => col.key !== 'actions')

const activeSort = ref<{ key: GroupLineSortKey, order: GroupLineSortOrder }>({
  key: props.sortBy ?? 'name',
  order: props.sortOrder ?? 'asc',
})

function toggleSort(key: GroupLineSortKey) {
  const order: GroupLineSortOrder
    = activeSort.value.key === key && activeSort.value.order === 'asc' ? 'desc' : 'asc'
  activeSort.value = { key, order }
  emit('sort', { sortBy: key, sortOrder: order })
}
</script>

<template>
  <UiBaseCard padding="none">
    <UiBaseTable :columns="columns" :loading="loading">
      <template #header>
        <th
          v-for="col in sortableColumns"
          :key="col.key"
          :style="col.width ? `width: ${col.width}` : ''"
          class="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500"
        >
          <button
            type="button"
            class="inline-flex items-center gap-1 hover:text-[#01ADEF]"
            @click="toggleSort(col.key as GroupLineSortKey)"
          >
            {{ col.label }}
            <ChevronUp v-if="activeSort.key === col.key && activeSort.order === 'asc'" class="h-3.5 w-3.5" />
            <ChevronDown v-else-if="activeSort.key === col.key && activeSort.order === 'desc'" class="h-3.5 w-3.5" />
            <ChevronDown v-else class="h-3.5 w-3.5 opacity-30" />
          </button>
        </th>
        <th style="width: 120px" class="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
          Actions
        </th>
      </template>

      <tr v-if="!loading && items.length === 0">
        <td :colspan="columns.length" class="py-12 text-center text-slate-400">
          No group lines found
        </td>
      </tr>
      <template v-if="!loading">
        <tr
          v-for="item in items"
          :key="item.id"
          class="border-b border-[#E2E8F0] last:border-0"
        >
          <td class="px-4 py-3 text-sm font-medium text-[#0F1F52]">
            {{ item.name }}
          </td>
          <td class="px-4 py-3">
            <!-- The swatch is the point; the hex beside it is for anyone
                 copying it into another tool. -->
            <div class="flex items-center gap-2">
              <span
                class="h-5 w-5 shrink-0 rounded-md border border-black/10"
                :style="{ backgroundColor: item.color }"
              />
              <span class="font-mono text-xs text-slate-500">{{ item.color }}</span>
            </div>
          </td>
          <td class="px-4 py-3 text-sm">
            <span v-if="item.locationCount === 0" class="text-slate-400">
              None yet
            </span>
            <span v-else class="font-medium text-[#0F1F52]">
              {{ item.locationCount }}
            </span>
          </td>
          <td class="px-4 py-3">
            <span
              class="rounded-full px-2 py-0.5 text-xs font-medium"
              :class="item.isActive
                ? 'bg-emerald-50 text-emerald-600'
                : 'bg-slate-100 text-slate-500'"
            >
              {{ item.isActive ? 'Active' : 'Inactive' }}
            </span>
          </td>
          <td class="px-4 py-3">
            <div class="flex items-center gap-2">
              <button
                v-if="hasPermission('group-line.update')"
                type="button"
                class="rounded-lg bg-slate-100 p-1.5 text-[#01ADEF] transition-colors hover:bg-slate-200"
                aria-label="Edit"
                @click="emit('edit', item)"
              >
                <Pencil class="h-4 w-4" />
              </button>
              <button
                v-if="hasPermission('group-line.delete')"
                type="button"
                class="rounded-lg bg-red-50 p-1.5 text-red-500 transition-colors hover:bg-red-100"
                aria-label="Delete"
                @click="emit('delete', item)"
              >
                <Trash2 class="h-4 w-4" />
              </button>
            </div>
          </td>
        </tr>
      </template>
    </UiBaseTable>
  </UiBaseCard>
</template>
