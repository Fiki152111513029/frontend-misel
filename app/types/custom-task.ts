import type { RouteOption } from '~/types/control-task'

// What a scanned code resolves to: exactly the RCS task order that would be
// sent, so the confirmation screen and the submit cannot disagree.
export interface CustomTaskPreview {
  /** Null for a Manual Task: the route was typed, not registered. */
  controlTaskId: string | null
  code: string
  name: string
  route: string[]
  taskPath: string
  modelProcessCode: string
  fromSystem: string
  priority: number
}

/** A process a Manual Task can be run under. */
export interface ManualTaskProcess {
  id: string
  name: string
  fromSystem: string
}

/**
 * What the Manual Task form is filled in from.
 *
 * Served by one endpoint under the Manual Task permission rather than
 * read from the Control Task and Model Code Process pages, so sending a
 * manual task does not require the rights to edit either catalogue.
 */
export interface ManualTaskOptions {
  production: RouteOption[]
  warehouse: RouteOption[]
  modelCodeProcesses: ManualTaskProcess[]
  /**
   * The AMRs free to take a task right now.
   *
   * Only idle ones: a busy robot is a choice RCS would have to refuse or
   * queue behind what it is already doing. Read live from telemetry on
   * every load, so the list is as fresh as the page.
   */
  robots: ManualTaskRobot[]
}

/** An AMR the operator may hand a Manual Task to. */
export interface ManualTaskRobot {
  id: string
  name: string
  /** As RCS words it — "Idle", "Initializing", and so on. */
  status: string | null
  battery: number | null
}

/** One shelf moved: collected at `start`, put down at `end`. */
export interface ManualTaskRoute {
  start: string
  end: string
}

export interface ReleaseManualTaskInput {
  routes: ManualTaskRoute[]
  modelCodeProcessId: string
  /**
   * Run it on this AMR. Left out, RCS picks one — which is what every
   * registered Control Task does.
   */
  robotId?: string
}

/** A Manual Task still on the floor — one row of the Task Management table. */
export interface ActiveManualTask {
  id: string
  orderId: string
  /** Every leg of the whole journey, however many shelves it moves. */
  taskPath: string
  status: CustomTaskRun['status']
  /** Null until RCS assigns one; everything that acts on a robot waits. */
  robot: { id: string, name: string } | null
  /** Set while parked waiting for a bin — it has not reached RCS at all. */
  waitingForBinAt: string | null
  waitingForCode: string | null
  createdAt: string
}

/** One entry in the Custom Task picker — a task registered to this operator. */
export interface MyControlTask {
  id: string
  code: string
  name: string
  /** Heading it is listed under. Null means the "Other" section. */
  groupName: string | null
  /** Button colour as #RRGGBB. Null falls back to the page's default blue. */
  colorCode: string | null
  /**
   * Colour of the group heading as #RRGGBB. Repeated on every task in the
   * group — the picker uses the first one it finds — because a group is
   * only a shared `groupName` string, with no row of its own to carry it.
   */
  groupColor: string | null
  /**
   * Whether this task's group also shows the four line-status buttons.
   * Repeated on every task in the group for the same reason as
   * groupColor; the picker shows them if any one member says so.
   */
  lineStatusEnabled: boolean
  /**
   * What this group's four buttons say. Null on all four means the group
   * never set its own and uses the App Settings wording. Repeated across
   * the group like groupColor; the picker takes the first filled in.
   */
  lineLabelRunningLh: string | null
  lineLabelRunningRh: string | null
  lineLabelChangeLh: string | null
  lineLabelChangeRh: string | null
  route: string[]
  modelProcessCode: string
}

export interface ReleasedCustomTask extends CustomTaskPreview {
  /** The code followed by %Y%m%d%H%M%S — what RCS and the webhooks call it. */
  orderId: string
  /**
   * The history row this release created, so the scan page can cancel it
   * on the spot. Null if the row could not be saved — the task is running
   * either way, there is just nothing to cancel through.
   */
  runId: string | null
  /** Null when the task was held rather than sent — see `queued`. */
  releasedAt: string | null
  /**
   * The pickup rack was empty, so nothing went to RCS. The task is parked
   * and the server dispatches it on its own once that rack is filled.
   */
  queued: boolean
  /** Which rack it is waiting on. Null unless `queued`. */
  waitingForCode: string | null
  /**
   * Which end is blocking: 'pickup' waits for that rack to be filled,
   * 'drop' waits for the slot to be cleared. Null unless `queued`.
   */
  waitingFor: 'pickup' | 'drop' | null
}

// One Custom Task actually dispatched to RCS — the All Tasks > Custom Tasks
// history. The Control Task fields are a snapshot taken at release time, so
// they keep describing what was sent even if that Control Task is later
// edited or deleted.
export interface CustomTaskRun {
  id: string
  orderId: string
  controlTaskId: string | null
  code: string
  name: string
  taskPath: string
  modelProcessCode: string
  status: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'FAILED'
  /** Set when an operator cancelled it; `status` is FAILED alongside this. */
  cancelledAt: string | null
  /**
   * Set while the run is parked waiting for its pickup rack to be filled.
   * `status` stays PENDING, so this is what tells a queued task apart from
   * one RCS has simply not started yet.
   */
  waitingForBinAt: string | null
  waitingForCode: string | null
  /** '2' = waiting for a rack to fill, '0' = waiting for a slot to clear. */
  waitingForStatus: string | null
  robot: { id: string, name: string } | null
  operator: { id: string, fullName: string }
  createdAt: string
  updatedAt: string
}

export type CustomTaskRunSortBy = 'createdAt' | 'code' | 'name'
export type CustomTaskRunSortOrder = 'asc' | 'desc'

export interface CustomTaskRunQuery {
  page?: number
  limit?: number
  search?: string
  status?: CustomTaskRun['status']
  /** Single calendar day, YYYY-MM-DD. */
  date?: string
  sortBy?: CustomTaskRunSortBy
  sortOrder?: CustomTaskRunSortOrder
}

export interface CustomTaskRunListMeta {
  page: number
  limit: number
  total: number
  totalPages: number
}

export interface CustomTaskRunListResult {
  items: CustomTaskRun[]
  meta: CustomTaskRunListMeta
}
