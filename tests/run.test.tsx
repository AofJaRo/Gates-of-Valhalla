import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'
import { mountCards } from './cards'

import { activityOf, answerOf, foldersOf, isBegunHere, runOf } from '../hooks/run'

const PANE = {
  plugin: 'gates-of-valhalla',
  component: 'Pane',
  requestId: 'gates-of-valhalla',
  surface: 'desktop',
  props: {
    title: 'Gates of Valhalla',
    isFocused: false,
    bodyColumns: 40,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 30 },
    view: {},
  },
} as const

const rowsOf = (...rows: object[]) =>
  rows.map((row, step_index) => `${JSON.stringify({ step_index, status: 'DONE', ...row })}\n`).join('')
const asked = (text: string) => ({
  type: 'USER_INPUT',
  created_at: '2026-12-21T13:08:11Z',
  content: `<USER_REQUEST>\n${text}\n</USER_REQUEST>\n<ADDITIONAL_METADATA>x</ADDITIONAL_METADATA>`,
})
const calls = (...tool_calls: { name: string; args: object }[]) => ({
  type: 'PLANNER_RESPONSE', model: 'gemini-4-carbon-low', input_tokens: 100, output_tokens: 10, tool_calls,
})
const said = (content: string) => ({ type: 'PLANNER_RESPONSE', content, input_tokens: 5, output_tokens: 1 })
const back = (status = 'DONE') => ({ type: 'GENERIC', status, content: 'Created At: x' })

/** Ends whatever waits by the clock, as when the mod is unloaded. */
let isClockGone = false

/** Stands for the disk agy works on: its locks, and what each run has written. */
const disk = (on: On, hasAgy = true, pictures = ['cat.jpg'], paintedAt = '2026-12-21T13:09:00Z', isWindows = true) => {
  const runs = new Map<string, { isLive: boolean; text: string }>()
  /** By run: the folder agy's log says it works in. */
  const places = new Map<string, string>()
  isClockGone = false
  const clock = mock.clock(((event: string, hook: (...all: unknown[]) => unknown) =>
    on(event as never, ((...all: unknown[]) => {
      if (event === 'clock.now' && isClockGone) {
        throw new Error('gone')
      }

      return hook(...all)
    }) as never)) as On)
  mock.store(on, {})
  on('agent.list', () => ({ value: [] }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', () => ({ text: '' }))
  on('session.cwd', () => ({ value: isWindows ? 'C:\\work\\app' : '/work/app' }))
  on('env.get', (_, e) => ({
    value: isWindows
      ? e.name === 'USERPROFILE' ? 'C:\\Users\\me' : undefined
      : e.name === 'HOME' ? '/home/me' : undefined,
  }))
  on('process.run', () => {
    throw new Error('no quota here')
  })
  const entry = (name: string) => ({ name, kind: 'file' as const, size: 0, mtimeMs: 7, isLink: false })
  on('fs.list', (_, e) => {
    if (!hasAgy) {
      throw new Error('ENOENT')
    }

    return {
      value: /presence$/.test(e.path ?? '')
        ? [...runs.keys()].map(id => entry(`${id}.lock`))
        : /log$/.test(e.path ?? '')
          ? [...places.keys()].map(id => ({ ...entry(`cli-${id}.log`), mtimeMs: clock.now() }))
          : pictures.map(name => ({ ...entry(name), mtimeMs: Date.parse(paintedAt) })),
    }
  })
  on('fs.read', (_, e) => {
    const [, logged] = /log[\\/]cli-([\w-]+)\.log$/.exec(e.path) ?? []

    if (logged !== undefined) {
      return { value: `x workspaceDirs=[${places.get(logged)}] appDataDir=y\nCreated conversation ${logged} (z)` }
    }

    const [, id = ''] = /(?:presence|brain)[\\/]([\w-]+)/.exec(e.path) ?? []
    const run = runs.get(id)

    if (run === undefined || (isWindows && run.isLive && /\.lock$/.test(e.path))) {
      throw new Error('EBUSY')
    }

    return { value: /\.lock$/.test(e.path) ? '' : run.text }
  })

  return { runs, places, clock }
}

const card = { type: 'Text', text: /^Antigravity$/ } as const
const READ = calls({ name: 'read_file', args: { Path: 'C:\\x\\a.txt' } })

test('agy inside a script gets its cat, and the cat outlives the turn', async ($, on) => {
  const { runs, clock } = disk(on)
  runs.set('old', { isLive: false, text: rowsOf(asked('before')) })
  let release = () => {}
  const held = new Promise<void>(resolve => (release = resolve))
  on('tool.call', async () => {
    await held

    return { result: {} }
  })
  await $.turn.start({ text: 'go', turnId: 't1' })
  const ui = await mountCards($, PANE)
  const detail = { type: 'Text', text: /จากคำสั่ง/ } as const
  const call = $.tool.call({ tool: 'Bash', command: 'node paint.mjs' })
  await clock.advance(2000)
  expect(await ui.find(detail)).toBeUndefined()

  runs.set('new', { isLive: true, text: rowsOf(asked('วาดแมว\nบรรทัดสอง'), READ) })
  await clock.advance(3000)
  expect(await ui.find({ type: 'Text', text: /^Antigravity · จากคำสั่ง · gemini-4-carbon-low$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^วาดแมว$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^กำลังอ่าน$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /before/ })).toBeUndefined()

  // The command and the turn end while agy works on.
  release()
  await call
  await $.turn.complete({ text: '', answer: '', turnId: 't1', reason: 'answer' } as never)
  await clock.advance(5000)
  expect(await ui.find({ type: 'Text', text: /^กำลังอ่าน$/ })).toBeDefined()

  runs.set('new', { isLive: false, text: rowsOf(asked('วาดแมว'), READ, back(), said('เสร็จนะ')) })
  await clock.advance(3000)
  await ui.press({ key: 'read-agy-new' })
  expect(await ui.find({ type: 'Markdown', text: /เสร็จนะ/ })).toBeDefined()
  expect(await ui.find({ type: 'Markdown', text: /brain\/new\/cat\.jpg/ })).toBeDefined()
  await ui.unmount()
})

test('what waits for the walks to be over goes with the next news of a run', async ($, on) => {
  const { runs, clock } = disk(on)
  const ends = new Map<string, () => void>()
  on('tool.call', async (_, e) => {
    await new Promise<void>(resolve => ends.set(e.tool_use_id!, resolve))

    return { result: {} } as never
  })
  const ui = await $.ui.mount({ ...PANE, props: { ...PANE.props, bodyColumns: 82 } } as never)
  /** The picture of the lead's walk: another one once it is sent elsewhere. */
  const walk = async () =>
    (await ui.findAll({ type: 'Svg' }))
      .filter(({ props }) => props.alt === 'ซุส')
      .map(({ props }) => String(props.source))
      .find(source => source.includes('@keyframes go{'))
  await $.turn.start({ text: 'go', turnId: 't1' })
  const command = $.tool.call({ tool: 'Bash', tool_use_id: 'u1', command: 'node paint.mjs' } as never)
  await clock.advance(100)
  runs.set('new', { isLive: true, text: rowsOf(asked('วาดแมว')) })
  await clock.advance(6900)

  // Just before the next look the lead sets off to read, and is done long before it is there.
  const read = $.tool.call({ tool: 'Read', tool_use_id: 'u2', file_path: 'a.md' } as never)
  await clock.advance(100)
  ends.get('u2')!()
  await read
  await clock.settle()
  const toRead = await walk()
  expect(toRead).toBeDefined()
  // To another island, so that the lead's seat stays as it is.
  const search = calls({ name: 'search_web', args: { query: 'cats' } })
  runs.set('new', { isLive: true, text: rowsOf(asked('วาดแมว'), search) })
  await clock.advance(600)
  const back = await walk()
  expect(back).toBeDefined()
  expect(back === toRead).toBe(false)
  runs.set('new', { isLive: false, text: rowsOf(asked('วาดแมว'), said('เสร็จ')) })
  ends.get('u1')!()
  await command
  await clock.advance(5000)
  await ui.unmount()
})

test('where a lock can be read while agy lives, a run is over once it is silent', async ($, on) => {
  const { runs, clock } = disk(on, true, [], undefined, false)
  on('tool.call', () => ({ result: {} }))
  const ui = await mountCards($, PANE)
  await $.tool.call({ tool: 'Bash', command: 'node paint.mjs', run_in_background: true })
  const isReading = async () =>
    (await ui.find({ type: 'Text', text: /^กำลังอ่าน$/ })) !== undefined
  const answer = async () => ui.find({ type: 'Button', key: 'read-agy-new' })
  await clock.advance(2000)
  runs.set('new', { isLive: true, text: rowsOf(asked('อ่านให้หน่อย'), READ) })

  // A long step with no word in between is still work.
  await clock.advance(60_000)
  expect(await isReading()).toBe(true)
  expect(await answer()).toBeUndefined()

  runs.set('new', { isLive: true, text: rowsOf(asked('อ่านให้หน่อย'), READ, back(), said('เสร็จนะ')) })
  await clock.advance(15_000)
  expect(await answer()).toBeUndefined()
  await clock.advance(10_000)
  await ui.press({ key: 'read-agy-new' })
  expect(await ui.find({ type: 'Markdown', text: /เสร็จนะ/ })).toBeDefined()
  await ui.unmount()
})

test('there a run that waits for its painter is not over, whatever it said', async ($, on) => {
  const { runs, clock } = disk(on, true, ['cat.jpg'], undefined, false)
  on('tool.call', () => ({ result: {} }))
  await $.tool.call({ tool: 'Bash', command: 'node paint.mjs', run_in_background: true })
  await clock.advance(2000)
  const begun = [
    asked('วาดแมว'),
    calls({ name: 'invoke_subagent', args: { TypeName: 'image-generator', Role: 'painter' } }),
    back(),
    said('รอภาพอยู่'),
  ]
  runs.set('new', { isLive: true, text: rowsOf(...begun) })
  await clock.advance(60_000)
  const ui = await mountCards($, PANE)
  expect(await ui.find({ type: 'Button', key: 'read-agy-new' })).toBeUndefined()
  runs.set('new', { isLive: true, text: rowsOf(...begun, { type: 'SYSTEM_MESSAGE', content: 'done' }, said('เสร็จนะ')) })
  await clock.advance(30_000)
  await ui.press({ key: 'read-agy-new' })
  expect(await ui.find({ type: 'Markdown', text: /เสร็จนะ/ })).toBeDefined()
  await ui.unmount()
})

test('one that died there without a word is not followed for ever', { timeoutMs: 15_000 }, async ($, on) => {
  const { runs, clock } = disk(on, true, [], undefined, false)
  on('tool.call', () => ({ result: {} }))
  await $.tool.call({ tool: 'Bash', command: 'node paint.mjs', run_in_background: true })
  await clock.advance(2000)
  runs.set('dead', { isLive: true, text: rowsOf(asked('หายไปเลย'), READ) })
  const isReading = async () => {
    const ui = await mountCards($, PANE)
    const found = await ui.find({ type: 'Text', text: /^กำลังอ่าน$/ })
    await ui.unmount()

    return found !== undefined
  }
  await clock.advance(9 * 60_000)
  expect(await isReading()).toBe(true)
  await clock.advance(2 * 60_000)
  expect(await isReading()).toBe(false)
})

test('a run in a folder no command here speaks of is another session’s, and stays out', async ($, on) => {
  const { runs, places, clock } = disk(on)
  let release = () => {}
  const held = new Promise<void>(resolve => (release = resolve))
  on('tool.call', async () => {
    await held

    return { result: {} }
  })
  const ui = await mountCards($, PANE)
  const call = $.tool.call({ tool: 'Bash', command: 'node /d/lab/try/paint.mjs' })
  await clock.advance(2000)

  for (const [id, place] of [['theirs', 'C:\\work\\app-two'], ['ours', 'C:\\work\\app\\sub'], ['told', 'D:\\lab\\try']] as const) {
    places.set(id, place)
    runs.set(id, { isLive: true, text: rowsOf(asked(`task ${id}`)) })
  }

  await clock.advance(5000)
  expect(await ui.find({ type: 'Text', text: /^task ours$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^task told$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^task theirs$/ })).toBeUndefined()
  release()
  await call
  await clock.advance(5000)
  expect(await ui.find({ type: 'Text', text: /^task theirs$/ })).toBeUndefined()
  await ui.unmount()
})

test('a command long over accounts for no new run', async ($, on) => {
  const { runs, places, clock } = disk(on)
  let release = () => {}
  const held = new Promise<void>(resolve => (release = resolve))
  on('tool.call', async (_, e) => {
    if ('command' in e && e.command === 'npm test') {
      await held
    }

    return { result: {} }
  })
  const ui = await mountCards($, PANE)
  await $.tool.call({ tool: 'Bash', command: 'node /d/lab/try/paint.mjs' })
  const call = $.tool.call({ tool: 'Bash', command: 'npm test' })
  const begin = async (id: string) => {
    places.set(id, 'D:\\lab\\try')
    runs.set(id, { isLive: true, text: rowsOf(asked(`task ${id}`)) })
    await clock.advance(4000)
  }
  await clock.advance(20_000)
  await begin('soon')
  expect(await ui.find({ type: 'Text', text: /^task soon$/ })).toBeDefined()
  await clock.advance(10_000)
  await begin('late')
  expect(await ui.find({ type: 'Text', text: /^task late$/ })).toBeUndefined()
  release()
  await call
  await ui.unmount()
})

test('a log tells the folders a run may work in', async () => {
  const line = (folder: string) => `workspaceDirs=[${folder}] appDataDir=y\n`
  expect(foldersOf(`${line('C:\\a')}${line('C:\\a')}run-1`, 'run-1')).toEqual(['C:\\a'])
  expect(foldersOf(`${line('C:\\a')}${line('C:\\b')}run-1`, 'run-1')).toEqual(['C:\\a', 'C:\\b'])
  expect(foldersOf(line('C:\\a'), 'run-1')).toEqual([])
})

test('of runs that share a log, those of other projects alone stay out', async ($, on) => {
  const { runs, places, clock } = disk(on)
  let release = () => {}
  const held = new Promise<void>(resolve => (release = resolve))
  on('tool.call', async () => {
    await held

    return { result: {} }
  })
  const ui = await mountCards($, PANE)
  const call = $.tool.call({ tool: 'Bash', command: 'npm test' })
  await clock.advance(2000)
  const both = (one: string, other: string) => `${one}] appDataDir=y\nworkspaceDirs=[${other}`

  for (const [id, place] of [['theirs', both('D:\\one', 'D:\\two')], ['mixed', both('D:\\one', 'C:\\work\\app')]] as const) {
    places.set(id, place)
    runs.set(id, { isLive: true, text: rowsOf(asked(`task ${id}`)) })
  }

  await clock.advance(6000)
  expect(await ui.find({ type: 'Text', text: /^task mixed$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^task theirs$/ })).toBeUndefined()
  release()
  await call
  await ui.unmount()
})

test("a run begun while the office's own job is still nameless is looked for after its command", async ($, on) => {
  const { runs, clock } = disk(on)
  on('session.id', () => ({ value: 's1' }))
  let release = () => {}
  const held = new Promise<void>(resolve => (release = resolve))
  let endShell = () => {}
  const shellHeld = new Promise<void>(resolve => (endShell = resolve))
  on('process.spawn', async function* () {
    await held
    yield { stream: 'stdout' as const, text: `${JSON.stringify({ event: 'init', conversation_id: 'own' })}\n` }

    return { value: { code: 0, signal: null } }
  })
  on('tool.call', { tool: 'Bash' }, async () => {
    await shellHeld

    return { result: {} }
  })
  const ui = await mountCards($, PANE)
  const shell = $.tool.call({ tool: 'Bash', command: 'node paint.mjs' })
  await clock.settle()
  const job = $.tool.call({
    tool: 'mcp__gates-of-valhalla__ask_antigravity', tool_use_id: 'u1', prompt: 'x', description: 'ถาม',
  } as never)
  await clock.advance(2000)
  runs.set('new', { isLive: true, text: rowsOf(asked('task new')) })
  endShell()
  await shell
  await clock.advance(6000)
  expect(await ui.find({ type: 'Text', text: /^task new$/ })).toBeUndefined()
  release()
  await job
  await clock.advance(6000)
  expect(await ui.find({ type: 'Text', text: /^task new$/ })).toBeDefined()
  await ui.unmount()
})

test('a run seated by the copy before a reload is taken up when the turn ends', async ($, on) => {
  const { runs, clock } = disk(on)
  on('tool.call', () => ({ result: {} }))
  await $.turn.start({ text: 'go', turnId: 't1' })
  const ui = await mountCards($, PANE)
  await $.tool.call({ tool: 'Bash', command: 'node paint.mjs', run_in_background: true })
  await clock.advance(2000)
  runs.set('old', { isLive: true, text: rowsOf(asked('task one')) })
  await clock.advance(6000)
  expect(await ui.find({ type: 'Text', text: /^task one$/ })).toBeDefined()
  isClockGone = true
  await clock.advance(6000)
  isClockGone = false
  runs.set('old', { isLive: true, text: rowsOf(asked('task old')) })
  await clock.advance(6000)
  expect(await ui.find({ type: 'Text', text: /^task old$/ })).toBeUndefined()
  await $.turn.complete({ turnId: 't1', text: '', answer: '', reason: 'answer' } as never)
  await clock.advance(6000)
  expect(await ui.find({ type: 'Text', text: /^task old$/ })).toBeDefined()
  runs.set('old', { isLive: false, text: rowsOf(asked('task old'), said('เสร็จนะ')) })
  await clock.advance(6000)
  expect(await ui.find({ type: 'Button', key: 'read-agy-old' })).toBeDefined()
  await ui.unmount()
})

test('a run is told by its folder: in the project, or named by a command', async () => {
  const here = (folder: string, ...commands: string[]) => isBegunHere(folder, { cwd: 'C:\\Users\\me\\Documents\\app', home: 'C:\\Users\\me', commands })
  expect(here('C:\\Users\\me\\Documents\\app')).toBe(true)
  expect(here('c:/users/me/documents/app/sub')).toBe(true)
  expect(here('C:\\Users\\me\\Documents\\app-two')).toBe(false)
  expect(here('C:\\Users\\me\\Documents\\other\\deep', 'node "/c/Users/me/Documents/other/run.mjs"')).toBe(true)
  // What every project shares tells nothing.
  expect(here('C:\\Users\\me\\Documents\\other', 'ls C:/Users/me/Documents')).toBe(false)
  expect(here('D:\\lab', 'cd /d/lab && node x.mjs')).toBe(true)
  expect(here('D:\\lab', 'cd ../lab && agy -p hi')).toBe(true)
  expect(here('D:\\lab', 'ls /d/laboratory')).toBe(false)
  expect(here('D:\\lab', 'ls /d/labใหม่')).toBe(false)
  expect(here('C:\\Users\\me\\Documents\\appใหม่')).toBe(false)
  expect(here('C:\\Users\\me\\Documents\\app copy')).toBe(false)
  // The home folder and a space, as each shell writes them.
  for (const path of ['~/My Lab', '"$HOME/My Lab"', '${HOME}/My\\ Lab', '$env:USERPROFILE\\My Lab', '%USERPROFILE%\\My Lab', '/c/Users/me/My\\ Lab']) {
    expect(here('C:\\Users\\me\\My Lab', `cd ${path} && node x.mjs`)).toBe(true)
  }
})

test('agy begun by a command in the background is still seen', async ($, on) => {
  const { runs, clock } = disk(on)
  on('tool.call', () => ({ result: {} }))
  const ui = await mountCards($, PANE)
  await $.tool.call({ tool: 'Bash', command: 'node paint.mjs', run_in_background: true })
  await clock.advance(20_000)
  runs.set('late', { isLive: true, text: rowsOf(asked('ทีหลัง')) })
  await clock.advance(3000)
  expect(await ui.find({ type: 'Text', text: /^ทีหลัง$/ })).toBeDefined()
  await ui.unmount()
})

test("the office's own job has one cat, not two", async ($, on) => {
  const { runs, clock } = disk(on)
  let release = () => {}
  const held = new Promise<void>(resolve => (release = resolve))
  on('process.spawn', async function* () {
    runs.set('own', { isLive: true, text: rowsOf(asked('ของตัวเอง')) })
    await clock.sleep(5000)
    yield { stream: 'stdout' as const, text: `${JSON.stringify({ event: 'init', conversation_id: 'own' })}\n` }
    await held

    return { value: { code: 0, signal: null } }
  })
  on('tool.call', { tool: 'Bash' }, async () => {
    await held

    return { result: {} }
  })
  const ui = await mountCards($, PANE)
  const shell = $.tool.call({ tool: 'Bash', command: 'npm test' })
  await clock.settle()
  const job = $.tool.call({
    tool: 'mcp__gates-of-valhalla__ask_antigravity', tool_use_id: 'u1', prompt: 'x', description: 'ถาม',
  } as never)
  await clock.advance(12_000)
  expect(await ui.find({ type: 'Text', text: /^ถาม$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /จากคำสั่ง/ })).toBeUndefined()
  release()
  await Promise.all([shell, job])
  await ui.unmount()
})

test('a refusal to paint is learnt from a run in a script too', async ($, on) => {
  // The picture is from a run before this one, in the same conversation.
  const { runs, clock } = disk(on, true, ['old.jpg'], '2026-12-21T12:00:00Z')
  let release = () => {}
  const held = new Promise<void>(resolve => (release = resolve))
  on('tool.call', async () => {
    await held

    return { result: {} }
  })
  await $.turn.start({ text: 'go', turnId: 't1' })
  const ui = await mountCards($, PANE)
  const call = $.tool.call({ tool: 'Bash', command: 'node paint.mjs' })
  await clock.advance(2000)
  runs.set('new', {
    isLive: false,
    text: rowsOf(
      asked('วาดแมว'),
      calls({ name: 'invoke_subagent', args: { TypeName: 'image-generator' } }),
      back(),
      said('You have exhausted your capacity on this model. Your quota will reset after 3h3m57s.'),
    ),
  })
  await clock.advance(3000)
  expect(await ui.find({ type: 'Text', text: /^หมด$/ })).toBeDefined()
  // Words without a picture are no picture: the cat has not made it.
  expect(await ui.find({ type: 'Text', text: /^ต้องดู 1/ })).toBeDefined()
  release()
  await call
  await ui.unmount()
})

test('a run that takes up an old conversation gets a cat, each time anew', async ($, on) => {
  const { runs, places, clock } = disk(on)
  await clock.advance(Date.parse('2026-12-21T13:00:00Z'))
  const askedAt = (text: string, created_at: string) => ({ ...asked(text), created_at })
  const first = [askedAt('task one', '2026-12-21T12:00:00Z'), said('one done')]
  runs.set('old', { isLive: false, text: rowsOf(...first) })
  let release = () => {}
  const held = new Promise<void>(resolve => (release = resolve))
  on('tool.call', async () => {
    await held

    return { result: {} }
  })
  const ui = await mountCards($, PANE)
  const call = $.tool.call({ tool: 'Bash', command: 'agy --continue -p two' })
  await clock.advance(3000)
  // Its log comes first, and the old answer is no answer to the new question.
  places.set('old', 'C:\\work\\app')
  runs.set('old', { isLive: true, text: rowsOf(...first) })
  await clock.advance(3000)
  expect(await ui.find({ type: 'Button', key: 'read-agy-old' })).toBeUndefined()
  const second = [...first, askedAt('task two', '2026-12-21T13:00:05Z')]
  runs.set('old', { isLive: true, text: rowsOf(...second) })
  await clock.advance(3000)
  expect(await ui.find({ type: 'Text', text: /^task two$/ })).toBeDefined()
  runs.set('old', { isLive: false, text: rowsOf(...second, said('two done')) })
  await clock.advance(6000)
  await ui.press({ key: 'read-agy-old' })
  expect(await ui.find({ type: 'Markdown', text: /two done/ })).toBeDefined()
  release()
  await call
  await ui.unmount()
})

test('agy begun in the background just as the looking ends is still seen', { timeoutMs: 15_000 }, async ($, on) => {
  const { runs, clock } = disk(on)
  on('tool.call', () => ({ result: {} }))
  const ui = await mountCards($, PANE)

  for (const wait of [200, 1000, 1700, 2500, 3500]) {
    await $.tool.call({ tool: 'Bash', command: 'ls', tool_use_id: `ls${wait}` })
    await clock.advance(wait)
    await $.tool.call({ tool: 'Bash', command: 'agy -p hi', run_in_background: true, tool_use_id: `bg${wait}` })
    await clock.advance(200)
    runs.set(`r${wait}`, { isLive: true, text: rowsOf(asked(`task ${wait}`)) })
    await clock.advance(8000)
    expect(await ui.find({ type: 'Text', text: `task ${wait}` })).toBeDefined()
    runs.set(`r${wait}`, { isLive: false, text: rowsOf(asked(`task ${wait}`), said('ok')) })
    // Till the background is given up on, and the looking with it.
    await clock.advance(11 * 60_000)
  }

  await ui.unmount()
})

test("a command that takes up a conversation of the office's own gets a cat too", async ($, on) => {
  const { runs, places, clock } = disk(on)
  await clock.advance(Date.parse('2026-12-21T13:00:00Z'))
  on('session.id', () => ({ value: 's1' }))
  on('process.spawn', async function* () {
    runs.set('own', { isLive: false, text: rowsOf(asked('ของตัวเอง'), said('ok')) })
    places.set('own', 'C:\\work\\app')
    yield { stream: 'stdout' as const, text: `${JSON.stringify({ event: 'init', conversation_id: 'own' })}\n${JSON.stringify({ event: 'result', result: { status: 'SUCCESS', response: 'ok' } })}\n` }

    return { value: { code: 0, signal: null } }
  })
  let release = () => {}
  const held = new Promise<void>(resolve => (release = resolve))
  on('tool.call', { tool: 'Bash' }, async () => {
    await held

    return { result: {} }
  })
  const ui = await mountCards($, PANE)
  const shell = $.tool.call({ tool: 'Bash', command: 'agy --continue -p more' })
  await clock.advance(100)
  await $.tool.call({ tool: 'mcp__gates-of-valhalla__ask_antigravity', tool_use_id: 'u1', prompt: 'x', description: 'ถาม' } as never)
  await clock.advance(6000)
  // The job itself has one cat, not two.
  expect(await ui.find({ type: 'Button', key: 'read-agy-own' })).toBeUndefined()
  places.set('own-again', 'C:\\work\\app')
  runs.set('own', { isLive: true, text: rowsOf(asked('ของตัวเอง'), said('ok'), { ...asked('task more'), created_at: '2026-12-21T13:00:07Z' }) })
  await clock.advance(5000)
  expect(await ui.find({ type: 'Text', text: /^task more$/ })).toBeDefined()
  release()
  await shell
  await ui.unmount()
})

test('without agy on the machine a command runs as ever', async ($, on) => {
  const { clock } = disk(on, false)
  on('tool.call', () => ({ result: 'ran' }))
  expect((await $.tool.call({ tool: 'Bash', command: 'ls' })).result).toBe('ran')
  await clock.advance(5000)
})

test('a transcript is read as steps, files, tokens and an answer', async () => {
  const text = rowsOf(
    asked('รอบก่อน'), said('คำตอบเก่า'),
    asked('แก้ไฟล์'),
    calls({ name: 'write_file', args: { Path: 'a.ts' } }, { name: 'write_file', args: { Path: 'b.ts' } }, { name: 'schedule', args: {} }),
    back(), back('ERROR'), back(),
    calls({ name: 'call_mcp_tool', args: { ServerName: 'sap-docs', ToolName: 'search', Arguments: {} } }),
  )
  const run = runOf(`${text}{"half`)
  expect(run.description).toBe('แก้ไฟล์')
  expect(run.work).toBe('edit')
  expect(run.files).toEqual(['a.ts'])
  expect(run.spent).toEqual({ read: 200, written: 20, reread: 0 })
  expect(run.text).toBe('')
  expect(run.steps.map(one => one.state)).toEqual(['ok', 'failed', 'running'])
  expect(activityOf(run, 9).gears).toEqual([{ kind: 'mcp', name: 'SAP Docs', count: 1 }])
  expect(activityOf(run, 9, answerOf(run, []))).toMatchObject({ phase: 'done', isAnswered: false })
})

test('a picture is in the making until the painter reports back', async () => {
  const painter = calls({ name: 'invoke_subagent', args: { TypeName: 'image-generator', Role: 'Painter', Prompt: 'cat' } })
  const start = [asked('วาด'), painter, back()]
  const report = (content: string) => ({ type: 'SYSTEM_MESSAGE', content })
  expect(runOf(rowsOf(...start)).steps[0]).toMatchObject({ tool: 'generate_image', state: 'running' })
  expect(runOf(rowsOf(...start, report('Failed to generate image'))).steps[0]?.state).toBe('failed')
  const done = runOf(rowsOf(...start, report('C:\\cat.jpg'), said('ได้แล้ว')))
  expect(done.steps[0]?.state).toBe('ok')
  expect(done.work).toBe('image')
})

test('what was asked is not cut mid-word', async () => {
  const long = 'สรุป README ของโปรเจกต์: อ่านไฟล์ README.md ในโฟลเดอร์นี้ แล้วสรุปเป็นภาษาไทย ไม่เกิน 6 ข้อสั้นๆ ห้ามแก้ไฟล์ใดๆ'
  expect(runOf(rowsOf(asked(long))).description).toBe(long)
  expect(runOf(rowsOf(asked('ก'.repeat(900)))).description).toMatch(/^ก{399}…$/)
})

test('a painter that could not even be sent off is a failed step', async () => {
  const painter = calls({ name: 'invoke_subagent', args: { TypeName: 'image-generator', Role: 'painter' } })
  const stateAfter = (status: string) => runOf(rowsOf(asked('paint'), painter, back(status))).steps[0]?.state
  expect(stateAfter('ERROR')).toBe('failed')
  expect(stateAfter('DONE')).toBe('running')
})

test('a folder in brackets is told from a drive as Bash writes it', async () => {
  const here = { cwd: 'C:\\Program Files (x86)', home: 'C:\\Users\\me', commands: [] as string[] }
  expect(isBegunHere('C:\\Program Files (x86)\\a\\app', here)).toBe(true)
  expect(isBegunHere('C:\\x\\y\\z\\w\\app', { ...here, commands: ['cd "/c/x/y/z/w/app" && run'] })).toBe(true)
  expect(isBegunHere('C:\\work\\app\\', { ...here, commands: ['cd C:\\work\\app'] })).toBe(true)
})

test("a neighbour project's run is not claimed by a path within this one", async () => {
  const here = (folder: string, command: string) =>
    isBegunHere(folder, { cwd: 'C:\\Users\\me\\Documents\\Work\\a', home: 'C:\\Users\\me', commands: [command] })
  expect(here('C:\\Users\\me\\Documents\\Work\\b', 'node C:/Users/me/Documents/Work/a/x.mjs')).toBe(false)
  expect(here('C:\\Users\\me\\Documents\\Work\\b', 'node C:/Users/me/Documents/Work/b/x.mjs')).toBe(true)
  expect(here('C:\\Users\\me\\Documents\\Work\\a\\deep', 'node x.mjs')).toBe(true)
})

test('two painters at once each end their own step, and one of an earlier run is known', async () => {
  const paint = { name: 'invoke_subagent', args: { TypeName: 'image-generator', Role: 'painter' } }
  const word = { type: 'SYSTEM_MESSAGE', content: 'done' }
  const two = [asked('paint'), calls(paint, paint), back(), back(), word]
  expect(runOf(rowsOf(...two)).steps.map(({ state }) => state)).toEqual(['ok', 'running'])
  expect(runOf(rowsOf(...two, word)).steps.map(({ state }) => state)).toEqual(['ok', 'ok'])
  const again = runOf(rowsOf(...two, word, said('ok'), asked('once more'), calls({ name: 'send_message', args: {} })))
  expect(again.work).toBe('image')
  expect(again.steps).toHaveLength(1)
})
