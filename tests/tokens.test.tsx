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
const seat = (on: On) => {
  const clock = mock.clock(on)
  mock.store(on)
  /** Each drawing asks once who is at work. */
  let drawings = 0
  on('agent.list', () => {
    drawings += 1

    return { value: [THOR] }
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
  await $.turn.start({ text: 'go', turnId: 'v' })
  expect(await counted()).toEqual([])
  await ui.unmount()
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
