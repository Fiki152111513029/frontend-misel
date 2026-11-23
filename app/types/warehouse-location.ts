export interface WarehouseLocation {
  id: string
  name: string
  iRaypleLocationCode: string
  isActive: boolean
  /** Which Group Line draws this location on the map; null for none. */
  groupLineId: string | null
  /** Resolved alongside the row so the table can show name and colour. */
  groupLine: { id: string, name: string, color: string } | null
  createdAt: string
  updatedAt: string
  deletedAt: string | null
}

export interface CreateWarehouseLocationInput {
  name: string
  iRaypleLocationCode: string
  isActive?: boolean
  /** null takes it out of its group; omitted leaves it unchanged. */
  groupLineId?: string | null
}

export type UpdateWarehouseLocationInput = Partial<CreateWarehouseLocationInput>

export type WarehouseLocationSortBy = 'name' | 'createdAt'
export type WarehouseLocationSortOrder = 'asc' | 'desc'

export interface WarehouseLocationQuery {
  page?: number
  limit?: number
  search?: string
  sortBy?: WarehouseLocationSortBy
  sortOrder?: WarehouseLocationSortOrder
}

export interface WarehouseLocationListMeta {
  total: number
  page: number
  limit: number
  totalPages: number
}

/** What a bulk delete actually did. See the backend use-case for why it reports rather than refuses. */
export interface BulkDeleteWarehouseLocationsResult {
  deleted: number
  /** Ids that matched nothing — already deleted, or never there. */
  missing: number
}

export interface WarehouseLocationListResult {
  items: WarehouseLocation[]
  meta: WarehouseLocationListMeta
}
