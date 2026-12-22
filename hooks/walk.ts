import type { Bridge, Place, Realm, Stop } from './map'

// Where the cats stood when the map was last drawn, and how they get from there
// to where they stand now. All in the map's own units, at their feet.

export type Point = { x: number; y: number }

export type Walk = {
  /** From its start to its end, by way of the bridges' ends. */
  way: Stop[]
  startedAt: number
  /** In milliseconds. */
  lasts: number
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
export const comeTo = (way: Stop[], share: number): Point & { next: number } => {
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

/** The bridges' ends between two islands, over as few bridges as there are. */
const crossingsOf = (bridges: Bridge[], from: Place, to: Place): Stop[] => {
  const ways: { place: Place; stops: Stop[] }[] = [{ place: from, stops: [] }]
  const seen = new Set<Place>([from])

  for (const { place, stops } of ways) {
    if (place === to) {
      return stops
    }

    for (const [one, other] of bridges.flatMap(([a, b]): Bridge[] => [[a, b], [b, a]])) {
      if (one.place === place && !seen.has(other.place)) {
        seen.add(other.place)
        ways.push({ place: other.place, stops: [...stops, one, other] })
      }
    }
  }

  return []
}

const wayOf = (bridges: Bridge[], from: Stop, to: Stop): Stop[] => [
  from,
  ...crossingsOf(bridges, from.place, to.place),
  to,
]

/** From the middle of a walk: on a bridge, off it by whichever end is nearer to `to`. */
const turn = (bridges: Bridge[], { way, startedAt, lasts }: Walk, now: number, to: Stop) => {
  const { x, y, next } = comeTo(way, (now - startedAt) / lasts)
  const [behind, ahead] = [way[next - 1]!, way[next]!]

  if (behind.place === ahead.place) {
    return wayOf(bridges, { place: ahead.place, x, y }, to)
  }

  return [ahead, behind]
    .map(end => [{ place: end.place, x, y }, ...wayOf(bridges, end, to)])
    .sort((one, other) => lengthOf(one) - lengthOf(other))[0]!
}

/** The ground with every cat on its new seat, or on its way there. */
export const settle = (
  was: Ground | undefined,
  { name, bridges }: Pick<Realm, 'name' | 'bridges'>,
  seats: Seat[],
  now: number,
): Ground => {
  const before = was?.map === name ? was.cats : undefined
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

    const walk =
      last.walk && now < last.walk.startedAt + last.walk.lasts ? last.walk : undefined

    if (apart(last.at, at) < 1) {
      return [key, { ...cat, walk }]
    }

    const way = walk ? turn(bridges, walk, now, at) : wayOf(bridges, last.at, at)
    const lasts = Math.round(
      Math.min(LONGEST, Math.max(SHORTEST, lengthOf(way) / SPEED)),
    )

    return [key, { ...cat, walk: { way, startedAt: now, lasts } }]
  })

  return { map: name, cats: Object.fromEntries(cats) }
}
