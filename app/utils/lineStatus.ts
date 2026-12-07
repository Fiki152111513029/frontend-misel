import type { LineStatusKind } from '~/types/line-status'

/**
 * The four presses, in the order they appear at the foot of a group.
 *
 * Running before Ganti, LH before RH — the same reading order as the
 * buttons on the line's own panel, so an operator reaching for one does
 * not have to hunt.
 */
export const LINE_STATUS_KINDS: LineStatusKind[] = [
  'RUNNING_LH',
  'RUNNING_RH',
  'CHANGE_LH',
  'CHANGE_RH',
]

/**
 * Which side of the harness the press is about.
 *
 * Colour is driven off this rather than off the kind, because the side is
 * the thing the floor reads from a distance: every LH button is blue and
 * every RH button red, whether it is a status or a request.
 */
export function lineStatusSide(kind: LineStatusKind): 'LH' | 'RH' {
  return kind.endsWith('_LH') ? 'LH' : 'RH'
}

const SIDE_COLOR: Record<'LH' | 'RH', string> = {
  LH: '#01ADEF',
  RH: '#ED1C24',
}

export function lineStatusColor(kind: LineStatusKind): string {
  return SIDE_COLOR[lineStatusSide(kind)]
}

/**
 * What each button says, as the admin has set it in App Settings.
 *
 * One entry per button rather than one per side, so renaming the request
 * button does not drag the running button along with it. Passed in rather
 * than read here, because this file is a plain helper with no access to
 * the settings store.
 */
export type LineStatusLabels = Record<LineStatusKind, string>

/**
 * The four wording columns a control task carries, as the API sends them.
 *
 * Null means "say whatever App Settings says". Every task in a group
 * carries its own copy, because a group is only a shared `groupName`
 * string with no row of its own to hang anything off.
 */
export interface LineLabelOverrides {
  lineLabelRunningLh: string | null
  lineLabelRunningRh: string | null
  lineLabelChangeLh: string | null
  lineLabelChangeRh: string | null
}

const OVERRIDE_FIELD: Record<LineStatusKind, keyof LineLabelOverrides> = {
  RUNNING_LH: 'lineLabelRunningLh',
  RUNNING_RH: 'lineLabelRunningRh',
  CHANGE_LH: 'lineLabelChangeLh',
  CHANGE_RH: 'lineLabelChangeRh',
}

/**
 * What one group's four buttons say.
 *
 * First member that filled a column in wins, exactly how the picker
 * resolves the group's heading colour: the value is repeated across the
 * group, so a member left blank must not blank out what another member
 * already set. Nothing set anywhere falls back to `defaults`, which is
 * the App Settings wording.
 *
 * Mirrors resolveLineLabel on the server, which answers the same question
 * for the Checking Area board — the board has no task list to read, so it
 * is told the answer rather than working it out.
 */
export function resolveLineLabels(
  tasksInGroup: LineLabelOverrides[],
  defaults: LineStatusLabels,
): LineStatusLabels {
  const labels = { ...defaults }
  for (const kind of LINE_STATUS_KINDS) {
    const override = tasksInGroup
      .map(task => task[OVERRIDE_FIELD[kind]]?.trim())
      .find(value => !!value)
    if (override) labels[kind] = override
  }
  return labels
}

/**
 * What the button says in Custom Task.
 *
 * No line name in it: the group heading directly above already says which
 * line this is, and repeating it costs a third line of wrapped text on a
 * phone where the buttons sit two to a row.
 */
export function lineStatusButtonLabel(
  kind: LineStatusKind,
  labels: LineStatusLabels,
): string {
  return labels[kind]
}


/**
 * Whether the warehouse has to go and do something about it.
 *
 * Only the Ganti requests: "we are running LH" is the line telling the
 * board where it stands, and ringing for that would train the floor to
 * ignore the sound by the end of the first shift.
 */
export function isLineStatusActionable(kind: LineStatusKind): boolean {
  return kind === 'CHANGE_LH' || kind === 'CHANGE_RH'
}
