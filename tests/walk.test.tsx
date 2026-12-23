import type { AgentInfo } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'

import { figureOf, walkerOf } from '../hooks/figure'
import { type Place, type Stop, mapFor, seatsOf } from '../hooks/map'
import { type Seat, comeTo, milesOf, settle } from '../hooks/walk'

const { map: WIDE } = mapFor(82)
const { map: NARROW } = mapFor(36)

const on = (place: Place, x: number, y: number): Stop => ({ place, x, y })
const seat = (key: string, at: Stop, enters?: Stop): Seat => ({
  key,
  kind: 'Explore',
  at,
  ...(enters && { enters }),
})

/** Without the painted pictures, whose letters may spell anything. */
const drawing = (source: string): string => source.replace(/base64,[^"]+/g, '')

test('no cat walks on the first drawing, and a walk is over at its end', async () => {
  const first = settle(undefined, WIDE, [seat('a', on('library', 98, 150))], 0)
  expect(first.cats.a!.walk).toBeUndefined()

  const seats = [seat('a', on('hall', 320, 158))]
  const off = settle(first, WIDE, seats, 1000)
  const { walk } = off.cats.a!
  expect(walk!.startedAt).toBe(1000)

  const later = settle(off, WIDE, seats, 1000 + walk!.lasts - 1)
  expect(later.cats.a!.walk).toEqual(walk)
  const there = settle(later, WIDE, seats, 1000 + walk!.lasts)
  expect(there.cats.a!.walk).toBeUndefined()
})

test('one that stood for others leaves alone, and the next takes its seat without a walk', async () => {
  const forge = on('forge', 542, 150)
  const door = on('hall', 320, 158)
  const crowd = settle(undefined, WIDE, [{ ...seat('a', forge), among: ['b', 'c'] }], 0)
  const { cats } = settle(
    crowd,
    WIDE,
    [seat('a', on('meadow', 320, 574), door), { ...seat('b', forge, door), among: ['c'] }],
    1000,
  )
  expect(cats.a!.walk!.way[0]).toEqual(forge)
  expect(cats.b!.walk).toBeUndefined()

  // One that comes out of the crowd starts where the crowd is.
  const out = settle(crowd, WIDE, [seat('c', on('meadow', 320, 574), door), { ...seat('a', forge), among: ['b'] }], 1000)
  expect(out.cats.c!.walk!.way[0]).toEqual(forge)
  expect(out.cats.a!.walk).toBeUndefined()
})

test('an older one that joins a crowd does not make it walk, nor is it taken for one that left', async () => {
  const meadow = on('meadow', 320, 574)
  const door = on('hall', 320, 158)
  const apart = settle(
    undefined,
    WIDE,
    [{ ...seat('b', meadow), among: ['c', 'd'] }, seat('a', on('forge', 542, 150))],
    0,
  )
  const { cats } = settle(
    apart,
    WIDE,
    [seat('new', on('library', 98, 150), door), { ...seat('a', meadow), among: ['b', 'c', 'd'] }],
    1000,
  )
  expect(cats.a!.walk).toBeUndefined()
  expect(cats.new!.walk!.way[0]).toEqual(door)
})

test('between any two islands a cat keeps to the grass and the bridges', async () => {
  for (const land of [WIDE, NARROW]) {
    const places = Object.keys(land.spots) as Place[]

    for (const from of places) {
      for (const to of places) {
        const [start] = seatsOf(land.spots[from], 1)
        const [end] = seatsOf(land.spots[to], 1)
        const first = settle(undefined, land, [seat('a', { place: from, ...start! })], 0)
        const { walk } = settle(first, land, [seat('a', { place: to, ...end! })], 0).cats.a!

        if (from === to) {
          expect(walk).toBeUndefined()
          continue
        }

        expect(walk!.lasts).toBeLessThanOrEqual(3600)
        expect(walk!.way[0]).toMatchObject(start!)
        expect(walk!.way.at(-1)).toMatchObject(end!)

        for (const [at, stop] of walk!.way.slice(1).entries()) {
          const before = walk!.way[at]!
          const isBridge = land.bridges.some(
            ends => ends.includes(before) && ends.includes(stop),
          )
          expect(before.place === stop.place || isBridge).toBe(true)
        }
      }
    }
  }
})

test('a cat sent elsewhere turns where it is, and leaves a bridge by an end of it', async () => {
  const first = settle(undefined, WIDE, [seat('a', on('library', 98, 150))], 0)
  const off = settle(first, WIDE, [seat('a', on('hall', 320, 158))], 0).cats.a!.walk!
  const miles = milesOf(off.way)
  // Halfway over the bridge from the library to the hall.
  const now = Math.round((off.lasts * (miles[1]! + miles[2]!)) / 2 / miles[3]!)
  const ground = { map: 'wide', cats: { a: { kind: 'Explore', at: off.way[3]!, walk: off } } }
  const { way, startedAt } = settle(ground, WIDE, [seat('a', on('library', 98, 150))], now)
    .cats.a!.walk!
  expect(startedAt).toBe(now)
  expect(Math.round(way[0]!.x)).toBe((off.way[1]!.x + off.way[2]!.x) / 2)
  expect(way[1]).toEqual(off.way[1])
  expect(way.at(-1)).toEqual(on('library', 98, 150))
  expect(way).toHaveLength(3)

  const onward = settle(ground, WIDE, [seat('a', on('forge', 542, 150))], now).cats.a!.walk!
  expect(onward.way[1]).toEqual(off.way[2])
})

test('the sleeper that wakes is the agent that sets off, and others come from the hall', async () => {
  const bed = on('meadow', 320, 496)
  const asleep = settle(undefined, WIDE, [seat('rest-Explore', bed)], 0)
  const door = on('hall', 320, 158)
  const up = settle(
    asleep,
    WIDE,
    [seat('a', on('library', 64, 150), door), seat('b', on('library', 132, 150), door)],
    0,
  )
  expect(up.cats.a!.walk!.way[0]).toEqual(bed)
  expect(up.cats.b!.walk!.way[0]).toEqual(door)

  // On another map the seats are others: nobody walks from one to the other.
  const other = settle(up, NARROW, [seat('a', on('library', 40, 328))], 10)
  expect(other.cats.a!.walk).toBeUndefined()
})

test('a step aside on the same island goes straight', async () => {
  const first = settle(undefined, WIDE, [seat('a', on('library', 98, 150))], 0)
  const { walk } = settle(first, WIDE, [seat('a', on('library', 132, 150))], 0).cats.a!
  expect(walk!.lasts).toBe(450)
  expect(walk!.way).toHaveLength(2)
  expect(comeTo(walk!.way, 0.5)).toMatchObject({ x: 115, y: 150 })
})

test('the picture of a walk holds the whole way and picks up where it was', async () => {
  for (const type of [undefined, 'Explore', 'Plan', 'general-purpose', 'Antigravity', 'x', 'yy']) {
    for (const [from, to] of [
      [{ x: 100, y: 200 }, { x: 540, y: 570 }],
      [{ x: 540, y: 570 }, { x: 100, y: 200 }],
    ] as const) {
      const walk = { way: [from, { x: 320, y: 300 }, to], lasts: 2800 }
      const { source, x, y, width, height } = walkerOf(type, 'A & <b>', walk, 1, 700)
      expect(x).toBeLessThanOrEqual(60)
      expect(x + width).toBeGreaterThanOrEqual(580)
      expect(y).toBeLessThanOrEqual(120)
      expect(y + height).toBeGreaterThanOrEqual(592)
      expect(source).toContain('go 2800ms linear -700ms both')
      expect(source).toContain('A &amp; &lt;b&gt;')
      expect(source.length).toBeLessThanOrEqual(131072)
      expect(drawing(source)).not.toMatch(/undefined|NaN/)
    }

    expect(drawing(figureOf(type, 'studying', '#fff', true))).not.toMatch(/undefined|NaN/)
  }
})

test('a cat looks where it goes: turned to the left, and from behind on the way up', async () => {
  const at = (x: number, y: number) => ({ x, y })
  const drawn = (...way: { x: number; y: number }[]) =>
    walkerOf('Explore', 'a', { way, lasts: 1000 }, 1, 0).source
  const strips = (source: string) => source.match(/class="stride"/g)!.length
  const framesOf = (source: string, name: string) =>
    source.match(new RegExp(`@keyframes ${name}\\{((?:[\\d.]+%\\{[^}]*\\})*)\\}`))?.[1]

  // Down to the right, up to the right, up to the left, straight up.
  const all = drawn(at(0, 100), at(100, 200), at(200, 100), at(100, 0), at(100, -141.4))
  expect(strips(all)).toBe(2)
  expect(framesOf(all, 'look')).toBe(
    '0.0%{transform:scaleX(1)}25.0%{transform:scaleX(1)}50.0%{transform:scaleX(-1)}75.0%{transform:scaleX(-1)}100%{transform:scaleX(-1)}',
  )
  expect(framesOf(all, 'fore')).toBe(
    '0.0%{opacity:1}25.0%{opacity:0}50.0%{opacity:0}75.0%{opacity:0}100%{opacity:0}',
  )
  expect(framesOf(all, 'back')).toBe(
    '0.0%{opacity:0}25.0%{opacity:1}50.0%{opacity:1}75.0%{opacity:1}100%{opacity:1}',
  )

  // One that never goes up, or does nothing else, needs one strip only.
  expect(strips(drawn(at(0, 0), at(100, 50)))).toBe(1)
  expect(strips(drawn(at(0, 50), at(100, 0)))).toBe(1)
  expect(drawn(at(0, 50), at(100, 0))).not.toBe(drawn(at(0, 0), at(100, 50)))
  // A step aside in its row is no way up; one that goes straight up looks to where it goes next.
  expect(framesOf(drawn(at(0, 9), at(68, 0)), 'fore')).toBe('0.0%{opacity:1}100%{opacity:1}')
  expect(framesOf(drawn(at(50, 100), at(50, 0), at(0, 0)), 'look')).toStartWith('0.0%{transform:scaleX(-1)}')
})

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

test('on the panel a woken cat walks, can be pressed on the way, and arrives', async ($, on) => {
  const clock = mock.clock(on)
  mock.store(on)
  on('ui.open', () => ({ value: { isPlaced: true } }))
  let team: AgentInfo[] = []
  on('agent.list', () => ({ value: team }))
  const ui = await $.ui.mount({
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
  })
  const walks = async () =>
    ((await ui.findAll({ type: 'Svg' })) as { props?: { source?: string } }[]).filter(one =>
      one.props?.source?.includes('@keyframes go{'),
    ).length

  expect(await walks()).toBe(0)

  team = [SCOUT]
  // Any press draws the panel anew.
  await ui.press({ key: 'cat-main' })
  expect(await walks()).toBeGreaterThan(0)

  // Another picture in the middle of a walk would make the cat jump.
  const pictures = async () =>
    ((await ui.findAll({ type: 'Svg' })) as { props?: { source?: string } }[])
      .map(one => one.props?.source ?? '')
      .filter(source => source.includes('@keyframes go{'))
  const atFirst = await pictures()
  await clock.advance(200)
  await ui.press({ key: 'cat-main' })
  expect(await pictures()).toEqual(atFirst)
  // Put up anew, it goes on from where the cat is.
  await ui.press({ key: 'view' })
  await ui.press({ key: 'view' })
  const again = await pictures()
  expect(again.length).toBe(atFirst.length)
  expect(again.every(source => source.includes('linear -200ms both'))).toBe(true)
  await ui.press({ key: 'cat-a1' })
  expect(await ui.find({ type: 'Text', text: /^find the config$/ })).toBeDefined()

  // So it does when the panel is opened again.
  await clock.advance(200)
  await $.command.run({ command: 'gates-of-valhalla', args: '' } as never)
  await ui.press({ key: 'cat-a1' })
  const later = await pictures()
  expect(later.length).toBe(atFirst.length)
  expect(later.every(source => source.includes('linear -400ms both'))).toBe(true)

  await clock.advance(3600)
  expect(await walks()).toBe(0)
  expect(await ui.find({ type: 'Button', key: 'cat-a1' })).toBeDefined()
})
