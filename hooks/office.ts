import type { AgentStatus } from 'claude-code'

import type { Activities, Activity, Gear, Guest, Log, Spent, Step } from '../types'
import { JOBS } from './antigravity'

export const MAIN = 'main'

export type Pose =
  | 'idle'
  | 'thinking'
  | 'reading'
  | 'typing'
  | 'writing'
  | 'painting'
  | 'studying'
  | 'equipped'
  | 'browsing'
  | 'delegating'
  | 'asking'
  | 'tinkering'
  | 'done'
  | 'failed'

const TOOL_POSES: Record<string, Pose> = {
  Read: 'reading',
  Grep: 'reading',
  Glob: 'reading',
  LSP: 'reading',
  Bash: 'typing',
  PowerShell: 'typing',
  Edit: 'writing',
  Write: 'writing',
  NotebookEdit: 'writing',
  WebFetch: 'browsing',
  WebSearch: 'browsing',
  Agent: 'delegating',
  SendMessage: 'delegating',
  AskUserQuestion: 'asking',
  ExitPlanMode: 'asking',
  ...Object.fromEntries(JOBS.map(({ tool }) => [tool, 'delegating' as const])),
  // Antigravity's own tools
  read_file: 'reading',
  view_file: 'reading',
  list_dir: 'reading',
  find_by_name: 'reading',
  grep_search: 'reading',
  run_command: 'typing',
  write_file: 'writing',
  write_to_file: 'writing',
  edit_file: 'writing',
  replace_file_content: 'writing',
  multi_replace_file_content: 'writing',
  generate_image: 'painting',
  search_web: 'browsing',
  read_url_content: 'browsing',
}

const KEPT_STEPS = 12

/** Whichever tool it goes through, a skill or MCP server is what counts. */
const GEAR_POSES: Record<Gear['kind'], Pose> = {
  skill: 'studying',
  mcp: 'equipped',
}

const countIn = (gears: Log['gears'], gear?: Gear): Log['gears'] => {
  if (gear === undefined) {
    return gears
  }

  const isSame = (one: Gear) => one.kind === gear.kind && one.name === gear.name

  return gears.some(isSame)
    ? gears.map(one => (isSame(one) ? { ...one, count: one.count + 1 } : one))
    : [...gears, { ...gear, count: 1 }]
}

export const NOTHING: Spent = { read: 0, written: 0, reread: 0 }

export const plus = (a: Spent, b: Spent): Spent => ({
  read: a.read + b.read,
  written: a.written + b.written,
  reread: a.reread + b.reread,
})

/** Never below nothing: a guess may have stood higher than the count after it. */
const minus = (a: Spent, b: Spent): Spent => ({
  read: Math.max(0, a.read - b.read),
  written: Math.max(0, a.written - b.written),
  reread: Math.max(0, a.reread - b.reread),
})

/** The one number to go by; what is read again would drown the rest of it. */
export const totalOf = ({ read, written }: Spent): number => read + written

/** A count as the panel writes it. */
export const short = (count: number): string =>
  count < 1000
    ? `${count}`
    : count < 999_950
      ? `${(count / 1000).toFixed(1)}k`
      : `${(count / 1_000_000).toFixed(1)}M`

/** The API's own count of one request. */
export const spentOf = (usage: {
  input_tokens: number
  output_tokens: number
  cache_read_input_tokens: number
  cache_creation_input_tokens: number
}): Spent => ({
  read: usage.input_tokens + usage.cache_creation_input_tokens,
  written: usage.output_tokens,
  reread: usage.cache_read_input_tokens,
})

/**
 * About how many tokens a text is, for the while the API has not counted it. By
 * 235 replies of code, commands and Thai: two plain characters to one, and one
 * to each of any other script.
 */
export const guessOf = (text: string): number => {
  const others = text.replace(/[\x00-\x7f]/g, '').length

  return (text.length - others) / 2 + others
}

/** Sets what a loop has used so far: see `Log.spent`. */
export const spend = (all: Activities, loop: string, spent: Spent): Activities => {
  const now = all[loop]
  // Nothing told is not the same as nothing used.
  const isUntold = now?.spent === undefined && totalOf(spent) + spent.reread === 0

  return now === undefined || isUntold
    ? all
    : {
        ...all,
        [loop]: { ...now, spent, countedFrom: totalOf(now.spent ?? NOTHING) },
      }
}

export const poseOfTool = (tool: string): Pose =>
  (Object.hasOwn(TOOL_POSES, tool) ? TOOL_POSES[tool] : undefined) ??
  'tinkering'

const freshLog = (now: number): Log => ({
  startedAt: now,
  steps: [],
  counts: {},
  gears: [],
})

export const startTurn = (
  all: Activities,
  loop: string,
  now: number,
  {
    skills = [],
    since = Infinity,
  }: {
    /** Those the person called by name, before the turn began. */
    skills?: string[]
    /** When the person last wrote: what a turn that ended since used goes on counting, less its `before`. */
    since?: number
  } = {},
): Activities => {
  const was = all[loop]
  const spent =
    was?.phase === 'done' && was.endedAt >= since && was.spent
      ? minus(was.spent, was.before ?? NOTHING)
      : undefined
  const soFar = spent && { spent, countedFrom: totalOf(spent) }

  return skills.reduce(
    (rest, name) => addSkill(rest, loop, name),
    { ...all, [loop]: { phase: 'working' as const, ...freshLog(now), ...soFar } },
  )
}

/**
 * The person writes while a turn of Claude's works: what it used until now was
 * for the message before, and the next turn is not to count it. `counted` is
 * its count without the guess at the request under way, which the log may hold.
 */
export const markAsked = (all: Activities, counted?: Spent): Activities => {
  const lead = all[MAIN]
  const before = counted ?? lead?.spent

  return lead?.phase === 'working' && before
    ? { ...all, [MAIN]: { ...lead, before } }
    : all
}

/** Notes a skill no tool call told of; one already on the desk stays as it is. */
export const addSkill = (
  all: Activities,
  loop: string,
  name: string,
): Activities => {
  const now = all[loop]
  const isKnown = now?.gears.some(one => one.kind === 'skill' && one.name === name)

  return now === undefined || isKnown
    ? all
    : { ...all, [loop]: { ...now, gears: countIn(now.gears, { kind: 'skill', name }) } }
}

export const endTurn = (
  all: Activities,
  loop: string,
  end: { isAnswered: boolean; now: number },
): Activities => {
  const log = all[loop]

  // The end of a turn from before a `/clear`, or from before the mod was there.
  if (log === undefined) {
    return all
  }

  return {
    ...all,
    [loop]: {
      ...log,
      phase: 'done',
      steps: log.steps.map(one =>
        one.state === 'running' ? { ...one, state: 'failed' } : one,
      ),
      isAnswered: end.isAnswered,
      endedAt: end.now,
    },
  }
}

/** The steps to keep: of many, all still running and the last of the others. */
const latest = (steps: Step[]): Step[] => {
  const over = steps.filter(({ state }) => state !== 'running')
  const gone = new Set(over.slice(0, Math.max(0, steps.length - KEPT_STEPS)))

  return steps.filter(one => !gone.has(one))
}

export const startTool = (
  all: Activities,
  loop: string,
  step: Omit<Step, 'state'>,
  now: number,
): Activities => {
  const was = all[loop]

  // One that comes after the end has nobody to tell of an end again.
  if (was?.phase === 'done') {
    return all
  }

  const log: Log = was ?? { ...freshLog(now), isLoose: true }
  const next: Step = { ...step, state: 'running' }
  const kind = poseOfStep(next)

  return {
    ...all,
    [loop]: {
      ...log,
      phase: 'working',
      steps: latest([...log.steps, next]),
      counts: { ...log.counts, [kind]: (log.counts[kind] ?? 0) + 1 },
      gears: countIn(log.gears, step.gear),
    },
  }
}

/** A tool may settle after its turn was stopped: a finished loop stays so. */
export const endTool = (
  all: Activities,
  loop: string,
  id: string,
  isOk: boolean,
): Activities => {
  const now = all[loop]

  if (now?.phase !== 'working') {
    return all
  }

  const steps = now.steps.map(one =>
    one.id === id ? { ...one, state: isOk ? ('ok' as const) : ('failed' as const) } : one,
  )

  if (now.isLoose && steps.every(({ state }) => state !== 'running')) {
    return Object.fromEntries(Object.entries(all).filter(([one]) => one !== loop))
  }

  return { ...all, [loop]: { ...now, steps } }
}

/** Ends the guests still at work for a host whose own turn is over. */
export const endGuests = (
  all: Activities,
  guests: Guest[],
  now: number,
  host: string,
): Activities =>
  guests
    .filter(one => one.run === undefined)
    .filter(one => one.host === host)
    .filter(one => all[one.id]?.phase === 'working')
    .reduce((rest, one) => endTurn(rest, one.id, { isAnswered: false, now }), all)

/**
 * What the character is seen doing: the latest step still running, but for one
 * that waits for the person, which goes before all others.
 */
const stepInHand = (activity?: Activity): Step | undefined => {
  const running =
    activity?.phase === 'working'
      ? activity.steps.filter(({ state }) => state === 'running')
      : []

  return running.findLast(one => needsLook(poseOfStep(one))) ?? running.at(-1)
}

/** Whether a tool call that loads this skill is under way, in whichever loop. */
export const isLoading = (all: Activities, skill: string): boolean =>
  Object.values(all).some(
    one =>
      one.phase === 'working' &&
      one.steps.some(
        ({ state, gear }) =>
          state === 'running' && gear?.kind === 'skill' && gear.name === skill,
      ),
  )

export const gearInHand = (activity?: Activity): Gear | undefined =>
  stepInHand(activity)?.gear

// By the names tools give their arguments, spelled small: the most telling first.
const TELLING = [
  'description',
  'pattern',
  'query',
  'filepath',
  'notebookpath',
  'absolutepath',
  'path',
  'directorypath',
  'url',
  'skill',
  'commandline',
  'command',
]

/** What a tool was used on, in a few words: a file's name, a search, a command. */
export const detailOf = (input: Record<string, unknown>): string => {
  const spelledSmall = new Map(
    Object.entries(input).map(([key, value]) => [
      key.toLowerCase().replaceAll('_', ''),
      value,
    ]),
  )
  const key = TELLING.find(one => {
    const value = spelledSmall.get(one)

    return typeof value === 'string' && value.trim() !== ''
  })

  if (key === undefined) {
    return ''
  }

  const words = String(spelledSmall.get(key)).replace(/\s+/g, ' ').trim()
  const said = key.endsWith('path')
    ? (words.split(/[\\/]/).findLast(part => part !== '') ?? words)
    : words

  return said.length > 80 ? `${said.slice(0, 79)}…` : said
}

export const poseOfStep = ({ gear, tool }: Step): Pose =>
  gear === undefined ? poseOfTool(tool) : GEAR_POSES[gear.kind]

/** `mcp__server__tool` as the person knows it: `tool`. */
export const shortName = (tool: string): string =>
  tool.startsWith('mcp__') ? (tool.split('__').at(-1) ?? tool) : tool

const STATUS_POSES: Record<AgentStatus, Pose> = {
  pending: 'idle',
  running: 'thinking',
  waiting: 'idle',
  idle: 'idle',
  completed: 'done',
  failed: 'failed',
  killed: 'failed',
}

export const poseOf = (activity?: Activity, status?: AgentStatus): Pose => {
  const isCut = status === 'failed' || status === 'killed'

  if (activity === undefined || isCut) {
    return status === undefined ? 'idle' : STATUS_POSES[status]
  }

  if (activity.phase === 'done') {
    return activity.isAnswered ? 'done' : 'failed'
  }

  // Its end may go untold: a teammate in a terminal of its own sends none.
  if (status === 'completed' || status === 'idle') {
    return STATUS_POSES[status]
  }

  const step = stepInHand(activity)

  return step === undefined ? 'thinking' : poseOfStep(step)
}

export const isFinished = (pose: Pose): boolean =>
  pose === 'done' || pose === 'failed'

/** It waits for the person's answer, or its work did not come off. */
export const needsLook = (pose: Pose): boolean =>
  pose === 'asking' || pose === 'failed'

/** So many of the loops that ended last keep what they did. */
export const REMEMBERED = 40

/**
 * Lets go of what older loops did: each write copies all there is, so a long
 * session would grow slower with every agent. One that `isKept` stays.
 */
export const forget = (
  all: Activities,
  isKept: (loop: string, ended: Extract<Activity, { phase: 'done' }>) => boolean,
): Activities => {
  const old = Object.entries(all)
    .flatMap(([loop, one]) => (one.phase === 'done' && loop !== MAIN ? [{ loop, one }] : []))
    .toSorted((a, b) => b.one.endedAt - a.one.endedAt)
    .slice(REMEMBERED)
    .filter(({ loop, one }) => !isKept(loop, one))
  const gone = new Set(old.map(({ loop }) => loop))

  return gone.size === 0
    ? all
    : Object.fromEntries(Object.entries(all).filter(([loop]) => !gone.has(loop)))
}
