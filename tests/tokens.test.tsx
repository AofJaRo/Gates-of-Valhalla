import type { AgentInfo, On, TurnStepChunk } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'
import { mountCards } from './cards'

import { noteOn } from '../hooks/names'
import { guessOf } from '../hooks/office'
import { meterOf } from '../hooks/trim'
import { WORDS } from '../hooks/words'

const PANE = {
  plugin: 'gates-of-valhalla',
  component: 'Pane',
  requestId: 'gates-of-valhalla',
  props: {
    title: 'office',
    isFocused: false,
    bodyColumns: 40,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 30 },
    view: {},
  },
} as const

const THOR = {
  id: 'a1',
  description: 'tidy up',
  type: 'general-purpose',
  status: 'running',
  kind: 'local_agent',
  hasRow: true,
  taskStatus: 'running',
  label: 'tidy up',
  startTime: 1,
  cwd: '/',
  tokenCount: 0,
  tokenSamples: [],
} as AgentInfo

const usage = (read: number, written: number) => ({
  model: 'm',
  input_tokens: 100,
  cache_creation_input_tokens: read - 100,
  output_tokens: written,
  cache_read_input_tokens: 90_000,
})
const STEP = { turnId: 't', index: 0, model: 'm', messageCount: 1 }

/** An engine whose one request says some words, waits, and then is counted. */
const seat = (on: On, agents: AgentInfo[] = [THOR]) => {
  const clock = mock.clock(on)
  mock.store(on)
  /** Each drawing asks once who is at work. */
  let drawings = 0
  on('agent.list', () => {
    drawings += 1

    return { value: agents }
  })
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', () => ({ text: '' }))
  let release = () => {}
  const held = new Promise<void>(resolve => (release = resolve))
  on('turn.step', async function* (_, e) {
    yield { kind: 'text', index: 0, text: 'word'.repeat(300) } as TurnStepChunk
    await held
    const spent = usage(2000, 500)
    yield { kind: 'stop', stopReason: 'end_turn', usage: spent } as TurnStepChunk

    return { ...e, answer: '', toolUses: [], stopReason: 'end_turn', usage: spent }
  })

  return { clock, release: () => release(), drawings: () => drawings }
}

test('the counter runs while a cat works, and the round is summed up after', async ($, on) => {
  const { clock, release } = seat(on)
  await $.turn.start({ text: 'go', turnId: 't' })
  await $.turn.start({ text: 'go', turnId: 'u', agentId: 'a1' })
  const ui = await mountCards($, { ...PANE, surface: 'desktop' })
  const said = (text: RegExp) => ui.find({ type: 'Text', text })
  const counted = async () =>
    (await ui.findAll({ type: 'Svg' })).map(one => one.props.alt).filter(one => /โทเค็น/.test(String(one)))
  expect(await counted()).toEqual([])

  const stream = $.turn.step(STEP)
  const kinds: string[] = []
  const heard = (async () => {
    for await (const chunk of stream) {
      kinds.push(chunk.kind)
    }
  })()
  await clock.advance(1000)
  expect(await counted()).toEqual(['600 โทเค็น'])

  release()
  await heard
  expect(kinds).toEqual(['text', 'stop'])
  expect(await counted()).toEqual(['2500 โทเค็น'])

  for await (const _ of $.turn.step({ ...STEP, turnId: 'u', agentId: 'a1' }));
  for await (const _ of $.turn.step({ ...STEP, index: 1 }));
  const end = { text: '', answer: '', reason: 'answer' }
  await $.turn.complete({ ...end, turnId: 'u', agentId: 'a1' } as never)
  await $.turn.complete({ ...end, turnId: 't' } as never)
  expect(await counted()).toEqual([])
  expect(await said(/^รอบนี้ใช้ 5\.0k โทเค็น$/)).toBeDefined()
  expect(await said(/^อ่านใหม่ 4\.0k · เขียน 1\.0k · อ่านซ้ำ 180\.0k$/)).toBeDefined()
  expect(await said(/^รอบนี้ใช้ 2\.5k โทเค็น$/)).toBeDefined()
  expect(await said(/^Claude ทั้งทีม 7\.5k โทเค็น$/)).toBeDefined()

  // The next round starts from nothing.
  // On its own again, for the same message: the count goes on.
  await $.turn.start({ text: 'go', turnId: 'v' })
  expect(await counted()).toEqual(['5000 โทเค็น'])
  await ui.unmount()
})

test('the round adds up every turn since the message, a helper called on again included', async ($, on) => {
  const { clock, release } = seat(on)
  on('prompt.submit', (_, e) => ({ text: e.text }))
  release()
  const say = () => $.prompt.submit({ text: 'go', origin: { kind: 'composer' }, wait: false } as never)
  const work = async (turnId: string, agentId?: string) => {
    const loop = { turnId, ...(agentId && { agentId }) }
    await $.turn.start({ text: 'go', ...loop } as never)
    for await (const _ of $.turn.step({ ...STEP, ...loop } as never) as never as AsyncIterable<unknown>);
    await $.turn.complete({ text: '', answer: '', reason: 'answer', ...loop } as never)
  }
  const total = async (count: string) => {
    const ui = await mountCards($, { ...PANE, surface: 'desktop' })
    const found = await ui.find({ type: 'Text', text: `Claude ทั้งทีม ${count} โทเค็น` })
    await ui.unmount()

    return found !== undefined
  }
  await say()
  await work('t1')
  await work('u1', 'a1')
  expect(await total('5.0k')).toBe(true)
  // Its report has the lead go on, and the lead calls on it again.
  await work('t2')
  expect(await total('7.5k')).toBe(true)
  const ui = await mountCards($, { ...PANE, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: 'รอบนี้ใช้ 5.0k โทเค็น' })).toBeDefined()
  await ui.unmount()
  await work('u2', 'a1')
  expect(await total('10.0k')).toBe(true)
  // The next message is typed while a turn works: what that turn uses is not the new one's.
  await clock.advance(1000)
  await $.turn.start({ text: 'go', turnId: 't3' })
  for await (const _ of $.turn.step({ ...STEP, turnId: 't3' } as never) as never as AsyncIterable<unknown>);
  await clock.advance(1000)
  await say()
  await clock.advance(1000)
  await $.turn.complete({ text: '', answer: '', reason: 'answer', turnId: 't3' } as never)
  await work('t4')
  const last = await mountCards($, { ...PANE, surface: 'desktop' })
  expect(await last.find({ type: 'Text', text: 'รอบนี้ใช้ 2.5k โทเค็น' })).toBeDefined()
  await last.unmount()
})

test('the counter waits while a cat is on its way, and goes on when it is there', async ($, on) => {
  const { clock, release, drawings } = seat(on)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop', props: { ...PANE.props, bodyColumns: 82 } } as never)
  const pictures = async () =>
    ((await ui.findAll({ type: 'Svg' })) as unknown as { props: { source: string; alt: string } }[]).map(one => one.props)
  const isWalking = async () => (await pictures()).some(({ source }) => source.includes('@keyframes go{'))
  const isCounted = async () => (await pictures()).some(({ alt }) => /600/.test(alt))

  // Its turn wakes the lead, which walks out of the meadow.
  await $.turn.start({ text: 'go', turnId: 't' })
  expect(await isWalking()).toBe(true)
  const stream = $.turn.step(STEP)
  const heard = (async () => {
    for await (const _ of stream);
  })()
  const before = drawings()
  await clock.advance(1000)
  expect(await isWalking()).toBe(true)
  // The others close up, and are drawn as they arrive: all at 500, and one that waited at 750.
  expect(drawings()).toBe(before + 2)
  await clock.advance(5000)
  expect(await isWalking()).toBe(false)
  expect(await isCounted()).toBe(true)

  release()
  await heard
  await ui.unmount()
})

test('the counter is drawn on every surface', async ($, on) => {
  const { release } = seat(on)
  release()
  await $.turn.start({ text: 'go', turnId: 't' })
  for await (const _ of $.turn.step(STEP));

  for (const surface of ['terminal', 'desktop', 'vscode', 'mobile'] as const) {
    const ui = await mountCards($, { ...PANE, surface })
    const text = surface === 'terminal' ? /^2,500 โทเค็น$/ : /^โทเค็น$/
    expect(await ui.find({ type: 'Text', text })).toBeDefined()
    await ui.unmount()
  }
})

test('the digits come to rest on the number, from wherever they roll', async () => {
  for (const [from, to] of [[0, 7], [0, 1234], [999, 1000], [1234, 98_765], [5000, 4000], [31, 31], [0, 1_234_567]] as const) {
    const { source } = meterOf(from, to)
    const places = [...source.matchAll(/--y:(-?\d+)px">(.*?)<\/g>/g)]
    const rests = places.map(([, y, digits]) => {
      const row = Math.abs(Number(y)) / 18

      return new RegExp(`y="${row * 18 + 13}">(\\d)<`).exec(digits!)?.[1]
    })
    expect(rests.join('')).toBe(String(to))
    expect(source.length).toBeLessThan(6000)
  }
})

test('a guess is near what such a text comes to', async () => {
  expect(guessOf('')).toBe(0)
  expect(guessOf('word'.repeat(10))).toBe(20)
  expect(guessOf('แมว')).toBe(3)
})

test('a message that calls on a cat by name carries a note of who it is', async ($, on) => {
  mock.clock(on)
  const heard: (readonly string[] | undefined)[] = []
  on('prompt.submit', (_, e) => {
    heard.push(e.context)

    return { text: e.text }
  })
  const say = (text: string, more = {}) =>
    $.prompt.submit({ text, wait: false, origin: { kind: 'composer' }, ...more } as never)

  await say('ให้ธอร์จัดไฟล์ แล้วให้ Hermes หาไฟล์ config', { context: ['mine'] })
  await say('fix the author field, then run the install')
  await say('/plan ask Thor', { command: { name: 'plan', args: 'ask Thor' } })
  await say('Thor finished painting Vulcan', { origin: { kind: 'task-notification' } })
  expect(heard[0]?.[0]).toBe('mine')
  expect(heard[0]?.[1]).toMatch(/Explore[\s\S]*general-purpose/)
  expect(heard[0]?.[1]).not.toMatch(/Vulcan|Apollo/)
  expect(heard.slice(1)).toEqual([undefined, undefined, undefined])
})

test('each cat is known by its name in every language, and by no other', async () => {
  const MEANT = {
    lead: 'Zeus',
    Explore: 'Hermes',
    Plan: 'Minerva',
    'general-purpose': 'Thor',
    Antigravity: 'Apollo',
    subagent: 'Vulcan',
  } as const

  for (const words of Object.values(WORDS)) {
    for (const [trade, { name }] of Object.entries(words.cats)) {
      const lines = noteOn(`(${name})`)?.split('\n').filter(line => line.startsWith('- '))
      expect(lines).toHaveLength(1)
      expect(lines![0]).toContain(`- ${MEANT[trade as keyof typeof MEANT]} `)
    }
  }

  for (const heard of ['เฮอร์เมส', 'เฮอมีส', 'อะพอลโล', 'มิเนอร์ว่า', 'thor', 'ซีอุส']) {
    expect(noteOn(`ให้${heard}ช่วยหน่อย`)).toBeDefined()
  }

  expect(noteOn('토르에게 파일 정리를 맡겨 줘')).toContain('Thor')

  for (const other of ['インストールして', 'the author of the method', 'เฮสเมส', 'เฮมิสเฟียร์', 'โทรศัพท์', '빅토르', '토르소', '토르티야']) {
    expect(noteOn(other)).toBeUndefined()
  }
})

test('what an agent used for an earlier message is not counted to this one', async ($, on) => {
  seat(on, [{ ...THOR, status: 'failed', taskStatus: 'failed', usage: [usage(5000, 0)] } as never])
  on('prompt.submit', (_, e) => ({ text: e.text }))
  await $.prompt.submit({ text: 'go', origin: { kind: 'composer' }, wait: false } as never)
  await $.turn.start({ text: 'go', turnId: 't2' })
  await $.turn.start({ text: 'go', turnId: 'u2', agentId: 'a1' } as never)
  await $.turn.complete({ text: '', answer: '', reason: 'error', turnId: 'u2', agentId: 'a1' } as never)
  await $.turn.complete({ text: '', answer: '', reason: 'answer', turnId: 't2' } as never)
  const ui = await mountCards($, { ...PANE, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: /5\.0k/ })).toBeUndefined()
  await ui.unmount()
})

test('a turn told over after the next has begun does not end that one', async ($, on) => {
  seat(on)
  await $.turn.start({ text: 'go', turnId: 't1' })
  await $.turn.start({ text: 'go', turnId: 't2' })
  const ui = await mountCards($, { ...PANE, surface: 'desktop' })
  const isStopped = async () => (await ui.find({ type: 'Text', text: WORDS.th.poses.failed.doing })) !== undefined
  await $.turn.complete({ text: '', answer: '', reason: 'aborted', turnId: 't1' } as never)
  expect(await isStopped()).toBe(false)
  await $.turn.complete({ text: '', answer: '', reason: 'aborted', turnId: 't2' } as never)
  expect(await isStopped()).toBe(true)
  // And one told over after the next has been answered, or told twice.
  await $.turn.start({ text: 'go', turnId: 't3' })
  await $.turn.complete({ text: '', answer: '', reason: 'answer', turnId: 't3' } as never)
  await $.turn.complete({ text: '', answer: '', reason: 'aborted', turnId: 't2' } as never)
  await $.turn.complete({ text: '', answer: '', reason: 'aborted', turnId: 't3' } as never)
  expect(await isStopped()).toBe(false)
  await ui.unmount()
})

test("a longer word that begins or ends as a cat's name calls on nobody", async () => {
  for (const other of ['เพอร์ซีอุส', 'โอดิสซีอุส', 'เปกาซุส', '宙斯盾', 'バルカン半島', 'アポロジー', '托尔斯泰', '索尔仁尼琴', '토르크']) {
    expect(noteOn(other)).toBeUndefined()
  }

  for (const cat of ['トール・ヘルメス', 'ให้ซุสทำ', 'ซีอุสช่วยที', 'มิเนอวาวางแผน', '宙斯来做', 'バルカンに頼む', 'アポロに描いて', '托尔来做', '토르에게']) {
    expect(noteOn(cat)).toBeDefined()
  }
})

test('the round keeps what an agent used that the engine has let go of', async ($, on) => {
  const agents = [THOR]
  const { release } = seat(on, agents)
  release()
  const work = async (turnId: string, agentId?: string) => {
    const loop = { turnId, ...(agentId && { agentId }) }
    await $.turn.start({ text: 'go', ...loop } as never)
    for await (const _ of $.turn.step({ ...STEP, ...loop } as never) as never as AsyncIterable<unknown>);
    await $.turn.complete({ text: '', answer: '', reason: 'answer', ...loop } as never)
  }
  await work('u1', 'a1')
  await work('t1')
  agents.pop()
  const ui = await mountCards($, { ...PANE, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: 'Claude ทั้งทีม 5.0k โทเค็น' })).toBeDefined()
  await ui.unmount()
})

test('an agent that works on through a cleared conversation is counted when it ends', async ($, on) => {
  const { clock, release } = seat(on)
  on('prompt.submit', (_, e) => ({ text: e.text }))
  on('session.end', (_, e) => ({ sessionId: e.sessionId }))
  release()
  const step = async (turnId: string, agentId?: string) => {
    const loop = { turnId, ...(agentId && { agentId }) }
    await $.turn.start({ text: 'go', ...loop } as never)
    for await (const _ of $.turn.step({ ...STEP, ...loop } as never) as never as AsyncIterable<unknown>);
  }
  const end = (turnId: string, agentId?: string) =>
    $.turn.complete({ text: '', answer: '', reason: 'answer', turnId, ...(agentId && { agentId }) } as never)
  await step('t0')
  await end('t0')
  await step('u1', 'a1')
  await $.session.end({ reason: 'clear', sessionId: 's1', resume: { id: 's1' } } as never)
  await clock.advance(1000)
  await $.prompt.submit({ text: 'go', origin: { kind: 'composer' }, wait: false } as never)
  await clock.advance(1000)
  await step('t1')
  await end('t1')
  await end('u1', 'a1')
  const ui = await mountCards($, { ...PANE, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: 'Claude ทั้งทีม 5.0k โทเค็น' })).toBeDefined()
  await ui.unmount()
})

test('a request that broke off before the message is not of the next turn', async ($, on) => {
  const clock = mock.clock(on)
  mock.store(on)
  on('agent.list', () => ({ value: [] }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', () => ({ text: '' }))
  on('prompt.submit', (_, e) => ({ text: e.text }))
  let cut = () => {}
  const held = new Promise<void>(resolve => (cut = resolve))
  on('turn.step', async function* (): AsyncGenerator<TurnStepChunk> {
    yield { kind: 'text', index: 0, text: 'word'.repeat(2000) } as TurnStepChunk
    await held
    throw new Error('cut off')
  } as never)
  await $.turn.start({ text: 'go', turnId: 't1' })
  const heard = (async () => {
    for await (const _ of $.turn.step({ ...STEP, turnId: 't1' }));
  })().catch(() => {})
  await clock.advance(3000)
  cut()
  await heard
  await $.prompt.submit({ text: 'go', origin: { kind: 'composer' }, wait: false } as never)
  await clock.advance(1000)
  await $.turn.complete({ text: '', answer: '', reason: 'error', turnId: 't1' } as never)
  await $.turn.start({ text: 'go', turnId: 't2' })
  const ui = await mountCards($, { ...PANE, surface: 'desktop' })
  const alts = (await ui.findAll({ type: 'Svg' })).map(one => String(one.props.alt))
  expect(alts.filter(one => /[1-9]\d* โทเค็น/.test(one))).toEqual([])
  await ui.unmount()
})

test('an agent of which only a tool is known shows the count of the engine', async ($, on) => {
  const { clock } = seat(on, [{ ...THOR, usage: [usage(5000, 200)] } as never])
  let release = () => {}
  const held = new Promise<void>(resolve => (release = resolve))
  on('tool.call', { tool: 'Read' }, async () => {
    await held

    return { result: {} } as never
  })
  const call = $.tool.call({ tool: 'Read', tool_use_id: 'x1', file_path: '/a.ts', agentId: 'a1' } as never)
  await clock.settle()
  const ui = await mountCards($, { ...PANE, surface: 'desktop' })
  const alts = (await ui.findAll({ type: 'Svg' })).map(one => String(one.props.alt))
  expect(alts).toContain('5200 โทเค็น')
  release()
  await call
  await ui.unmount()
})
