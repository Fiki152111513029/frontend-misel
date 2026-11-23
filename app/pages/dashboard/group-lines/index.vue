<script setup lang="ts">
import { Plus } from 'lucide-vue-next'
import type { GroupLineSortKey } from '~/components/group-lines/Table.vue'
import type { CreateGroupLineInput, GroupLine } from '~/types/group-line'

definePageMeta({ layout: 'dashboard' })
useHead({ title: 'Group Lines — YAZAKI' })

const SERVER_SORT_KEYS = ['name', 'createdAt'] as const

const { hasPermission } = useAuth()
const {
  items,
  meta,
  loading,
  filters,
  fetchGroupLines,
  createGroupLine,
  updateGroupLine,
  deleteGroupLine,
  setFilters,
} = useGroupLines()

// Colour, Locations and Status aren't sortable server-side, so those
// columns sort client-side over the loaded page only — same tradeoff the
// other master-data pages make.
const clientSort = ref<{ key: GroupLineSortKey, order: 'asc' | 'desc' } | null>(null)

const CLIENT_SORT_ACCESSORS: Record<string, (item: GroupLine) => string | number> = {
  color: item => item.color.toLowerCase(),
  locationCount: item => item.locationCount,
  status: item => (item.isActive ? 1 : 0),
}

const sortedItems = computed(() => {
  if (!clientSort.value) return items.value
  const { key, order } = clientSort.value
  const accessor = CLIENT_SORT_ACCESSORS[key]
  if (!accessor) return items.value
  return [...items.value].sort((a, b) => {
    const av = accessor(a)
    const bv = accessor(b)
    if (av < bv) return order === 'asc' ? -1 : 1
    if (av > bv) return order === 'asc' ? 1 : -1
    return 0
  })
})

const showFormDialog = ref(false)
const showDeleteDialog = ref(false)
const editingGroupLine = ref<GroupLine | null>(null)
const deletingGroupLine = ref<GroupLine | null>(null)
const submitting = ref(false)
const deleting = ref(false)

onMounted(() => {
  fetchGroupLines()
})

function openCreate() {
  editingGroupLine.value = null
  showFormDialog.value = true
}

function openEdit(groupLine: GroupLine) {
  editingGroupLine.value = groupLine
  showFormDialog.value = true
}

function openDelete(groupLine: GroupLine) {
  deletingGroupLine.value = groupLine
  showDeleteDialog.value = true
}

async function handleFormSubmit(input: CreateGroupLineInput) {
  submitting.value = true
  const ok = editingGroupLine.value
    ? await updateGroupLine(editingGroupLine.value.id, input)
    : await createGroupLine(input)
  submitting.value = false
  if (ok) showFormDialog.value = false
}

async function handleDeleteConfirm() {
  if (!deletingGroupLine.value) return
  deleting.value = true
  const ok = await deleteGroupLine(deletingGroupLine.value.id)
  deleting.value = false
  if (ok) showDeleteDialog.value = false
}

function handleFilterChange(patch: Partial<typeof filters.value>) {
  setFilters({ ...patch, page: 1 })
  fetchGroupLines()
}

function handleSort(patch: { sortBy: GroupLineSortKey, sortOrder: 'asc' | 'desc' }) {
  if ((SERVER_SORT_KEYS as readonly string[]).includes(patch.sortBy)) {
    clientSort.value = null
    handleFilterChange(patch as Partial<typeof filters.value>)
  } else {
    clientSort.value = patch
  }
}

function goToPage(page: number) {
  setFilters({ page })
  fetchGroupLines()
}

function handleLimitChange(limit: number) {
  setFilters({ limit, page: 1 })
  fetchGroupLines()
}
</script>

<template>
  <div class="animate-fade-in">
    <div class="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h1 class="text-2xl font-extrabold text-[#0F1F52]">Group Lines</h1>
        <p class="font-medium mt-1 text-sm text-slate-500">
          Group Warehouse and Production Locations into one labelled block on the Factory Map
        </p>
      </div>

      <button
        v-if="hasPermission('group-line.create')"
        type="button"
        class="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#2F6FED] to-[#1D4FD8] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:from-[#2660D9] hover:to-[#173FB0]"
        @click="openCreate"
      >
        <Plus class="h-4 w-4" />
        Add Group Line
      </button>
    </div>

    <div class="mb-4 flex flex-wrap items-center gap-3">
      <GroupLinesFilter :filters="filters" @change="handleFilterChange" />
    </div>

    <GroupLinesTable
      :items="sortedItems"
      :loading="loading"
      :sort-by="clientSort?.key ?? filters.sortBy"
      :sort-order="clientSort?.order ?? filters.sortOrder"
      @edit="openEdit"
      @delete="openDelete"
      @sort="handleSort"
    />

    <UiBasePagination
      class="mt-4"
      :page="meta.page"
      :total-pages="meta.totalPages"
      :total="meta.total"
      :limit="meta.limit"
      item-label="group lines"
      @update:page="goToPage"
      @update:limit="handleLimitChange"
    />

    <GroupLinesFormDialog
      v-model="showFormDialog"
      :group-line="editingGroupLine"
      :submitting="submitting"
      @submit="handleFormSubmit"
      @cancel="showFormDialog = false"
    />

    <GroupLinesDeleteDialog
      v-model="showDeleteDialog"
      :group-line="deletingGroupLine"
      :deleting="deleting"
      @confirm="handleDeleteConfirm"
      @cancel="showDeleteDialog = false"
    />
  </div>
</template>
