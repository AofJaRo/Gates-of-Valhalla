import type { AgentInfo, On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'
import { mountCards } from './cards'

import { sceneOf } from '../hooks/cast'
import { ANTIGRAVITY, catOf } from '../hooks/cats'
import { gearOf } from '../hooks/gear'
import { earsOf, trailOf } from '../hooks/trim'
import { NOTHING, REMEMBERED, endTool, endTurn, forget, markAsked, poseOf, spend, startTool, startTurn, type Pose } from '../hooks/office'
import { WORDS } from '../hooks/words'
import type { Activities } from '../types'

const PANE = {
  plugin: 'gates-of-valhalla',
  component: 'Pane',
  requestId: 'gates-of-valhalla',
  props: {
    title: 'Gates of Valhalla',
    isFocused: false,
    bodyColumns: 40,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 30 },
    view: {},
  },
} as const

const SCOUT: AgentInfo = {
  id: 'a1',
  description: 'หาไฟล์ config',
  type: 'Explore',
  status: 'running',
  kind: 'local_agent',
  hasRow: true,
  taskStatus: 'running',
  label: 'หาไฟล์ config',
  startTime: 1,
  cwd: '/',
  tokenCount: 0,
  tokenSamples: [],
}

const seat = (on: On, agents: AgentInfo[]) => {
  const clock = mock.clock(on)
  mock.store(on)
  on('agent.list', () => ({ value: agents }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', () => ({ text: '' }))

  return clock
}

const SURFACES = ['terminal', 'desktop', 'vscode', 'mobile'] as const

test('Claude rests before its first turn, on every surface', async ($, on) => {
  seat(on, [])

  for (const surface of SURFACES) {
    const ui = await mountCards($, { ...PANE, surface })
    expect(await ui.find({ type: 'Text', text: /งีบอยู่/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /^หลับ 5$/ })).toBeDefined()
    await ui.unmount()
  }
})

test('a character shows the tool while it runs, then thinks again', async ($, on) => {
  seat(on, [SCOUT])
  let release = () => {}
  const held = new Promise<void>(resolve => (release = resolve))
  on('tool.call', async () => {
    await held

    return { result: {} }
  })

  await $.turn.start({ text: 'go', turnId: 't1', agentId: 'a1' })
  const ui = await mountCards($, { ...PANE, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: /กำลังคิด/ })).toBeDefined()

  const call = $.tool.call({ tool: 'Grep', pattern: 'find-me', agentId: 'a1' })
  let seen
  for (let i = 0; i < 50 && seen === undefined; i += 1) {
    seen = await ui.find({ type: 'Text', text: /กำลังอ่าน/ })
  }
  expect(seen).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^find-me$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^●$/ })).toBeDefined()

  release()
  await call
  expect(await ui.find({ type: 'Text', text: /กำลังอ่าน/ })).toBeUndefined()
  expect(await ui.find({ type: 'Text', text: /^✓$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /กำลังคิด/ })).toBeDefined()
  await ui.unmount()
})

test('an answered turn is done, an interrupted one is not', async ($, on) => {
  seat(on, [])
  const end = { text: '', answer: '', turnId: 't1' }

  for (const [reason, words] of [
    ['answer', /เสร็จแล้ว/],
    ['aborted', /หยุดกลางคัน/],
  ] as const) {
    await $.turn.start({ text: 'go', turnId: 't1' })
    await $.turn.complete({ ...end, reason } as never)
    const ui = await mountCards($, { ...PANE, surface: 'desktop' })
    expect(await ui.find({ type: 'Text', text: words })).toBeDefined()
    await ui.unmount()
  }
})

test("a character's button opens that agent's transcript", async ($, on) => {
  seat(on, [SCOUT])
  const viewed: unknown[] = []
  on('ui.view', (_, e) => {
    viewed.push(e.agentId)

    return { value: {} }
  })

  const ui = await mountCards($, { ...PANE, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: /เทพผู้ส่งสาร/ })).toBeDefined()
  await ui.press({ key: 'view-a1' })
  expect(viewed).toEqual(['a1'])
  await ui.unmount()
})

test('a finished card tells its tally and unfolds its steps', async ($, on) => {
  seat(on, [])
  on('tool.call', (_, e) =>
    e.tool === 'Bash' ? { deny: 'no' } : { result: {} },
  )
  await $.turn.start({ text: 'go', turnId: 't1' })

  for (let i = 0; i < 14; i += 1) {
    await $.tool.call({ tool: 'Read', file_path: `C:\\src\\file${i}.ts` })
  }
  await $.tool.call({ tool: 'Bash', command: 'npm test', description: 'Run the tests' })
  await $.turn.complete({ text: '', answer: '', turnId: 't1', reason: 'answer' } as never)

  for (const surface of SURFACES) {
    const ui = await mountCards($, { ...PANE, surface })
    expect(await ui.find({ type: 'Text', text: /^อ่าน 14 · รันคำสั่ง 1$/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /^file13\.ts$/ })).toBeUndefined()

    await ui.press({ key: 'fold-main' })
    expect(await ui.find({ type: 'Text', text: /^file13\.ts$/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /^Run the tests$/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /^✕$/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /อีก 3 ขั้น/ })).toBeDefined()

    await ui.press({ key: 'fold-main' })
    expect(await ui.find({ type: 'Text', text: /^file13\.ts$/ })).toBeUndefined()
    await ui.unmount()
  }
})

test('every cat is drawn in every pose, within what an Svg may hold', async () => {
  const poses = Object.keys(catOf().sheet) as Pose[]
  expect(poses.length).toBe(11)

  for (const type of [undefined, 'Explore', 'Plan', 'general-purpose', ANTIGRAVITY, 'a', 'b', 'c', 'd']) {
    for (const pose of poses) {
      const scene = sceneOf(type, pose, '#F0924F', { kind: 'mcp', name: 'SAP GUI' })
      expect(scene).toMatch(/base64,UklGR/)
      expect(scene).not.toMatch(/undefined/)
      expect(scene.length).toBeLessThan(131072)
    }
  }
})

test('gear is told from the tool: skills, servers, and neither', async () => {
  const name = (tool: string, input = {}) => gearOf(tool, input)?.name

  expect(gearOf('Skill', { skill: 'slide-deck' })).toEqual({ kind: 'skill', name: 'slide-deck' })
  expect(name('Read', { file_path: 'C:\\x\\skills\\poteto-mode\\SKILL.md' })).toBe('poteto-mode')
  expect(name('Bash', { command: 'head -c 9 ~/a/skills/unslop/SKILL.md | cat' })).toBe('unslop')
  expect(name('Bash', { command: 'python x.py # skills/unslop/SKILL.md' })).toBeUndefined()
  expect(name('Bash', { command: 'ls skills/*/SKILL.md' })).toBeUndefined()
  expect(name('Read', { file_path: 'C:\\x\\README.md' })).toBeUndefined()

  expect(name('mcp__plugin_sap-gui-agent_sap-gui__sap_status')).toBe('SAP GUI')
  expect(name('mcp__claude-in-chrome__navigate')).toBe('Chrome')
  expect(name('mcp__plugin_azure_context7__query-docs')).toBe('Context7')
  expect(name('mcp__1a59c906-04da-521d-bda7-7f71b9f9e01c__batch')).toBe('Connector')
  expect(name('mcp__ccd_turn__update_plan')).toBeUndefined()
  expect(name('mcp__gates-of-valhalla__ask_antigravity')).toBeUndefined()
})

test('the skills and servers of a turn lie on the card', async ($, on) => {
  seat(on, [])
  on('tool.call', () => ({ result: {} }))
  on('skill.prompt', (_, e) => ({ text: e.text }))
  const typed = { skill: 'commit', text: 'x' }
  await $.skill.prompt(typed)
  await $.turn.start({ text: 'go', turnId: 't1' })
  const query = { tool: 'mcp__sap-table-fields__get_table_fields', tabname: 'MARA' } as never
  await $.tool.call(query)
  await $.tool.call(query)
  await $.tool.call({ tool: 'Skill', skill: 'slide-deck' })
  // The engine tells of the same skill again as it expands it.
  await $.skill.prompt({ skill: 'slide-deck:slide-deck', text: 'x' })

  for (const surface of SURFACES) {
    const ui = await mountCards($, { ...PANE, surface })
    expect(await ui.find({ type: 'Text', text: /^SAP Table Fields ×2$/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /^commit$/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /^slide-deck ×/ })).toBeUndefined()
    expect(await ui.find({ type: 'Text', text: /^MCP 2 · สกิล 1$/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /^get_table_fields$/ })).toBeDefined()
    await ui.unmount()
  }

  await $.turn.start({ text: 'go', turnId: 't2' })
  const ui = await mountCards($, { ...PANE, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: /^commit$/ })).toBeUndefined()
  await ui.unmount()
})

test('the card names the server in use', async ($, on) => {
  seat(on, [])
  let release = () => {}
  const held = new Promise<void>(resolve => (release = resolve))
  on('tool.call', async () => {
    await held

    return { result: {} }
  })
  await $.turn.start({ text: 'go', turnId: 't1' })
  const ui = await mountCards($, { ...PANE, surface: 'desktop' })
  const call = $.tool.call({ tool: 'mcp__sap-docs__search', query: 'ALV' } as never)
  const using = { type: 'Text', text: /^กำลังใช้ SAP Docs$/ } as const
  for (let i = 0; i < 50 && !(await ui.find(using)); i += 1);
  expect(await ui.find(using)).toBeDefined()
  release()
  await call
  await ui.unmount()
})

test('every cat sleeps until its work comes, and again when it is put away', async ($, on) => {
  const agents: AgentInfo[] = []
  const clock = seat(on, agents)
  on('prompt.submit', (_, e) => ({ text: e.text }))
  const asleep = (name: string) => ({ type: 'Box', key: `rest-${name}` }) as const
  const everyone = ['Explore', 'Plan', 'general-purpose', ANTIGRAVITY, 'subagent']

  for (const surface of SURFACES) {
    const ui = await mountCards($, { ...PANE, surface })
    for (const one of everyone) {
      expect(await ui.find(asleep(one))).toBeDefined()
    }
    await ui.unmount()
  }

  await $.turn.start({ text: 'go', turnId: 't1' })
  agents.push(SCOUT, { ...SCOUT, id: 'a2', type: 'sap-gui-operator' })
  await $.turn.start({ text: 'go', turnId: 's1', agentId: 'a1' } as never)
  const working = await mountCards($, { ...PANE, surface: 'desktop' })
  expect(await working.find(asleep('Explore'))).toBeUndefined()
  expect(await working.find(asleep('subagent'))).toBeUndefined()
  expect(await working.find(asleep('Plan'))).toBeDefined()
  await working.unmount()

  // Finished, it keeps its card until the person's next message.
  await $.turn.complete({ text: '', answer: '', turnId: 's1', agentId: 'a1', reason: 'answer' } as never)
  agents[0] = { ...SCOUT, status: 'completed' }
  const finished = await mountCards($, { ...PANE, surface: 'desktop' })
  expect(await finished.find(asleep('Explore'))).toBeUndefined()
  await finished.unmount()

  await clock.advance(10)
  await $.prompt.submit({ text: 'next', origin: { kind: 'composer' }, wait: false } as never)
  const later = await mountCards($, { ...PANE, surface: 'desktop' })
  expect(await later.find(asleep('Explore'))).toBeDefined()
  expect(await later.find({ key: 'view-a1' } as never)).toBeUndefined()
  await later.press({ key: 'earlier' })
  expect(await later.find({ key: 'view-a1' } as never)).toBeDefined()
  await later.unmount()
})

test('a report from the background puts no finished cat away, the person’s message does', async ($, on) => {
  const agents: AgentInfo[] = []
  const clock = seat(on, agents)
  on('prompt.submit', (_, e) => ({ text: e.text }))
  const send = async (kind: 'composer' | 'task-notification' | 'peer' | 'scheduled-trigger', turnId: string) => {
    await clock.advance(10)
    await $.prompt.submit({ text: 'x', origin: { kind }, wait: false } as never)
    await $.turn.start({ text: 'x', turnId })
  }
  const failed = { type: 'Box', key: 'rest-Explore' } as const

  await send('composer', 't1')
  agents.push({ ...SCOUT, status: 'failed' })
  await $.turn.start({ text: 'go', turnId: 's1', agentId: 'a1' } as never)
  await $.turn.complete({ text: '', answer: '', turnId: 's1', agentId: 'a1', reason: 'error' } as never)
  await $.turn.complete({ text: '', answer: '', turnId: 't1', reason: 'answer' } as never)

  await send('task-notification', 't2')
  await send('peer', 't3')
  await send('scheduled-trigger', 't3b')
  const reported = await mountCards($, { ...PANE, surface: 'desktop' })
  expect(await reported.find(failed)).toBeUndefined()
  await reported.unmount()

  await send('composer', 't4')
  const asked = await mountCards($, { ...PANE, surface: 'desktop' })
  expect(await asked.find(failed)).toBeDefined()
  await asked.unmount()
})

test('nothing moves smoothly without end, and finished work rests', async () => {
  const smooth = /animation:[^;}]*(ease|linear)[^;}]*infinite/
  const scenes = (['idle', 'thinking', 'typing', 'failed', 'done'] as const).map(pose =>
    sceneOf('Explore', pose, '#fff'),
  )
  for (const drawn of [...scenes, earsOf('#fff', true), trailOf('#fff')]) {
    expect(drawn).not.toMatch(smooth)
  }
})

test("every picture's height is kept by its box, or a scroll jumps back", async ($, on) => {
  seat(on, [SCOUT])
  const ui = await mountCards($, { ...PANE, surface: 'desktop' })
  const pictures = await ui.findAll({ type: 'Svg' })
  const boxes = await ui.findAll({ type: 'Box' })
  type Node = { type?: string; props?: { height?: number; minHeight?: number }; children?: Node[] }
  const kept = (boxes as Node[]).flatMap(box =>
    (box.children ?? [])
      .filter(child => child.type === 'Svg')
      .map(child => (box.props?.minHeight ?? 0) * 20 - (child.props?.height ?? 0)),
  )
  // The two switches' pictures are in Buttons, each beside two lines of text.
  expect(kept.length).toBe(pictures.length - 2)
  expect(kept.every(spare => Math.abs(spare) < 0.01)).toBe(true)
  await ui.unmount()
})

test('the ears touch their card: the app takes a gap of 0 for none given', async ($, on) => {
  seat(on, [SCOUT])
  const ui = await mountCards($, { ...PANE, surface: 'desktop' })
  type Node = { type?: string; props?: { gap?: unknown; height?: number }; children?: Node[] }
  const cards = ((await ui.findAll({ type: 'Box' })) as Node[]).filter(box => {
    const picture = box.children?.[0]?.children?.[0]

    return picture?.type === 'Svg' && picture.props?.height === 20
  })
  expect(cards.length).toBeGreaterThan(0)
  for (const { props } of cards) {
    expect(props?.gap).toBeGreaterThan(0)
    expect(props?.gap).toBeLessThan(0.05)
  }
  await ui.unmount()
})

test('the heading counts the cats that need a look, and puts them first', async ($, on) => {
  const many = Array.from({ length: 9 }, (_, i): AgentInfo => ({
    ...SCOUT,
    id: `busy${i}`,
    startTime: 10 + i,
  }))
  seat(on, [...many, { ...SCOUT, id: 'cut', status: 'failed', taskStatus: 'failed' }])

  for (const surface of SURFACES) {
    const ui = await mountCards($, { ...PANE, surface })
    expect(await ui.find({ type: 'Text', text: /^ต้องดู 1$/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /กำลังทำงาน 9/ })).toBeDefined()
    // Ten cats, eight cards: the oldest is the one that failed.
    expect(await ui.find({ key: 'view-cut' })).toBeDefined()
    await ui.unmount()
  }
})

test('with nothing to look at, the heading does not ask for it', async ($, on) => {
  seat(on, [SCOUT])
  const ui = await mountCards($, { ...PANE, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: /ต้องดู/ })).toBeUndefined()
  expect(await ui.find({ type: 'Text', text: /^กำลังทำงาน 1/ })).toBeDefined()
  await ui.unmount()
})

test('what agents did long ago is let go, but nothing of those at work or kept', async () => {
  const loops = Array.from({ length: REMEMBERED + 10 }, (_, at) => `a${at}`)
  const ended = loops.reduce<Activities>(
    (all, loop, at) => endTurn(startTurn(all, loop, at), loop, { isAnswered: true, now: at + 1 }),
    endTurn(startTurn({}, 'main', 0), 'main', { isAnswered: true, now: 0 }),
  )
  const all = startTurn(ended, 'busy', 0)
  const left = Object.keys(forget(all, loop => loop === 'a3'))
  expect(left.toSorted()).toEqual(['main', 'busy', 'a3', ...loops.slice(10)].toSorted())

  const few = Object.fromEntries(Object.entries(all).slice(0, REMEMBERED))
  expect(forget(few, () => false)).toBe(few)
})

test('the cards of a message keep all there is to tell, and of earlier ones what their status does not', async ($, on) => {
  const told: AgentInfo[] = []
  const clock = seat(on, told)
  on('prompt.submit', (_, e) => ({ text: e.text }))
  const say = () => $.prompt.submit({ text: 'go', origin: { kind: 'composer' }, wait: false } as never)
  await say()
  await clock.advance(1000)

  // Three that last seven, eight and nine seconds, then many more.
  for (let at = 0; at < REMEMBERED + 5; at += 1) {
    const id = `a${at}`
    await $.turn.start({ text: 'go', turnId: id, agentId: id } as never)
    await clock.advance(at < 3 ? (7 + at) * 1000 : 1000)
    await $.turn.complete({ turnId: id, agentId: id, text: '', answer: '', reason: at === 1 ? 'aborted' : 'answer' } as never)
  }

  told.push(
    { ...SCOUT, id: 'a0', status: 'completed', startTime: 1000 },
    { ...SCOUT, id: 'a1', status: 'completed', startTime: 1000 },
    { ...SCOUT, id: 'a2', status: 'idle', startTime: 1000 },
  )
  const lasting = async () => {
    const ui = await mountCards($, { ...PANE, surface: 'terminal' })

    if (await ui.find({ type: 'Button', key: 'earlier' })) {
      await ui.press({ key: 'earlier' })
    }

    const seen = await Promise.all(
      [7, 8, 9].map(async seconds => {
        const all = (await ui.findAll({ type: 'Text' })) as unknown as { text: string }[]

        return all.some(({ text }) => text === WORDS.th.lasted(0, seconds))
      }),
    )
    await ui.unmount()

    return seen
  }

  // Claude goes on by itself, as when an agent reports.
  await $.turn.start({ text: 'go', turnId: 't1' } as never)
  expect(await lasting()).toEqual([true, true, true])

  await clock.advance(1000)
  await say()
  await $.turn.start({ text: 'go', turnId: 't2' } as never)
  expect(await lasting()).toEqual([false, true, true])
})

test('an agent whose end went untold does not work for ever', async ($, on) => {
  const told: AgentInfo[] = [{ ...SCOUT, status: 'running' }]
  seat(on, told)
  await $.turn.start({ text: 'go', turnId: 't1', agentId: 'a1' } as never)
  const ui = await mountCards($, { ...PANE, surface: 'terminal' })
  expect(await ui.find({ type: 'Text', text: /เสร็จแล้ว/ })).toBeUndefined()
  await ui.unmount()
  told[0] = { ...SCOUT, status: 'completed' }
  const later = await mountCards($, { ...PANE, surface: 'terminal' })
  expect(await later.find({ type: 'Text', text: /เสร็จแล้ว/ })).toBeDefined()
  await later.unmount()
})

test('a skill a subagent loads while Claude rests is not told of Claude', async ($, on) => {
  seat(on, [SCOUT])
  let kept: Activities = {}
  on('state.set', (_, e, next) => {
    kept = e.key === 'activities' ? (e.value as unknown as { value: Activities }).value : kept

    return next(e)
  })
  on('skill.prompt', (_, e) => ({ text: e.text }))
  on('tool.call', async () => {
    await $.skill.prompt({ skill: 'pdf', text: 'x' } as never)

    return { result: {} }
  })
  await $.turn.start({ text: 'go', turnId: 't2', agentId: 'a1' } as never)
  await $.tool.call({ tool: 'Skill', skill: 'pdf', agentId: 'a1', tool_use_id: 'u1' } as never)
  await $.turn.complete({ turnId: 't2', agentId: 'a1', text: '', answer: '', reason: 'answer' } as never)
  await $.turn.start({ text: 'go', turnId: 't1' } as never)
  expect(kept.main?.gears).toEqual([])
  expect(kept.a1?.gears.map(({ name }) => name)).toEqual(['pdf'])
})

test('an agent that was stopped holds no tool any more', async ($, on) => {
  const told: AgentInfo[] = [{ ...SCOUT }]
  const clock = seat(on, told)
  let release = () => {}
  const held = new Promise<void>(resolve => (release = resolve))
  on('tool.call', async () => {
    await held

    return { result: {} }
  })
  await $.turn.start({ text: 'go', turnId: 't1', agentId: 'a1' } as never)
  const call = $.tool.call({ tool: 'mcp__lens__look', agentId: 'a1', tool_use_id: 'u1' } as never)
  await clock.settle()
  const isUsing = async () => {
    const ui = await mountCards($, { ...PANE, surface: 'terminal' })
    const found = await ui.find({ type: 'Text', text: WORDS.th.using('Lens') })
    await ui.unmount()

    return found !== undefined
  }
  expect(await isUsing()).toBe(true)
  told[0] = { ...SCOUT, status: 'killed' }
  expect(await isUsing()).toBe(false)
  release()
  await call
})

test('earlier work beyond the cards on show is told of', async ($, on) => {
  const told: AgentInfo[] = []
  const clock = seat(on, told)
  on('prompt.submit', (_, e) => ({ text: e.text }))

  for (let at = 0; at < 10; at += 1) {
    await $.turn.start({ text: 'go', turnId: `a${at}`, agentId: `a${at}` } as never)
    await $.turn.complete({ turnId: `a${at}`, agentId: `a${at}`, text: '', answer: '', reason: 'answer' } as never)
    told.push({ ...SCOUT, id: `a${at}`, status: 'completed' })
  }

  await clock.advance(1000)
  await $.prompt.submit({ text: 'next', origin: { kind: 'composer' }, wait: false } as never)
  const ui = await mountCards($, { ...PANE, surface: 'terminal' })
  expect(await ui.find({ type: 'Text', text: WORDS.th.andMore(2) })).toBeUndefined()
  await ui.press({ key: 'earlier' })
  expect(await ui.find({ type: 'Text', text: WORDS.th.andMore(2) })).toBeDefined()
  await ui.unmount()
})

test('of many steps at once none still running is let go', async () => {
  const steps = Array.from({ length: 13 }, (_, at) => ({ id: `s${at}`, tool: 'Agent', detail: '' }))
  const begun = steps.reduce((all, one) => startTool(all, 'main', one, 0), startTurn({}, 'main', 0))
  const left = steps.slice(1).reduce((all, { id }) => endTool(all, 'main', id, true), begun)
  expect(poseOf(left.main)).toBe('delegating')
  const more = steps.reduce((all, one) => startTool(all, 'main', { ...one, id: `m${one.id}` }, 0), endTool(left, 'main', 's0', true))
  expect(more.main!.steps).toHaveLength(13)
})

test('a tool that starts after the end of a turn wakes nobody', async () => {
  const over = endTurn(startTurn({}, 'main', 0), 'main', { isAnswered: true, now: 5 })
  expect(startTool(over, 'main', { id: 's', tool: 'Bash', detail: '' }, 9)).toBe(over)
})

test('nothing told of tokens is not told as none used', async () => {
  const begun = startTurn({}, 'main', 0)
  expect(spend(begun, 'main', NOTHING)).toBe(begun)
  const spent = { read: 1, written: 1, reread: 0 }
  expect(spend(spend(begun, 'main', spent), 'main', spent).main!.spent).toEqual(spent)
})

test('beside the agent in view the way back is offered, not the way there', async ($, on) => {
  seat(on, [SCOUT])
  const asked: unknown[] = []
  on('ui.view', (_, e) => {
    asked.push(e.agentId)

    return { value: { deny: 'it was stopped' } }
  })
  const toasts: unknown[] = []
  on('ui.toast', (_, e) => {
    toasts.push(e.text)

    return { value: undefined }
  })
  await $.turn.start({ text: 'go', turnId: 't1', agentId: 'a1' } as never)
  const ui = await mountCards($, { ...PANE, surface: 'terminal', props: { ...PANE.props, view: { agentId: 'a1' } } } as never)
  expect(await ui.find({ type: 'Button', key: 'view-a1' })).toBeUndefined()
  await ui.press({ key: 'leave-a1' })
  expect(asked).toEqual([undefined])
  // One the engine cannot show is told of.
  expect(toasts).toContain('it was stopped')
  await ui.unmount()
})

test('a tool with no turn around it is seen while it runs, and no longer', async () => {
  const use = (id: string) => ({ id, tool: 'Read', detail: '' })
  const both = startTool(startTool({}, 'main', use('a'), 0), 'main', use('b'), 0)
  const one = endTool(both, 'main', 'a', true)
  expect(poseOf(one.main)).toBe('reading')
  expect(endTool(one, 'main', 'b', true)).toEqual({})
  // A turn that begins meanwhile is told of its own end.
  const turn = startTurn(both, 'main', 1)
  expect(endTool(startTool(turn, 'main', use('c'), 1), 'main', 'c', true).main!.phase).toBe('working')
})

test('a question to the person goes before whatever else runs', async () => {
  const begun = startTool(startTurn({}, 'main', 0), 'main', { id: 'q', tool: 'AskUserQuestion', detail: '' }, 0)
  const both = startTool(begun, 'main', { id: 'r', tool: 'Read', detail: '' }, 0)
  expect(poseOf(both.main)).toBe('asking')
  expect(poseOf(endTool(both, 'main', 'q', true).main)).toBe('reading')
})

test('the end of a turn nobody knows of tells of nothing', async () => {
  expect(endTurn({}, 'main', { isAnswered: false, now: 5 })).toEqual({})
})

test('of a turn the person wrote into, the next goes on from what came after', async () => {
  const used = (read: number) => ({ read, written: 0, reread: 0 })
  const both = spend(startTurn(startTurn({}, 'main', 0), 'a1', 0), 'main', used(200))
  const asked = markAsked(spend(both, 'a1', used(50)))
  const over = ['main', 'a1'].reduce(
    (all, loop) => endTurn(all, loop, { isAnswered: true, now: 20 }),
    spend(spend(asked, 'main', used(230)), 'a1', used(80)),
  )
  expect(over.main!.spent).toEqual(used(230))
  expect(startTurn(over, 'main', 30, { since: 10 }).main!.spent).toEqual(used(30))
  // An agent that worked across it is told of in full, as it stays in this round.
  expect(startTurn(over, 'a1', 30, { since: 10 }).a1!.spent).toEqual(used(80))
  expect(startTurn(over, 'main', 30, { since: 25 }).main!.spent).toBeUndefined()
  // The log may stand at a guess when the person writes, higher than the count that comes.
  const guessed = markAsked(spend(startTurn({}, 'main', 0), 'main', used(900)), used(200))
  const told = endTurn(spend(guessed, 'main', used(300)), 'main', { isAnswered: true, now: 20 })
  expect(startTurn(told, 'main', 30, { since: 10 }).main!.spent).toEqual(used(100))
})
