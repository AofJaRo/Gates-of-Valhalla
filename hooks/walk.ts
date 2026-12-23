import { type Bridge, type Place, type Realm, type Stop, isOnGrass } from './map'

// Where the cats stood when the map was last drawn, and how they get from there
// to where they stand now. All in the map's own units, at their feet.

export type Point = { x: number; y: number }

/**
 * A jump over another cat, in milliseconds from the start of the walk. One that a
 * new walk takes over in the air began before that.
 */
export type Leap = { from: number; to: number }

export type Walk = {
  /** From its start to its end, by way of the bridges' ends. */
  way: Stop[]
  startedAt: number
  /** In milliseconds. */
  lasts: number
  leaps: Leap[]
}

/** A place on the map that a cat has. */
export type Seat = {
  key: string
  /** Its trade: the sleeper that wakes and the agent it becomes are one cat. */
  kind: string
  at: Stop
  /** The other cats it stands for, when too many are on its island. */
  among?: string[]
  /** Where it comes from when the map has not seen it before. */
  enters?: Stop
}

export type Stander = Pick<Seat, 'kind' | 'at' | 'among'> & { walk?: Walk }

/** The map as last drawn; another map has other seats. */
export type Ground = { map: string; cats: Record<string, Stander> }

const SPEED = 0.2
const SHORTEST = 450
const LONGEST = 3600

const apart = (one: Point, other: Point): number =>
  Math.hypot(one.x - other.x, one.y - other.y)

/** How far along the way each of its stops is. */
export const milesOf = (way: Point[]): number[] =>
  way.reduce<number[]>(
    (all, stop, at) => [...all, at === 0 ? 0 : all[at - 1]! + apart(way[at - 1]!, stop)],
    [],
  )

const lengthOf = (way: Point[]): number => milesOf(way).at(-1) ?? 0

/** Where the walk has come to, `share` of it done, and which stop comes next. */
export const comeTo = (way: Point[], share: number): Point & { next: number } => {
  const miles = milesOf(way)
  const gone = share * miles.at(-1)!
  const next = Math.max(
    1,
    miles.findIndex((mile, at) => at > 0 && mile >= gone),
  )
  const [from, to] = [way[next - 1]!, way[next]!]
  const part = (gone - miles[next - 1]!) / (miles[next]! - miles[next - 1]! || 1)

  return { x: from.x + (to.x - from.x) * part, y: from.y + (to.y - from.y) * part, next }
}

/** Two cats side by side cover one another from so near on, a little of each. */
const ABREAST = 50
/** And from so near on too much: nearer than that, one goes through the other. */
const CLOSE = 40
/** So far behind another, a cat is seen to pass behind it. */
const BEHIND = 30
/** So far before another, only its head is at the other's feet. */
const BEFORE = 66

/** Whether a cat with its feet at `one` is `within` so much of going through the other. */
const isAt = (one: Point, other: Point, within: number): boolean =>
  Math.abs(one.x - other.x) < within &&
  other.y - one.y < BEHIND &&
  one.y - other.y < BEFORE

const STRIDE = 8

/** How many of the cats that stand there a way goes through, but for one it starts at. */
const metOn = (way: Stop[], others: Point[]): number => {
  const strides = Math.ceil(lengthOf(way) / STRIDE)
  const steps = Array.from({ length: strides }, (_, at) => comeTo(way, (at + 1) / strides))

  return others.filter(
    other => !isAt(way[0]!, other, CLOSE) && steps.some(step => isAt(step, other, CLOSE)),
  ).length
}

/** To spare itself one jump, a cat goes so much further. */
const DETOUR = 150

/** The shortest of the ways that go through few others. */
const bestOf = (ways: Stop[][], others: Point[]): Stop[] =>
  ways
    .map(way => ({ way, cost: lengthOf(way) + DETOUR * metOn(way, others) }))
    .reduce((best, one) => (one.cost < best.cost ? one : best)).way

/** The bridges' ends between two islands, for each way over as few bridges as there are. */
const crossingsOf = (bridges: Bridge[], from: Place, to: Place): Stop[][] => {
  let ways: { places: Place[]; stops: Stop[] }[] = [{ places: [from], stops: [] }]

  while (ways.length > 0) {
    const there = ways.filter(({ places }) => places.at(-1) === to)

    if (there.length > 0) {
      return there.map(({ stops }) => stops)
    }

    ways = ways.flatMap(({ places, stops }) =>
      bridges
        .flatMap(([a, b]): Bridge[] => [[a, b], [b, a]])
        .filter(([one, other]) => one.place === places.at(-1) && !places.includes(other.place))
        .map(([one, other]) => ({
          places: [...places, other.place],
          stops: [...stops, one, other],
        })),
    )
  }

  return [[]]
}

type Land = Pick<Realm, 'spots' | 'bridges'>

/** Over the grass of one island: straight, or around a cat that stands in between. */
const legOf = (land: Land, from: Stop, to: Stop, others: Point[]): Stop[] => {
  const { place } = from
  const ahead = to.x < from.x ? -1 : 1
  const around = others.flatMap(({ x, y }): Stop[][] => [
    [
      { place, x: x - ahead * ABREAST, y: y - BEHIND },
      { place, x: x + ahead * ABREAST, y: y - BEHIND },
    ],
    [{ place, x: x - ABREAST, y }],
    [{ place, x: x + ABREAST, y }],
  ])

  return bestOf(
    [
      [from, to],
      ...around
        .filter(stops => stops.every(stop => isOnGrass(land, stop)))
        .map(stops => [from, ...stops, to]),
    ],
    others,
  )
}

const wayOf = (land: Land, from: Stop, to: Stop, others: Stop[]): Stop[] =>
  bestOf(
    crossingsOf(land.bridges, from.place, to.place).map(crossings => {
      const stops = [from, ...crossings, to]

      return stops.slice(1).reduce<Stop[]>((way, stop, at) => {
        const last = stops[at]!
        const here = others.filter(({ place }) => place === stop.place)

        return [
          ...way,
          ...(last.place === stop.place ? legOf(land, last, stop, here).slice(1) : [stop]),
        ]
      }, [from])
    }),
    others,
  )

/** From the middle of a walk: on a bridge, off it by whichever end is the better. */
const turn = (
  land: Land,
  { way, startedAt, lasts }: Walk,
  now: number,
  to: Stop,
  others: Stop[],
): Stop[] => {
  const { x, y, next } = comeTo(way, (now - startedAt) / lasts)
  const [behind, ahead] = [way[next - 1]!, way[next]!]

  if (behind.place === ahead.place) {
    return wayOf(land, { place: ahead.place, x, y }, to, others)
  }

  return bestOf(
    [ahead, behind].map(end => [
      { place: end.place, x, y },
      ...wayOf(land, end, to, others),
    ]),
    others,
  )
}

const isWalking = ({ walk }: Stander, now: number): boolean =>
  walk !== undefined && now < walk.startedAt + walk.lasts

const TICK = 20
/** A jump of less is a twitch. */
const QUICKEST = 380
/** Two who go side by side for longer than this go together. */
const TOGETHER = 1200

/**
 * The jumps of a walk: over each cat that it would go through, standing or on a
 * walk of its own. In a row of them it lands between one and the next.
 */
const leapsOf = (
  { way, startedAt, lasts }: Walk,
  others: Stander[],
  inAir: Leap | undefined,
): Leap[] => {
  const ticks = Array.from({ length: Math.floor(lasts / TICK) + 1 }, (_, at) => at * TICK)
  const steps = ticks.map(tick => ({ tick, at: comeTo(way, tick / lasts) }))

  const met = others
    .flatMap(other => {
      const near = steps.flatMap(({ tick, at }) => {
        const now = startedAt + tick
        const its = isWalking(other, now)
          ? comeTo(other.walk!.way, (now - other.walk!.startedAt) / other.walk!.lasts)
          : other.at

        return isAt(at, its, ABREAST)
          ? [{ tick, gap: apart(at, its), isClose: isAt(at, its, CLOSE) }]
          : []
      })
      const [first, last] = [near[0]?.tick, near.at(-1)?.tick]

      // It comes out from behind one it started at, or stops beside one at its end.
      if (
        first === undefined ||
        last === undefined ||
        (first === 0 && near[0]!.isClose) ||
        last === ticks.at(-1) ||
        last - first > TOGETHER ||
        !near.some(({ isClose }) => isClose)
      ) {
        return []
      }

      const over = near.reduce((least, one) => (one.gap < least.gap ? one : least)).tick

      return [
        {
          over,
          from: Math.max(0, Math.min(first, over - QUICKEST / 2)),
          to: Math.min(lasts, Math.max(last, over + QUICKEST / 2)),
        },
      ]
    })
    .sort((one, other) => one.over - other.over)

  // Those that stand together are cleared in one.
  const apiece = met.reduce<typeof met>((all, one) => {
    const last = all.at(-1)

    return last && one.over - last.over < QUICKEST / 2
      ? [...all.slice(0, -1), { ...last, to: Math.max(last.to, one.to) }]
      : [...all, one]
  }, [])

  const leaps = apiece.map(({ over, from, to }, at) => {
    const [before, after] = [apiece[at - 1], apiece[at + 1]]

    return {
      from: before && before.to > from ? (before.over + over) / 2 : from,
      to: after && after.from < to ? (over + after.over) / 2 : to,
    }
  })

  return inAir
    ? [
        inAir,
        ...leaps
          .map(({ from, to }) => ({ from: Math.max(from, inAir.to), to }))
          .filter(({ from, to }) => to - from >= QUICKEST / 2),
      ]
    : leaps
}

/** The ground with every cat on its new seat, or on its way there. */
export const settle = (
  was: Ground | undefined,
  land: Pick<Realm, 'name'> & Land,
  seats: Seat[],
  now: number,
): Ground => {
  const before = was?.map === land.name ? was.cats : undefined
  const isSeated = new Set(seats.flatMap(({ key, among = [] }) => [key, ...among]))
  const gone = Object.entries(before ?? {})
    .filter(([key]) => !isSeated.has(key))
    .map(([, stander]) => stander)

  // One that stood for others has not left when one of these takes its seat.
  const crowdOf = (key: string): Stander | undefined =>
    Object.values(before ?? {}).find(({ among }) => among?.includes(key))

  const cats = seats.map(({ key, kind, at, among, enters }): [string, Stander] => {
    const cat = { kind, at, ...(among && { among }) }
    const other = gone.findIndex(one => one.kind === kind)
    // Whoever joins those already here, they stay where they are.
    const here = [key, ...(among ?? [])]
      .flatMap(id => before?.[id] ?? crowdOf(id) ?? [])
      .find(one => one.at.place === at.place)
    const last: Stander | undefined =
      here ??
      before?.[key] ??
      crowdOf(key) ??
      (other < 0 ? undefined : gone.splice(other, 1)[0]) ??
      (before && enters && { kind, at: enters })

    if (last === undefined) {
      return [key, cat]
    }

    const walk = isWalking(last, now) ? last.walk : undefined

    if (apart(last.at, at) < 1) {
      return [key, { ...cat, walk }]
    }

    const others = seats.filter(one => one.key !== key).map(one => one.at)
    const way = walk ? turn(land, walk, now, at, others) : wayOf(land, last.at, at, others)
    const lasts = Math.round(
      Math.min(LONGEST, Math.max(SHORTEST, lengthOf(way) / SPEED)),
    )

    const spent = walk ? now - walk.startedAt : 0
    const leap = walk?.leaps.find(({ from, to }) => from < spent && spent < to)

    return [
      key,
      {
        ...cat,
        walk: {
          way,
          startedAt: now,
          lasts,
          leaps: leap ? [{ from: leap.from - spent, to: leap.to - spent }] : [],
        },
      },
    ]
  })

  for (const [at, [, stander]] of cats.entries()) {
    const { walk } = stander

    if (walk?.startedAt !== now) {
      continue
    }

    // Of two that set off together and meet, one jumps: the one that goes further.
    const others = cats
      .filter(([, { walk: its }], one) =>
        its?.startedAt === now && its.lasts === walk.lasts
          ? one < at
          : one !== at && !(its?.startedAt === now && its.lasts > walk.lasts),
      )
      .map(([, other]) => other)
    stander.walk = { ...walk, leaps: leapsOf(walk, others, walk.leaps[0]) }
  }

  return { map: land.name, cats: Object.fromEntries(cats) }
}
