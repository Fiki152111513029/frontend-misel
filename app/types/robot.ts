export interface Robot {
  id: string
  name: string
  amrDeviceSerialNo: string
  amrDeviceNo: string
  areaId: number
  /** Live value from the AMR telemetry API, null if the device isn't reporting */
  speed: number | null
  /** Live value from the AMR telemetry API, null if the device isn't reporting */
  battery: number | null
  /** Live value from the AMR telemetry API, null if the device isn't reporting */
  state: string | null
  /** Live value from the AMR telemetry API, null if the device isn't reporting */
  lastUpdate: string | null
  /** Live location code from the AMR telemetry API (same vocabulary as ChargerArea/ParkingArea's iRaypleLocationCode, e.g. "L3CPA"), null if not reporting */
  position: string | null
  /** Live map x/y from the AMR telemetry API (same coordinate space as Factory Map topology), null if not reporting */
  positionX: number | null
  /** Live map x/y from the AMR telemetry API (same coordinate space as Factory Map topology), null if not reporting */
  positionY: number | null
  /** Raw "payLoad" from the AMR telemetry API — "0.0" (idle) or "1.0" (carrying something); never distinguishes what's being carried. Null if not reporting. */
  payload: string | null
  /** Live heading from the AMR telemetry API (raw field is misspelled "oritation" upstream, fixed on the backend) — degrees x1000 (e.g. 180000 = 180°), null if not reporting */
  orientation: number | null
  isActive: boolean
  createdAt: string
  updatedAt: string
  deletedAt: string | null
}

export interface CreateRobotInput {
  name: string
  amrDeviceSerialNo: string
  amrDeviceNo: string
  areaId: number
  isActive?: boolean
}

export type UpdateRobotInput = Partial<CreateRobotInput>

export type RobotSortBy = 'name' | 'createdAt'
export type RobotSortOrder = 'asc' | 'desc'

export interface RobotQuery {
  page?: number
  limit?: number
  search?: string
  sortBy?: RobotSortBy
  sortOrder?: RobotSortOrder
}

export interface RobotListMeta {
  total: number
  page: number
  limit: number
  totalPages: number
}

export interface RobotListResult {
  items: Robot[]
  meta: RobotListMeta
}

export interface RobotActivityLog {
  id: string
  robotId: string | null
  deviceCode: string
  deviceName: string
  speed: number | null
  battery: number | null
  status: number | null
  state: string | null
  position: string | null
  payload: string | null
  orientation: number | null
  recordedAt: string
}

export interface RobotActivityQuery {
  page?: number
  limit?: number
  startDate?: string
  endDate?: string
}

export interface RobotActivityListMeta {
  total: number
  page: number
  limit: number
  totalPages: number
}

export interface RobotActivityResult {
  robot: { id: string, name: string }
  items: RobotActivityLog[]
  meta: RobotActivityListMeta
}

export interface RobotSystemStatus {
  online: boolean
  checkedAt: string
}

export interface FleetStatusRow {
  unitId: string
  /** The robot's own name, as set on the Robots page. */
  name: string
  status: string | null
  /** Resolved from the robot's active task's subTaskSeq — null if it has no mission right now. */
  mission: string | null
  load: string | null
  battery: number | null
}

export type RobotStatusMonthlyMode = 'AVERAGE' | 'TOTAL'

export interface RobotStatusSummaryRow {
  robotId: string
  robotName: string
  runningMinutes: number
  idleMinutes: number
  chargingMinutes: number
  // Independent of the three above — total minutes this robot had an
  // active alarm within the window (a robot can be simultaneously "Idle"
  // and in an active alarm).
  alarmMinutes: number
}

// Per-robot task counts behind the Fleet Overview tiles. PENDING is folded
// into inProgress server-side — the tiles have no "not started" column.
export interface RobotTaskSummaryRow {
  robotId: string
  robotName: string
  unitId: string
  total: number
  completed: number
  inProgress: number
  failed: number
  cancelled: number
  /** Minutes under an active alarm over the same window — the AMR Performance chart's Alarm series. */
  alarmMinutes: number
}
