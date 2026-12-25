import type { AgentInfo } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'

import { figureOf, walkerOf } from '../hooks/figure'
import { widthOf } from '../hooks/lettering'
import { type Place, type Realm, type Stop, isOnGrass, mapFor, seatsOf } from '../hooks/map'
import { type Seat, type Walk, comeTo, milesOf, settle } from '../hooks/walk'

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

test('a seat left to one of the crowd is not left to a newcomer too', async () => {
  const forge = on('forge', 542, 150)
  const door = on('hall', 320, 158)
  const crowd = settle(undefined, WIDE, [{ ...seat('a', forge), among: ['b'] }], 0)
  const { cats } = settle(crowd, WIDE, [seat('b', forge), seat('c', on('meadow', 320, 574), door)], 1000)
  expect(cats.b!.walk).toBeUndefined()
  // From the door, not out of the forge where b still is.
  expect(cats.c!.walk!.way[0]).toEqual(door)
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

test('the map knows when a cat came home, until it moves over for another', async () => {
  const one = (place: Place, x = 0) => [seat('a', on(place, WIDE.spots[place].x + x, WIDE.spots[place].y + 18))]
  const first = settle(undefined, WIDE, one('library'), 0)
  // Where it stood at first it came at no time.
  expect(first.cats.a!.cameAt).toBeUndefined()

  const off = settle(first, WIDE, one('meadow'), 1000)
  const { startedAt, lasts } = off.cats.a!.walk!
  expect(off.cats.a!.cameAt).toBe(startedAt + lasts)

  // Sent to another seat there before it has arrived, it arrives at that one.
  const turned = settle(off, WIDE, one('meadow', 40), 1100).cats.a!
  expect(turned.cameAt).toBe(turned.walk!.startedAt + turned.walk!.lasts)

  const home = settle(off, WIDE, one('meadow'), 9000)
  expect(home.cats.a!.cameAt).toBe(startedAt + lasts)
  expect(settle(home, WIDE, one('meadow', 40), 9100).cats.a!.cameAt).toBeUndefined()
})

test('a step aside on the same island goes straight', async () => {
  const first = settle(undefined, WIDE, [seat('a', on('library', 98, 150))], 0)
  const { walk } = settle(first, WIDE, [seat('a', on('library', 132, 150))], 0).cats.a!
  expect(walk!.lasts).toBe(450)
  expect(walk!.way).toHaveLength(2)
  expect(comeTo(walk!.way, 0.5)).toMatchObject({ x: 115, y: 150 })
})

/** Everyone's seat with so many on each island, every cat of a kind of its own. */
const crowded = (land: Realm, most: number): Seat[] =>
  (Object.keys(land.spots) as Place[]).flatMap(place =>
    seatsOf(land.spots[place], most).map((at, one) => {
      const key = `${place}${one}`

      return { key, kind: key, at: { place, ...at } }
    }),
  )

const walked = (land: Realm, others: Seat[], from: Stop, to: Stop): Walk => {
  const first = settle(undefined, land, [...others, seat('w', from)], 0)

  return settle(first, land, [...others, seat('w', to)], 0).cats.w!.walk!
}

/** For how long it has its feet on the ground and another cat right where it is. */
const throughFor = ({ way, lasts, leaps }: Walk, others: Seat[]): number =>
  Array.from({ length: Math.ceil(lasts / 20) }, (_, at) => at * 20).filter(now => {
    const { x, y } = comeTo(way, now / lasts)

    return (
      !leaps.some(({ from, to }) => from <= now && now <= to) &&
      others.some(({ at }) => Math.abs(at.x - x) < 40 && at.y - y < 30 && y - at.y < 60)
    )
  }).length * 20

/** What is wrong with the walks from an island to any other, with so many cats on each. */
const faultsOf = (land: Realm, place: Place, most: number): string[] => {
  const all = crowded(land, most)
  const ends = land.bridges.flat()

  return all.filter(({ at }) => at.place === place).flatMap(start =>
    all
      .filter(({ at }) => at.place !== place)
      .flatMap(end => {
        const others = all.filter(one => one !== start && one !== end)
        const walk = walked(land, others, start.at, end.at)
        const { way, lasts, leaps } = walk
        const faults = [
          throughFor(walk, others) > 40 && 'goes through a cat',
          way.slice(1, -1).some(stop => !ends.includes(stop) && !isOnGrass(land, stop)) &&
            'leaves the grass',
          leaps.some(
            ({ from, to }, at) =>
              to - from <= 80 || from < (leaps[at - 1]?.to ?? 0) || to > lasts,
          ) && 'jumps where it cannot',
        ]

        return faults.flatMap(fault => (fault ? [`${start.key} to ${end.key} ${fault}`] : []))
      }),
  )
}

test('a cat in the air that turns twice in one moment does not stop there to wait', async () => {
  const hall = (x: number, y: number) => ({ place: 'hall' as const, x, y })
  const was = {
    map: 'wide',
    cats: {
      a: { kind: 'x', at: hall(396, 177), walk: { way: [hall(360, 168), hall(396, 177)], startedAt: 1000, lasts: 1000, leaps: [{ from: -100, to: 300 }] } },
      b: { kind: 'y', at: hall(432, 159), walk: { way: [hall(288, 159), hall(432, 159)], startedAt: 500, lasts: 1500, leaps: [] } },
    },
  } as unknown as Parameters<typeof settle>[0]
  const { walk } = settle(was, WIDE, [{ ...seat('a', hall(360, 177)), kind: 'x' }, { ...seat('b', hall(432, 159)), kind: 'y' }], 1000).cats.a!
  expect(walk!.startedAt).toBe(1000)
  expect(walk!.leaps[0]).toEqual({ from: -100, to: 300 })
})

test('a cat called back before it set off has not been away', async () => {
  const [home, away] = [on('hall', 360, 168), on('library', 112, 192)]
  const was = {
    map: 'wide',
    cats: { a: { kind: 'Explore', at: away, cameAt: 2700, walk: { way: [home, away], startedAt: 1400, lasts: 1300, leaps: [] } } },
  } as unknown as Parameters<typeof settle>[0]
  const { a } = settle(was, WIDE, [seat('a', home)], 1200).cats
  expect(a!.walk).toBeUndefined()
  expect(a!.cameAt).toBeUndefined()
})

for (const land of [WIDE, NARROW]) {
  for (const place of Object.keys(land.spots) as Place[]) {
    test(`no cat from the ${place} walks through one that stands, on the ${land.name} map`, { timeoutMs: 15_000 }, async () => {
      expect([1, 9].flatMap(most => faultsOf(land, place, most))).toEqual([])
    })
  }
}

test('a cat goes around one alone, over a row of them, or by another bridge', async () => {
  const [from, to] = (['library', 'forge'] as const).map(place => ({
    place,
    ...seatsOf(WIDE.spots[place], 1)[0]!,
  })) as [Stop, Stop]
  const inHall = (count: number) =>
    crowded(WIDE, count).filter(({ at }) => at.place === 'hall')
  const over = (walk: Walk) => new Set(walk.way.map(({ place }) => place))

  const [zeus] = inHall(1)
  const around = walked(WIDE, [zeus!], from, to)
  expect(around.leaps).toEqual([])
  expect(over(around)).toContain('hall')
  // Behind it, where the one who looks sees it pass.
  expect(comeTo(around.way, 0.5).y).toBeLessThanOrEqual(zeus!.at.y - 30)

  expect(over(walked(WIDE, inHall(3), from, to))).toContain('meadow')
  const all = crowded(WIDE, 9).filter(({ at }) => at.place === 'hall' || at.place === 'meadow')
  expect(walked(WIDE, all, from, to).leaps.length).toBeGreaterThanOrEqual(2)
})

test('one that leaves its row goes over the neighbor that closes the gap', async () => {
  const row = seatsOf(WIDE.spots.library, 2).map(at => ({ place: 'library' as const, ...at }))
  const [alone] = seatsOf(WIDE.spots.library, 1)
  const [far] = seatsOf(WIDE.spots.arena, 1)
  const cat = (key: string, at: Stop) => ({ key, kind: key, at })

  // Whichever of the two is listed first.
  for (const order of [[0, 1], [1, 0]]) {
    const pick = (seats: Seat[]) => order.map(at => seats[at]!)
    const first = settle(undefined, WIDE, pick([cat('a', row[0]!), cat('b', row[1]!)]), 0)
    const next = pick([cat('a', on('arena', far!.x, far!.y)), cat('b', on('library', alone!.x, alone!.y))])
    const { a, b } = settle(first, WIDE, next, 0).cats
    expect(b!.walk!.leaps).toEqual([])
    expect(a!.walk!.leaps.length).toBeGreaterThanOrEqual(1)
  }
})

test('a jump squeezed out between its neighbours leaves a picture that can be drawn', async () => {
  // Out of a random crowd: the first jump would begin and end at the same moment.
  const start = on('forge', 206, 493)
  const was = {
    map: NARROW.name,
    cats: {
      a: {
        kind: 'Explore',
        at: on('forge', 274, 511),
        walk: {
          way: [on('arena', 114, 671), on('arena', 122, 622), on('forge', 198, 506), on('forge', 274, 511)],
          startedAt: 0,
          lasts: 1322,
          leaps: [{ from: 240, to: 1270 }],
        },
      },
      b: { kind: 'Explore', at: on('arena', 114, 671) },
      c: {
        kind: 'Explore',
        at: start,
        walk: {
          way: [on('arena', 46, 653), on('arena', 122, 622), on('forge', 198, 506), start],
          startedAt: 100,
          lasts: 1180,
          leaps: [],
        },
      },
    },
  }
  const seats = [seat('a', start), seat('b', on('arena', 114, 671)), seat('c', on('meadow', 70, 1029))]
  const { walk } = settle(was, NARROW, seats, 334).cats.c!
  expect(walk!.leaps.length).toBeGreaterThan(0)
  const { source, y, height } = walkerOf('Explore', 'c', walk!, 1, 0, NARROW.width)
  expect(Number.isFinite(y) && Number.isFinite(height)).toBe(true)
  expect(drawing(source)).not.toContain('NaN')
})

test('of two cats that meet on a bridge one jumps, and one sent elsewhere in the air comes down', async () => {
  const [hall] = seatsOf(WIDE.spots.hall, 1)
  const [library] = seatsOf(WIDE.spots.library, 1)
  const [one, other] = [on('hall', hall!.x, hall!.y), on('library', library!.x, library!.y)]
  const cat = (key: string, at: Stop) => ({ key, kind: key, at })
  const first = settle(undefined, WIDE, [cat('a', one), cat('b', other)], 0)
  const met = settle(first, WIDE, [cat('a', other), cat('b', one)], 0)
  expect(met.cats.a!.walk!.leaps).toEqual([])
  const [leap] = met.cats.b!.walk!.leaps
  expect(leap!.from).toBeLessThan(met.cats.b!.walk!.lasts / 2)
  expect(leap!.to).toBeGreaterThan(met.cats.b!.walk!.lasts / 2)

  const now = leap!.from + 100
  const back = settle(met, WIDE, [cat('a', other), cat('b', other)], now).cats.b!.walk!
  expect(back.startedAt).toBe(now)
  expect(back.leaps[0]).toEqual({ from: -100, to: leap!.to - now })
})

test('a jump is drawn from the ground up and down again, within the picture', async () => {
  const way = [{ x: 100, y: 300 }, { x: 500, y: 300 }]
  const drawn = (y: number, leaps: { from: number; to: number }[] = []) =>
    walkerOf('Explore', 'a', { way: way.map(({ x }) => ({ x, y })), lasts: 1000, leaps }, 1, 0, 720)
  const rises = (source: string) =>
    [...(source.match(/@keyframes leap\{((?:[\d.]+%\{[^}]*\})*)\}/)?.[1] ?? '').matchAll(/([\d.]+)%\{transform:translateY\((-?[\d.]+)px/g)].map(
      ([, at, up]) => [Number(at), Math.abs(Number(up))],
    )

  const high = drawn(300, [{ from: 200, to: 600 }])
  expect(rises(high.source)[0]).toEqual([20, 0])
  expect(rises(high.source)[4]).toEqual([40, 62])
  expect(rises(high.source).at(-1)).toEqual([60, 0])
  expect(high.y).toBe(drawn(300).y - 62)
  expect(drawing(drawn(300).source)).not.toContain('keyframes leap')

  // One taken over in the air is at once as high as it was.
  expect(rises(drawn(300, [{ from: -200, to: 200 }]).source)[0]).toEqual([0, 62])
  expect(rises(drawn(300, [{ from: -100, to: 300 }]).source)[0]).toEqual([0, 46.5])
  // On its way up a hill it is at its highest after the middle of the jump.
  const uphill = walkerOf(
    'Explore',
    'a',
    { way: [{ x: 100, y: 900 }, { x: 100, y: 500 }], lasts: 1000, leaps: [{ from: 500, to: 1000 }] },
    1,
    0,
    720,
  )
  expect(uphill.y).toBeLessThan(700 - 100 - 62 - 82 - 14)
  // Long words over a short walk are not cut off at its sides.
  const wordy = walkerOf('Explore', 'a', { way: [way[0]!], lasts: 1000, leaps: [] }, 1, 0, 720, 'Waiting for your answer')
  expect(wordy.width).toBeGreaterThan(widthOf('Waiting for your answer', 11))
  // Nor do they push the cat aside where it walks at the edge of the map.
  const aside = walkerOf('Explore', 'a', { way: [{ x: 30, y: 300 }, { x: 700, y: 300 }], lasts: 1000, leaps: [] }, 1, 0, 720, 'Waiting for your answer')
  expect([aside.x, aside.width]).toEqual([0, 720])
  expect(aside.source).toContain('@keyframes go{0.0%{transform:translate(30.0px')
  // Under the upper edge of the map there is less room.
  expect(drawn(120, [{ from: 200, to: 600 }]).y).toBeGreaterThanOrEqual(0)
})

test('the picture of a walk holds the whole way and picks up where it was', async () => {
  for (const type of [undefined, 'Explore', 'Plan', 'general-purpose', 'Antigravity', 'x', 'yy']) {
    for (const [from, to] of [
      [{ x: 100, y: 200 }, { x: 540, y: 570 }],
      [{ x: 540, y: 570 }, { x: 100, y: 200 }],
    ] as const) {
      const walk = { way: [from, { x: 320, y: 300 }, to], lasts: 2800, leaps: [] }
      const { source, x, y, width, height } = walkerOf(type, 'A & <b>', walk, 1, 700, 720)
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

test('however long the name of a tool, the picture of a walk can be drawn', async () => {
  const walk = { way: [{ x: 100, y: 200 }, { x: 540, y: 570 }], lasts: 2800, leaps: [] }

  for (const type of [undefined, 'Explore', 'Plan', 'general-purpose', 'Antigravity', 'x']) {
    for (const letter of ['S', 'W', 'ก', '&', '猫']) {
      const { source } = walkerOf(type, letter.repeat(300), walk, 1, 0, 720, letter.repeat(300))
      expect(source.length).toBeLessThanOrEqual(131072)
      expect(source).toContain('…')
    }
  }
})

test('a cat looks where it goes: turned to the left, and from behind on the way up', async () => {
  const at = (x: number, y: number) => ({ x, y })
  const drawn = (...way: { x: number; y: number }[]) =>
    walkerOf('Explore', 'a', { way, lasts: 1000, leaps: [] }, 1, 0, 720).source
  const strips = (source: string) => source.match(/<image /g)!.length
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

test('a cat takes whole steps, and stands with its feet together at both ends', async () => {
  const drawn = (to: number, gone = 0) =>
    drawing(walkerOf('Explore', 'a', { way: [{ x: 50, y: 300 }, { x: 50 + to, y: 300 }], lasts: 1000, leaps: [] }, 1, gone, 720).source)
  /** What is to be seen after so long: each picture of the strip, and how much of it. */
  const seen = (source: string, after: number) => {
    const at = (name: string) => {
      const [, takes, delay, times] = source.match(
        new RegExp(`\\.${name}\\{animation:${name} ([\\d.]+)ms [a-z-]+ (-?\\d+)ms ([\\d.]+) backwards\\}`),
      )!
      const runs = (after - Number(delay)) / Number(takes)

      return runs >= Number(times) - 1e-3 ? 'over' : Math.max(0, runs) % 1
    }
    const picture = (name: string) => {
      const share = at(name)
      const [, frames] = source.match(new RegExp(`@keyframes ${name}\\{((?:[\\d.]+%\\{[^}]*\\})*)\\}`))!
      const base = source.match(/\.at\{transform:translateX\((-?\d+)px\)\}/)![1]
      const shown = [...frames!.matchAll(/translateX\((-?\d+)px\)/g)].map(([, x]) => x)

      return Math.abs(Number(share === 'over' ? base : shown[Math.floor(share * 4)]) / 76)
    }
    const fade = at('to')

    return fade === 'over' ? picture('at') : fade < 0.01 ? picture('was') : fade >= 0.55 ? picture('at') : undefined
  }

  for (const to of [10, 60, 100, 200, 333, 600]) {
    // Every other picture has the feet together.
    expect(seen(drawn(to), 0)! % 2).toBe(1)
    expect(seen(drawn(to), 999)! % 2).toBe(1)
    expect(seen(drawn(to), 1200)).toBe(seen(drawn(to), 999))
    // One that lets others go first stands until then, and sets out from there.
    expect(seen(drawn(to, -300), 0)).toBe(seen(drawn(to, -300), 300))
    expect(seen(drawn(to, 400), 599)).toBe(seen(drawn(to), 999))
  }

  expect(drawn(100, -300)).toContain('go 1000ms linear 300ms both')
})

test('one that turns about twice on a bridge does not leave it for the sky', async () => {
  for (const land of [WIDE, NARROW]) {
    const onLand = (at: { x: number; y: number }) =>
      (Object.keys(land.spots) as Place[]).some(place => isOnGrass(land, { place, ...at })) ||
      // The planks of a bridge begin a little before the rim.
      land.bridges.flat().some(end => Math.hypot(end.x - at.x, end.y - at.y) < 6) ||
      land.bridges.some(
        ([a, b]) =>
          Math.hypot(a.x - at.x, a.y - at.y) + Math.hypot(b.x - at.x, b.y - at.y) <
          Math.hypot(a.x - b.x, a.y - b.y) + 1.5,
      )
    const home = (place: Place) => [seat('a', on(place, land.spots[place].x, land.spots[place].y + 18))]

    for (const [from, to] of land.bridges.map(([a, b]) => [a.place, b.place] as const)) {
      for (const share of [0.3, 0.45, 0.6]) {
        const off = settle(settle(undefined, land, home(from), 0), land, home(to), 0)
        const first = share * off.cats.a!.walk!.lasts
        const back = settle(off, land, home(from), first)

        for (const place of Object.keys(land.spots) as Place[]) {
          const { walk } = settle(back, land, home(place), first + 60).cats.a!
          const astray = Array.from({ length: 101 }, (_, at) => comeTo(walk!.way, at / 100)).filter(
            at => !onLand(at),
          )
          expect(astray).toEqual([])
        }
      }
    }
  }
})

test('of cats that set off for one island together, the later wait a little', async () => {
  const kinds = ['a', 'b', 'c']
  const row = (place: Place) =>
    seatsOf(WIDE.spots[place], 3).map((at, one) => ({ key: kinds[one]!, kind: kinds[one]!, at: { place, ...at } }))
  const { cats } = settle(settle(undefined, WIDE, row('library'), 0), WIDE, row('meadow'), 1000)
  const walks = kinds.map(key => cats[key]!.walk!)
  const waits = walks.map(({ startedAt }) => startedAt - 1000)
  expect(Math.min(...waits)).toBe(0)
  expect(Math.max(...waits)).toBeGreaterThan(0)
  expect(Math.max(...waits)).toBeLessThanOrEqual(1200)

  // While one waits it stands where it was, and is not sent off anew.
  const late = kinds[waits.indexOf(Math.max(...waits))]!
  const still = settle({ map: WIDE.name, cats }, WIDE, row('meadow'), 1050)
  expect(still.cats[late]!.walk).toBe(cats[late]!.walk)
  // Called elsewhere before it went, it goes from its seat.
  const [other] = seatsOf(WIDE.spots.hall, 1)
  const called = settle({ map: WIDE.name, cats }, WIDE, row('meadow').map(one => (one.key === late ? { ...one, at: { place: 'hall' as const, ...other! } } : one)), 1050)
  // And it may have to wait there too: it is not on its way yet.
  expect(called.cats[late]!.walk!.startedAt).toBeGreaterThanOrEqual(1050)
  expect(called.cats[late]!.walk!.way[0]).toMatchObject({ x: cats[late]!.walk!.way[0]!.x, y: cats[late]!.walk!.way[0]!.y })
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
  // From when they set out, which is a little later for one that lets another go first.
  const delays = (sources: string[]) =>
    sources.map(source => Number(/linear (-?\d+)ms both/.exec(source)![1]))
  await clock.advance(200)
  await ui.press({ key: 'cat-main' })
  expect(await pictures()).toEqual(atFirst)
  // Put up anew, it goes on from where the cat is.
  await ui.press({ key: 'view' })
  await ui.press({ key: 'view' })
  const again = await pictures()
  expect(again.length).toBe(atFirst.length)
  expect(delays(again)).toEqual(delays(atFirst).map(at => at - 200))
  await ui.press({ key: 'cat-a1' })
  expect(await ui.find({ type: 'Text', text: /^find the config$/ })).toBeDefined()

  // So it does when the panel is opened again.
  await clock.advance(200)
  await $.command.run({ command: 'gates-of-valhalla', args: '' } as never)
  await ui.press({ key: 'cat-a1' })
  const later = await pictures()
  expect(later.length).toBe(atFirst.length)
  expect(delays(later)).toEqual(delays(atFirst).map(at => at - 400))

  await clock.advance(4800)
  expect(await walks()).toBe(0)
  expect(await ui.find({ type: 'Button', key: 'cat-a1' })).toBeDefined()
})

test('on the panel a jump is drawn', async ($, on) => {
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

  for (const [at, type] of ['Explore', 'Plan', 'x', 'general-purpose'].entries()) {
    team = [...team, { ...SCOUT, id: `a${at}`, startTime: at, type }]
    await ui.press({ key: 'cat-main' })
    await clock.advance(300)
  }

  const pictures = (await ui.findAll({ type: 'Svg' })) as { props?: { source?: string } }[]
  const moving = pictures.filter(({ props }) => props?.source?.includes('@keyframes go{'))
  expect(moving.some(({ props }) => props?.source?.includes('@keyframes leap{'))).toBe(true)
  await ui.unmount()
})

test('signs that color a terminal do not empty the panel', async ($, on) => {
  mock.clock(on)
  mock.store(on)
  on('ui.open', () => ({ value: { isPlaced: true } }))
  const odd = 'find\u001B[31m the\u0007 con\u009Dfig'
  on('agent.list', () => ({
    value: [{ ...SCOUT, name: odd, description: odd, type: 'my\u0000 type' }],
  }))

  for (const surface of ['desktop', 'terminal'] as const) {
    const ui = await $.ui.mount({
      plugin: 'gates-of-valhalla',
      component: 'Pane',
      requestId: 'gates-of-valhalla',
      surface,
      props: {
        title: 'office',
        isFocused: false,
        bodyColumns: 82,
        placement: 'dock',
        scroll: { offset: 0, bodyRows: 30 },
        view: {},
      },
    } as never)

    if (surface === 'desktop') {
      await ui.press({ key: 'cat-a1' })
    }

    expect(await ui.find({ type: 'Text', text: /^find the config$/ })).toBeDefined()
    await ui.unmount()
  }
})
