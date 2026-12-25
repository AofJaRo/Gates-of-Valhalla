import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'
import { eventOf, isSealed, paintsAgainAt } from '../hooks/antigravity'
import { stateOf } from '../hooks/view'
import { WORDS } from '../hooks/words'
import { type Engine, mountCards } from './cards'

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

const CALL = {
  tool: 'mcp__gates-of-valhalla__ask_antigravity' as const,
  tool_use_id: 'u1',
  prompt: 'review "it"\nplease',
  description: 'รีวิวโค้ด',
}

const step = (state: string, tool = 'read_file') =>
  `${JSON.stringify({ event: 'step_update', step_update: { step_index: 2, state, step_type: 'tool', tool_name: tool } })}\n`
const result = (fields: object) =>
  `${JSON.stringify({ event: 'result', result: fields })}\n`

let clock: ReturnType<typeof mock.clock>
/** How often the quota was asked for. */
let readings = 0
/** How often the panel was drawn: each drawing asks once who is at work. */
let drawings = 0
/** While set, agy is killed before it has told a thing, as on a busy computer. */
let isSilent = false
/** Asked before each answer of the clock, so that a test can hold a job at any of them. */
let beforeTime: () => Promise<void> | undefined = () => undefined

/** Stands for agy: writes each piece, waiting where one is a promise. */
const agy = (
  on: On,
  pieces: (string | Promise<void>)[],
  kept: Record<string, unknown> = {},
  store: typeof mock.store = mock.store,
) => {
  const started: { argv: readonly string[]; input?: string }[] = []
  beforeTime = () => undefined
  const held = ((event: string, hook: (...all: unknown[]) => unknown) =>
    on(event as never, (async (...all: unknown[]) => {
      await (event === 'clock.now' ? beforeTime() : undefined)

      return hook(...all)
    }) as never)) as On
  clock = mock.clock(held, { now: Number(kept.now ?? 0) })
  store(on, kept)
  drawings = 0
  on('agent.list', () => {
    drawings += 1

    return { value: [] }
  })
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', () => ({ text: '' }))
  on('session.id', () => ({ value: 's1' }))
  on('session.cwd', () => ({ value: kept.cwd === undefined ? 'C:\\work\\app' : String(kept.cwd) }))
  on('env.get', (_, e) => ({ value: e.name === 'USERPROFILE' ? 'C:\\Users\\me' : undefined }))
  readings = 0
  isSilent = false
  on('process.run', (_, e) => {
    if (isSilent) {
      readings += e.argv[1] === 'usage' ? 1 : 0
      throw new Error('timed out')
    }

    return { value: e.argv[1] === 'models' ? { exitCode: 0, isStdoutTruncated: false, isStderrTruncated: false, stderr: '', stdout: String(kept.modelsTold ?? 'gemini-4-neon-low\tGemini Neon (Low)\nclaude-opus-5-5-low\tClaude Opus 5.5 (Low)\n') } : { exitCode: 0, isStdoutTruncated: false, isStderrTruncated: false, stderr: '', ...((readings += 1) && {}), stdout: JSON.stringify({ command: { data: { groups: [{ buckets: [
      { id: 'gemini-weekly', remaining_fraction: 0.81, reset_time: '2026-12-28T10:00:00Z' },
      { id: 'gemini-5h', remaining_fraction: 0.314, reset_time: '2026-12-21T15:00:00Z' },
    ] }, { buckets: [{ id: '3p-5h', remaining_fraction: 1 }, { id: '3p-weekly', remaining_fraction: 0.97 }] }] } } }) } }
  })
  on('process.spawn', async function* (_, e) {
    started.push({ argv: e.argv, input: e.input })

    for (const piece of pieces) {
      if (typeof piece === 'string') {
        yield { stream: 'stdout' as const, text: piece }
      } else {
        await piece
      }
    }

    return { value: { code: 0, signal: null } }
  })

  return started
}

test('the answer comes back, though the stream is cut mid-line', async ($, on) => {
  const whole = step('ACTIVE') + step('DONE') + result({ status: 'SUCCESS', response: 'ดีแล้ว\n' })
  const started = agy(on, [whole.slice(0, 40), whole.slice(40, 170), whole.slice(170)])

  const ran = await $.tool.call(CALL)
  expect(ran.result).toBe('ดีแล้ว')

  const sent = JSON.parse(started[0]?.input ?? '{}')
  expect(sent.message.content).toBe(CALL.prompt)

  const ui = await mountCards($, PANE)
  expect(await ui.find({ type: 'Text', text: /^Antigravity$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /เสร็จแล้ว/ })).toBeDefined()
  await ui.unmount()
})

test('the astronaut shows the tool agy is using', async ($, on) => {
  let release = () => {}
  const held = new Promise<void>(resolve => (release = resolve))
  agy(on, [step('ACTIVE', 'search_web'), held, step('DONE', 'search_web'), result({ status: 'SUCCESS', response: 'ok' })])

  const ui = await mountCards($, PANE)
  const call = $.tool.call(CALL)
  let seen
  for (let i = 0; i < 100 && seen === undefined; i += 1) {
    seen = await ui.find({ type: 'Text', text: /กำลังค้นเว็บ/ })
  }
  expect(seen).toBeDefined()
  release()
  await call
  await ui.unmount()
})

test('a run that says nothing or fails is an error, not an answer', async ($, on) => {
  const pieces = [result({ status: 'SUCCESS', response: '' })]
  agy(on, pieces)
  expect((await $.tool.call(CALL)).isError).toBe(true)

  pieces[0] = result({ status: 'ERROR', error: 'quota exhausted' })
  const failed = await $.tool.call({ ...CALL, tool_use_id: 'u2' })
  expect(failed.isError).toBe(true)
  expect(failed.text).toMatch(/quota exhausted/)

  const ui = await mountCards($, PANE)
  expect(await ui.find({ type: 'Text', text: /หยุดกลางคัน/ })).toBeDefined()
  await ui.unmount()
})

test('what agy does for itself draws nothing', async ($, on) => {
  let goOn = () => {}
  let end = () => {}
  agy(on, [
    step('ACTIVE'),
    new Promise<void>(resolve => (goOn = resolve)),
    step('ACTIVE', 'send_message') + step('DONE', 'send_message') + step('DONE', 'manage_subagents'),
    new Promise<void>(resolve => (end = resolve)),
    result({ status: 'SUCCESS', response: 'ok' }),
  ])
  const ui = await mountCards($, PANE)
  const call = $.tool.call(CALL)
  await clock.advance(100)
  const working = drawings
  goOn()
  await clock.advance(1000)
  expect(drawings).toBe(working)

  end()
  await call
  await ui.unmount()
})

test('a refused tool is named beside the answer', async ($, on) => {
  agy(on, [step('ACTIVE', 'write_file'), step('ERROR', 'write_file'), result({ status: 'SUCCESS', response: 'ok' })])
  expect((await $.tool.call(CALL)).result).toMatch(/refused while it worked: write_file/)
})

test('agy is always started unable to write, run commands or call MCP', async ($, on) => {
  const started = agy(on, [result({ status: 'SUCCESS', response: 'ok' })])
  await $.tool.call(CALL)
  const argv = started[0]?.argv ?? []
  const { permissions } = JSON.parse(argv[argv.indexOf('--settings') + 1] ?? '{}')

  for (const rule of ['write_file(*)', 'command(*)', 'mcp(*)']) {
    expect(permissions.deny).toContain(rule)
  }
  expect(argv[argv.indexOf('--mode') + 1]).toBe('accept-edits')
  expect(argv).not.toContain('--dangerously-skip-permissions')
})

test('stopping the turn stops the astronaut too', async ($, on) => {
  let release = () => {}
  const held = new Promise<void>(resolve => (release = resolve))
  agy(on, [step('ACTIVE'), held])
  await $.turn.start({ text: 'go', turnId: 't1' })

  const ui = await mountCards($, PANE)
  const call = $.tool.call(CALL)
  const reading = { type: 'Text', text: /กำลังอ่าน/ } as const
  for (let i = 0; i < 100 && !(await ui.find(reading)); i += 1);
  expect(await ui.find(reading)).toBeDefined()

  await $.turn.complete({ text: '', answer: '', turnId: 't1', reason: 'aborted' } as never)
  expect(await ui.find(reading)).toBeUndefined()

  release()
  await call
  await ui.unmount()
})

test('switched off it starts nothing, and switched on it works again', async ($, on) => {
  const started = agy(on, [result({ status: 'SUCCESS', response: 'ok' })])

  for (const surface of ['terminal', 'desktop', 'vscode', 'mobile'] as const) {
    const ui = await mountCards($, { ...PANE, surface })
    const before = started.length

    await ui.press({ key: 'switch' })
    expect(await ui.find({ type: 'Text', text: /ปิดอยู่/ })).toBeDefined()
    const refused = await $.tool.call({ ...CALL, tool_use_id: `off-${surface}` })
    expect(refused.text).toMatch(/switched Antigravity off/)
    expect(started.length).toBe(before)

    await ui.press({ key: 'switch' })
    expect(await ui.find({ type: 'Text', text: /พร้อมรับงาน/ })).toBeDefined()
    expect((await $.tool.call({ ...CALL, tool_use_id: `on-${surface}` })).result).toBe('ok')
    await ui.unmount()
  }
})

test('switching off ends the job under way, though agy is silent', async ($, on) => {
  let release = () => {}
  const held = new Promise<void>(resolve => (release = resolve))
  agy(on, [step('ACTIVE'), held])

  const ui = await mountCards($, { ...PANE, surface: 'desktop' })
  const call = $.tool.call(CALL)
  const working = { type: 'Text', text: /กำลังทำงาน 1 งาน/ } as const
  for (let i = 0; i < 100 && !(await ui.find(working)); i += 1);
  expect(await ui.find(working)).toBeDefined()

  await ui.press({ key: 'switch' })
  const ran = await call
  expect(ran.isError).toBe(true)
  expect(ran.text).toMatch(/switched it off/)
  release()
  await ui.unmount()
})

test('a new session keeps the last choice', async ($, on) => {
  agy(on, [], { isAntigravityOn: false })
  on('command.register', () => ({ value: { command: 'gates-of-valhalla' } }))
  on('tool.register', () => ({ value: { tool: CALL.tool } }))
  on('ui.close', () => ({ value: undefined }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await mountCards($, { ...PANE, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: /ปิดอยู่/ })).toBeDefined()
  await ui.unmount()
})

/** What the engine does as the mod is loaded, for a test that starts a session. */
const canStart = (on: On) => {
  on('command.register', () => ({ value: { command: 'gates-of-valhalla' } }))
  on('tool.register', () => ({ value: { tool: CALL.tool } }))
  on('ui.close', () => ({ value: undefined }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
}

/** A store the test can write to, as another chat does. */
const sharedStore = (kept: Record<string, unknown>): typeof mock.store => on => {
  on('store.get', (_, e) => ({ value: kept[e.key] }))
  on('store.set', (_, e) => {
    kept[e.key] = e.value

    return { value: undefined }
  })
}

test('a session under way keeps its own choice, whatever another chat chose since', async ($, on) => {
  const kept: Record<string, unknown> = { isAntigravityOn: false }
  agy(on, [], {}, sharedStore(kept))
  canStart(on)
  const start = { cwd: '/', surface: 'desktop', isInteractive: true } as const
  await $.session.start(start)
  kept.isAntigravityOn = true
  await $.session.start(start)
  const ui = await mountCards($, { ...PANE, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: /ปิดอยู่/ })).toBeDefined()
  await ui.unmount()
  expect((await $.tool.call(CALL)).text).toMatch(/switched Antigravity off/)
})

test('switched off after a reload, a job of the copy before it stops', async ($, on) => {
  const kept: Record<string, unknown> = {}
  let release = () => {}
  agy(on, [new Promise<void>(resolve => (release = resolve)), result({ status: 'SUCCESS', response: 'ok' })], {}, sharedStore(kept))
  let isBack = false
  const call = $.tool.call(CALL).finally(() => (isBack = true))
  await clock.advance(3000)
  // Another session's switch is no matter of this one's.
  kept.switchedOff = { session: 's2', at: 2000 }
  await clock.advance(3000)
  expect(isBack).toBe(false)
  kept.switchedOff = { session: 's1', at: 5000 }
  await clock.advance(3000)
  expect((await call).text).toMatch(/switched it off/)
  release()
})

test('a cleared conversation leaves nothing of itself, but for a job still under way', async ($, on) => {
  let release = () => {}
  const held = new Promise<void>(resolve => (release = resolve))
  let calls = 0
  agy(on, [result({ status: 'SUCCESS', response: 'ok' }), { then: (go: () => void) => ((calls += 1) > 1 ? void held.then(go) : go()) } as unknown as Promise<void>])
  on('session.end', (_, e) => ({ sessionId: e.sessionId }))
  await $.turn.start({ text: 'go', turnId: 't1' })
  await $.tool.call({ ...CALL, description: 'งานแรก' })
  const call = $.tool.call({ ...CALL, tool_use_id: 'u9', description: 'งานสอง' })
  await clock.settle()
  const ui = await mountCards($, PANE)
  const has = async (text: RegExp) => (await ui.find({ type: 'Text', text })) !== undefined
  const end = (reason: string) => $.session.end({ reason, sessionId: 's1', resume: { id: 's1' } } as never)
  await end('other')
  expect([await has(/^งานแรก$/), await has(/^งานสอง$/), await has(/งีบอยู่/)]).toEqual([true, true, false])
  await end('clear')
  expect([await has(/^งานแรก$/), await has(/^งานสอง$/), await has(/งีบอยู่/)]).toEqual([false, true, true])
  release()
  await call
  await ui.unmount()
})

const stepOf = (id: number, state: string, tool: string, Path: string) =>
  `${JSON.stringify({ event: 'step_update', step_update: { step_index: id, state, step_type: 'tool', tool_name: tool, tool_info: { parameters: { Path } } } })}\n`

test('the quota stands beside the switch after a job', async ($, on) => {
  agy(on, [result({ status: 'SUCCESS', response: 'ok' })])
  await $.tool.call(CALL)
  const ui = await mountCards($, PANE)
  for (let i = 0; i < 100 && !(await ui.find({ type: 'Text', text: /^31%$/ })); i += 1);
  expect(await ui.find({ type: 'Text', text: /^31%$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^81%$/ })).toBeDefined()
  await ui.unmount()
})

test('a wide map has one short heading, a narrow one stacks it', async ($, on) => {
  agy(on, [result({ status: 'SUCCESS', response: 'ok' })])
  on('command.register', () => ({ value: { command: 'gates-of-valhalla' } }))
  on('tool.register', () => ({ value: { tool: CALL.tool } }))
  on('ui.close', () => ({ value: undefined }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await clock.settle()
  await $.tool.call(CALL)
  type Node = { type?: string; key?: string; props?: Record<string, unknown>; children?: Node[] }
  const holds = (node: Node, key: string): boolean =>
    (node.key ?? node.props?.key) === key || (node.children ?? []).some(child => holds(child, key))
  const says = (node: Node, text: RegExp): boolean =>
    text.test(String((node as { text?: string }).text ?? '')) || (node.children ?? []).some(child => typeof child === 'object' && says(child, text))

  for (const [bodyColumns, isShort] of [[36, false], [82, true]] as const) {
    const ui = await $.ui.mount({ ...PANE, props: { ...PANE.props, bodyColumns } })
    const rows = ((await ui.findAll({ type: 'Box' })) as Node[]).filter(box => box.props?.flexDirection !== 'column')
    expect(rows.some(row => holds(row, 'switch') && holds(row, 'model'))).toBe(isShort)
    expect(rows.some(row => holds(row, 'team-mode') && holds(row, 'view'))).toBe(isShort)
    expect(rows.some(row => says(row, /5 ชม/) && says(row, /สัปดาห์/))).toBe(isShort)

    for (const key of ['switch', 'team-mode', 'view', 'model']) {
      expect(await ui.findAll({ key })).toHaveLength(1)
    }

    await ui.unmount()
  }
})

test('an answer opens from its card and closes again', async ($, on) => {
  agy(on, [result({ status: 'SUCCESS', response: '# หัวข้อ' })])

  for (const surface of ['terminal', 'desktop', 'vscode', 'mobile'] as const) {
    const id = `read-${surface}`
    await $.tool.call({ ...CALL, tool_use_id: id })
    const ui = await mountCards($, { ...PANE, surface })
    await ui.press({ key: `read-agy-${id}` })
    expect(await ui.find({ type: 'Markdown', text: /# หัวข้อ/ })).toBeDefined()
    await ui.press({ key: 'back' })
    expect(await ui.find({ type: 'Text', text: /^ลูกทีม$/ })).toBeDefined()
    await ui.unmount()
  }
})

test('half a sign in the name of a file does not empty the answer', async ($, on) => {
  agy(on, [
    stepOf(1, 'ACTIVE', 'write_file', 'a\ud83d.md'),
    stepOf(1, 'DONE', 'write_file', 'a\ud83d.md'),
    result({ status: 'SUCCESS', response: 'ok' }),
  ])
  await $.tool.call(CALL)
  const ui = await mountCards($, { ...PANE, surface: 'desktop' })
  await ui.press({ key: 'read-agy-u1' })
  expect(await ui.find({ type: 'Button', key: 'back' })).toBeDefined()
  expect(await ui.find({ type: 'Markdown', text: /a\.md/ })).toBeDefined()
  await ui.unmount()
})

test('a picture is brought into the project, and none is no success', async ($, on) => {
  const copied: string[] = []
  const names = ['cat.jpg']
  const started = agy(on, [result({ status: 'SUCCESS', response: 'วาดแล้ว', conversation_id: 'c-1' })])
  on('fs.list', () => ({
    value: [...names, 'notes.md'].map(name => ({ name, kind: 'file' as const, size: 1, mtimeMs: 0, isLink: false })),
  }))
  on('fs.copy', (_, e) => {
    copied.push(`${e.from} > ${e.to}`.replaceAll('\\', '/'))

    return { value: undefined }
  })

  const paint = { ...CALL, tool: 'mcp__gates-of-valhalla__antigravity_image' as const }
  const ran = await $.tool.call(paint)
  expect(ran.result).toMatch(/C:\/work\/app\/antigravity-images\/cat\.jpg/)
  expect(copied).toEqual([
    'C:/Users/me/.gemini/antigravity-cli/brain/c-1/cat.jpg > C:/work/app/antigravity-images/cat.jpg',
  ])
  const argv = started[0]?.argv ?? []
  expect(argv[argv.indexOf('--settings') + 1]).toMatch(/write_file\(\*\)/)

  const ui = await mountCards($, { ...PANE, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: /วาดภาพ 1/ })).toBeDefined()
  await ui.press({ key: 'read-agy-u1' })
  expect(await ui.find({ type: 'Markdown', text: /\[cat\.jpg\]\(file:\/\/\/C:\/work\/app\/antigravity-images\/cat\.jpg\)/ })).toBeDefined()
  await ui.unmount()

  // Other systems allow these in a name; in a link they would end the path.
  names[0] = 'why? #2.jpg'
  await $.tool.call({ ...paint, tool_use_id: 'u3' })
  const odd = await mountCards($, { ...PANE, surface: 'desktop' })
  await odd.press({ key: 'back' })
  await odd.press({ key: 'read-agy-u3' })
  expect(await odd.find({ type: 'Markdown', text: /images\/why%3F%20%232\.jpg\)/ })).toBeDefined()
  await odd.unmount()

  names.pop()
  expect((await $.tool.call({ ...paint, tool_use_id: 'u2' })).isError).toBe(true)
})

/** The project's folders as the disk tells of them: a name with nothing in it is a file. */
type Tree = { [name: string]: Tree | null | 'link' }

const plant = (on: On, tree: Tree, closed?: string) =>
  on('fs.list', (_, e) => {
    const inside = (e.path ?? '').replaceAll('\\', '/').split('/work/app')[1] ?? ''
    const here = inside.split('/').filter(Boolean).reduce<Tree | null | undefined | 'link'>(
      (at, name) => (at === 'link' ? undefined : at?.[name]),
      tree,
    )

    if (!here || here === 'link' || inside === closed) {
      throw new Error('ENOENT')
    }

    return {
      value: Object.entries(here).map(([name, one]) => ({
        name,
        kind: one === 'link' ? ('other' as const) : one ? ('dir' as const) : ('file' as const),
        size: 0,
        mtimeMs: 0,
        isLink: one === 'link',
      })),
    }
  })

test('an edit may not touch settings, and its files are named', async ($, on) => {
  plant(on, { src: { 'a.ts': null } })
  const started = agy(on, [
    stepOf(1, 'ACTIVE', 'write_file', 'src\\a.ts'),
    stepOf(1, 'DONE', 'write_file', 'src\\a.ts'),
    stepOf(2, 'ACTIVE', 'write_file', '.claude\\settings.json'),
    stepOf(2, 'ERROR', 'write_file', '.claude\\settings.json'),
    result({ status: 'SUCCESS', response: 'แก้แล้ว' }),
  ])
  const ran = await $.tool.call({ ...CALL, tool: 'mcp__gates-of-valhalla__antigravity_edit' })
  expect(ran.result).toMatch(/to be read and checked: src\\a\.ts\]/)

  const argv = started[0]?.argv ?? []
  const { permissions } = JSON.parse(argv[argv.indexOf('--settings') + 1] ?? '{}')
  for (const rule of ['write_file(.git)', 'write_file(.claude)', 'write_file(.mcp.json)', 'command(*)', 'mcp(*)']) {
    expect(permissions.deny).toContain(rule)
  }
})

test('an edit is refused in the home folder and above it', async ($, on) => {
  const kept: Record<string, unknown> = {}
  const started = agy(on, [result({ status: 'SUCCESS', response: 'ok' })], kept)

  for (const cwd of ['C:\\Users\\me', 'c:/users/ME/', 'C:\\Users', 'C:\\']) {
    kept.cwd = cwd
    const ran = await $.tool.call({ ...CALL, tool: 'mcp__gates-of-valhalla__antigravity_edit', tool_use_id: `h-${cwd.length}` })
    expect(ran.text).toMatch(/home folder/)
  }

  for (const cwd of ['C:\\Users\\me\\.claude', 'c:/users/me/.CLAUDE/dev-mods/x', 'D:\\app\\.git\\hooks']) {
    kept.cwd = cwd
    const ran = await $.tool.call({ ...CALL, tool: 'mcp__gates-of-valhalla__antigravity_edit', tool_use_id: `s-${cwd.length}` })
    expect(ran.text).toMatch(/inside a folder of settings/)
  }
  expect(started.length).toBe(0)
})

const EDIT = { ...CALL, tool: 'mcp__gates-of-valhalla__antigravity_edit' } as const

test('settings further down the project are sealed one by one, and a new one is told of', async ($, on) => {
  const started = agy(on, [
    stepOf(1, 'ACTIVE', 'write_file', 'packages\\b\\Claude.md'),
    stepOf(1, 'DONE', 'write_file', 'packages\\b\\Claude.md'),
    result({ status: 'SUCCESS', response: 'ok' }),
  ])
  plant(on, {
    'CLAUDE.md': null,
    node_modules: { x: { 'CLAUDE.md': null } },
    packages: { a: { 'CLAUDE.md': null, '.claude': { 'settings.json': null }, src: { 'a.ts': null } }, b: {} },
  })
  const ran = await $.tool.call(EDIT)
  const argv = started[0]?.argv ?? []
  const { permissions } = JSON.parse(argv[argv.indexOf('--settings') + 1] ?? '{}')
  expect(permissions.deny.filter((rule: string) => rule.includes('/'))).toEqual([
    'write_file(packages/a/CLAUDE.md)',
    'write_file(packages/a/.claude)',
  ])
  expect(ran.result).toMatch(/WARNING[^\]]*packages\\b\\Claude\.md/)
})

test('an edit may not go through a link, which may lead out of the project', async ($, on) => {
  const started = agy(on, [result({ status: 'SUCCESS', response: 'ok' })])
  plant(on, { docs: 'link', src: { shared: 'link', 'a.ts': null }, node_modules: { x: 'link' } })
  await $.tool.call(EDIT)
  const argv = started[0]?.argv ?? []
  const { permissions } = JSON.parse(argv[argv.indexOf('--settings') + 1] ?? '{}')
  expect(permissions.deny).toContain('write_file(docs)')
  expect(permissions.deny).toContain('write_file(src/shared)')
  expect(permissions.deny.join()).not.toMatch(/node_modules/)
})

test('a picture is not copied through a link', async ($, on) => {
  agy(on, [
    `${JSON.stringify({ event: 'init', conversation_id: 'c-1' })}\n`,
    result({ status: 'SUCCESS', response: 'ok', conversation_id: 'c-1' }),
  ])
  const copied: string[] = []
  on('fs.list', () => ({
    value: [{ name: 'cat.jpg', kind: 'file' as const, size: 1, mtimeMs: 1, isLink: false }],
  }))
  on('fs.stat', () => ({ value: { kind: 'dir' as const, size: 0, mtimeMs: 0, isLink: true, version: '1' } }) as never)
  on('fs.copy', (_, e) => {
    copied.push(e.to)

    return { value: undefined }
  })
  const ran = await $.tool.call({ ...CALL, tool: 'mcp__gates-of-valhalla__antigravity_image' })
  expect(ran.text).toMatch(/antigravity-images is a link/)
  expect(copied).toEqual([])
})

test('switched off while the project is looked through, an edit does not begin', async ($, on) => {
  let release = () => {}
  const held = new Promise<void>(resolve => (release = resolve))
  on('fs.list', async () => {
    await held

    return { value: [] }
  })
  const started = agy(on, [result({ status: 'SUCCESS', response: 'ok' })])
  const ui = await mountCards($, { ...PANE, surface: 'desktop' })
  const call = $.tool.call(EDIT)
  await clock.settle()
  await ui.press({ key: 'switch' })
  release()
  const ran = await call
  expect(ran.text).toMatch(/switched Antigravity off/)
  expect(started).toHaveLength(0)

  // Switched on again, the next one does.
  await ui.press({ key: 'switch' })
  await $.tool.call({ ...EDIT, tool_use_id: 'u2' })
  expect(started).toHaveLength(1)
  await ui.unmount()
})

test('wherever a job is held when it is switched off, agy does not begin after', async ($, on) => {
  const started = agy(on, [result({ status: 'SUCCESS', response: 'ok' })])
  const ui = await mountCards($, { ...PANE, surface: 'desktop' })
  let early = 0

  // Held at its first look at the clock, then at its second, and so on till agy has begun.
  for (let at = 1; at <= 12; at += 1) {
    const before = started.length
    let looks = 0
    let release = () => {}
    const gate = new Promise<void>(resolve => (release = resolve))
    let arrive = () => {}
    const arrived = new Promise<void>(resolve => (arrive = resolve))
    beforeTime = () => {
      looks += 1

      if (looks !== at) {
        return undefined
      }

      arrive()

      return gate
    }
    const call = $.tool.call({ ...CALL, tool_use_id: `w${at}` })
    await Promise.race([arrived, call])
    // Only the job is held, not the press.
    beforeTime = () => undefined
    const isEarly = started.length === before
    await ui.press({ key: 'switch' })
    release()
    await call
    early += isEarly ? 1 : 0
    expect(started.length - before).toBe(isEarly ? 0 : 1)
    await ui.press({ key: 'switch' })
  }

  expect(early).toBeGreaterThan(1)
  await ui.unmount()
})

test('a project with more folders than can be looked through gets no edits', async ($, on) => {
  const started = agy(on, [result({ status: 'SUCCESS', response: 'ok' })])
  plant(on, { many: Object.fromEntries(Array.from({ length: 5001 }, (_, i) => [`d${i}`, {}])) })
  expect((await $.tool.call(EDIT)).text).toMatch(/could not be looked through/)
  expect(started.length).toBe(0)
})

test('a project with more settings than a command can name gets no edits', async ($, on) => {
  const started = agy(on, [result({ status: 'SUCCESS', response: 'ok' })])
  plant(on, Object.fromEntries(Array.from({ length: 300 }, (_, i) => [`${'d'.repeat(60)}${i}`, { 'CLAUDE.md': null }])))
  expect((await $.tool.call(EDIT)).text).toMatch(/could not be looked through/)
  expect(started.length).toBe(0)
})

test('settings under a name agy has no rule for get no edits', async ($, on) => {
  const started = agy(on, [result({ status: 'SUCCESS', response: 'ok' })])
  plant(on, { 'a*b': { 'CLAUDE.md': null } })
  expect((await $.tool.call(EDIT)).text).toMatch(/could not be looked through/)
  expect(started.length).toBe(0)
})

test('a folder that cannot be read is sealed whole', async ($, on) => {
  const started = agy(on, [result({ status: 'SUCCESS', response: 'ok' })])
  plant(on, { packages: { a: {} } }, '/packages/a')
  await $.tool.call(EDIT)
  expect(started[0]?.argv.join(' ')).toContain('write_file(packages/a)')
})

test('a working copy under .claude is a project like any other', async ($, on) => {
  const cwd = 'C:\\work\\app\\.claude\\worktrees\\blue'
  const started = agy(on, [
    stepOf(1, 'ACTIVE', 'write_file', `${cwd}\\a.ts`),
    stepOf(1, 'DONE', 'write_file', `${cwd}\\a.ts`),
    result({ status: 'SUCCESS', response: 'ok' }),
  ], { cwd })
  on('fs.list', () => ({ value: [] }))
  const ran = await $.tool.call(EDIT)
  expect(started.length).toBe(1)
  expect(ran.result).toMatch(/to be read and checked/)
  expect(ran.result).not.toMatch(/WARNING/)
})

test('a settings file begun by a run cut short is told of', async ($, on) => {
  agy(on, [stepOf(1, 'ACTIVE', 'write_file', 'sub\\CLAUDE.md')])
  plant(on, { sub: {} })
  expect((await $.tool.call(EDIT)).text).toMatch(/WARNING[^\]]*sub\\CLAUDE\.md/)
})

test('a project that cannot be read gets no edits', async ($, on) => {
  const started = agy(on, [result({ status: 'SUCCESS', response: 'ok' })])
  on('fs.list', () => {
    throw new Error('EACCES')
  })
  expect((await $.tool.call(EDIT)).text).toMatch(/could not be looked through/)
  expect(started.length).toBe(0)
})

test('the cat paints for as long as a picture is in the making', async ($, on) => {
  let release = () => {}
  const held = new Promise<void>(resolve => (release = resolve))
  agy(on, [held, result({ status: 'ERROR', error: '503' })])
  const ui = await mountCards($, { ...PANE, surface: 'desktop' })
  const call = $.tool.call({ ...CALL, tool: 'mcp__gates-of-valhalla__antigravity_image' })
  const painting = { type: 'Text', text: /^กำลังวาดภาพ$/ } as const
  for (let i = 0; i < 100 && !(await ui.find(painting)); i += 1);
  expect(await ui.find(painting)).toBeDefined()
  release()
  await call
  expect(await ui.find({ type: 'Text', text: /หยุดกลางคัน/ })).toBeDefined()
  await ui.unmount()
})

test('each limit tells when it is full again, and is read anew then', async ($, on) => {
  const at = Date.parse('2026-12-21T14:00:00Z')
  agy(on, [result({ status: 'SUCCESS', response: 'ok' })], { now: at })
  await $.tool.call(CALL)
  await clock.settle()
  const hour = new Date(at + 3_600_000).getHours()

  for (const surface of ['terminal', 'desktop', 'vscode', 'mobile'] as const) {
    const ui = await mountCards($, { ...PANE, surface })
    expect(await ui.find({ type: 'Text', text: new RegExp(`^รีเซ็ต ${hour}:00 น\\.$`) })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /^รีเซ็ต จ\. 28 ธ\.ค\. \d+:00 น\.$/ })).toBeDefined()
    await ui.unmount()
  }

  const before = readings
  await clock.advance(59 * 60_000)
  expect(readings).toBe(before)
  await clock.advance(2 * 60_000)
  expect(readings).toBe(before + 1)
})

const startSession = async ($: Engine, on: On) => {
  on('command.register', () => ({ value: { command: 'gates-of-valhalla' } }))
  on('tool.register', () => ({ value: { tool: CALL.tool } }))
  on('ui.close', () => ({ value: undefined }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await clock.settle()
}
const UNREAD = { type: 'Text', text: /^อ่านโควตาไม่ได้$/ } as const
const FIVE_HOURS = { type: 'Text', text: /^31%$/ } as const

test('a reading that fails as the session starts is said, and made up for by itself', async ($, on) => {
  agy(on, [])
  isSilent = true
  await startSession($, on)

  for (const surface of ['terminal', 'desktop', 'vscode', 'mobile'] as const) {
    const ui = await mountCards($, { ...PANE, surface })
    expect(await ui.find(UNREAD)).toBeDefined()
    expect(await ui.find({ type: 'Button', key: 'read-quota' })).toBeDefined()
    expect(await ui.find({ type: 'Select', key: 'model' })).toBeUndefined()
    await ui.unmount()
  }

  isSilent = false
  await clock.advance(15_000)
  await clock.settle()
  const ui = await mountCards($, PANE)
  expect(await ui.find(FIVE_HOURS)).toBeDefined()
  expect(await ui.find(UNREAD)).toBeUndefined()
  expect(await ui.find({ type: 'Select', key: 'model' })).toBeDefined()
  await ui.unmount()
})

test('a chat takes over what agy told another a moment ago, and asks when that is old', async ($, on) => {
  const at = Date.parse('2026-12-21T14:00:00Z')
  const told = (readAt: number) => ({
    left: { readAt, fiveHour: 0.31, weekly: 0.81, fiveHourResetsAt: at + 3_600_000 },
    models: [{ id: 'gemini-4-neon-low', label: 'Gemini Neon (Low)' }],
  })
  const kept: Record<string, unknown> = { now: at, 'agyTold-1': told(at - 60_000), antigravityModel: 'gemini-gone' }
  agy(on, [], kept)
  await startSession($, on)
  expect(readings).toBe(0)
  const ui = await mountCards($, PANE)
  expect(await ui.find(FIVE_HOURS)).toBeDefined()
  const select = (await ui.find({ type: 'Select', key: 'model' })) as { props?: { value?: string } } | undefined
  expect(select).toBeDefined()
  // The model once picked is not among them.
  expect(select?.props?.value).toBe('')

  // It is read anew at the reset, as one's own reading is, and handed on.
  await clock.advance(61 * 60_000)
  await clock.settle()
  expect(readings).toBe(1)
  await ui.unmount()
  const start = { cwd: '/', surface: 'desktop', isInteractive: true } as const
  await clock.advance(60_000)
  await $.session.start(start)
  await clock.settle()
  expect(readings).toBe(1)

  await clock.advance(11 * 60_000)
  await $.session.start(start)
  await clock.settle()
  expect(readings).toBe(2)
})

test('what agy told before a reset is not taken over after it', async ($, on) => {
  const reset = Date.parse('2026-12-21T15:00:00Z')
  const kept = (now: number) => ({
    now,
    'agyTold-1': {
      left: { readAt: reset - 300_000, fiveHour: 0, weekly: 0.81, fiveHourResetsAt: reset, weeklyResetsAt: reset + 9e8 },
      models: [{ id: 'gemini-4-neon-low', label: 'Gemini Neon (Low)' }],
    },
  })
  // agy needs a moment after it: then the reading comes at the end of that.
  agy(on, [], kept(reset + 10_000))
  await startSession($, on)
  expect(readings).toBe(0)
  await clock.advance(19_000)
  expect(readings).toBe(0)
  await clock.advance(2000)
  expect(readings).toBe(1)
})

test('after that moment a new chat asks at once', async ($, on) => {
  const reset = Date.parse('2026-12-21T15:00:00Z')
  agy(on, [], {
    now: reset + 120_000,
    'agyTold-1': {
      left: { readAt: reset - 300_000, fiveHour: 0, weekly: 0.81, fiveHourResetsAt: reset, weeklyResetsAt: reset + 9e8 },
      models: [{ id: 'gemini-4-neon-low', label: 'Gemini Neon (Low)' }],
    },
  })
  await startSession($, on)
  expect(readings).toBe(1)
})

test('what agy told in the first moment after a reset is asked again, by a new chat too', async ($, on) => {
  const reset = Date.parse('2026-12-21T15:00:00Z')
  agy(on, [], {
    now: reset + 60_000,
    'agyTold-1': {
      left: { readAt: reset + 5000, fiveHour: 0, weekly: 0.81, fiveHourResetsAt: reset, weeklyResetsAt: reset + 9e8 },
      models: [{ id: 'gemini-4-neon-low', label: 'Gemini Neon (Low)' }],
    },
  })
  await startSession($, on)
  expect(readings).toBe(1)
})

test('a job that ends just after a reset does not put off the reading that follows it', async ($, on) => {
  // agy here tells of a reset at 15:00, and goes on telling of it for a while.
  agy(on, [result({ status: 'SUCCESS', response: 'ok' })], { now: Date.parse('2026-12-21T15:00:05Z') })
  await $.tool.call(CALL)
  await clock.settle()
  expect(readings).toBe(1)
  await clock.advance(20_000)
  expect(readings).toBe(1)
  await clock.advance(6000)
  await clock.settle()
  expect(readings).toBe(2)
  // Once is enough.
  await clock.advance(5 * 60_000)
  expect(readings).toBe(2)
})

test("a turn's end takes over what another chat has read since, and asks no more itself", async ($, on) => {
  const at = Date.parse('2026-12-21T14:00:00Z')
  const told = (readAt: number, fiveHour: number) => ({
    left: { readAt, fiveHour, weekly: 0.81, fiveHourResetsAt: at + 3_600_000 },
    models: [{ id: 'gemini-4-neon-low', label: 'Gemini Neon (Low)' }],
  })
  const kept: Record<string, unknown> = { now: at }
  // As the file all chats share is: another may write to it at any time.
  agy(on, [], kept, () => {
    on('store.get', (_, e) => ({ value: kept[e.key] }))
    on('store.set', (_, e) => {
      kept[e.key] = e.value

      return { value: undefined }
    })
  })
  await startSession($, on)
  expect(readings).toBe(1)
  await clock.advance(11 * 60_000)
  kept['agyTold-1'] = told(at + 10 * 60_000, 0.12)
  const endTurn = async () => {
    await $.turn.complete({ text: '', answer: '', turnId: 't1', reason: 'answer' } as never)
    await clock.settle()
  }
  await endTurn()
  expect(readings).toBe(1)
  const ui = await mountCards($, PANE)
  expect(await ui.find({ type: 'Text', text: /^12%$/ })).toBeDefined()
  await ui.unmount()

  // Of its own reading's timer and the one taken over, one is left for the reset.
  await clock.advance(50 * 60_000)
  await clock.settle()
  expect(readings).toBe(2)
})

test('what another version kept of agy is no answer', async ($, on) => {
  agy(on, [], { 'agyTold-1': { left: {}, models: 'x' } })
  await startSession($, on)
  expect(readings).toBe(1)
})

test('the panel is opened before the slow part of the start', async ($, on) => {
  const order: string[] = []
  mock.clock(on)
  mock.store(on)
  on('agent.list', () => ({ value: [] }))
  on('process.run', () => ({ value: { exitCode: 1, stdout: '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }))
  on('command.register', () => ({ value: { command: 'gates-of-valhalla' } }))
  on('tool.register', async (_, e) => {
    for (let i = 0; i < 100; i += 1) {
      await Promise.resolve()
    }
    order.push(e.name)

    return { value: { tool: CALL.tool } }
  })
  on('ui.close', () => ({ value: undefined }))
  on('ui.open', () => {
    order.push('panel')

    return { value: { isPlaced: true } }
  })
  // What the engine does next, the first turn after it, finds the tools there.
  on('session.start', (_, e) => {
    order.push('next')

    return { cwd: e.cwd }
  })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  expect(order[0]).toBe('panel')
  expect(order.at(-1)).toBe('next')
  expect(order.slice(1, -1).sort()).toEqual(['antigravity_edit', 'antigravity_image', 'ask_antigravity'])
})

test('agy is not asked for ever: after a few tries the end of a turn asks again', async ($, on) => {
  agy(on, [])
  isSilent = true
  await startSession($, on)
  await clock.advance(60 * 60_000)
  await clock.settle()
  expect(readings).toBe(4)

  const endTurn = async () => {
    await $.turn.complete({ text: '', answer: '', turnId: 't1', reason: 'answer' } as never)
    await clock.settle()
  }
  await endTurn()
  expect(readings).toBe(5)
  // The one just made was no better: the next turn does not ask at once.
  await endTurn()
  expect(readings).toBe(5)

  isSilent = false
  await clock.advance(15_000)
  await clock.settle()
  const ui = await mountCards($, PANE)
  expect(await ui.find(FIVE_HOURS)).toBeDefined()
  await ui.unmount()
})

test('the person can have the quota read again at once', async ($, on) => {
  agy(on, [])
  isSilent = true
  await startSession($, on)
  const ui = await mountCards($, PANE)
  isSilent = false
  await ui.press({ key: 'read-quota' })
  await clock.settle()
  expect(await ui.find(FIVE_HOURS)).toBeDefined()
  expect(await ui.find({ type: 'Button', key: 'read-quota' })).toBeUndefined()
  await ui.unmount()
})

test('switched off, no further try is made', async ($, on) => {
  agy(on, [])
  isSilent = true
  await startSession($, on)
  const ui = await mountCards($, PANE)
  await ui.press({ key: 'switch' })
  await clock.advance(60 * 60_000)
  await clock.settle()
  expect(readings).toBe(1)
  expect(await ui.find(UNREAD)).toBeUndefined()
  await ui.unmount()
})

test('limits once read stay on show when a later reading fails', async ($, on) => {
  agy(on, [result({ status: 'SUCCESS', response: 'ok' })], { now: Date.parse('2026-12-21T14:00:00Z') })
  await startSession($, on)
  isSilent = true
  await $.tool.call(CALL)
  await clock.settle()
  const ui = await mountCards($, PANE)
  expect(await ui.find(FIVE_HOURS)).toBeDefined()
  expect(await ui.find(UNREAD)).toBeUndefined()
  await ui.unmount()

  // The reading after the reset at 15:00 still comes, though every try before it failed.
  await clock.advance(10 * 60_000)
  await clock.settle()
  const before = readings
  isSilent = false
  await clock.advance(49 * 60_000)
  expect(readings).toBe(before)
  await clock.advance(2 * 60_000)
  expect(readings).toBe(before + 1)
})

test('while the switch is off nobody asks agy for the quota', async ($, on) => {
  const at = Date.parse('2026-12-21T14:00:00Z')
  agy(on, [result({ status: 'SUCCESS', response: 'ok' })], { now: at })
  await $.tool.call(CALL)
  await clock.settle()
  const ui = await mountCards($, PANE)
  await ui.press({ key: 'switch' })
  const before = readings

  // Past the reset that a reading was planned for, and at the end of a turn.
  await clock.advance(61 * 60_000)
  await $.turn.complete({ text: '', answer: '', turnId: 't1', reason: 'answer' } as never)
  await clock.settle()
  expect(readings).toBe(before)

  // On again it asks at once, and plans the next reading.
  await ui.press({ key: 'switch' })
  await clock.settle()
  expect(readings).toBe(before + 1)
  await ui.unmount()
})

test('a picked model does the work and shows its own limits, until let go', async ($, on) => {
  const kept: Record<string, unknown> = {}
  const started = agy(on, [result({ status: 'SUCCESS', response: 'ok' })], kept)
  on('command.register', () => ({ value: { command: 'gates-of-valhalla' } }))
  on('tool.register', () => ({ value: { tool: CALL.tool } }))
  on('ui.close', () => ({ value: undefined }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await clock.settle()

  let turn = 0
  const modelOf = async (more = {}) => {
    turn += 1
    await $.tool.call({ ...CALL, ...more, tool_use_id: `m${turn}` })
    const argv = started.at(-1)?.argv ?? []

    return argv[argv.indexOf('--model') + 1]
  }
  expect(await modelOf()).toBe('gemini-4-neon-high')
  expect(await modelOf({ model: 'gemini-4-neon-low' })).toBe('gemini-4-neon-low')

  for (const surface of ['terminal', 'desktop', 'vscode', 'mobile'] as const) {
    const ui = await mountCards($, { ...PANE, surface })
    expect(await ui.find({ type: 'Text', text: /^81%$/ })).toBeDefined()
    await $.ui.select({ plugin: 'gates-of-valhalla', key: 'model', value: 'claude-opus-5-5-low' })
    expect(await ui.find({ type: 'Text', text: /^97%$/ })).toBeDefined()
    expect(await modelOf()).toBe('claude-opus-5-5-low')
    expect(await modelOf({ model: 'gemini-4-neon-low' })).toBe('claude-opus-5-5-low')
    expect(await modelOf({ tool: 'mcp__gates-of-valhalla__antigravity_image' })).toBe('gemini-4-carbon-low')
    await $.ui.select({ plugin: 'gates-of-valhalla', key: 'model', value: '' })
    expect(await modelOf()).toBe('gemini-4-neon-high')
    await ui.unmount()
  }
})

// The app takes a list of 64 at the most, "automatic" among them, and no id twice.
for (const [what, told, shown] of [
  ['more models than a list may hold', Array.from({ length: 70 }, (_, at) => `m${at}\tM${at}`), 64],
  ['a model twice', ['m1\tM1', 'm1\tM1 again', 'm2\tM2'], 3],
] as const) {
  test(`${what} do not empty the panel`, async ($, on) => {
    agy(on, [], { modelsTold: `${told.join('\n')}\n` })
    on('command.register', () => ({ value: { command: 'gates-of-valhalla' } }))
    on('tool.register', () => ({ value: { tool: CALL.tool } }))
    on('ui.close', () => ({ value: undefined }))
    on('ui.open', () => ({ value: { isPlaced: true } }))
    on('session.start', (_, e) => ({ cwd: e.cwd }))
    await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
    await clock.settle()

    for (const surface of ['desktop', 'terminal'] as const) {
      const ui = await $.ui.mount({ ...PANE, surface } as never)
      const list = (await ui.find({ type: 'Select', key: 'model' })) as unknown as
        | { props: { options: unknown[] } }
        | undefined
      expect(list?.props.options).toHaveLength(shown)
      await ui.unmount()
    }
  })
}

test('a pick is kept for the next session, but not one agy no longer has', async ($, on) => {
  const started = agy(on, [result({ status: 'SUCCESS', response: 'ok' })], { antigravityModel: 'gemini-gone' })
  on('command.register', () => ({ value: { command: 'gates-of-valhalla' } }))
  on('tool.register', () => ({ value: { tool: CALL.tool } }))
  on('ui.close', () => ({ value: undefined }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await clock.settle()
  await $.tool.call(CALL)
  expect(started[0]?.argv).toContain('gemini-4-neon-high')
})

const REFUSAL =
  'Blocked: image generation quota is exhausted (`RESOURCE_EXHAUSTED`, HTTP 429: *"You have exhausted your capacity on this model. Your quota will reset after 2h37m16s."*). No file could be saved.'
const PAINT = { ...CALL, tool: 'mcp__gates-of-valhalla__antigravity_image' as const }

test('the time to paint again is read from a refusal, and from nothing else', async () => {
  expect(paintsAgainAt(REFUSAL, 1000)).toBe(1000 + ((2 * 60 + 37) * 60 + 16) * 1000)
  expect(paintsAgainAt('exhausted your capacity. Your quota will reset after 45.5s.', 0)).toBe(45_500)
  expect(paintsAgainAt('The quota is exhausted.', 0)).toBeUndefined()
  expect(paintsAgainAt('Your quota will reset after 2h.', 0)).toBeUndefined()
  expect(paintsAgainAt('exhausted; it will reset after lunch', 0)).toBeUndefined()
})

test('a refusal to paint is shown until its time is over', async ($, on) => {
  const at = Date.parse('2026-12-21T04:00:00Z')
  const kept: Record<string, unknown> = { now: at }
  agy(on, [result({ status: 'SUCCESS', response: REFUSAL, conversation_id: 'c-1' })], kept)
  on('fs.list', () => ({ value: [] }))

  // Words that only speak of a refusal are none.
  await $.tool.call({ ...CALL, tool_use_id: 'w1' })
  let ui = await mountCards($, PANE)
  expect(await ui.find({ type: 'Text', text: /^หมด$/ })).toBeUndefined()
  await ui.unmount()

  expect((await $.tool.call(PAINT)).isError).toBe(true)
  const then = new Date(at + ((2 * 60 + 37) * 60 + 16) * 1000)
  const time = `${then.getHours()}:${String(then.getMinutes()).padStart(2, '0')}`

  for (const surface of ['terminal', 'desktop', 'vscode', 'mobile'] as const) {
    ui = await mountCards($, { ...PANE, surface })
    expect(await ui.find({ type: 'Text', text: /^หมด$/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: new RegExp(`^รีเซ็ต ${time} น\\.$`) })).toBeDefined()
    await ui.unmount()
  }

  ui = await mountCards($, PANE)
  await clock.advance((2 * 60 + 38) * 60_000)
  expect(await ui.find({ type: 'Text', text: /^หมด$/ })).toBeUndefined()
  await ui.unmount()
})

test('a picture that comes through ends the refusal at once', async ($, on) => {
  const names: string[] = []
  agy(on, [result({ status: 'SUCCESS', response: REFUSAL, conversation_id: 'c-1' })])
  on('fs.list', () => ({
    value: names.map(name => ({ name, kind: 'file' as const, size: 1, mtimeMs: 0, isLink: false })),
  }))
  on('fs.copy', () => ({ value: undefined }))
  await $.tool.call(PAINT)
  const ui = await mountCards($, PANE)
  expect(await ui.find({ type: 'Text', text: /^หมด$/ })).toBeDefined()
  names.push('cat.jpg')
  await $.tool.call({ ...PAINT, tool_use_id: 'u2' })
  expect(await ui.find({ type: 'Text', text: /^หมด$/ })).toBeUndefined()
  await ui.unmount()
})

test('a new session still knows of the refusal, but not of one that is over', async ($, on) => {
  const kept: Record<string, unknown> = { paintsAgainAt: 60_000 }
  agy(on, [], kept)
  on('command.register', () => ({ value: { command: 'gates-of-valhalla' } }))
  on('tool.register', () => ({ value: { tool: CALL.tool } }))
  on('ui.close', () => ({ value: undefined }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await mountCards($, PANE)
  expect(await ui.find({ type: 'Text', text: /^หมด$/ })).toBeDefined()
  await clock.advance(61_000)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  expect(await ui.find({ type: 'Text', text: /^หมด$/ })).toBeUndefined()
  await ui.unmount()
})

test('what agy leaves out or tells as null is not taken for an answer or a count', async () => {
  const said = (result: object) => eventOf(JSON.stringify({ event: 'result', result }))
  expect(said({ status: 'SUCCESS' })).toEqual({ kind: 'result', isSuccess: false, text: '' })
  expect(said({ status: 'SUCCESS', response: null, usage: null })).toEqual({ kind: 'result', isSuccess: false, text: '' })
  expect(eventOf(JSON.stringify({ step_update: { step_type: 'agent_response', usage: null } }))).toBeUndefined()
})

test('a path that climbs out of the worktrees is sealed as what it leads to', async () => {
  expect(isSealed('.claude/worktrees/one/src/a.ts')).toBe(false)
  expect(isSealed('.claude/worktrees/one/.claude/settings.json')).toBe(true)
  expect(isSealed('.claude/worktrees/../settings.json')).toBe(true)
  expect(isSealed('C:\\p\\.claude\\worktrees\\x\\..\\..\\settings.json')).toBe(true)
  expect(isSealed('src/./a/../.git/config')).toBe(true)
  expect(isSealed('.claude/worktrees/x//../../settings.json')).toBe(true)
  expect(isSealed('.claude/../src/a.ts')).toBe(false)
})

test('pictures saved by a job that failed are told of, and so is the first of two', async ($, on) => {
  agy(on, [result({ status: 'ERROR', error: 'print timeout', conversation_id: 'c-1' })])
  on('fs.list', () => ({
    value: ['one.jpg', 'two.jpg'].map(name => ({ name, kind: 'file' as const, size: 1, mtimeMs: 0, isLink: false })),
  }))
  let isFull = false
  on('fs.copy', (_, e) => {
    if (isFull && e.to.endsWith('two.jpg')) {
      throw new Error('disk full')
    }

    return { value: undefined }
  })
  const paint = { ...CALL, tool: 'mcp__gates-of-valhalla__antigravity_image' as const }
  const both = await $.tool.call(paint)
  expect(both.text).toMatch(/print timeout[^]*Saved in the project: C:\/work\/app\/antigravity-images\/one\.jpg, C:\/work\/app\/antigravity-images\/two\.jpg/)
  isFull = true
  const first = await $.tool.call({ ...paint, tool_use_id: 'u2' })
  expect(first.text).toMatch(/Saved in the project: C:\/work\/app\/antigravity-images\/one\.jpg\]/)
})

test('a picture lost on the way is told of, though the job did well', async ($, on) => {
  agy(on, [result({ status: 'SUCCESS', response: 'painted', conversation_id: 'c-1' })])
  on('fs.list', () => ({
    value: ['one.jpg', 'two.jpg'].map(name => ({ name, kind: 'file' as const, size: 1, mtimeMs: 0, isLink: false })),
  }))
  on('fs.copy', (_, e) => {
    if (e.to.endsWith('two.jpg')) {
      throw new Error('disk full')
    }

    return { value: undefined }
  })
  const ran = await $.tool.call({ ...CALL, tool: 'mcp__gates-of-valhalla__antigravity_image' })
  expect(ran.result).toMatch(/one\.jpg\][^]*could be saved: /)
})

test('a file name with signs of Markdown in it is shown as it is', async ($, on) => {
  agy(on, [
    stepOf(1, 'ACTIVE', 'write_file', 'app/__init__.py'),
    stepOf(1, 'DONE', 'write_file', 'app/__init__.py'),
    result({ status: 'SUCCESS', response: 'ok' }),
  ])
  await $.tool.call(CALL)
  const ui = await mountCards($, { ...PANE, surface: 'desktop' })
  await ui.press({ key: 'read-agy-u1' })
  expect(await ui.find({ type: 'Markdown', text: /\[\\_\\_init\\_\\_\.py\]/ })).toBeDefined()
  await ui.unmount()
})

test('a wait told in milliseconds is not taken for minutes', async () => {
  expect(paintsAgainAt('Quota exhausted. It will reset after 500ms.', 1000)).toBeUndefined()
  expect(paintsAgainAt('Quota exhausted. It will reset after 1h5m2s.', 0)).toBe(3_902_000)
})

test("the switch's row says ready only once agy has told, and used up at nothing left", async ($, on) => {
  const says = (quota?: object, inquiry = 'none') =>
    stateOf({ antigravity: { isOn: true, jobs: 0, quota, inquiry } } as never, WORDS.en)
  expect(says(undefined, 'under way')).toBe('On')
  expect(says(undefined, 'failed')).toBe('On')
  expect(says({ fiveHour: 1, weekly: 1 })).toBe('Ready for work')
  expect(says({ fiveHour: 0.05, weekly: 1 })).toBe('Quota running low')
  expect(says({ fiveHour: 1, weekly: 0.001 })).toBe('Quota used up')
})
