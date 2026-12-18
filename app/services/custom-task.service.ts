import type {
  ActiveManualTask,
  CustomTaskPreview,
  ManualTaskOptions,
  ReleaseManualTaskInput,
  CustomTaskRun,
  CustomTaskRunListResult,
  CustomTaskRunQuery,
  MyControlTask,
  ReleasedCustomTask,
} from '~/types/custom-task'

// Read-only: resolves the scanned QR value without sending anything to RCS.
/**
 * Control Tasks registered to the signed-in operator. The server scopes
 * this to the caller's own account — there is no user parameter, because
 * seeing someone else's list is exactly what the assignment prevents.
 */
export async function fetchMyControlTasks(): Promise<MyControlTask[]> {
  const { $http } = useNuxtApp()
  return (await $http.get('/custom-tasks/mine')) as MyControlTask[]
}

export async function lookupCustomTask(code: string): Promise<CustomTaskPreview> {
  const { $http } = useNuxtApp()
  return (await $http.get(
    `/custom-tasks/lookup/${encodeURIComponent(code)}`,
  )) as CustomTaskPreview
}

// The only call that actually reaches RCS (/ics/taskOrder/addTask).
export async function releaseCustomTask(code: string): Promise<ReleasedCustomTask> {
  const { $http } = useNuxtApp()
  return (await $http.post('/custom-tasks/release', { code })) as ReleasedCustomTask
}

/** The legs and processes the Manual Task form offers. */
export async function fetchManualTaskOptions(): Promise<ManualTaskOptions> {
  const { $http } = useNuxtApp()
  return (await $http.get('/custom-tasks/manual/options')) as ManualTaskOptions
}

/**
 * Sends a route the operator built by hand.
 *
 * Answers exactly as releaseCustomTask does, queued-for-a-bin case and
 * all: past the point where the route is settled the server runs the same
 * code for both, so the page can read the reply the same way.
 */
export async function releaseManualTask(
  input: ReleaseManualTaskInput,
): Promise<ReleasedCustomTask> {
  const { $http } = useNuxtApp()
  return (await $http.post('/custom-tasks/manual', input)) as ReleasedCustomTask
}

/** Manual Tasks still running — the table under the Manual Task form. */
export async function fetchActiveManualTasks(): Promise<ActiveManualTask[]> {
  const { $http } = useNuxtApp()
  return (await $http.get('/custom-tasks/manual/active')) as ActiveManualTask[]
}

// History of dispatched Custom Tasks, newest first — the All Tasks >
// Custom Tasks page.
export async function fetchCustomTaskRuns(
  query: CustomTaskRunQuery = {},
): Promise<CustomTaskRunListResult> {
  const { $http } = useNuxtApp()
  return (await $http.get('/custom-tasks/runs', {
    params: query,
  })) as CustomTaskRunListResult
}

// The same history narrowed to hand-built routes — the All Tasks > Task
// Manual page. A separate endpoint rather than a filter on the one above,
// because the two are behind different permissions: this one answers to
// manual-task.read.
export async function fetchManualTaskRuns(
  query: CustomTaskRunQuery = {},
): Promise<CustomTaskRunListResult> {
  const { $http } = useNuxtApp()
  return (await $http.get('/custom-tasks/manual/runs', {
    params: query,
  })) as CustomTaskRunListResult
}

// Marks a run cancelled in our own database. RCS has no cancel endpoint in
// this integration, so the robot itself is not stopped.
export async function cancelCustomTaskRun(id: string): Promise<CustomTaskRun> {
  const { $http } = useNuxtApp()
  return (await $http.patch(`/custom-tasks/runs/${id}/cancel`)) as CustomTaskRun
}
