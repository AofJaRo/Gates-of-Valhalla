import type { AgentInfo, On, TurnStepChunk } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'

const PANE = {
  plugin: 'gates-of-valhalla',
  component: 'Pane',
  requestId: 'gates-of-valhalla',
  surface: 'desktop',
  props: {
    title: 'office',
    isFocused: false,
    bodyColumns: 82,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 30 },
    view: {},
  },
} as const

const LOOPS = ['a1', 'a2', 'a3']
const agentOf = (id: string) =>
  ({
    id,
    description: `work of ${id}`,
    type: 'general-purpose',
    status: 'running',
    kind: 'local_agent',
    hasRow: true,
    taskStatus: 'running',
    label: id,
    startTime: 1,
    cwd: '/',
    tokenCount: 0,
    tokenSamples: [],
  }) as AgentInfo

/** An engine that counts its drawings, whose requests and tools end when told to. */
const seat = (on: On, loops: string[], words = 50) => {
  let looks = 0
  /** The same clock, but it counts how often it is asked for the time. */
  const watched = ((event: string, hook: (...all: unknown[]) => unknown) =>
    on(event as never, ((...all: unknown[]) => {
      looks += event === 'clock.now' ? 1 : 0

      return hook(...all)
    }) as never)) as On
  const clock = mock.clock(watched)
  mock.store(on)
  let drawings = 0
  /** Each drawing asks once who is at work. */
  on('agent.list', () => {
    drawings += 1

    return { value: loops.map(agentOf) }
  })
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', () => ({ text: '' }))
  const ends = new Map<string, () => void>()
  const endOf = (name: string) => new Promise<void>(resolve => ends.set(name, resolve))
  on('tool.call', async (_, e) => {
    await endOf(e.tool_use_id!)

    return { result: {} } as never
  })
  on('turn.step', async function* (_, e) {
    const usage = {
      model: 'm',
      input_tokens: 1000,
      cache_creation_input_tokens: 0,
      output_tokens: 500,
      cache_read_input_tokens: 0,
    }
    let isOver = false
    void endOf(e.turnId).then(() => (isOver = true))

    while (!isOver) {
      yield { kind: 'text', index: 0, text: 'word'.repeat(words) } as TurnStepChunk
      await clock.sleep(200)
    }

    yield { kind: 'stop', stopReason: 'end_turn', usage } as TurnStepChunk

    return { ...e, answer: '', toolUses: [], stopReason: 'end_turn', usage } as never
  })

  return { clock, end: (name: string) => ends.get(name)!(), drawings: () => drawings, looks: () => looks }
}

type Pictures = { props: { source: string; alt: string } }[]

test('however many cats count, the panel is drawn once a second for it', { timeoutMs: 15_000 }, async ($, on) => {
  const { clock, end, drawings, looks } = seat(on, LOOPS)
  const ui = await $.ui.mount(PANE as never)

  for (const id of LOOPS) {
    await $.turn.start({ text: 'go', turnId: id, agentId: id } as never)
  }

  await clock.advance(6000)
  const heard = LOOPS.map(async id => {
    // They do not begin in the same moment.
    await clock.sleep(LOOPS.indexOf(id) * 300)

    for await (const _ of $.turn.step({ turnId: id, index: 0, model: 'm', messageCount: 1, agentId: id } as never));
  })
  await clock.advance(2000)
  const before = drawings()
  await clock.advance(5000)
  expect(drawings() - before).toBe(5)

  // The clock goes on for the others when the one that set it going is done.
  end('a1')
  await clock.advance(1000)
  const counts = async () =>
    ((await ui.findAll({ type: 'Svg' })) as unknown as Pictures).map(({ props }) => props.alt).filter(alt => /^[\d.]+k?$/.test(alt))
  const was = await counts()
  await clock.advance(2000)
  const is = await counts()
  expect(is).toHaveLength(3)
  expect(is.filter(one => was.includes(one))).toEqual(['1.5k'])

  end('a2')
  end('a3')
  await clock.advance(1000)
  await Promise.all(heard)
  expect(await counts()).toEqual(['1.5k', '1.5k', '1.5k'])

  // And it stops with the last of them.
  const over = drawings()
  const looked = looks()
  await clock.advance(10_000)
  expect(drawings()).toBe(over)
  expect(looks()).toBe(looked)
  await ui.unmount()
})

test('a count that would read the same is not drawn again', { timeoutMs: 15_000 }, async ($, on) => {
  // It writes forty tokens a second, and past a thousand the panel counts by the hundred.
  const { clock, end, drawings } = seat(on, ['a1'], 4)
  const ui = await $.ui.mount(PANE as never)
  await $.turn.start({ text: 'go', turnId: 'a1', agentId: 'a1' } as never)
  await clock.advance(6000)
  const step = (async () => {
    for await (const _ of $.turn.step({ turnId: 'a1', index: 0, model: 'm', messageCount: 1, agentId: 'a1' } as never));
  })()
  await clock.advance(30_000)
  const before = drawings()
  await clock.advance(10_000)
  expect(drawings() - before).toBe(4)

  // On its card it counts to the last token, so there each second tells something new.
  await ui.press({ key: 'cat-a1' })
  const opened = drawings()
  await clock.advance(5000)
  expect(drawings() - opened).toBe(5)
  end('a1')
  await clock.advance(1000)
  await step
  await ui.unmount()
})

test("the card of a lead at work does not have the map drawn for its team's every token", { timeoutMs: 15_000 }, async ($, on) => {
  const { clock, end, drawings } = seat(on, ['a1'], 4)
  const ui = await $.ui.mount(PANE as never)
  await $.turn.start({ text: 'go', turnId: 't' } as never)
  await $.turn.start({ text: 'go', turnId: 'a1', agentId: 'a1' } as never)
  await clock.advance(6000)
  const step = (async () => {
    for await (const _ of $.turn.step({ turnId: 'a1', index: 0, model: 'm', messageCount: 1, agentId: 'a1' } as never));
  })()
  await clock.advance(30_000)
  await ui.press({ key: 'cat-main' })
  const before = drawings()
  await clock.advance(10_000)
  expect(drawings() - before).toBe(4)
  end('a1')
  await clock.advance(1000)
  await step
  await ui.unmount()
})

test("the lead's card adds up what its team has used, though the lead is done", { timeoutMs: 15_000 }, async ($, on) => {
  const { clock, end } = seat(on, ['a1', 'a2'], 4)
  const ui = await $.ui.mount(PANE as never)
  await $.turn.start({ text: 'go', turnId: 't' } as never)

  for (const id of ['a1', 'a2']) {
    await $.turn.start({ text: 'go', turnId: id, agentId: id } as never)
  }

  await clock.advance(6000)
  const steps = ['a1', 'a2'].map(async id => {
    for await (const _ of $.turn.step({ turnId: id, index: 0, model: 'm', messageCount: 1, agentId: id } as never));
  })
  await $.turn.complete({ turnId: 't', text: '', answer: '', reason: 'answer' } as never)
  await clock.advance(30_000)
  await ui.press({ key: 'cat-main' })
  const total = async () =>
    ((await ui.find({ type: 'Text', text: /ทั้งทีม/ })) as unknown as { text: string } | undefined)?.text
  const told = new Set<string | undefined>()

  // Two cats at forty tokens a second: a hundred more every second or two.
  for (let second = 0; second < 5; second += 1) {
    await clock.advance(1000)
    told.add(await total())
  }

  expect(told).not.toContain(undefined)
  expect(told.size).toBeGreaterThanOrEqual(4)
  end('a1')
  end('a2')
  await clock.advance(1000)
  await Promise.all(steps)
  await ui.unmount()
})

// The desktop app has the map, until the person turns to the cards.
for (const surface of ['terminal', 'vscode', 'mobile', 'desktop'] as const) {
  test(`on ${surface} the cards count to the last token`, async ($, on) => {
    const { clock, end, drawings } = seat(on, ['a1'], 4)
    const ui = await $.ui.mount({ ...PANE, surface } as never)

    if (surface === 'desktop') {
      await ui.press({ key: 'view' })
    }

    await $.turn.start({ text: 'go', turnId: 'a1', agentId: 'a1' } as never)
    await clock.advance(6000)
    const step = (async () => {
      for await (const _ of $.turn.step({ turnId: 'a1', index: 0, model: 'm', messageCount: 1, agentId: 'a1' } as never));
    })()
    await clock.advance(30_000)
    const before = drawings()
    await clock.advance(5000)
    expect(drawings() - before).toBe(5)
    end('a1')
    await clock.advance(1000)
    await step
    await ui.unmount()
  })
}

test('the card of one that is done does not have the map drawn each second', async ($, on) => {
  const { clock, end, drawings } = seat(on, ['a1', 'a2'], 4)
  on('prompt.submit', (_, e) => ({ text: e.text }))
  const ui = await $.ui.mount(PANE as never)

  for (const id of ['a1', 'a2']) {
    await $.turn.start({ text: 'go', turnId: id, agentId: id } as never)
  }

  await clock.advance(6000)
  await $.turn.complete({ text: '', answer: '', turnId: 'a1', agentId: 'a1', reason: 'answer' } as never)
  await clock.advance(6000)
  await ui.press({ key: 'cat-a1' })
  const step = (async () => {
    for await (const _ of $.turn.step({ turnId: 'a2', index: 0, model: 'm', messageCount: 1, agentId: 'a2' } as never));
  })()
  await clock.advance(30_000)
  const open = drawings()
  await clock.advance(10_000)
  // Four hundred tokens: one drawing for each hundred, or one more for where they begin.
  expect(drawings() - open).toBeLessThanOrEqual(5)

  // Nor once it is put away, with the person's next message.
  await $.prompt.submit({ text: 'next', origin: { kind: 'composer' }, wait: false } as never)
  await clock.advance(1000)
  const away = drawings()
  await clock.advance(10_000)
  expect(drawings() - away).toBeLessThanOrEqual(5)
  end('a2')
  await clock.advance(1000)
  await step
  await ui.unmount()
})

test('what ends while a cat walks is drawn when it is there, and nothing is lost', async ($, on) => {
  const { clock, end, drawings } = seat(on, ['a1'])
  const ui = await $.ui.mount(PANE as never)
  const pictures = async () => ((await ui.findAll({ type: 'Svg' })) as unknown as Pictures).map(({ props }) => props)
  const isWalking = async () => (await pictures()).some(({ source }) => source.includes('@keyframes go{'))
  const says = async (text: RegExp) => (await pictures()).some(({ alt }) => text.test(alt))
  await $.turn.start({ text: 'go', turnId: 'a1', agentId: 'a1' } as never)
  await clock.advance(6000)
  const tool = $.tool.call({ tool: 'Read', tool_use_id: 'u1', file_path: 'notes.md', agentId: 'a1' } as never)
  const step = (async () => {
    for await (const _ of $.turn.step({ turnId: 'a1', index: 0, model: 'm', messageCount: 1, agentId: 'a1' } as never));
  })()
  await clock.advance(100)
  expect(await isWalking()).toBe(true)

  const before = drawings()
  end('u1')
  end('a1')
  await clock.advance(300)
  await Promise.all([tool, step])
  expect(await isWalking()).toBe(true)
  expect(drawings()).toBe(before)

  await clock.advance(6000)
  expect(await isWalking()).toBe(false)
  expect(await says(/^1\.5k$/)).toBe(true)

  // A write that cannot wait takes along what is held, in its order.
  const next = $.tool.call({ tool: 'Bash', tool_use_id: 'u2', command: 'npm test', agentId: 'a1' } as never)
  await clock.advance(100)
  expect(await isWalking()).toBe(true)
  end('u2')
  await next
  await $.turn.complete({ text: '', answer: '', turnId: 'a1', agentId: 'a1', reason: 'answer' } as never)
  await clock.advance(6000)
  await ui.press({ key: 'cat-a1' })
  await ui.press({ key: 'fold-a1' })
  const card = (await ui.findAll({ type: 'Text' })).map(({ text }) => text).join('\n')
  expect(card).toContain('npm test')
  expect(card).not.toContain('✕')
  await ui.unmount()
})

test('a cat turned about on its way is not drawn at the end of the way it left', async ($, on) => {
  const { clock, drawings } = seat(on, ['a1'])
  const ui = await $.ui.mount(PANE as never)
  await $.turn.start({ text: 'go', turnId: 'a1', agentId: 'a1' } as never)
  await clock.advance(6000)
  const use = (tool: string, id: string) =>
    void $.tool.call({ tool, tool_use_id: id, file_path: 'a', command: 'b', agentId: 'a1' } as never)
  use('Read', 'u1')
  await clock.advance(400)
  use('Bash', 'u2')
  await clock.settle()
  const before = drawings()
  await clock.advance(6000)
  expect(drawings() - before).toBe(1)
  await ui.unmount()
})
