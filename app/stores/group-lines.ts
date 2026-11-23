import * as groupLineService from '~/services/group-line.service'
import { ApiError } from '~/types/api'
import type {
  CreateGroupLineInput,
  GroupLine,
  GroupLineListMeta,
  GroupLineQuery,
  UpdateGroupLineInput,
} from '~/types/group-line'

export const useGroupLinesStore = defineStore('group-lines', () => {
  const items = ref<GroupLine[]>([])
  const meta = ref<GroupLineListMeta>({ total: 0, page: 1, limit: 10, totalPages: 0 })
  const loading = ref(false)
  const error = ref<string | null>(null)
  const filters = ref<GroupLineQuery>({
    page: 1,
    limit: 10,
    search: '',
    sortBy: 'name',
    sortOrder: 'asc',
  })

  async function loadGroupLines() {
    loading.value = true
    error.value = null
    try {
      const result = await groupLineService.fetchGroupLines(filters.value)
      items.value = result.items
      meta.value = result.meta
    } catch (e) {
      error.value = e instanceof ApiError ? e.message : 'Failed to load group lines'
      throw e
    } finally {
      loading.value = false
    }
  }

  async function addGroupLine(input: CreateGroupLineInput) {
    return groupLineService.createGroupLine(input)
  }

  async function editGroupLine(id: string, input: UpdateGroupLineInput) {
    return groupLineService.updateGroupLine(id, input)
  }

  async function removeGroupLine(id: string) {
    return groupLineService.deleteGroupLine(id)
  }

  function setFilters(patch: Partial<GroupLineQuery>) {
    filters.value = { ...filters.value, ...patch }
  }

  return {
    items,
    meta,
    loading,
    error,
    filters,
    loadGroupLines,
    addGroupLine,
    editGroupLine,
    removeGroupLine,
    setFilters,
  }
})
