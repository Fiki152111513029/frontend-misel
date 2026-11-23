import type {
  CreateGroupLineInput,
  DeleteGroupLineResult,
  GroupLine,
  GroupLineListResult,
  GroupLineQuery,
  UpdateGroupLineInput,
} from '~/types/group-line'

export async function fetchGroupLines(
  query: GroupLineQuery = {},
): Promise<GroupLineListResult> {
  const { $http } = useNuxtApp()
  return (await $http.get('/group-lines', { params: query })) as GroupLineListResult
}

export async function fetchGroupLine(id: string): Promise<GroupLine> {
  const { $http } = useNuxtApp()
  return (await $http.get(`/group-lines/${id}`)) as GroupLine
}

export async function createGroupLine(
  input: CreateGroupLineInput,
): Promise<GroupLine> {
  const { $http } = useNuxtApp()
  return (await $http.post('/group-lines', input)) as GroupLine
}

export async function updateGroupLine(
  id: string,
  input: UpdateGroupLineInput,
): Promise<GroupLine> {
  const { $http } = useNuxtApp()
  return (await $http.put(`/group-lines/${id}`, input)) as GroupLine
}

export async function deleteGroupLine(
  id: string,
): Promise<DeleteGroupLineResult> {
  const { $http } = useNuxtApp()
  return (await $http.delete(`/group-lines/${id}`)) as DeleteGroupLineResult
}
