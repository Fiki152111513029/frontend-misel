import { ApiError } from '~/types/api'
import type {
  CreateGroupLineInput,
  GroupLineQuery,
  UpdateGroupLineInput,
} from '~/types/group-line'

export function useGroupLines() {
  const store = useGroupLinesStore()
  const toast = useToast()

  async function fetchGroupLines(query?: Partial<GroupLineQuery>) {
    if (query) store.setFilters(query)
    try {
      await store.loadGroupLines()
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Failed to load group lines')
    }
  }

  async function createGroupLine(input: CreateGroupLineInput) {
    try {
      await store.addGroupLine(input)
      toast.success('Group Line created successfully')
      await fetchGroupLines()
      return true
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Failed to create group line')
      return false
    }
  }

  async function updateGroupLine(id: string, input: UpdateGroupLineInput) {
    try {
      await store.editGroupLine(id, input)
      toast.success('Group Line updated successfully')
      await fetchGroupLines()
      return true
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Failed to update group line')
      return false
    }
  }

  async function deleteGroupLine(id: string) {
    try {
      const result = await store.removeGroupLine(id)
      // The count comes from the server. Saying so matters: the locations
      // are released, not deleted, and someone watching the map needs to
      // know that many blocks just disappeared on purpose.
      toast.success(
        result.releasedLocations > 0
          ? `Group Line deleted — ${result.releasedLocations} location(s) are no longer grouped`
          : 'Group Line deleted successfully',
      )
      await fetchGroupLines()
      return true
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Failed to delete group line')
      return false
    }
  }

  return {
    items: computed(() => store.items),
    meta: computed(() => store.meta),
    loading: computed(() => store.loading),
    filters: computed(() => store.filters),
    fetchGroupLines,
    createGroupLine,
    updateGroupLine,
    deleteGroupLine,
    setFilters: store.setFilters,
  }
}
