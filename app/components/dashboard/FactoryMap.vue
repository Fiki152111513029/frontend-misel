<script setup lang="ts">
// `fill` lets the map stretch to whatever height its parent gives it,
// instead of the fixed dashboard-widget height below. The Live Map page
// uses it to fill the viewport; every existing embed leaves it off and is
// unaffected.
const props = withDefaults(
  defineProps<{
    fill?: boolean
    /**
     * Swap the red title strip for the light one.
     *
     * The Control Board puts its one dark band in a header bar of its own
     * and keeps every card below it light; the red strip there would be a
     * second, competing header on the biggest card of the five.
     */
    plainHeader?: boolean
  }>(),
  { fill: false, plainHeader: false },
)

import { Maximize, RotateCw, ZoomIn, ZoomOut } from 'lucide-vue-next'
import { fetchLocationCodes, fetchStockStatus } from '~/services/factory-map.service'
import {
  fetchRobotPositions,
  fetchRobots as fetchRobotsSvc,
} from '~/services/robot.service'
import { fetchActiveTrolleyActivitiesByRobot } from '~/services/trolley-activity.service'
import { fetchActiveAlarmDeviceNames } from '~/services/robot-alarm.service'
import type { Robot } from '~/types/robot'
import robotIdleSrc from '~/assets/images/robot/Idle.png'
import robotChargingSrc from '~/assets/images/robot/Charging.png'
import robotOfflineSrc from '~/assets/images/robot/Offline.png'
import robotPickupEmptySrc from '~/assets/images/robot/pickup-empty.png'
import robotPickupFullSrc from '~/assets/images/robot/pickup-full.png'
import chargerNodeSrc from '~/assets/images/location-node/charger-node.png'
import parkingNodeSrc from '~/assets/images/location-node/parkir-area.png'
import locationNodeSrc from '~/assets/images/location-node/node.png'
import locationNodeFullSrc from '~/assets/images/location-node/node-full.png'

interface ChargeCoorEntry {
  x: number
  y: number
}

interface TopologyData {
  width: number
  height: number
  xAttrMin: number
  yAttrMin: number
  allPath: number[][][]
  chargeCoor: Array<[string, ChargeCoorEntry]>
  nodeArr?: unknown[][]
  nodeKeys?: string[]
}

interface NamedNode {
  id: string
  x: number
  y: number
  content: string
  isCharger: boolean
  isParking: boolean
  // Live off RCS's own getStockStatus (see fetchStockStatus) — null if RCS
  // hasn't reported a status for this node's code (or it isn't a
  // Warehouse/Production Location at all, e.g. a Quarantine Area node).
  occupancyStatus: 'EMPTY' | 'FULL' | null
}

interface RobotMarker {
  id: string
  x: number
  y: number
  name: string
  amrDeviceSerialNo: string
  state: string | null
  battery: number | null
  payload: string | null
  orientation: number | null
  // Still active (unresolved) per the latest alarm event received for this
  // device — see loadActiveAlarms below. Stays true until RCS reports it
  // resolved, not just until the badge would otherwise look stale.
  hasActiveAlarm: boolean
}

interface ViewBox {
  x: number
  y: number
  w: number
  h: number
}

// Maps are managed via the Factory Maps CRUD (Dashboard sidebar) — each one
// has its own uploaded floor-plan image + topology JSON. This card just
// lists them and lets the operator switch between areas, like the "Map
// Display" dropdown in the RCS's own map viewer.
const { items: factoryMaps, fetchFactoryMaps } = useFactoryMaps()
const selectedMapId = ref<string | null>(null)
const selectedMap = computed(
  () => factoryMaps.value.find(m => m.id === selectedMapId.value) ?? null,
)

// Publish the selection so the Dashboard's other panels (AMR Fleet
// Real-time Status, Performance, AMR Performance) describe the same floor
// this map is showing, instead of the whole site.
const dashboardFilters = useDashboardFiltersStore()
watch(selectedMap, (map) => {
  if (map) dashboardFilters.setArea({ areaNumber: map.areaNumber, mapName: map.name })
}, { immediate: true })

const topology = ref<TopologyData | null>(null)
const loading = ref(true)
const loadError = ref(false)
const svgRef = ref<SVGSVGElement | null>(null)

// The RCS coordinate system is Y-up; SVG is Y-down, so every point's Y gets
// flipped to render right-side-up (matches background.jpg, whose top row is
// the map's max-Y edge per its ROS-style origin/resolution metadata).
function flipY(y: number) {
  return -y
}

// Breathing room around the fitted content, as a fraction of its longer
// side. Without it the outermost path sits on the edge of the frame and
// reads as cut off.
const FIT_MARGIN_RATIO = 0.03

/**
 * The view the map opens at, and the one "Reset view" returns to.
 *
 * Fitted to what is actually drawn, NOT to the canvas the topology
 * declares. RCS exports a canvas far larger than the floor it describes —
 * in the current export the paths fill 83% of its width but only 44% of its
 * height, so opening on the declared canvas put the map in the middle of a
 * screenful of nothing, at roughly half the size it could be.
 *
 * Falls back to the declared canvas when a file has no path points at all,
 * since there is then nothing to fit and an empty box would divide by zero
 * in the zoom maths below.
 */
const baseBox = computed<ViewBox | null>(() => {
  const topo = topology.value
  if (!topo) return null

  const canvas = {
    x: topo.xAttrMin,
    y: flipY(topo.yAttrMin + topo.height),
    w: topo.width,
    h: topo.height,
  }

  let minX = Infinity
  let maxX = -Infinity
  let minY = Infinity
  let maxY = -Infinity
  const include = (x: number, y: number) => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return
    if (x < minX) minX = x
    if (x > maxX) maxX = x
    if (y < minY) minY = y
    if (y > maxY) maxY = y
  }

  // Path points only. Every node sits on or beside a lane, so the lanes
  // bound the floor on their own and the margin above covers the offset.
  //
  // Deliberately not namedNodes: that list is filtered against location
  // codes fetched over the network, so the box would change shape once
  // that call landed and snatch back any pan the operator had already
  // made. The paths come from the topology file and never move.
  for (const path of topo.allPath ?? []) {
    for (const point of path) include(point[0] as number, flipY(point[1] as number))
  }

  if (!Number.isFinite(minX) || maxX <= minX || maxY <= minY) return canvas

  const margin = Math.max(maxX - minX, maxY - minY) * FIT_MARGIN_RATIO
  return {
    x: minX - margin,
    y: minY - margin,
    w: maxX - minX + margin * 2,
    h: maxY - minY + margin * 2,
  }
})

// Current pan/zoom window, in the same coordinate space as baseBox. Starts
// equal to baseBox (the whole map fitted to the container) and is mutated by
// the toolbar, wheel, and drag handlers below — the viewBox itself, not a
// CSS transform, so panning/zooming never distorts stroke widths.
const view = reactive<ViewBox>({ x: 0, y: 0, w: 1, h: 1 })
const rotation = ref(0)

function resetView() {
  const box = baseBox.value
  if (!box) return
  view.x = box.x
  view.y = box.y
  view.w = box.w
  view.h = box.h
  rotation.value = 0
}

watch(baseBox, (box) => {
  if (box) resetView()
})

const viewBoxAttr = computed(() => `${view.x} ${view.y} ${view.w} ${view.h}`)
const rotateOrigin = computed(() => `${view.x + view.w / 2} ${view.y + view.h / 2}`)

const imageBox = computed(() => {
  const topo = topology.value
  if (!topo) return null
  return {
    x: topo.xAttrMin,
    y: flipY(topo.yAttrMin + topo.height),
    width: topo.width,
    height: topo.height,
  }
})

function pathPoints(path: number[][]) {
  return path.map(([x, y]) => `${x},${flipY(y)}`).join(' ')
}

// Real location codes (Quarantine Areas, EXIM Locations, Empty Pallet
// Locations, Production Line Areas, Charger Areas, Parking Areas) — a
// topology node only gets a marker if its content exactly matches one of
// these, instead of every alphanumeric-looking node (which also includes
// internal ids like "BASE0000" that aren't real locations).
// chargerLocationCodes/parkingLocationCodes are the Charger Area/Parking
// Area subsets, used to pick their own icon over the generic one.
const locationCodes = ref<Set<string>>(new Set())
// Group Lines and which codes belong to each, straight off the same call
// that supplies locationCodes.
const groupLines = ref<{ id: string, name: string, color: string, codes: string[] }[]>([])
const chargerLocationCodes = ref<Set<string>>(new Set())
const parkingLocationCodes = ref<Set<string>>(new Set())
// Live Warehouse/Production Location occupancy, straight off RCS's own
// getStockStatus for the selected map's area — drives the full/empty-
// trolley icon on these nodes. A code only ever belongs to one side, so
// this is one merged lookup.
const locationOccupancyStatuses = ref<Map<string, 'EMPTY' | 'FULL'>>(new Map())

const namedNodes = computed<NamedNode[]>(() => {
  const topo = topology.value
  if (!topo?.nodeArr || !topo.nodeKeys) return []
  const xIdx = topo.nodeKeys.indexOf('x')
  const yIdx = topo.nodeKeys.indexOf('y')
  const contentIdx = topo.nodeKeys.indexOf('content')
  if (xIdx === -1 || yIdx === -1 || contentIdx === -1) return []

  return topo.nodeArr
    .map((node, index): NamedNode => {
      const content = String(node[contentIdx] ?? '')
      return {
        id: `node-${index}`,
        x: Number(node[xIdx]),
        y: Number(node[yIdx]),
        content,
        isCharger: chargerLocationCodes.value.has(content),
        isParking: parkingLocationCodes.value.has(content),
        occupancyStatus: locationOccupancyStatuses.value.get(content) ?? null,
      }
    })
    .filter(node => locationCodes.value.has(node.content))
})

// The nodes this map draws, published for the sibling panels that are keyed
// by location code rather than by areaId (Charger Status, Request Queue) —
// they show exactly what is on the map, nothing from another floor. Fires
// again as the topology and the location-code lookup finish loading, so the
// set converges rather than being read once too early.
watch([namedNodes, topology], () => {
  dashboardFilters.setMapLocationCodes(
    new Set(namedNodes.value.map(node => node.content)),
    topology.value !== null,
  )
}, { immediate: true })

// Charger/Parking take priority (distinct icons regardless of trolley
// occupancy). Only FULL gets its own icon — EMPTY and "no data from RCS
// yet" both just render the plain default marker.
function nodeImageSrc(node: NamedNode): string {
  if (node.isCharger) return chargerNodeSrc
  if (node.isParking) return parkingNodeSrc
  if (node.occupancyStatus === 'FULL') return locationNodeFullSrc
  return locationNodeSrc
}

const nodeIconSize = computed(() => {
  const topo = topology.value
  if (!topo) return 0
  return Math.max(topo.width, topo.height) / 120
})

/**
 * One translucent block per Group Line, sized to the nodes inside it.
 *
 * Derived from namedNodes rather than from the group's codes alone,
 * because only namedNodes knows where each code actually sits on this
 * map's topology. A group whose codes are all on another floor therefore
 * contributes nothing here, which is right — it has nothing to enclose.
 *
 * The box is padded by a node icon's width so the icons sit inside it
 * rather than on its edge, and the label is placed above the top edge.
 */
interface GroupBlock {
  id: string
  name: string
  color: string
  x: number
  y: number
  width: number
  height: number
  labelX: number
  labelY: number
}

/**
 * The SVG's own size in CSS pixels, tracked so a few things can be sized
 * in pixels rather than in map units.
 *
 * Everything inside a viewBox scales with zoom, which is right for the
 * floor itself — a rack is a fixed size in metres — but wrong for
 * labelling drawn on top of it. A name that scales is unreadable zoomed
 * out and oversized zoomed in.
 */
const svgSizePx = reactive({ w: 0, h: 0 })
let svgResizeObserver: ResizeObserver | null = null

watch(
  svgRef,
  (el) => {
    svgResizeObserver?.disconnect()
    svgResizeObserver = null
    if (!el) return
    svgResizeObserver = new ResizeObserver(([entry]) => {
      if (!entry) return
      svgSizePx.w = entry.contentRect.width
      svgSizePx.h = entry.contentRect.height
    })
    svgResizeObserver.observe(el)
  },
  { immediate: true },
)

onBeforeUnmount(() => {
  svgResizeObserver?.disconnect()
  svgResizeObserver = null
})

/**
 * How many map units one on-screen pixel covers right now.
 *
 * preserveAspectRatio is "meet", so the whole viewBox is fitted inside the
 * element and the scale is whichever axis is the tighter fit. Multiply a
 * pixel size by this and it keeps that pixel size at every zoom level.
 *
 * Zero until the first measurement lands; callers fall back to a
 * map-unit size for that one frame rather than collapsing to nothing.
 */
const unitsPerPx = computed(() => {
  if (svgSizePx.w <= 0 || svgSizePx.h <= 0) return 0
  return Math.max(view.w / svgSizePx.w, view.h / svgSizePx.h)
})

// Group block geometry, in on-screen pixels. These are the numbers to
// change if the blocks want to look heavier or lighter — they mean the
// same thing at every zoom level.
const GROUP_PAD_PX = 11
const GROUP_LABEL_PX = 14
const GROUP_LABEL_GAP_PX = 4
const GROUP_RADIUS_PX = 5
const GROUP_HALO_PX = 3
const GROUP_BORDER_PX = 1.5

/** Pixel size converted to map units, or a sane fallback before measuring. */
function px(value: number): number {
  const scale = unitsPerPx.value
  if (scale > 0) return value * scale
  // One frame at most, before the ResizeObserver reports. Sized off the
  // node icons so the block is visible rather than zero-width.
  return (value / 12) * nodeIconSize.value
}

const groupLabelFontSize = computed(() => px(GROUP_LABEL_PX))
const groupHaloWidth = computed(() => px(GROUP_HALO_PX))
const groupRadius = computed(() => px(GROUP_RADIUS_PX))

const groupBlocks = computed<GroupBlock[]>(() => {
  if (!topology.value || namedNodes.value.length === 0) return []

  // Built once per render rather than per group: with a dozen groups and
  // a few hundred nodes, scanning the node list per group is the kind of
  // quadratic that only shows up on the biggest floor.
  const nodesByCode = new Map<string, { x: number, y: number }>()
  for (const node of namedNodes.value) {
    nodesByCode.set(node.content, { x: node.x, y: flipY(node.y) })
  }

  // In map units, but derived from a pixel size — so the green margin
  // around the icons looks the same whether the operator is zoomed right
  // in or looking at the whole floor.
  const pad = px(GROUP_PAD_PX)
  const labelGap = px(GROUP_LABEL_GAP_PX)

  return groupLines.value.flatMap((group) => {
    let minX = Infinity
    let maxX = -Infinity
    let minY = Infinity
    let maxY = -Infinity
    let found = 0

    for (const code of group.codes) {
      const point = nodesByCode.get(code)
      if (!point) continue
      found += 1
      if (point.x < minX) minX = point.x
      if (point.x > maxX) maxX = point.x
      if (point.y < minY) minY = point.y
      if (point.y > maxY) maxY = point.y
    }

    // None of this group's codes are on this map.
    if (found === 0) return []

    const x = minX - pad
    const y = minY - pad
    return [{
      id: group.id,
      name: group.name,
      color: group.color,
      x,
      y,
      // A single-node group collapses to zero width/height without this,
      // which SVG renders as nothing at all.
      width: Math.max(maxX - minX + pad * 2, pad * 2),
      height: Math.max(maxY - minY + pad * 2, pad * 2),
      // Above the block, not inside it.
      //
      // Inside, the name had to fit in the padding strip between the top
      // edge and the first node, so it was squeezed against the border on
      // a tight group and collided with it. Out here the block stays as
      // small as its nodes allow and the name is sized for reading.
      labelX: x,
      labelY: y - labelGap,
    }]
  })
})

const hoveredNodeId = ref<string | null>(null)
const selectedNodeId = ref<string | null>(null)

const activeNode = computed(() => {
  const id = hoveredNodeId.value ?? selectedNodeId.value
  return namedNodes.value.find(node => node.id === id) ?? null
})

function toggleNodeSelection(node: NamedNode) {
  selectedNodeId.value = selectedNodeId.value === node.id ? null : node.id
}

function clearSelection() {
  selectedNodeId.value = null
}

// Live robot positions — plotted directly in the topology's own coordinate
// space (devicePostionRec from the AMR telemetry API), so the marker moves
// as the robot moves without any path-following logic of our own. Fetched
// via the plain service function (not the shared Robots-page store/composable)
// so this widget doesn't disturb that page's pagination state.
const liveRobots = ref<Robot[]>([])
/**
 * How often positions are asked for.
 *
 * Two a second. Fast enough that the gap between readings is shorter than
 * the eye's tolerance for a marker changing direction, and cheap enough
 * to be worth it: GET /robots/positions answers from the backend's
 * telemetry cache and never touches RCS, so this costs our own server a
 * map lookup and nothing else.
 *
 * Driving the map off a timer rather than off the socket is deliberate.
 * RCS reports in bursts — several robots in the same few milliseconds,
 * then a pause — and a tween aimed at targets that land irregularly
 * reads as a stutter however smoothly it interpolates. An even cadence is
 * what makes it look like travel.
 */
const ROBOT_POSITION_POLL_MS = 500

/**
 * How often the full robot list is re-read.
 *
 * Positions carry only what moves. Names, serials and which robots exist
 * at all come from here, and none of that changes on the timescale the
 * markers do — so it stays slow, and the heavier call stays rare.
 */
const ROBOT_ROSTER_POLL_MS = 20_000

/**
 * What the tween assumes the cadence is until it has measured one.
 *
 * RCS's own reporting rate, not the poll rate: since only readings that
 * actually moved reach the tween (see lastReadingById), the interval
 * being measured is the gap between real movements, which the backend
 * refreshes at roughly this rate. Seeding it with the 500ms poll instead
 * was worth about ten seconds of stutter at startup while the smoothed
 * average climbed from 500 to the truth.
 */
const ROBOT_UPDATE_FALLBACK_MS = 1000
// A tween shorter than this stutters; longer than this and a robot that
// genuinely stopped reporting would keep gliding long after.
const MIN_TWEEN_MS = 150
const MAX_TWEEN_MS = 3000
/**
 * The longest gap still counted as a cadence.
 *
 * Above this the pause is not how fast telemetry arrives — it is a robot
 * that stood parked, a tab that was in the background, or a dropped
 * connection. Folding one of those into the average would stretch every
 * later tween and leave the whole fleet crawling, so those samples are
 * thrown away and the last known cadence is kept instead.
 */
const MAX_CADENCE_SAMPLE_MS = 2500
// Smoothed rather than taken raw, so one late packet does not stretch the
// next tween and make the marker crawl.
const INTERVAL_SMOOTHING = 0.3
/**
 * How much longer than the measured cadence each tween runs.
 *
 * A tween exactly the length of the gap finishes at the very moment the
 * next reading lands, and any reading that is even slightly late leaves
 * the marker standing until it arrives. Overrunning means the tween is
 * always still in motion when it is retargeted, so the marker never
 * stops — at the cost of trailing the true position by a fraction of one
 * cadence, which is invisible next to a stutter.
 *
 * 1.4 was picked against a simulation of the real feed: at a one-second
 * reporting rate it holds the on-screen speed within 2% of the robot's
 * actual speed, and at two seconds — the case that read as teleporting —
 * within 10%, against 3.65x before.
 */
const TWEEN_OVERSHOOT = 1.4
let observedUpdateMs = ROBOT_UPDATE_FALLBACK_MS
/**
 * The last reading that actually said something new, per robot.
 *
 * The map is polled twice a second but RCS only reports a few times a
 * second, so a good share of those polls hand back the coordinates the
 * marker is already standing on. Feeding those to the tween was the
 * "teleport": every poll — new data or not — restarted the animation and
 * measured a 500ms interval, so the tween was sized for 500ms while real
 * movement arrived a second or more apart. The marker raced through its
 * segment, froze for the rest of the gap, then jumped when the next
 * reading landed.
 *
 * Comparing against this map means a repeated reading is dropped, the
 * measured interval is the interval between real movements, and the
 * tween is sized to span it — which is what makes the marker travel
 * instead of blink.
 */
interface RobotReading { x: number, y: number, orientation: number }
const lastReadingById = new Map<string, RobotReading>()

// Per robot, not one shared stamp.
//
// Readings arrive for every robot in one batch, so a single shared stamp
// measured a gap of roughly zero for every robot after the first. Those
// near-zero samples dragged the smoothed interval down — with three
// robots it settled near 220ms against real readings a second apart — so
// each tween finished in a quarter of the gap and the marker sat frozen
// for the rest of it. That stop-start is the stutter; keyed by id, every
// sample is a real interval.
const lastUpdateAtById = new Map<string, number>()
// Guards against overlapping fetches — if a request runs longer than the
// gap between signals (RCS telemetry has been observed to time out), skip
// rather than piling up concurrent requests.
let isLoadingLiveRobots = false

// CSS transitions retargeted on every poll were still visibly choppy —
// each poll boundary is a hard kink in the velocity (the marker was moving
// one direction/speed, then instantly has to head somewhere else), and
// with the real data landing only a couple of times a second there just
// aren't enough of those kinks close enough together to read as fluid.
// This instead tweens every robot's position/heading on every animation
// frame (60fps, independent of poll rate) between the last two real
// readings, which is what actually looks smooth regardless of how sparse
// or jittery the underlying telemetry is.
interface RobotAnimPoint { x: number, y: number, orientation: number }
interface RobotAnimState extends RobotAnimPoint {
  fromX: number
  fromY: number
  fromOrientation: number
  startTime: number
  duration: number
}

// Plain (non-reactive) bookkeeping map — mutated every poll and every
// animation frame, but it's an implementation detail of the tween, not app
// state, so it deliberately never triggers Vue's reactivity on its own.
const robotAnimStates = new Map<string, RobotAnimState>()
// The one thing the template actually reads — updated once per animation
// frame from robotAnimStates so the SVG re-renders at 60fps.
const renderedRobotPositions = ref<Map<string, RobotAnimPoint>>(new Map())

// A raw heading that wraps 350deg -> 10deg would otherwise tween the "long
// way" around (340deg of spin) instead of the real 20deg turn — this keeps
// a running, un-wrapped angle per robot so it always takes the shortest path.
function unwrapOrientation(id: string, rawThousandths: number): number {
  const rawDegrees = rawThousandths / 1000
  const previous = robotAnimStates.get(id)?.orientation
  if (previous === undefined) return rawDegrees
  const previousMod = ((previous % 360) + 360) % 360
  let delta = rawDegrees - previousMod
  if (delta > 180) delta -= 360
  else if (delta < -180) delta += 360
  return previous + delta
}

// Starts (or, if one's already in flight, smoothly retargets) the tween
// toward a robot's newly-fetched position/heading — retargeting starts
// from wherever the robot is *currently interpolated to be*, not from its
// last real reading, so a fresh update never causes a visible jump back.
/**
 * Tween just long enough to reach the next reading.
 *
 * Fixing this at a constant was the bug behind "the robot moves in slow
 * motion": readings arriving faster than the tween meant every update
 * restarted an animation that never got near its target, so the marker
 * advanced a fraction of each segment and fell steadily further behind.
 */
function tweenDuration(id: string, now: number) {
  const previous = lastUpdateAtById.get(id)
  if (previous !== undefined) {
    const gap = now - previous
    // Ignore absurd gaps (a parked robot, a backgrounded tab, a dropped
    // connection) rather than letting them poison the average.
    if (gap > 0 && gap < MAX_CADENCE_SAMPLE_MS) {
      observedUpdateMs
        = observedUpdateMs * (1 - INTERVAL_SMOOTHING) + gap * INTERVAL_SMOOTHING
    }
  }
  lastUpdateAtById.set(id, now)
  return Math.min(MAX_TWEEN_MS, Math.max(MIN_TWEEN_MS, observedUpdateMs * TWEEN_OVERSHOOT))
}

function retargetRobotAnimation(id: string, x: number, y: number, orientationRaw: number) {
  const now = performance.now()
  const existing = robotAnimStates.get(id)

  // Heading comes from the direction of travel, not from telemetry. RCS
  // never sends `oritation` on its AGV reports, so reading it always gave
  // 0 and the marker never turned. Facing the way it is actually moving
  // needs no extra data and is what the robot is really doing — the same
  // approach the original 3D scene used.
  let orientation = unwrapOrientation(id, orientationRaw)
  if (existing) {
    const dx = x - existing.x
    const dy = y - existing.y
    // Below this the robot is standing still, and the tiny coordinate
    // noise would otherwise spin the marker on the spot.
    if (Math.hypot(dx, dy) > 1) {
      const travelled = (Math.atan2(dy, dx) * 180) / Math.PI
      const previousMod = ((existing.orientation % 360) + 360) % 360
      let delta = travelled - previousMod
      if (delta > 180) delta -= 360
      else if (delta < -180) delta += 360
      orientation = existing.orientation + delta
    } else {
      orientation = existing.orientation
    }
  }

  let fromX = x
  let fromY = y
  let fromOrientation = orientation
  if (existing) {
    const t = Math.min(1, (now - existing.startTime) / existing.duration)
    fromX = existing.fromX + (existing.x - existing.fromX) * t
    fromY = existing.fromY + (existing.y - existing.fromY) * t
    fromOrientation = existing.fromOrientation + (existing.orientation - existing.fromOrientation) * t
  }
  robotAnimStates.set(id, {
    x,
    y,
    orientation,
    fromX,
    fromY,
    fromOrientation,
    startTime: now,
    duration: tweenDuration(id, now),
  })
}

let animationFrameHandle: number | null = null

function tickRobotAnimations() {
  const now = performance.now()
  const next = new Map<string, RobotAnimPoint>()
  for (const [id, state] of robotAnimStates) {
    const t = Math.min(1, (now - state.startTime) / state.duration)
    next.set(id, {
      x: state.fromX + (state.x - state.fromX) * t,
      y: state.fromY + (state.y - state.fromY) * t,
      orientation: state.fromOrientation + (state.orientation - state.fromOrientation) * t,
    })
  }
  renderedRobotPositions.value = next
  animationFrameHandle = requestAnimationFrame(tickRobotAnimations)
}

let robotPositionPollTimer: ReturnType<typeof setInterval> | null = null
let robotRosterPollTimer: ReturnType<typeof setInterval> | null = null
let isLoadingRobotPositions = false

async function loadRobotPositions() {
  // Overlapping requests would deliver out of order and hand the tween an
  // older reading as its newest target, which looks like the robot
  // jumping backwards.
  if (isLoadingRobotPositions) return
  // A hidden tab animates nothing, so polling it is traffic spent on
  // frames nobody sees. The first tick after it is shown again catches up
  // in one step.
  if (typeof document !== 'undefined' && document.hidden) return
  isLoadingRobotPositions = true
  try {
    const positions = await fetchRobotPositions()
    const byId = new Map(positions.map(position => [position.id, position]))
    for (const robot of liveRobots.value) {
      const next = byId.get(robot.id)
      if (!next) continue
      // State, battery and payload are copied every tick whatever the
      // coordinates did: a parked robot still charges, still picks up an
      // alarm, and the panels reading this list have to see that.
      robot.positionX = next.x
      robot.positionY = next.y
      robot.orientation = next.orientation
      robot.state = next.state
      robot.battery = next.battery
      robot.payload = next.payload

      // The tween, though, is only told about readings that moved —
      // see lastReadingById.
      const previous = lastReadingById.get(robot.id)
      if (
        previous !== undefined
        && previous.x === next.x
        && previous.y === next.y
        && previous.orientation === next.orientation
      ) continue
      lastReadingById.set(robot.id, { x: next.x, y: next.y, orientation: next.orientation })
      retargetRobotAnimation(robot.id, next.x, next.y, next.orientation)
    }
  } catch {
    // Non-fatal — markers keep tweening toward their last known target,
    // and the next tick half a second later tries again.
  } finally {
    isLoadingRobotPositions = false
  }
}

async function loadLiveRobots() {
  if (isLoadingLiveRobots) return
  isLoadingLiveRobots = true
  try {
    const result = await fetchRobotsSvc({ limit: 100 })
    liveRobots.value = result.items
    for (const robot of result.items) {
      // Only to place a robot the map has never drawn before. This read
      // runs every twenty seconds against a position poll twice a second,
      // so re-targeting from here would hand the tween a stale reading
      // and measure a twenty-second "cadence" off it.
      if (
        robot.positionX != null
        && robot.positionY != null
        && !robotAnimStates.has(robot.id)
      ) {
        retargetRobotAnimation(robot.id, robot.positionX, robot.positionY, robot.orientation ?? 0)
        lastReadingById.set(robot.id, {
          x: robot.positionX,
          y: robot.positionY,
          orientation: robot.orientation ?? 0,
        })
      }
    }
  } catch {
    // Non-fatal — markers just keep tweening toward their last known target this tick.
  } finally {
    isLoadingLiveRobots = false
  }
}

const robotMarkers = computed<RobotMarker[]>(() => {
  const areaNumber = selectedMap.value?.areaNumber
  if (areaNumber == null) return []
  return liveRobots.value
    .filter(robot => robot.areaId === areaNumber && robot.positionX != null && robot.positionY != null)
    .map((robot) => {
      // Falls back to the raw reading only for the handful of milliseconds
      // between a robot's first-ever fetch and this animation frame's tick.
      const rendered = renderedRobotPositions.value.get(robot.id)
      return {
        id: robot.id,
        x: rendered?.x ?? (robot.positionX as number),
        y: rendered?.y ?? (robot.positionY as number),
        name: robot.name,
        amrDeviceSerialNo: robot.amrDeviceSerialNo,
        hasActiveAlarm: activeAlarmDeviceNames.value.has(robot.amrDeviceSerialNo),
        state: robot.state,
        battery: robot.battery,
        payload: robot.payload,
        orientation: rendered?.orientation ?? null,
      }
    })
})

// Placed after liveRobots, not beside the other map watchers near the
// top. watch() evaluates its source once while the component is being
// set up, so a reference from up there reads liveRobots inside its
// temporal dead zone and the page dies with "Cannot access
// 'liveRobots' before initialization".
/**
 * Which node each robot is standing nearest, published for the panels.
 *
 * RCS reports a robot's x and y and nothing else — no node, no zone —
 * so "Location" has to be worked out, and this is the only component that
 * holds both the topology and the live positions.
 *
 * Driven by liveRobots, not by the tweened marker positions: the tween
 * runs at 60fps and the answer only changes when a real reading lands.
 * Nearest by straight-line distance, which is what the word means on a
 * floor plan — a robot between two racks is reported at the nearer one.
 */
watch([liveRobots, namedNodes], () => {
  const nodes = namedNodes.value
  const areaNumber = selectedMap.value?.areaNumber
  if (nodes.length === 0 || areaNumber == null) {
    dashboardFilters.setRobotLocations(new Map())
    return
  }

  const locations = new Map<string, string>()
  for (const robot of liveRobots.value) {
    if (robot.areaId !== areaNumber) continue
    if (robot.positionX == null || robot.positionY == null) continue

    let nearest: string | null = null
    let nearestDistance = Infinity
    for (const node of nodes) {
      const dx = node.x - robot.positionX
      const dy = node.y - robot.positionY
      // Squared distance: the square root would be the same comparison
      // with an extra call per node per robot.
      const distance = dx * dx + dy * dy
      if (distance < nearestDistance) {
        nearestDistance = distance
        nearest = node.content
      }
    }
    if (nearest) locations.set(robot.amrDeviceSerialNo, nearest)
  }
  dashboardFilters.setRobotLocations(locations)
}, { deep: true })

// Which Trolley Task each robot is currently carrying out (PENDING/
// IN_PROGRESS only) — `carrying` is what's physically on the trolley right
// now (see ActiveTrolleyActivityByRobot), not the trolley's own live
// `status`, which already flips to its post-delivery value the instant the
// task order is accepted.
const activeTrolleyByRobot = ref<Map<string, 'EMPTY' | 'FULL'>>(new Map())

async function loadActiveTrolleyActivitiesByRobot() {
  try {
    const rows = await fetchActiveTrolleyActivitiesByRobot()
    activeTrolleyByRobot.value = new Map(rows.map(row => [row.robotId, row.carrying]))
  } catch {
    // Non-fatal — robot markers just fall back to their usual Idle/Charging icon.
  }
}

// Which devices currently have an active, unresolved alarm — keyed by
// deviceName (the same "AMR0004"-style value as Robot.amrDeviceSerialNo).
// Polled independently of (and much slower than) the 800ms position poll,
// since this rarely changes and doesn't need to be that fresh.
const activeAlarmDeviceNames = ref<Set<string>>(new Set())

async function loadActiveAlarms() {
  try {
    const deviceNames = await fetchActiveAlarmDeviceNames()
    activeAlarmDeviceNames.value = new Set(deviceNames)
  } catch {
    // Non-fatal — badges just keep whatever they last knew this tick.
  }
}

const robotIconSize = computed(() => {
  const topo = topology.value
  if (!topo) return 0
  return Math.max(topo.width, topo.height) / 80
})

// Matches the loose, case-insensitive state matching used by the Robots
// table (state strings come straight from the AMR telemetry API, e.g.
// "Idle", "Charging", "Offline", "InTask"). Offline always wins regardless
// of payload/carrying, since a robot that's stopped reporting can't be
// trusted to still be mid-delivery. Idle.png is the default fallback for
// everything else — including "InTask" while the robot is moving but not
// yet carrying anything (e.g. still on its way to a pickup) — not just the
// literal "Idle" state, so the marker always has a real robot icon instead
// of the hand-drawn placeholder.
function robotImageSrc(robot: RobotMarker): string {
  const value = robot.state?.toLowerCase() ?? ''
  if (value.includes('offline')) return robotOfflineSrc

  const isCarrying = isCarryingPayload(robot.payload)
  if (isCarrying) {
    const carrying = activeTrolleyByRobot.value.get(robot.id)
    if (carrying === 'FULL') return robotPickupFullSrc
    if (carrying === 'EMPTY') return robotPickupEmptySrc
  }

  if (value.includes('charging')) return robotChargingSrc
  return robotIdleSrc
}

const hoveredRobotId = ref<string | null>(null)

/**
 * What a marker's name tag says.
 *
 * The name alone at rest: this map is read from across the floor, where
 * "which one is that?" is the question it is asked most and there is
 * nobody holding a mouse to hover with. The battery is added only for the
 * marker the pointer is actually over, where someone is close enough to
 * want the detail.
 */
function robotLabelText(robot: RobotMarker) {
  if (robot.id === hoveredRobotId.value && robot.battery != null) {
    return `${robot.name} · ${robot.battery}%`
  }
  return robot.name
}

// Paths render at a constant on-screen width (non-scaling-stroke) — but that
// width itself grows as the operator zooms in, so lines get thicker rather
// than staying hairline-thin at high zoom. Zooming out past the fitted view
// is clamped back to the base width instead of shrinking further.
const PATH_STROKE_WIDTH_PX = 2

const pathStrokeWidth = computed(() => {
  const box = baseBox.value
  if (!box || view.w <= 0) return PATH_STROKE_WIDTH_PX
  const zoomRatio = box.w / view.w
  return PATH_STROKE_WIDTH_PX * Math.max(1, zoomRatio)
})

// Zoom bounds, relative to the fitted (base) size — can zoom in to 5% of the
// original span (20x) or out to 4x the original span.
const MIN_SPAN_RATIO = 0.05
const MAX_SPAN_RATIO = 4

function zoomAt(factor: number, centerX?: number, centerY?: number) {
  const box = baseBox.value
  if (!box) return
  const cx = centerX ?? view.x + view.w / 2
  const cy = centerY ?? view.y + view.h / 2
  const minW = box.w * MIN_SPAN_RATIO
  const maxW = box.w * MAX_SPAN_RATIO
  const newW = Math.min(maxW, Math.max(minW, view.w * factor))
  const actualFactor = newW / view.w
  const newH = view.h * actualFactor
  view.x = cx - (cx - view.x) * actualFactor
  view.y = cy - (cy - view.y) * actualFactor
  view.w = newW
  view.h = newH
}

function zoomIn() {
  zoomAt(0.8)
}

function zoomOut() {
  zoomAt(1.25)
}

function rotateView() {
  rotation.value = (rotation.value + 90) % 360
}

// Converts a mouse/pointer screen position to the SVG's own user-space
// (viewBox) coordinates, accounting for preserveAspectRatio letterboxing —
// used so wheel-zoom stays centered under the cursor instead of the box center.
function screenToViewBoxPoint(clientX: number, clientY: number) {
  const svg = svgRef.value
  if (!svg) return null
  const ctm = svg.getScreenCTM()
  if (!ctm) return null
  const point = svg.createSVGPoint()
  point.x = clientX
  point.y = clientY
  const transformed = point.matrixTransform(ctm.inverse())
  return { x: transformed.x, y: transformed.y }
}

function onWheel(event: WheelEvent) {
  event.preventDefault()
  const point = screenToViewBoxPoint(event.clientX, event.clientY)
  const factor = event.deltaY < 0 ? 0.9 : 1.1
  zoomAt(factor, point?.x, point?.y)
}

let dragging = false
let dragScale = 1
let lastClientX = 0
let lastClientY = 0

function onPointerDown(event: PointerEvent) {
  const svg = svgRef.value
  if (!svg) return
  const ctm = svg.getScreenCTM()
  if (!ctm) return
  dragging = true
  dragScale = ctm.a || 1
  lastClientX = event.clientX
  lastClientY = event.clientY
  svg.setPointerCapture(event.pointerId)
}

function onPointerMove(event: PointerEvent) {
  if (!dragging) return
  const dx = (event.clientX - lastClientX) / dragScale
  const dy = (event.clientY - lastClientY) / dragScale
  view.x -= dx
  view.y -= dy
  lastClientX = event.clientX
  lastClientY = event.clientY
}

function onPointerUp(event: PointerEvent) {
  dragging = false
  svgRef.value?.releasePointerCapture(event.pointerId)
}

async function loadTopology(topologyUrl: string) {
  loading.value = true
  loadError.value = false
  try {
    const response = await fetch(topologyUrl)
    if (!response.ok) throw new Error(`status ${response.status}`)
    topology.value = await response.json()
  } catch {
    loadError.value = true
  } finally {
    loading.value = false
  }

}

watch(selectedMap, (map) => {
  if (map) loadTopology(map.topologyUrl)
})

function selectMap(id: string) {
  selectedMapId.value = id
}

async function loadLocationCodes() {
  try {
    const result = await fetchLocationCodes()
    locationCodes.value = new Set(result.codes)
    chargerLocationCodes.value = new Set(result.chargerCodes)
    parkingLocationCodes.value = new Set(result.parkingCodes)
    groupLines.value = result.groups ?? []
  } catch {
    // Non-fatal — the map still renders, just without line/dock markers.
  }
}

// Live off RCS, scoped to the currently selected map's area — refetched
// whenever the operator switches maps, and polled at a much lighter cadence
// than robot telemetry since occupancy isn't nearly as time-sensitive.
async function loadStockStatus() {
  const areaNumber = selectedMap.value?.areaNumber
  if (areaNumber == null) {
    locationOccupancyStatuses.value = new Map()
    return
  }
  try {
    const result = await fetchStockStatus(areaNumber)
    locationOccupancyStatuses.value = new Map(result.map(entry => [entry.code, entry.status]))
  } catch {
    // Non-fatal — nodes just fall back to their plain icon this tick.
  }
}

watch(selectedMap, () => {
  loadStockStatus()
})

// Charger/Parking/Line codes only change when someone edits master data,
// so this stays on a slow timer rather than earning a realtime topic.
const LOCATION_CODES_POLL_MS = 60_000
let locationCodesPollTimer: ReturnType<typeof setInterval> | null = null


onMounted(async () => {
  await Promise.all([
    fetchFactoryMaps({ limit: 100 }),
    loadLocationCodes(),
    loadLiveRobots(),
    loadActiveTrolleyActivitiesByRobot(),
    loadActiveAlarms(),
  ])
  if (factoryMaps.value[0]) {
    selectedMapId.value = factoryMaps.value[0].id
  } else {
    loading.value = false
    dashboardFilters.markAreaResolvedWithoutMap()
  }
  await loadStockStatus()
  locationCodesPollTimer = setInterval(loadLocationCodes, LOCATION_CODES_POLL_MS)
  robotPositionPollTimer = setInterval(
    loadRobotPositions,
    ROBOT_POSITION_POLL_MS,
  )
  robotRosterPollTimer = setInterval(loadLiveRobots, ROBOT_ROSTER_POLL_MS)
  animationFrameHandle = requestAnimationFrame(tickRobotAnimations)
})

// No socket for the markers, on purpose — see ROBOT_POSITION_POLL_MS.
// The two timers above are what moves them now, and the tween in
// tickRobotAnimations still runs on requestAnimationFrame, so the markers
// glide between readings rather than stepping with them.
//
// The rest of the map keeps its subscriptions. Stock, alarms and trolley
// activity are events, not motion: they change rarely and matter the
// instant they do, which is exactly what a push is good at and exactly
// what a half-second timer would waste its requests on.
useRealtime('stock', loadStockStatus)
useRealtime('alarms', loadActiveAlarms)
useRealtime('trolley-activities', loadActiveTrolleyActivitiesByRobot)

onBeforeUnmount(() => {
  if (animationFrameHandle !== null) {
    cancelAnimationFrame(animationFrameHandle)
    animationFrameHandle = null
  }
  if (locationCodesPollTimer) {
    clearInterval(locationCodesPollTimer)
    locationCodesPollTimer = null
  }
  if (robotPositionPollTimer) {
    clearInterval(robotPositionPollTimer)
    robotPositionPollTimer = null
  }
  if (robotRosterPollTimer) {
    clearInterval(robotRosterPollTimer)
    robotRosterPollTimer = null
  }
})
</script>

<template>
  <UiBaseCard padding="none" class="flex flex-col overflow-hidden" :class="props.fill ? 'h-full' : ''">
    <div
      class="flex items-center justify-between px-5 py-3"
      :class="props.plainHeader ? 'border-b border-[#E6EEF9] bg-[#F5F9FF]' : 'yz-panel-head'"
    >
      <div class="flex items-center gap-2.5" :class="props.plainHeader ? 'text-[#0F1F52]' : 'text-white'">
        <svg class="h-5 w-5" fill="none" stroke="currentColor" stroke-width="1.75" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" d="M15 10.5a3 3 0 11-6 0 3 3 0 016 0z" />
          <path stroke-linecap="round" stroke-linejoin="round" d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1115 0z" />
        </svg>
        <p class="text-lg font-bold tracking-tight">Factory Map</p>
      </div>

      <select
        v-if="factoryMaps.length > 0"
        :value="selectedMapId"
        class="rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-sm font-medium text-[#0F1F52] outline-none focus:border-[#01ADEF]"
        @change="selectMap(($event.target as HTMLSelectElement).value)"
      >
        <option v-for="map in factoryMaps" :key="map.id" :value="map.id">
          {{ map.name }}
        </option>
      </select>
    </div>

    <div
      class="relative w-full overflow-hidden bg-slate-50"
      :class="props.fill ? 'min-h-0 flex-1' : 'h-[460px] 2xl:h-[600px]'"
    >
      <div v-if="loading" class="flex h-full items-center justify-center text-sm font-medium text-slate-400">
        Loading map…
      </div>

      <div v-else-if="factoryMaps.length === 0" class="flex h-full flex-col items-center justify-center gap-1 text-slate-400">
        <p class="text-sm font-semibold">No factory maps yet</p>
        <p class="text-xs">
          Add one from
          <NuxtLink to="/dashboard/factory-maps" class="text-[#01ADEF] hover:underline">
            Factory Maps
          </NuxtLink>
        </p>
      </div>

      <div v-else-if="loadError || !topology" class="flex h-full flex-col items-center justify-center gap-1 text-slate-400">
        <p class="text-sm font-semibold">Map unavailable</p>
        <p class="text-xs">Couldn't load the factory map assets</p>
      </div>

      <template v-else>
        <svg
          ref="svgRef"
          class="h-full w-full cursor-grab touch-none select-none active:cursor-grabbing"
          :viewBox="viewBoxAttr"
          preserveAspectRatio="xMidYMid meet"
          @wheel="onWheel"
          @pointerdown="onPointerDown"
          @pointermove="onPointerMove"
          @pointerup="onPointerUp"
          @pointerleave="onPointerUp"
          @click="clearSelection"
        >
          <g :transform="`rotate(${rotation} ${rotateOrigin})`">
            <image
              v-if="imageBox && selectedMap?.imageUrl"
              :href="selectedMap.imageUrl"
              :x="imageBox.x"
              :y="imageBox.y"
              :width="imageBox.width"
              :height="imageBox.height"
              preserveAspectRatio="none"
            />

            <polyline
              v-for="(path, index) in topology.allPath"
              :key="index"
              :points="pathPoints(path)"
              fill="none"
              stroke="#4382DF"
              :stroke-width="pathStrokeWidth"
              stroke-linecap="square"
              stroke-linejoin="miter"
              vector-effect="non-scaling-stroke"
            />

            <!-- Group Line blocks. Drawn before the node markers so they sit
                 behind them: the block is context, the icons are the thing
                 being read. pointer-events none for the same reason — it
                 must never swallow a click meant for a node. -->
            <g v-for="block in groupBlocks" :key="block.id" style="pointer-events: none">
              <rect
                :x="block.x"
                :y="block.y"
                :width="block.width"
                :height="block.height"
                :fill="block.color"
                fill-opacity="0.18"
                :stroke="block.color"
                stroke-opacity="0.5"
                :stroke-width="GROUP_BORDER_PX"
                :rx="groupRadius"
                vector-effect="non-scaling-stroke"
              />
              <!-- Counter-rotated so the name stays upright whichever way
                   the operator has spun the map. -->
              <g :transform="`rotate(${-rotation} ${block.labelX} ${block.labelY})`">
                <!-- Dark navy, not the group's own colour. A pale group
                     reads its name as pale text, and the name is the part
                     that has to survive being small -- the block beneath
                     it already carries the colour. -->
                <text
                  :x="block.labelX"
                  :y="block.labelY"
                  fill="#0F1F52"
                  text-anchor="start"
                  dominant-baseline="auto"
                  :font-size="groupLabelFontSize"
                  font-weight="700"
                  style="paint-order: stroke"
                  stroke="#FFFFFF"
                  :stroke-width="groupHaloWidth"
                  stroke-linejoin="round"
                >{{ block.name }}</text>
              </g>
            </g>

            <!-- Named line/dock markers (e.g. "L3CPA") — hover or click to see the code. -->
            <g
              v-for="node in namedNodes"
              :key="node.id"
              class="cursor-pointer"
              @pointerdown.stop
              @pointerenter="hoveredNodeId = node.id"
              @pointerleave="hoveredNodeId = null"
              @click.stop="toggleNodeSelection(node)"
            >
              <svg
                :x="node.x - nodeIconSize / 2"
                :y="flipY(node.y) - nodeIconSize / 2"
                :width="nodeIconSize"
                :height="nodeIconSize"
                viewBox="0 0 100 100"
              >
                <image
                  :href="nodeImageSrc(node)"
                  x="0"
                  y="0"
                  width="100"
                  height="100"
                  preserveAspectRatio="xMidYMid meet"
                />
              </svg>
            </g>

            <!-- Tooltip for the hovered/selected named node, counter-rotated so
                 its text stays upright regardless of the map's own rotation. -->
            <g
              v-if="activeNode"
              :transform="`rotate(${-rotation} ${activeNode.x} ${flipY(activeNode.y)})`"
            >
              <rect
                :x="activeNode.x - (activeNode.content.length * nodeIconSize * 0.32 + nodeIconSize * 0.5)"
                :y="flipY(activeNode.y) - nodeIconSize * 1.9"
                :width="activeNode.content.length * nodeIconSize * 0.64 + nodeIconSize"
                :height="nodeIconSize * 1.1"
                :rx="nodeIconSize * 0.25"
                fill="#0F1F52"
              />
              <text
                :x="activeNode.x"
                :y="flipY(activeNode.y) - nodeIconSize * 1.35"
                fill="white"
                text-anchor="middle"
                dominant-baseline="central"
                :font-size="nodeIconSize * 0.55"
                font-weight="600"
              >
                Line {{ activeNode.content }}
              </text>
            </g>

            <!-- Live robot positions, straight off the AMR telemetry API's
                 devicePostionRec — same coordinate space as the topology, so
                 no path-following math is needed, just re-plot on each poll. -->
            <g
              v-for="robot in robotMarkers"
              :key="robot.id"
              class="robot-marker"
              :style="{ transform: `translate(${robot.x}px, ${flipY(robot.y)}px)` }"
              @pointerdown.stop
              @pointerenter="hoveredRobotId = robot.id"
              @pointerleave="hoveredRobotId = null"
            >
              <!-- Invisible hit-area, sized generously beyond the icon
                   itself — an <image> only registers pointerenter over its
                   actual painted (non-transparent) pixels in some browsers,
                   which made hovering feel unreliable/like it needed a
                   precise click on the icon's solid part. A plain
                   fill="transparent" rect is still "painted" for
                   pointer-events purposes, so the whole square area shows
                   the info immediately on hover, no click needed. -->
              <rect
                :x="-robotIconSize"
                :y="-robotIconSize"
                :width="robotIconSize * 2"
                :height="robotIconSize * 2"
                fill="transparent"
              />

              <!-- orientation is already the current interpolated, unwrapped
                   heading in plain degrees (see renderedRobotPositions
                   above) — negated here because this whole marker sits
                   inside flipY()'d Y coordinates, so a clockwise heading in
                   RCS's own space reads counter-clockwise here. Rotates
                   only the icon, not the name-tag label above it (separate
                   <g>, not nested here). -->
              <g
                class="robot-marker__rotate"
                :style="{ transform: `rotate(${-(robot.orientation ?? 0)}deg)` }"
              >
                <svg
                  class="robot-marker__bob"
                  :x="-robotIconSize / 2"
                  :y="-robotIconSize / 2"
                  :width="robotIconSize"
                  :height="robotIconSize"
                  viewBox="0 0 100 100"
                >
                  <image
                    :href="robotImageSrc(robot)"
                    x="0"
                    y="0"
                    width="100"
                    height="100"
                    preserveAspectRatio="xMidYMid meet"
                  />
                </svg>
              </g>

              <!-- Alarm badge — deliberately outside .robot-marker__rotate so
                   it always sits upright at the icon's corner regardless of
                   the robot's heading. Stays up until the active alarm
                   actually resolves (see loadActiveAlarms), not on a timer. -->
              <g v-if="robot.hasActiveAlarm" class="robot-marker__alarm-badge">
                <circle
                  :cx="robotIconSize * 0.36"
                  :cy="-robotIconSize * 0.36"
                  :r="robotIconSize * 0.22"
                  fill="#EF4444"
                  stroke="white"
                  :stroke-width="robotIconSize * 0.035"
                />
                <text
                  :x="robotIconSize * 0.36"
                  :y="-robotIconSize * 0.36"
                  fill="white"
                  text-anchor="middle"
                  dominant-baseline="central"
                  :font-size="robotIconSize * 0.28"
                  font-weight="700"
                >!</text>
              </g>
            </g>

            <!-- Name tags.
                 Always on, one per robot, rather than only for whatever
                 the pointer happens to be over: a board on a wall has no
                 pointer, and a map of identical icons answers nothing.

                 Drawn in a second pass after every marker so a tag is
                 never buried under a neighbour's icon, counter-rotated by
                 the view's own angle so it stays horizontal however the
                 map is turned, and transparent to the pointer so sitting
                 above the icons costs nothing — hovering still reaches
                 the marker underneath. -->
            <g
              v-for="robot in robotMarkers"
              :key="`label-${robot.id}`"
              :transform="`rotate(${-rotation} ${robot.x} ${flipY(robot.y)})`"
              pointer-events="none"
            >
              <rect
                :x="robot.x - (robotLabelText(robot).length * robotIconSize * 0.22 + robotIconSize * 0.4)"
                :y="flipY(robot.y) - robotIconSize * 1.05"
                :width="robotLabelText(robot).length * robotIconSize * 0.44 + robotIconSize * 0.8"
                :height="robotIconSize * 0.6"
                :rx="robotIconSize * 0.15"
                :fill="robot.id === hoveredRobotId ? '#01ADEF' : '#0F1F52'"
                :opacity="robot.id === hoveredRobotId ? 1 : 0.9"
              />
              <text
                :x="robot.x"
                :y="flipY(robot.y) - robotIconSize * 0.75"
                fill="white"
                text-anchor="middle"
                dominant-baseline="central"
                :font-size="robotIconSize * 0.32"
                font-weight="600"
              >
                {{ robotLabelText(robot) }}
              </text>
            </g>
          </g>
        </svg>

        <div class="absolute right-3 top-3 flex flex-col overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-sm">
          <button
            type="button"
            class="flex h-8 w-8 items-center justify-center text-slate-500 transition-colors hover:bg-slate-50 hover:text-[#01ADEF]"
            title="Zoom in"
            @click="zoomIn"
          >
            <ZoomIn class="h-4 w-4" />
          </button>
          <button
            type="button"
            class="flex h-8 w-8 items-center justify-center border-t border-[#E2E8F0] text-slate-500 transition-colors hover:bg-slate-50 hover:text-[#01ADEF]"
            title="Zoom out"
            @click="zoomOut"
          >
            <ZoomOut class="h-4 w-4" />
          </button>
          <button
            type="button"
            class="flex h-8 w-8 items-center justify-center border-t border-[#E2E8F0] text-slate-500 transition-colors hover:bg-slate-50 hover:text-[#01ADEF]"
            title="Rotate"
            @click="rotateView"
          >
            <RotateCw class="h-4 w-4" />
          </button>
          <button
            type="button"
            class="flex h-8 w-8 items-center justify-center border-t border-[#E2E8F0] text-slate-500 transition-colors hover:bg-slate-50 hover:text-[#01ADEF]"
            title="Reset view"
            @click="resetView"
          >
            <Maximize class="h-4 w-4" />
          </button>
        </div>
      </template>
    </div>

    <!-- What the shapes on the map mean. Fixed, not derived: these are the
         six things the map ever draws, and a legend that rebuilt itself
         from whatever happened to be on screen would keep changing as
         robots come and go. -->
    <div class="flex flex-shrink-0 flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-[#E6EEF9] bg-[#FAFCFF] px-5 py-2.5 text-[11px] font-medium text-slate-500">
      <span class="flex items-center gap-1.5">
        <span class="h-0.5 w-5 rounded-full bg-[#4382DF]" />
        AMR Path
      </span>
      <span class="flex items-center gap-1.5">
        <span class="h-2.5 w-2.5 rounded-[3px] bg-[#F6C344]" />
        Bin / Rack
      </span>
      <span class="flex items-center gap-1.5">
        <span class="h-2.5 w-2.5 rounded-[3px] bg-[#2F6FED]" />
        Station
      </span>
      <span class="flex items-center gap-1.5">
        <span class="h-2.5 w-2.5 rounded-[3px] bg-emerald-500" />
        Charger
      </span>
      <span class="flex items-center gap-1.5">
        <span class="h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-emerald-200" />
        AMR (Moving)
      </span>
      <span class="flex items-center gap-1.5">
        <span class="h-2.5 w-2.5 rounded-full bg-slate-400 ring-2 ring-slate-200" />
        AMR (Idle)
      </span>
    </div>
  </UiBaseCard>
</template>

<style scoped>
/* No CSS transition here on purpose — position/rotation are now tweened
   every animation frame in JS (see tickRobotAnimations/renderedRobotPositions
   above), which reads as genuinely fluid regardless of how sparse or
   irregular the underlying telemetry polling is. A CSS transition retargeted
   on every poll was tried first, but each poll boundary is still a hard
   kink in the marker's velocity — fine when updates are frequent and
   regular, visibly choppy otherwise. */

/* Small idle bob so the marker reads as "live" even between polls. */
.robot-marker__bob {
  animation: robot-marker-bob 1.4s ease-in-out infinite;
  transform-box: fill-box;
  transform-origin: center;
}

@keyframes robot-marker-bob {
  0%, 100% {
    transform: translateY(0);
  }
  50% {
    transform: translateY(-4%);
  }
}

.robot-marker__alarm-badge {
  animation: robot-marker-alarm-pulse 1.2s ease-in-out infinite;
  transform-box: fill-box;
  transform-origin: center;
}

@keyframes robot-marker-alarm-pulse {
  0%, 100% {
    opacity: 1;
  }
  50% {
    opacity: 0.55;
  }
}
</style>
