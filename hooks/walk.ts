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
  /** From its start to its end, by way of the bridges' ends and around other cats. */
  way: Stop[]
  /** Later than it was drawn for one that lets others go first. */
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

export type Stander = Pick<Seat, 'kind' | 'at' | 'among'> & {
  walk?: Walk
  /** When it comes, or came, to its seat from another island; not known of one that has moved over since. */
  cameAt?: number
}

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
  const gone = Math.min(1, Math.max(0, share)) * miles.at(-1)!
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

/** The bridge that this spot is on, if any. */
const bridgeAt = ({ bridges }: Land, spot: Point): Bridge | undefined =>
  bridges.find(([one, other]) => apart(one, spot) + apart(spot, other) - apart(one, other) < 0.1)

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
  // One that turned about on a bridge before is still on it on its first stretch.
  const ends =
    behind.place !== ahead.place
      ? [ahead, behind]
      : next === 1
        ? bridgeAt(land, { x, y })
        : undefined

  if (ends === undefined) {
    return wayOf(land, { place: ahead.place, x, y }, to, others)
  }

  return bestOf(
    ends.map(end => [
      { place: end.place, x, y },
      ...wayOf(land, end, to, others),
    ]),
    others,
  )
}

export const isWalking = ({ walk }: Stander, now: number): boolean =>
  walk !== undefined && now < walk.startedAt + walk.lasts

/** When the last of those on their way arrives; undefined when none is. */
export const lastArrival = (ground: Ground | undefined, now: number): number | undefined => {
  const ends = Object.values(ground?.cats ?? {})
    .filter(one => isWalking(one, now))
    .map(({ walk }) => walk!.startedAt + walk!.lasts)

  return ends.length > 0 ? Math.max(...ends) : undefined
}

const TICK = 20
/** A jump of less is a twitch. */
const QUICKEST = 380
/** Two who go side by side for longer than this go together. */
const TOGETHER = 1200

/** So near a cat, another does not put its feet down between two jumps. */
const ON_TOES = 32
/** A cat lets others go first for at most so long, and tries no finer than this. */
const PATIENCE = 1200
const PAUSE = 100
/** Better so long at the side of another than wait for as much longer. */
const HASTE = 0.2

/** Where a cat is at each tick from now on, and whether it walks then. */
type Track = { at: Point; walks: boolean }[]

const trackOf = (stander: Stander, now: number): Track => {
  const { at, walk } = stander

  return Array.from({ length: (LONGEST + PATIENCE) / TICK + 1 }, (_, tick) => {
    const then = now + tick * TICK

    return walk && isWalking(stander, then)
      ? { at: comeTo(walk.way, (then - walk.startedAt) / walk.lasts), walks: true }
      : { at, walks: false }
  })
}

const stepsOf = ({ way, lasts }: Walk): Point[] =>
  Array.from({ length: Math.floor(lasts / TICK) + 1 }, (_, tick) =>
    comeTo(way, (tick * TICK) / lasts),
  )

/** When a cat with these steps, `late` ticks from now, is close to another, and if it can jump over. */
const meetingOf = (steps: Point[], track: Track, late: number) => {
  const all = steps.flatMap((step, tick) => {
    const { at, walks } = track[Math.min(late + tick, track.length - 1)]!

    return isAt(step, at, ABREAST)
      ? [{ tick, walks, gap: apart(step, at), isClose: isAt(step, at, CLOSE) }]
      : []
  })
  const isLong = all.length > 0 && (all.at(-1)!.tick - all[0]!.tick) * TICK > TOGETHER
  // Those who go together part when the first of them sits down.
  const near = isLong ? all.filter(({ walks }) => !walks) : all
  const [first, last] = [near[0]?.tick, near.at(-1)?.tick]

  // It comes out from behind one it started at, or stops beside one at its end.
  const canJump =
    first !== undefined &&
    last !== undefined &&
    !(first === 0 && near[0]!.isClose) &&
    last !== steps.length - 1 &&
    (last - first) * TICK <= TOGETHER &&
    near.some(({ isClose }) => isClose)

  return { all, near, canJump }
}

/** How long a cat goes through others on their way, with no jump that would help. */
const crushOf = (steps: Point[], tracks: Track[], late: number): number =>
  tracks.reduce((sum, track) => {
    const { all, near, canJump } = meetingOf(steps, track, late)
    const through = all.filter(one => one.walks && one.isClose && !(canJump && near.includes(one)))

    return sum + through.length * TICK
  }, 0)

/** How long a cat waits before it sets out, for those on their way to be out of its own. */
const waitOf = (walk: Walk, tracks: Track[]): number => {
  const steps = stepsOf(walk)

  return Array.from({ length: PATIENCE / PAUSE + 1 }, (_, one) => one * PAUSE)
    .map(wait => ({ wait, cost: crushOf(steps, tracks, wait / TICK) + HASTE * wait }))
    .reduce((best, one) => (one.cost < best.cost ? one : best)).wait
}

/**
 * The jumps of a walk: over each cat that it would go through, standing or on a
 * walk of its own. In a row of them it lands between one and the next, where
 * there is room for its feet.
 */
const leapsOf = (walk: Walk, tracks: Track[], late: number, inAir: Leap | undefined): Leap[] => {
  const steps = stepsOf(walk)
  const met = tracks
    .flatMap(track => {
      const { near, canJump } = meetingOf(steps, track, late)

      if (!canJump) {
        return []
      }

      const over = near.reduce((least, one) => (one.gap < least.gap ? one : least)).tick * TICK

      return [
        {
          over,
          lastOver: over,
          from: Math.max(0, Math.min(near[0]!.tick * TICK, over - QUICKEST / 2)),
          to: Math.min(walk.lasts, Math.max(near.at(-1)!.tick * TICK, over + QUICKEST / 2)),
        },
      ]
    })
    .sort((one, other) => one.over - other.over)

  /** The spot between two jumps with the most room to all cats. */
  const landingOf = (from: number, to: number): { at: number; room: number } =>
    steps
      .map((step, tick) => ({ step, tick }))
      .filter(({ tick }) => tick * TICK >= from && tick * TICK <= to)
      .map(({ step, tick }) => ({
        at: tick * TICK,
        room: Math.min(
          ...tracks.map(track => apart(step, track[Math.min(late + tick, track.length - 1)]!.at)),
        ),
      }))
      .reduce((best, one) => (one.room > best.room ? one : best))

  // Those that stand together are cleared in one, and so are those with no room in between.
  const apiece = met.reduce<typeof met>((all, one) => {
    const last = all.at(-1)
    const isOne =
      last !== undefined &&
      (one.over - last.lastOver < QUICKEST / 2 ||
        (last.to > one.from && landingOf(last.lastOver, one.over).room < ON_TOES))

    return isOne
      ? [...all.slice(0, -1), {
            ...last,
            lastOver: one.over,
            from: Math.min(last.from, one.from),
            to: Math.max(last.to, one.to),
          }]
      : [...all, one]
  }, [])

  const leaps = apiece.map(({ over, lastOver, from, to }, at) => {
    const [before, after] = [apiece[at - 1], apiece[at + 1]]

    return {
      from: before && before.to > from ? landingOf(before.lastOver, over).at : from,
      to: after && after.from < to ? landingOf(lastOver, after.over).at : to,
    }
  })
    // Both neighbours may land on the same spot, which leaves no jump in between.
    .filter(({ from, to }) => to > from)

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
    .filter(([key, { among = [] }]) => ![key, ...among].some(one => isSeated.has(one)))
    .map(([, stander]) => stander)

  // One that stood for others has not left when one of these takes its seat.
  const crowdOf = (key: string): Stander | undefined =>
    Object.values(before ?? {}).find(({ among }) => among?.includes(key))

  const settingOut: { key: string; isOnItsWay: boolean; isFromElsewhere: boolean }[] = []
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
      return [key, { ...cat, walk, ...(last.cameAt !== undefined && { cameAt: last.cameAt }) }]
    }

    const others = seats.filter(one => one.key !== key).map(one => one.at)
    const way = walk ? turn(land, walk, now, at, others) : wayOf(land, last.at, at, others)
    const lasts = Math.round(
      Math.min(LONGEST, Math.max(SHORTEST, lengthOf(way) / SPEED)),
    )

    const spent = walk ? now - walk.startedAt : 0
    const leap = walk?.leaps.find(({ from, to }) => from < spent && spent < to)

    // Sent back before it set off, it has not been away.
    if (!leap && lengthOf(way) < 1) {
      return [key, cat]
    }

    settingOut.push({
      key,
      // One in the air is, even where it turned this very moment.
      isOnItsWay: walk !== undefined && (now > walk.startedAt || leap !== undefined),
      isFromElsewhere:
        last.at.place !== at.place || (last.cameAt !== undefined && last.cameAt > now),
    })

    return [
      key,
      {
        ...cat,
        walk: {
          way,
          startedAt: now,
          // It comes down before it sits down.
          lasts: Math.max(lasts, leap ? Math.ceil(leap.to - spent) : 0),
          leaps: leap ? [{ from: leap.from - spent, to: leap.to - spent }] : [],
        },
      },
    ]
  })

  const ground = Object.fromEntries(cats)
  const tracks = Object.fromEntries(cats.map(([key, stander]) => [key, trackOf(stander, now)]))
  const lastsOf = (key: string): number => ground[key]!.walk!.lasts
  // Who is under way cannot wait; of the others, those with the longest way go first.
  const inTurn = settingOut.toSorted(
    (one, other) =>
      Number(other.isOnItsWay) - Number(one.isOnItsWay) || lastsOf(other.key) - lastsOf(one.key),
  )

  inTurn.forEach(({ key, isOnItsWay }, turn) => {
    if (isOnItsWay) {
      return
    }

    const isLater = new Set(inTurn.slice(turn).map(one => one.key))
    const stander = ground[key]!
    const walk = stander.walk!
    const wait = waitOf(
      walk,
      Object.keys(tracks).flatMap(one => (isLater.has(one) ? [] : [tracks[one]!])),
    )
    stander.walk = { ...walk, startedAt: now + wait }
    tracks[key] = trackOf(stander, now)
  })

  // Of two that set off together and meet, one jumps: the one that goes further.
  inTurn.forEach(({ key }, turn) => {
    const rank = (one: string) => inTurn.findIndex(other => other.key === one)
    const jumpsOver = (one: string): boolean =>
      one !== key &&
      (rank(one) < 0 ||
        lastsOf(one) < lastsOf(key) ||
        (lastsOf(one) === lastsOf(key) && rank(one) < turn))
    const stander = ground[key]!
    const walk = stander.walk!
    stander.walk = {
      ...walk,
      leaps: leapsOf(
        walk,
        Object.keys(tracks).flatMap(one => (jumpsOver(one) ? [tracks[one]!] : [])),
        (walk.startedAt - now) / TICK,
        walk.leaps[0],
      ),
    }
  })

  settingOut.forEach(({ key, isFromElsewhere }) => {
    const { startedAt, lasts } = ground[key]!.walk!

    if (isFromElsewhere) {
      ground[key]!.cameAt = startedAt + lasts
    }
  })

  return { map: land.name, cats: ground }
}
