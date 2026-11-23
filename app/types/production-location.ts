export interface ProductionLocation {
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

export interface CreateProductionLocationInput {
  name: string
  iRaypleLocationCode: string
  isActive?: boolean
  /** null takes it out of its group; omitted leaves it unchanged. */
  groupLineId?: string | null
}

export type UpdateProductionLocationInput = Partial<CreateProductionLocationInput>

export type ProductionLocationSortBy = 'name' | 'createdAt'
export type ProductionLocationSortOrder = 'asc' | 'desc'

export interface ProductionLocationQuery {
  page?: number
  limit?: number
  search?: string
  sortBy?: ProductionLocationSortBy
  sortOrder?: ProductionLocationSortOrder
}

export interface ProductionLocationListMeta {
  total: number
  page: number
  limit: number
  totalPages: number
}

/** What a bulk delete actually did. See the backend use-case for why it reports rather than refuses. */
export interface BulkDeleteProductionLocationsResult {
  deleted: number
  /** Ids that matched nothing — already deleted, or never there. */
  missing: number
}

export interface ProductionLocationListResult {
  items: ProductionLocation[]
  meta: ProductionLocationListMeta
}
