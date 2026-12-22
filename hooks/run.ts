import type { Activity, Answer, Spent, Step, Work } from '../types'
import { PLUMBING, fieldsOf, linesOf, parsed, spentIn } from './antigravity'
import { gearOf } from './gear'
import {
  NOTHING,
  detailOf,
  endTool,
  endTurn,
  plus,
  poseOfTool,
  startTool,
  startTurn,
} from './office'

/** One run of agy's, as the transcript it keeps on disk tells it. */
export type Run = {
  work: Work
  description: string
  model?: string
  startedAt?: number
  steps: Step[]
  files: string[]
  /** Its last words; empty while it still has a tool to use. */
  text: string
  spent: Spent
}

/** Far more than a card shows: the card itself cuts to its lines, with an ellipsis. */
const MAX_DESCRIPTION = 400

const listOf = (value: unknown): unknown[] => (Array.isArray(value) ? value : [])

/** The first line of what the person or a script asked. */
const askedIn = (content: string): string => {
  const asked = /<USER_REQUEST>([\s\S]*?)<\/USER_REQUEST>/.exec(content)?.[1] ?? content

  const first =
    asked
      .split('\n')
      .map(line => line.trim())
      .find(Boolean) ?? ''

  return first.length > MAX_DESCRIPTION
    ? `${first.slice(0, MAX_DESCRIPTION - 1)}…`
    : first
}

/** agy hands a picture to a painter of its own; these calls set it to work. */
const isPainting = (tool: string, args: Record<string, unknown>, hasPainter: boolean) =>
  tool === 'generate_image' ||
  (tool === 'invoke_subagent' && args.TypeName === 'image-generator') ||
  (tool === 'send_message' && hasPainter)

/** Reads agy's `transcript_full.jsonl`; a line still being written is passed over. */
export const runOf = (transcript: string): Run => {
  const rows = linesOf(transcript).lines.map(parsed)
  // A conversation taken up again holds the runs before this one.
  const from = rows.findLastIndex(row => row.type === 'USER_INPUT')
  const run: Run = {
    work: 'ask',
    description: '',
    steps: [],
    files: [],
    text: '',
    spent: NOTHING,
  }
  /** What each call not yet answered for is shown as; answers come in order. */
  const open: { step?: Step; file?: string }[] = []
  let painting: Step | undefined
  let hasPainter = false

  for (const row of rows.slice(Math.max(from, 0))) {
    const content = typeof row.content === 'string' ? row.content : ''

    if (row.type === 'USER_INPUT') {
      run.description = askedIn(content)
      const at = Date.parse(String(row.created_at ?? ''))
      run.startedAt = Number.isNaN(at) ? undefined : at
    } else if (row.type === 'PLANNER_RESPONSE') {
      const calls = listOf(row.tool_calls).map(fieldsOf)
      run.model = typeof row.model === 'string' ? row.model : run.model
      run.spent = plus(run.spent, spentIn(row))
      run.text = calls.length === 0 ? content.trim() : ''
      open.length = 0

      calls.forEach((call, index) => {
        const args = fieldsOf(call.args)
        const name = String(call.name)
        const id = `${row.step_index}-${index}`

        if (isPainting(name, args, hasPainter)) {
          run.work = 'image'
          hasPainter ||= name === 'invoke_subagent'
          painting = {
            id,
            tool: 'generate_image',
            detail: String(args.ImageName ?? args.Role ?? '↻'),
            state: 'running',
          }
          run.steps.push(painting)
          open.push(name === 'generate_image' ? { step: painting } : {})

          return
        }

        if (PLUMBING.has(name)) {
          open.push({})

          return
        }

        const tool =
          name === 'call_mcp_tool' ? `mcp__${args.ServerName}__${args.ToolName}` : name
        const gear = gearOf(tool, args)
        const step: Step = {
          id,
          tool,
          detail: detailOf(args),
          state: 'running',
          ...(gear === undefined ? {} : { gear }),
        }
        run.steps.push(step)
        open.push({
          step,
          ...(poseOfTool(tool) === 'writing' ? { file: String(args.Path ?? '') } : {}),
        })
      })
    } else if (row.type === 'GENERIC') {
      const { step, file } = open.shift() ?? {}
      const isOk = row.status !== 'ERROR' && row.status !== 'CANCELED'

      if (step !== undefined) {
        step.state = isOk ? 'ok' : 'failed'
      }

      if (isOk && file && !run.files.includes(file)) {
        run.files.push(file)
      }
    } else if (row.type === 'SYSTEM_MESSAGE' && painting?.state === 'running') {
      // The painter reports back, or an alarm agy set itself goes off.
      painting.state = /failed to generate/i.test(content) ? 'failed' : 'ok'
    }
  }

  if (run.work === 'ask' && run.files.length > 0) {
    run.work = 'edit'
  }

  return run
}

/** The run as the office shows any other loop's turn; over once it has its answer. */
export const activityOf = (run: Run, now: number, answer?: Answer): Activity => {
  const loop = 'run'
  const begun = startTurn({}, loop, run.startedAt ?? now)
  const worked = run.steps.reduce((all, { state, ...step }) => {
    const started = startTool(all, loop, step, now)

    return state === 'running' && answer === undefined
      ? started
      : endTool(started, loop, step.id, state === 'ok')
  }, begun)
  const ended = answer
    ? endTurn(worked, loop, { isAnswered: answer.isSuccess, now })
    : worked

  return ended[loop]!
}

/** A painting job that brought no picture failed, whatever it says. */
export const answerOf = (run: Run, images: string[]): Answer => ({
  isSuccess: run.text !== '' && (run.work !== 'image' || images.length > 0),
  text: run.text,
  images,
  files: run.files,
})

/** The home folder as Bash, PowerShell and cmd write it. */
const HOME = /(?<![\w.~/-])~(?=\/)|\$\{?home\b\}?|\$env:userprofile\b|%userprofile%/gi

/**
 * A path, or a command with paths in it, spelled one way: Bash says `/c/` for
 * `C:` and `\ ` for a space.
 */
const plain = (text: string, home = ''): string =>
  text
    .replaceAll('\\ ', ' ')
    .replaceAll('\\', '/')
    .replace(HOME, () => home.replaceAll('\\', '/'))
    .replace(/(?<![\w:.])\/([a-z])\//gi, '$1:/')
    .replace(/\/+/g, '/')
    .toLowerCase()

const isNamedIn = (text: string, path: string): boolean =>
  text.split(path).slice(1).some(after => !/^[\p{L}\p{M}\p{N}_.-]/u.test(after))

/** The folder a run works in, by agy's own log; undefined where that does not say. */
export const folderOf = (log: string, conversation: string): string | undefined => {
  const folders = new Set(
    [...log.matchAll(/workspaceDirs=\[(.*?)\] appDataDir/g)].map(([, one]) => one),
  )

  // Runs begun in the same second share a log, and then it may be either's.
  return log.includes(conversation) && folders.size === 1 ? [...folders][0] : undefined
}

/** Parts of a path that many projects share, such as `C:/Users/me/Documents`. */
const COMMON = 4

/**
 * Whether one of this session's commands may have begun a run in `folder`, for
 * agy does not tell who did: it lies in the project, or a command names agy,
 * the folder or one that holds it.
 */
export const isBegunHere = (
  folder: string,
  { cwd, home, commands }: { cwd: string; home: string; commands: string[] },
): boolean => {
  const at = plain(folder)
  const project = plain(cwd).replace(/\/$/, '')
  const parts = at.split('/')
  const holders = parts
    .map((_, end) => parts.slice(0, end + 1).join('/'))
    .filter((holder, end) => holder === at || end >= COMMON)

  return (
    at === project ||
    at.startsWith(`${project}/`) ||
    commands
      .map(text => plain(text, home))
      .some(text => /\bagy\b/.test(text) || holders.some(one => isNamedIn(text, one)))
  )
}
