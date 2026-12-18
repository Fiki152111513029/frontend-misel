import {
  lookupCustomTask as lookupCustomTaskSvc,
  releaseCustomTask as releaseCustomTaskSvc,
} from '~/services/custom-task.service'
import { ApiError } from '~/types/api'
import { cancelCustomTaskRun as cancelCustomTaskRunSvc } from '~/services/custom-task.service'
import type { CustomTaskRunQuery } from '~/types/custom-task'

export function useCustomTasks() {
  const toast = useToast()

  async function lookupCustomTask(code: string) {
    try {
      return await lookupCustomTaskSvc(code)
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Failed to look up that code')
      return null
    }
  }

  async function releaseCustomTask(code: string) {
    try {
      return await releaseCustomTaskSvc(code)
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Failed to submit the task')
      return null
    }
  }

  // The scan page's own cancel: it has the run id from the release it just
  // made, so it talks to the endpoint directly rather than going through
  // useCustomTaskRuns(), whose cancel also reloads the history list this
  // page never shows.
  async function cancelReleasedTask(runId: string) {
    try {
      const run = await cancelCustomTaskRunSvc(runId)
      toast.success(`Custom task ${run.code} cancelled`)
      return true
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Failed to cancel that task')
      return false
    }
  }

  return { lookupCustomTask, releaseCustomTask, cancelReleasedTask }
}

/**
 * One history page's worth of behaviour: load, poll, cancel.
 *
 * Shared by All Tasks > Task Custom and All Tasks > Task Manual, which
 * differ only in which store they read — the two lists come from
 * different endpoints behind different permissions, but everything a page
 * does with them is the same.
 */
function useRunsList(
  store: ReturnType<typeof useCustomTaskRunsStore>,
  noun: string,
) {
  const toast = useToast()

  async function fetchRuns(query?: Partial<CustomTaskRunQuery>) {
    if (query) store.setFilters(query)
    try {
      await store.loadRuns()
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : `Failed to load ${noun}`)
    }
  }

  // The background poll: same request, but it leaves the table showing what
  // it already has and stays quiet on failure. A toast every few seconds
  // while the backend is briefly unreachable would be worse than the stale
  // rows it is warning about — the next tick recovers on its own.
  async function refreshRuns() {
    try {
      await store.loadRuns({ silent: true })
    } catch {
      // Non-fatal — this tick keeps the previous rows.
    }
  }

  // One endpoint for both kinds: a Manual Task run is a row in the same
  // table, and cancelling is the same act. It answers to
  // custom-task.update either way, which is why the button on both pages
  // is hidden without it.
  async function cancelRun(id: string) {
    try {
      const run = await cancelCustomTaskRunSvc(id)
      toast.success(`Task ${run.orderId} cancelled`)
      await fetchRuns()
      return true
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Failed to cancel that task')
      return false
    }
  }

  return {
    items: computed(() => store.items),
    meta: computed(() => store.meta),
    loading: computed(() => store.loading),
    filters: computed(() => store.filters),
    fetchRuns,
    refreshRuns,
    cancelRun,
    setFilters: store.setFilters,
  }
}

// The All Tasks > Task Custom history. Polled by that page so a task that
// is still running updates its status without a manual refresh.
export function useCustomTaskRuns() {
  return useRunsList(useCustomTaskRunsStore(), 'custom tasks')
}

// The All Tasks > Task Manual history — same page, hand-built routes.
export function useManualTaskRuns() {
  return useRunsList(useManualTaskRunsStore(), 'manual tasks')
}
