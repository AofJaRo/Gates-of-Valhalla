import type { Limits, Model, Quota, Spent, Work } from '../types'

const FAST_MODEL = 'gemini-4-carbon-low'
const DEEP_MODEL = 'gemini-4-neon-high'

/** agy's own bookkeeping, no work the person would know. */
export const PLUMBING = new Set([
  'schedule',
  'send_message',
  'manage_subagents',
  'invoke_subagent',
  'generate_image',
])

/** What agy is never given, whatever the work. */
const NEVER = ['command(*)', 'mcp(*)', 'execute_url(*)', 'download_url(*)']

/**
 * What decides how Claude or an editor behaves here: writing to one of these
 * could run a command by another road. A rule names a file or folder as it
 * stands from the project, so each one further down needs a rule of its own;
 * agy passes over one with a `*` in it in silence.
 */
const SEALED = [
  '.git',
  '.claude',
  '.claude-plugin',
  '.mcp.json',
  'CLAUDE.md',
  'CLAUDE.local.md',
  'AGENTS.md',
  'GEMINI.md',
  '.gemini',
  '.agents',
  '.vscode',
  '.idea',
  '.husky',
]
const SEALED_NAMES = new Set(SEALED.map(name => name.toLowerCase()))

/** Where Claude Code keeps its working copies of a project: each is a project itself. */
const WORKTREE = /\.claude\/worktrees\/[^/]+/gi

/** A path without its detours by `.` and `..`. */
const straight = (path: string): string => {
  const names: string[] = []

  for (const name of path.split(/[\\/]/)) {
    if (name === '..') {
      names.pop()
    } else if (name !== '.' && name !== '') {
      names.push(name)
    }
  }

  return names.join('/')
}

/** Whether a path is one of these or leads into one. Windows hears no case. */
export const isSealed = (path: string): boolean =>
  straight(path)
    .replace(WORKTREE, '')
    .split('/')
    .some(name => SEALED_NAMES.has(name.toLowerCase()))

const SHARED =
  "It sees nothing of this conversation, so the prompt must carry the whole task. What it reads is sent to Google and counts against the person's Antigravity quota."

export type Job = {
  work: Work
  /** The tool's short name, and what the model calls it by. */
  name: string
  tool: string
  description: string
  searchHint: string
  model: string
  /**
   * Deny rules win over every mode and over the person's own allow rules. agy
   * accepts a misspelled rule in silence, so try one for real before relying on it.
   */
  deny: string[]
  promptFor: (prompt: string) => string
}

const jobOf = (job: Omit<Job, 'tool'>): Job => ({
  ...job,
  tool: `mcp__gates-of-valhalla__${job.name}`,
})

export const JOBS: Job[] = [
  jobOf({
    work: 'ask',
    name: 'ask_antigravity',
    description: `Hand one self-contained question or review to Google Antigravity's own agent and get its written answer. It reads the files of the current project and searches the web; it changes nothing. Use it when the person asks for Antigravity or Gemini, or wants a second opinion from another model. ${SHARED} It costs about 30,000 tokens at the least, so do not use it for small questions. Its answer is another model's opinion: check it before relying on it.`,
    searchHint: 'Google Antigravity agy Gemini second opinion review',
    model: DEEP_MODEL,
    deny: ['write_file(*)', ...NEVER],
    promptFor: prompt => prompt,
  }),
  jobOf({
    work: 'image',
    name: 'antigravity_image',
    description: `Have Google Antigravity paint or edit a picture with Nano Banana. The picture is saved as a file in the current project and its path comes back. Use it when the person asks for an image, an icon, a mockup or an edit of a picture. Describe the whole picture in the prompt; to edit one, name its file in the project. It takes one to three minutes. ${SHARED} Afterwards look at the picture yourself, then show it to the person.`,
    searchHint: 'image picture generate paint draw icon mockup Nano Banana Gemini',
    model: FAST_MODEL,
    deny: ['write_file(*)', ...NEVER],
    promptFor: prompt =>
      `Use your built-in image generation tool to make what is described below, passing the description on in full. Where it names an existing picture file, give that file to the tool as its input image. If the service answers that it has no capacity, try again, up to 3 tries in all. Write no other file and do nothing else. Afterwards say in one or two sentences, in the language of the description, what you made.\n\n${prompt}`,
  }),
  jobOf({
    work: 'edit',
    name: 'antigravity_edit',
    description: `Have Google Antigravity write or change files of the current project by itself. It cannot run commands or tests, nor write outside the project or to its settings (.git, .claude, CLAUDE.md and the like); only settings new in a subfolder, and settings and links inside node_modules, .venv or __pycache__, are not blocked. The answer warns of such settings. Use it only when the person asks for Antigravity or Gemini to do the work itself, and not on files you are changing at the same time. ${SHARED} The answer lists the files it wrote: read each of them and run the checks before telling the person it is done.`,
    searchHint: 'Google Antigravity agy Gemini write edit code files',
    model: DEEP_MODEL,
    deny: [...SEALED.map(path => `write_file(${path})`), ...NEVER],
    promptFor: prompt =>
      `${prompt}\n\nWork only inside the current folder. You cannot run commands: do not try, and do not work around a refused tool. When you have finished, say briefly what you changed and what is left to check.`,
  }),
]

/** The mode that keeps reads inside the project; `auto` reads anywhere. */
const PROJECT_READS = 'accept-edits'

/**
 * The official CLI, signed in as the person left it; its tokens stay its own.
 * `sealed` are the paths further down the project it may not write to.
 */
export const commandFor = (
  { deny }: Job,
  model: string,
  sealed: string[] = [],
): string[] => [
  'agy',
  '--input-format',
  'stream-json',
  '--output-format',
  'stream-json',
  '--disable-slash-commands',
  '--mode',
  PROJECT_READS,
  '--settings',
  JSON.stringify({
    permissions: { deny: [...sealed.map(path => `write_file(${path})`), ...deny] },
  }),
  '--print-timeout',
  '10m',
  '--model',
  model,
  '-p',
  '',
]

export const inputFor = (prompt: string): string =>
  `${JSON.stringify({ event: 'user', message: { content: prompt } })}\n`

type Fields = Record<string, unknown>

export type AgyEvent =
  | { kind: 'init'; conversation: string }
  | { kind: 'tool-start'; id: string; tool: string; input: Fields }
  | { kind: 'tool-end'; id: string; tool: string; isRefused: boolean }
  /** One of its requests is over. */
  | { kind: 'spent'; spent: Spent }
  | {
      kind: 'result'
      isSuccess: boolean
      text: string
      /** Of the whole run; absent where it was cut short. */
      spent?: Spent
      /** Names the folder agy keeps the run's pictures in. */
      conversation?: string
    }

export const fieldsOf = (value: unknown): Fields =>
  typeof value === 'object' && value !== null ? (value as Fields) : {}

/** agy counts apart what it read out of its cache. */
export const spentIn = (usage: Fields): Spent => ({
  read: Number(usage.input_tokens ?? 0),
  written: Number(usage.output_tokens ?? 0),
  reread: Number(usage.cache_read_tokens ?? 0),
})

export const parsed = (line: string): Fields => {
  try {
    return fieldsOf(JSON.parse(line))
  } catch {
    return {}
  }
}

/** One line of agy's stream; undefined for those the office has no use for. */
export const eventOf = (line: string): AgyEvent | undefined => {
  const fields = parsed(line)

  if (fields.event === 'init') {
    return { kind: 'init', conversation: String(fields.conversation_id) }
  }

  if (fields.event === 'result') {
    const { status, response, error, usage, conversation_id } = fieldsOf(
      fields.result,
    )
    const said = status === 'SUCCESS' ? response : (error ?? status)
    const text = typeof said === 'string' ? said.trim() : said ? JSON.stringify(said) : ''

    // agy calls a run it could say nothing after, for a refused tool, a success.
    return {
      kind: 'result',
      isSuccess: status === 'SUCCESS' && text !== '',
      text,
      ...((usage ?? undefined) === undefined ? {} : { spent: spentIn(fieldsOf(usage)) }),
      ...(typeof conversation_id === 'string' && /^[\w-]+$/.test(conversation_id)
        ? { conversation: conversation_id }
        : {}),
    }
  }

  const step = fieldsOf(fields.step_update)

  if (step.step_type === 'agent_response' && (step.usage ?? undefined) !== undefined) {
    return { kind: 'spent', spent: spentIn(fieldsOf(step.usage)) }
  }

  if (step.step_type !== 'tool' || typeof step.tool_name !== 'string') {
    return undefined
  }

  const id = String(step.step_index)
  const tool = step.tool_name

  return step.state === 'ACTIVE'
    ? {
        kind: 'tool-start',
        id,
        tool,
        input: fieldsOf(fieldsOf(step.tool_info).parameters),
      }
    : { kind: 'tool-end', id, tool, isRefused: step.state === 'ERROR' }
}

/** Splits what has come so far into whole lines and the unfinished rest. */
export const linesOf = (text: string): { lines: string[]; rest: string } => {
  const lines = text.split('\n')
  const rest = lines.pop() ?? ''

  return { lines, rest }
}

export const USAGE = ['agy', 'usage', '--json']

const shareOf = (value: unknown): number | undefined =>
  typeof value === 'number' && value >= 0 && value <= 1 ? value : undefined

const limitsOf = (buckets: Fields[], family: string): Limits | undefined => {
  const short = buckets.find(one => one.id === `${family}-5h`)
  const long = buckets.find(one => one.id === `${family}-weekly`)
  const fiveHour = shareOf(short?.remaining_fraction)
  const weekly = shareOf(long?.remaining_fraction)

  if (fiveHour === undefined || weekly === undefined) {
    return undefined
  }

  const fiveHourResetsAt = Date.parse(String(short?.reset_time ?? ''))
  const weeklyResetsAt = Date.parse(String(long?.reset_time ?? ''))

  return {
    fiveHour,
    weekly,
    ...(Number.isNaN(fiveHourResetsAt) ? {} : { fiveHourResetsAt }),
    ...(Number.isNaN(weeklyResetsAt) ? {} : { weeklyResetsAt }),
  }
}

/** What is left of agy's limits, from `agy usage --json`. */
export const quotaOf = (text: string, readAt: number): Quota | undefined => {
  const { data } = fieldsOf(parsed(text).command)
  const { groups } = fieldsOf(data)
  const buckets = (Array.isArray(groups) ? groups : [])
    .flatMap(group => fieldsOf(group).buckets ?? [])
    .map(fieldsOf)
  const own = limitsOf(buckets, 'gemini')
  const others = limitsOf(buckets, '3p')

  return own && { ...own, readAt, ...(others === undefined ? {} : { others }) }
}

/**
 * When pictures can be painted again, from the words of a run that was refused.
 * Painting has a limit of its own, which `agy usage` leaves out: a refusal is
 * the only word of it.
 */
export const paintsAgainAt = (text: string, now: number): number | undefined => {
  const [, hours = 0, minutes = 0, seconds = 0] =
    /exhausted[\s\S]*?reset after (?:(\d+)h)?(?:(\d+)m(?!s))?(?:([\d.]+)s)?/i.exec(text) ?? []
  const wait = (Number(hours) * 60 + Number(minutes)) * 60 + Number(seconds)

  return wait > 0 ? now + wait * 1000 : undefined
}

export const MODELS = ['agy', 'models']

/** The lines of `agy models`: an id, a tab, and its name. */
export const modelsOf = (text: string): Model[] =>
  linesOf(`${text}\n`).lines.flatMap(line => {
    const [, id, label] = /^([\w.-]+)\t(.+?)\s*$/.exec(line) ?? []

    return id === undefined || label === undefined ? [] : [{ id, label }]
  })

/** The limits a model draws on: Google's own have theirs, the rest share one. */
export const limitsFor = (quota: Quota, model: string): Limits =>
  model === '' || model.startsWith('gemini') ? quota : (quota.others ?? quota)
