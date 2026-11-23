export interface GroupLine {
  id: string
  name: string
  /** CSS hex, e.g. "#22C55E" — the fill of the block drawn on the map. */
  color: string
  isActive: boolean
  /** Warehouse + Production Locations currently in this group. */
  locationCount: number
  createdAt: string
  updatedAt: string
  deletedAt: string | null
}

export interface CreateGroupLineInput {
  name: string
  color?: string
  isActive?: boolean
}

export type UpdateGroupLineInput = Partial<CreateGroupLineInput>

export type GroupLineSortBy = 'name' | 'createdAt'
export type GroupLineSortOrder = 'asc' | 'desc'

export interface GroupLineQuery {
  page?: number
  limit?: number
  search?: string
  sortBy?: GroupLineSortBy
  sortOrder?: GroupLineSortOrder
}

export interface GroupLineListMeta {
  total: number
  page: number
  limit: number
  totalPages: number
}

export interface GroupLineListResult {
  items: GroupLine[]
  meta: GroupLineListMeta
}

/** What a delete actually did — its locations are released, not deleted. */
export interface DeleteGroupLineResult {
  releasedLocations: number
}
