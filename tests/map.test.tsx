import type { AgentInfo, TurnStepChunk } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'

import { landOf } from '../hooks/art/land'
import { FEET } from '../hooks/figure'
import { type Place, ROW, gather, isBeside, lineUp, mapFor, placeOf, seatsOf, thoughtsOf } from '../hooks/map'
import { LANGUAGES, WORDS } from '../hooks/words'
import { endTool, endTurn, startTool, startTurn } from '../hooks/office'

const PANE = {
  plugin: 'gates-of-valhalla',
  component: 'Pane',
  requestId: 'gates-of-valhalla',
  props: {
    title: 'office',
    isFocused: false,
    bodyColumns: 82,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 30 },
    view: {},
  },
} as const

const SCOUT: AgentInfo = {
  id: 'a1',
  description: 'find the config',
  type: 'Explore',
  status: 'running',
  kind: 'local_agent',
  hasRow: true,
  taskStatus: 'running',
  label: 'find the config',
  startTime: 1,
  cwd: '/',
  tokenCount: 1500,
  tokenSamples: [],
}

type Shown = { props: Record<string, unknown>; text?: string }

/** How often the panel says this: in a text of the app's, or lettered on a picture. */
const timesSaid = async (
  ui: { findAll: (by: { type: 'Text' | 'Svg' }) => Promise<unknown[]> },
  words: RegExp,
): Promise<number> => {
  const texts = (await ui.findAll({ type: 'Text' })) as Shown[]
  const pictures = (await ui.findAll({ type: 'Svg' })) as Shown[]
  const lettered = pictures.filter(
    ({ props }) => words.test(String(props.alt)) && String(props.source).includes(`aria-label="${props.alt}"`),
  )

  return texts.filter(({ text }) => words.test(text ?? '')).length + lettered.length
}

test('a cat stands where its work is, and thinks where it last worked', async () => {
  expect(placeOf('reading')).toBe('library')
  expect(placeOf('typing')).toBe('arena')
  expect(placeOf('writing')).toBe('forge')
  expect(placeOf('browsing')).toBe('harbour')
  expect(placeOf('asking')).toBe('hall')
  expect(placeOf('idle')).toBe('meadow')

  const fresh = startTurn({}, 'x', 0)
  expect(placeOf('thinking', fresh.x)).toBe('hall')

  const read = endTool(
    startTool(fresh, 'x', { id: 's', tool: 'Read', detail: 'a.ts' }, 1),
    'x',
    's',
    true,
  )
  expect(placeOf('thinking', read.x)).toBe('library')

  const done = endTurn(read, 'x', { isAnswered: true, now: 9 })
  expect(placeOf('done', done.x)).toBe('meadow')
})

test('on a panel of any width no two cats share a seat and none leaves the map', async () => {
  for (const columns of [1, 24, 36, 47, 64, 66, 82, 200]) {
    const { map, scale } = mapFor(columns)
    expect(scale).toBeGreaterThan(0.5)
    expect(columns < 20 || map.width * scale <= columns * 8).toBe(true)

    const all = (Object.keys(map.spots) as Place[]).flatMap(place => {
      const { perRow, rows } = map.spots[place]
      const seats = seatsOf(map.spots[place], 99)
      expect(seats).toHaveLength(perRow * rows)

      return seats
    })

    for (const [at, one] of all.entries()) {
      expect(one.x - 30).toBeGreaterThanOrEqual(0)
      expect(one.x + 30).toBeLessThanOrEqual(map.width)
      expect(one.y + 26).toBeLessThanOrEqual(map.height)
      expect(
        all.some(
          (other, near) =>
            near !== at &&
            Math.abs(other.x - one.x) < 66 &&
            Math.abs(other.y - one.y) < ROW - 1,
        ),
      ).toBe(false)
    }
  }
})

test('cats in a row stand alternately further back and further forward, one alone in the middle', async () => {
  for (const columns of [36, 82]) {
    for (const spot of Object.values(mapFor(columns).map.spots)) {
      const [alone] = seatsOf(spot, 1)
      expect(alone!.x).toBe(spot.x)
      const seats = seatsOf(spot, spot.perRow)

      for (const [at, one] of seats.slice(1).entries()) {
        expect(isBeside(one, seats[at]!)).toBe(true)
        expect(Math.sign(one.y - seats[at]!.y)).toBe(at % 2 === 0 ? 1 : -1)
        // The land is seen from far above: a step aside is a smaller step up or down.
        expect(Math.abs(one.y - seats[at]!.y)).toBeLessThan(spot.pitch * 0.577)
      }
    }
  }
})

test('every bridge begins and ends on the ground of its islands', async () => {
  for (const { spots, bridges } of [mapFor(82).map, mapFor(36).map]) {
    for (const { place, x, y } of bridges.flat()) {
      const { grass } = spots[place]
      const [across, down] = [Math.abs(x - spots[place].x) / grass, Math.abs(y - spots[place].y) / grass]

      if (place === 'meadow') {
        // Not a diamond: nearly round.
        expect(across).toBeLessThan(0.9)
        expect(down).toBeLessThan(0.6)
      } else {
        expect(across + down / 0.577).toBeLessThan(1.1)
      }
    }
  }
})

test('the scenery of both maps is laid in sheets an Svg can hold, with no gap between', async () => {
  for (const columns of [36, 82]) {
    const { map } = mapFor(columns)
    let foot = 0

    for (const [at, { top, height, source }] of landOf(map).entries()) {
      expect(source).toMatch(/^<svg .*href="data:image\/webp;base64,[A-Za-z0-9+/]+=*".*<\/svg>$/)
      expect(source.length).toBeLessThanOrEqual(131072)
      // Each reaches a little under the next.
      expect(at === 0 ? top === 0 : top < foot).toBe(true)
      foot = top + height
    }

    expect(foot).toBe(map.height)
  }
})

test('the map shows every cat, and pressing one brings its card', async ($, on) => {
  mock.clock(on)
  mock.store(on)
  on('agent.list', () => ({ value: [SCOUT] }))
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })

  for (const name of [/^ซุส$/, /^เฮอร์มีส$/, /^มิเนอร์วา$/, /^ธอร์$/, /^อพอลโล$/, /^วัลแคน$/]) {
    expect(await timesSaid(ui, name)).toBe(1)
  }

  expect(await timesSaid(ui, /^หอสมุด/)).toBe(1)
  // It has its task in mind; the card says it once more.
  const told = async () => (await ui.findAll({ type: 'Text', text: /^find the config$/ })).length
  expect(await told()).toBe(1)

  await ui.press({ key: 'cat-a1' })
  expect(await told()).toBe(2)

  // A second press puts it back.
  await ui.press({ key: 'cat-a1' })
  expect(await told()).toBe(1)
})

test('a cat that failed says so over its head, and no card comes unasked', async ($, on) => {
  mock.clock(on)
  mock.store(on)
  on('agent.list', () => ({ value: [{ ...SCOUT, status: 'failed' }] }))
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await timesSaid(ui, /^หยุดกลางคัน$/)).toBe(1)
  expect(await ui.find({ type: 'Text', text: /^find the config$/ })).toBeUndefined()
})

test('a cat at work thinks of the step it is at, and of its task after it', async ($, on) => {
  const clock = mock.clock(on)
  mock.store(on)
  on('agent.list', () => ({ value: [SCOUT] }))
  let release = () => {}
  const held = new Promise<void>(resolve => (release = resolve))
  on('tool.call', async () => {
    await held

    return { result: {} }
  })
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  await $.turn.start({ text: 'go', turnId: 't1', agentId: 'a1' })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const thinksOf = async (text: RegExp) => (await timesSaid(ui, text)) > 0
  expect(await thinksOf(/^กำลังคิด$/)).toBe(true)
  expect(await thinksOf(/^find the config$/)).toBe(true)

  const call = $.tool.call({ tool: 'Grep', pattern: 'find-me', agentId: 'a1' })
  // It walks to the library first, and thinks again once it is there.
  for (let i = 0; i < 50 && !(await thinksOf(/^find-me$/)); i += 1) {
    await clock.advance(200)
  }
  expect(await thinksOf(/^find-me$/)).toBe(true)
  expect(await thinksOf(/^อ่าน$/)).toBe(true)
  expect(await thinksOf(/^find the config$/)).toBe(false)

  release()
  await call
  await clock.advance(4000)
  expect(await thinksOf(/^find-me$/)).toBe(false)
  expect(await thinksOf(/^กำลังคิด$/)).toBe(true)
  await ui.unmount()
})

test('thoughts over one island never overlap, and none leaves the map', async () => {
  for (const columns of [36, 82]) {
    const { map } = mapFor(columns)

    for (const place of Object.keys(map.spots) as Place[]) {
      const spot = map.spots[place]

      for (let cats = 1; cats <= spot.perRow * spot.rows; cats++) {
        const seats = seatsOf(spot, cats)
        const thoughts = thoughtsOf(map, spot, seats)

        for (const [at, { x, width }] of thoughts.entries()) {
          expect(width).toBeGreaterThan(50)
          expect(x - width / 2).toBeGreaterThanOrEqual(0)
          expect(x + width / 2).toBeLessThanOrEqual(map.width)
          // Its puffs, over the cat's head, lead up to the thought itself.
          expect(Math.abs(seats[at]!.x - x)).toBeLessThan(width / 2)

          const next = thoughts[at + 1]
          if (next && isBeside(seats[at + 1]!, seats[at]!)) {
            expect(next.x - x).toBeGreaterThanOrEqual((width + next.width) / 2)
          }
        }
      }
    }
  }
})

test('the person may have the cards back, and the choice is kept', async ($, on) => {
  mock.clock(on)
  const kept: unknown[] = []
  on('store.set', (_, e) => {
    kept.push([e.key, e.value])

    return { value: undefined }
  })
  on('agent.list', () => ({ value: [SCOUT] }))
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'view' })
  expect(await timesSaid(ui, /^หอสมุด/)).toBe(0)
  expect(await ui.find({ type: 'Text', text: /^find the config$/ })).toBeDefined()
  expect(kept).toEqual([['view', 'cards']])
})

test('a surface that draws no map keeps the cards, and offers none', async ($, on) => {
  mock.clock(on)
  mock.store(on)
  on('agent.list', () => ({ value: [SCOUT] }))

  for (const surface of ['terminal', 'vscode', 'mobile'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    expect(await ui.find({ type: 'Text', text: /^find the config$/ })).toBeDefined()
    expect(await ui.find({ type: 'Button', key: 'view' })).toBeUndefined()
    await ui.unmount()
  }
})

test('the map speaks every language, and its pictures keep their height', async ($, on) => {
  mock.clock(on)
  mock.store(on)
  on('agent.list', () => ({ value: [SCOUT] }))
  type Node = { type?: string; props?: { height?: number; minHeight?: number }; children?: Node[] }

  for (const bodyColumns of [36, 82]) {
    const ui = await $.ui.mount({
      ...PANE,
      props: { ...PANE.props, bodyColumns },
      surface: 'desktop',
    })

    for (const { value } of LANGUAGES) {
      await $.ui.select({ plugin: 'gates-of-valhalla', key: 'language', value })

      for (const name of Object.values(WORDS[value].places)) {
        expect(await timesSaid(ui, new RegExp(`^${name}( ·|$)`))).toBe(1)
      }
    }

    // The app takes pictures out for a moment as the panel scrolls.
    const pictures = await ui.findAll({ type: 'Svg' })
    const kept = ((await ui.findAll({ type: 'Box' })) as Node[]).flatMap(box =>
      (box.children ?? [])
        .filter(child => child.type === 'Svg')
        .map(child => (box.props?.minHeight ?? 0) * 20 - (child.props?.height ?? 0)),
    )
    // The two switches' pictures are in Buttons, each beside two lines of text.
    expect(kept.length).toBe(pictures.length - 2)
    expect(kept.every(spare => Math.abs(spare) < 0.01)).toBe(true)
    await ui.unmount()
  }
})

type Drawn = { type?: string; props?: Record<string, unknown>; children?: Drawn[] }

test('every Box with a border says how it is padded, or the app adds ten pixels', async ($, on) => {
  mock.clock(on)
  mock.store(on)
  on('agent.list', () => ({ value: [SCOUT, { ...SCOUT, id: 'a2', status: 'failed' }] }))
  // The lead has opened a skill and spent tokens, for its card and its coin to be drawn.
  on('tool.call', () => ({ result: {} }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  const usage = { model: 'm', input_tokens: 100, cache_creation_input_tokens: 1900, output_tokens: 500, cache_read_input_tokens: 0 }
  on('turn.step', async function* (_, e) {
    yield { kind: 'stop', stopReason: 'end_turn', usage } as TurnStepChunk

    return { ...e, answer: '', toolUses: [], stopReason: 'end_turn', usage }
  })
  await $.turn.start({ text: 'go', turnId: 't' })
  await $.tool.call({ tool: 'Skill', skill: 'slide-deck' })
  for await (const _ of $.turn.step({ turnId: 't', index: 0, model: 'm', messageCount: 1 }));

  for (const bodyColumns of [36, 82, 95]) {
    const ui = await $.ui.mount({ ...PANE, props: { ...PANE.props, bodyColumns }, surface: 'desktop' })

    for (const isMap of [true, false]) {
      expect(await timesSaid(ui, isMap ? /^2\.5k$/ : /^slide-deck$/)).toBeGreaterThan(0)
      const framed = ((await ui.findAll({ type: 'Box' })) as Drawn[]).filter(box => box.props?.borderStyle)
      expect(framed.length).toBeGreaterThan(isMap ? 1 : 3)
      expect(framed.every(({ props }) => (props?.paddingY ?? props?.padding) !== undefined)).toBe(true)
      await ui.press({ key: 'view' })
    }

    await ui.unmount()
  }
})

test('cats share a seat only when there are more of them than seats', async () => {
  const { forge } = mapFor(82).map.spots
  const kindOf = (cat: string) => cat[0]!
  expect(gather(['a1', 'a2', 'b1'], forge, kindOf)).toEqual([['a1'], ['a2'], ['b1']])
  expect(gather(['a1', 'b1', 'a2', 'a3'], forge, kindOf)).toEqual([['a1', 'a2', 'a3'], ['b1']])
  // The kind with the most first, and the next only if that is not enough.
  expect(gather(['b1', 'b2', 'a1', 'a2', 'a3', 'c1'], forge, kindOf)).toEqual([
    ['b1', 'b2'],
    ['a1', 'a2', 'a3'],
    ['c1'],
  ])
  expect(gather(['b1', 'b2', 'a1', 'a2', 'a3'], forge, kindOf)).toEqual([['b1'], ['b2'], ['a1', 'a2', 'a3']])
  expect(gather(['a1', 'b1', 'c1', 'd1'], forge, kindOf)).toHaveLength(4)
  expect(gather([], forge, kindOf)).toEqual([])
  // Of many cats each is asked for its kind once or a few times, not once for each other.
  let asked = 0
  const many = Array.from({ length: 300 }, (_, at) => `${'abc'[at % 3]}${at}`)
  const herds = gather(many, forge, cat => {
    asked += 1

    return kindOf(cat)
  })
  expect(herds.flat()).toHaveLength(300)
  expect(asked).toBeLessThan(300 * 20)
})

test('on the map a cat goes by its god, and the name Claude gave it stands on its card', async ($, on) => {
  mock.clock(on)
  mock.store(on)
  on('agent.list', () => ({
    value: [{ ...SCOUT, id: 'n1', type: 'code-reviewer', name: 'release-note-writer' }],
  }))
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const alts = async () => (await ui.findAll({ type: 'Svg' })).map(({ props }) => String(props.alt))
  expect(await alts()).toContain('วัลแคน')
  expect((await alts()).filter(alt => /^releas/.test(alt))).toEqual([])
  await ui.press({ key: 'cat-n1' })
  expect(await ui.find({ type: 'Text', text: /^release-note-writer$/ })).toBeDefined()
  await ui.unmount()
})

test('a cat alone on its island has room for its name at full size, and one beside another has it smaller', async ($, on) => {
  mock.clock(on)
  mock.store(on)
  on('agent.list', () => ({ value: [{ ...SCOUT, id: 's1' }] }))
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop', props: { ...PANE.props, bodyColumns: 24 } })
  const plaques = async (name: string) =>
    (await ui.findAll({ type: 'Svg' })).filter(({ props }) => props.alt === name).map(({ props }) => String(props.source))
  // Hermes is by himself, and Minerva sleeps between two others.
  const [alone, among] = [await plaques('เฮอร์มีส'), await plaques('มิเนอร์วา')]
  expect(alone).toHaveLength(1)
  expect(alone[0]).toContain('aria-label="เฮอร์มีส"')
  expect(alone[0]).toMatch(/scale\(0\.01300 0\.01300\)/)
  expect(among).toHaveLength(1)
  expect(among[0]).toContain('aria-label="มิเนอร์วา"')
  expect(among[0]).not.toMatch(/scale\(0\.01300 0\.01300\)/)
  await ui.unmount()
})

test('eight of a kind stand as one with their number, and their jobs turn one by one', async ($, on) => {
  mock.clock(on)
  mock.store(on)
  const jobs = Array.from({ length: 8 }, (_, at) => ({
    ...SCOUT,
    id: `j${at + 1}`,
    description: `job number ${at + 1}`,
    label: `job number ${at + 1}`,
    startTime: at + 1,
    status: 'completed' as const,
    taskStatus: 'completed' as const,
  }))
  on('agent.list', () => ({ value: jobs }))

  for (const bodyColumns of [36, 82]) {
    const ui = await $.ui.mount({ ...PANE, surface: 'desktop', props: { ...PANE.props, bodyColumns } })
    const shows = async (text: RegExp) => (await ui.find({ type: 'Text', text })) !== undefined

    // Everyone is in sight, and nobody is left out.
    for (const name of [/^ซุส$/, /^เฮอร์มีส$/, /^มิเนอร์วา$/, /^ธอร์$/, /^อพอลโล$/, /^วัลแคน$/]) {
      expect(await timesSaid(ui, name)).toBe(1)
    }
    expect(await shows(/^และอีก/)).toBe(false)
    const herd = (await ui.find({ key: 'cat-j1' })) as Drawn & { props?: { label?: string } }
    expect(herd.props?.label).toMatch(/^เฮอร์มีส ×8 /)
    expect((await ui.findAll({ type: 'Svg' })).some(one => String(one.props.source).includes('aria-label="×8"'))).toBe(true)

    // The latest first, then back in time, and round again.
    expect(await shows(/งาน \d จาก/)).toBe(false)
    await ui.press({ key: 'cat-j1' })
    expect(await shows(/^เฮอร์มีส · งาน 1 จาก 8$/)).toBe(true)
    expect(await shows(/^job number 8$/)).toBe(true)
    await ui.press({ key: 'job-after' })
    expect(await shows(/^เฮอร์มีส · งาน 2 จาก 8$/)).toBe(true)
    expect(await shows(/^job number 7$/)).toBe(true)
    expect(await shows(/^job number 8$/)).toBe(false)
    await ui.press({ key: 'job-before' })
    await ui.press({ key: 'job-before' })
    expect(await shows(/^เฮอร์มีส · งาน 8 จาก 8$/)).toBe(true)
    expect(await shows(/^job number 1$/)).toBe(true)

    // Two presses before the panel is drawn again do not put the card back.
    await Promise.all([ui.press({ key: 'job-before' }), ui.press({ key: 'job-before' })])
    expect(await shows(/^เฮอร์มีส · งาน [67] จาก 8$/)).toBe(true)

    // The cat puts back whichever of its jobs is shown.
    await ui.press({ key: 'cat-j1' })
    expect(await shows(/งาน \d จาก/)).toBe(false)
    expect(await shows(/^job number/)).toBe(false)
    await ui.unmount()
  }
})

test('a cat that calls has a middle seat, and one before all others', async () => {
  const { hall, meadow } = mapFor(82).map.spots
  expect(lineUp(hall, ['!'], ['a', 'b'])).toEqual(['a', '!', 'b'])
  expect(lineUp(hall, ['!'], ['a', 'b', 'c', 'd'])).toEqual(['a', '!', 'b'])
  expect(lineUp(hall, [1, 2, 3, 4], [5])).toEqual([1, 2, 3])
  expect(lineUp(hall, [], ['a', 'b'])).toEqual(['a', 'b'])
  // In two rows it stands in the one behind, where its thought hides nobody.
  for (const spot of [meadow, mapFor(36).map.spots.meadow]) {
    expect(lineUp(spot, ['!'], ['a', 'b'])).toEqual(['a', '!', 'b'])
    expect(lineUp(spot, ['!'], ['a', 'b', 'c', 'd', 'e'])).toEqual(['a', '!', 'b', 'c', 'd', 'e'])
    expect(lineUp(spot, [1, 2, 3, 4], [5])).toEqual([1, 2, 3, 4, 5])

    // And says all of it: no room is narrower than a thought by itself may have.
    const seats = seatsOf(spot, 6)
    expect(thoughtsOf(mapFor(82).map, spot, [seats[1]!])[0]!.width).toBeGreaterThan(190)
  }
})

test('on a panel with room for it the map lies: wider than high, all of it in sight', async () => {
  // The room under the headings of a panel 720 pixels wide, in a window 1032 high.
  for (const columns of [68, 82, 90, 105, 200]) {
    const { map, scale } = mapFor(columns)
    expect(map.width).toBeGreaterThan(map.height)
    expect(map.height * scale).toBeLessThan(720)
  }

  expect(mapFor(90).map.height * mapFor(90).scale).toBeLessThan(620)
})

test('a name and its coin end above the board of the island', async () => {
  for (const columns of [36, 47, 65, 68, 82, 90, 110]) {
    const { map, scale } = mapFor(columns)

    for (const spot of Object.values(map.spots)) {
      const feet = Math.max(...seatsOf(spot, 99).map(({ y }) => y)) * scale
      // Plates of 24 and 20 pixels, a little under the feet; the board is 28 units tall.
      expect(feet + 6 + (spot === map.spots.meadow ? 24 : 44)).toBeLessThanOrEqual((spot.sign - 14) * scale)
    }
  }
})

test('a thought hangs clear of the board of the island above', async () => {
  for (const columns of [36, 40, 47, 65, 68, 72, 82, 85, 88, 90, 95, 110]) {
    const { map, scale } = mapFor(columns)
    const { library, forge, hall, arena, harbour, meadow } = map.spots
    const size = Math.min(1.1, Math.max(0.85, scale))
    // A thought of three lines is 64 pixels tall, one of two 46, over puffs of 12.
    const tall = 12 + (map.name === 'wide' && scale >= 0.97 ? 64 : 46)
    const pairs = [[arena, library], [harbour, forge], ...(map.name === 'narrow' ? [[library, hall]] : [])]

    for (const [below, above] of pairs) {
      const back = Math.min(...seatsOf(below!, 2).map(({ y }) => y))
      const top = back * scale - FEET * size + 2 - tall
      // The lettering ends 12 pixels under the board's middle, the last few of them empty.
      expect(top).toBeGreaterThanOrEqual(above!.sign * scale + 8)
    }

    // On the meadow one only says that it is in trouble, in 26; and one held
    // back by the top edge touches the tips of ears at most.
    const back = (spot: typeof hall, cats: number) =>
      Math.min(...seatsOf(spot, cats).map(({ y }) => y)) * scale - FEET * size + 2
    expect(back(meadow, 6) - 12 - 26).toBeGreaterThanOrEqual(hall.sign * scale + 3)
    expect(back(hall, 3) - tall).toBeGreaterThanOrEqual(-6)
  }
})

test('the lead at work is counted, and a spacious panel lets a thought take two lines', async ($, on) => {
  const clock = mock.clock(on)
  mock.store(on)
  on('agent.list', () => ({ value: [] }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  let release = () => {}
  const held = new Promise<void>(resolve => (release = resolve))
  on('tool.call', async () => {
    await held

    return { result: {} }
  })
  await $.turn.start({ text: 'go', turnId: 't1' })
  const call = $.tool.call({ tool: 'Bash', command: 'npm test', description: 'run every check there is, then break copies on purpose' })

  for (const [bodyColumns, lines] of [[36, undefined], [82, undefined], [92, 2]] as const) {
    const ui = await $.ui.mount({ ...PANE, props: { ...PANE.props, bodyColumns }, surface: 'desktop' })
    expect(await ui.find({ type: 'Text', text: /^กำลังทำงาน 1 · หลับ 5$/ })).toBeDefined()
    // It walks to the arena first.
    let thought: Drawn | undefined
    for (let i = 0; i < 50 && thought === undefined; i += 1) {
      await clock.advance(200)
      thought = (await ui.find({ type: 'Text', text: /^run every check there/ })) as Drawn | undefined
    }
    expect(thought).toBeDefined()
    expect(thought?.props?.maxLines).toBe(lines)
    // With both, the app would cut it in the first line.
    expect(thought?.props?.wrap).toBe(lines === undefined ? 'truncate-end' : undefined)
    await ui.unmount()
  }

  release()
  await call
})

test('both switches answer in the narrow heading and in the spacious one', async ($, on) => {
  mock.clock(on)
  const kept: unknown[] = []
  on('session.id', () => ({ value: 's1' }))
  on('store.set', (_, e) => {
    kept.push(e.key)

    return { value: undefined }
  })
  on('agent.list', () => ({ value: [] }))

  for (const bodyColumns of [36, 82]) {
    const ui = await $.ui.mount({ ...PANE, props: { ...PANE.props, bodyColumns }, surface: 'desktop' })
    kept.length = 0
    await ui.press({ key: 'switch' })
    await ui.press({ key: 'team-mode' })
    expect(new Set(kept)).toEqual(new Set(['isAntigravityOn', 'isTeamMode', ...(kept.includes('switchedOff') ? ['switchedOff'] : [])]))
    await ui.unmount()
  }
})

test('those an island has no seat for are shown one after the other', async ($, on) => {
  const clock = mock.clock(on)
  mock.store(on)
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  const kinds = ['Explore', 'Plan', 'general-purpose', 'code-reviewer']
  const agents = kinds.map((type, at) => ({ ...SCOUT, id: `k${at}`, type, description: `job of ${type}`, label: type, startTime: at + 1 }))
  on('agent.list', () => ({ value: agents }))
  let release = () => {}
  const held = new Promise<void>(resolve => (release = resolve))
  on('tool.call', async () => {
    await held

    return { result: {} }
  })
  const calls: Promise<unknown>[] = []

  for (const { id } of agents) {
    await $.turn.start({ text: 'go', turnId: id, agentId: id } as never)
    calls.push($.tool.call({ tool: 'Read', file_path: 'a', tool_use_id: id, agentId: id } as never))
  }

  // The widest first, which leave no card open. Narrow, the island has its own plaque for it or tells it on its sign.
  // Until all steps are noted.
  await clock.advance(2000)
  const counts: number[] = []

  for (const bodyColumns of [92, 68, 47, 24]) {
    const ui = await $.ui.mount({ ...PANE, surface: 'desktop', props: { ...PANE.props, bodyColumns } })
    const more = ((await ui.findAll({ type: 'Button' })) as unknown as { key: string; props: { label: string } }[]).filter(({ props }) => /^และอีก \d ตัว$/.test(props.label))
    expect(more).toHaveLength(1)
    const count = Number(/\d/.exec(more[0]!.props.label)![0])
    const seen = new Set<string>()

    for (let turn = 0; turn < count; turn += 1) {
      await ui.press({ key: more[0]!.key })
      const texts = (await ui.findAll({ type: 'Text' })) as unknown as { text: string }[]
      texts.filter(({ text }) => text.startsWith('job of ')).forEach(({ text }) => seen.add(text))
    }

    expect(seen.size).toBe(count)
    // Round again: with a single one that puts its card away, as its own button would.
    await ui.press({ key: more[0]!.key })
    expect((await ui.find({ type: 'Text', text: /^job of / })) !== undefined).toBe(count > 1)
    counts.push(count)
    await ui.unmount()
  }

  expect(new Set(counts).size).toBe(2)
  release()
  await Promise.all(calls)
})
