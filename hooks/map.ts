import type { Activity } from '../types'
import { type Pose, isFinished, poseOfStep } from './office'

/** Where a cat goes for a kind of work. */
export type Place = 'hall' | 'library' | 'forge' | 'arena' | 'harbour' | 'meadow'

const PLACES: Record<Pose, Place> = {
  idle: 'meadow',
  done: 'meadow',
  failed: 'meadow',
  thinking: 'hall',
  delegating: 'hall',
  asking: 'hall',
  reading: 'library',
  studying: 'library',
  writing: 'forge',
  painting: 'forge',
  equipped: 'forge',
  tinkering: 'forge',
  typing: 'arena',
  browsing: 'harbour',
}

/**
 * Where the cat stands. Between two steps it thinks for a moment, and does so
 * where it last worked: else it would run to the hall and back at every step.
 */
export const placeOf = (pose: Pose, activity?: Activity): Place => {
  const last = activity?.steps.at(-1)

  return PLACES[pose === 'thinking' && last ? poseOfStep(last) : pose]
}

/** An island, and how the cats on it stand: in rows about its middle. */
export type Spot = {
  x: number
  y: number
  /** The height of the middle of its signboard, on the rock under the cats' names. */
  sign: number
  /** How wide that board is. */
  board: number
  perRow: number
  rows: number
  /** From the middle of one cat to the next, wide enough for its name. */
  pitch: number
}

/** A point of the land, on the island it belongs to. */
export type Stop = { place: Place; x: number; y: number }

/** Its two ends, each on the grass of an island. */
export type Bridge = [Stop, Stop]

export type Realm = {
  name: 'wide' | 'narrow'
  width: number
  height: number
  spots: Record<Place, Spot>
  bridges: Bridge[]
}

const WIDE: Realm = {
  name: 'wide',
  width: 640,
  height: 718,
  spots: {
    hall: { x: 320, y: 140, sign: 250, board: 124, perRow: 3, rows: 1, pitch: 72 },
    library: { x: 98, y: 132, sign: 236, board: 134, perRow: 3, rows: 1, pitch: 68 },
    forge: { x: 542, y: 132, sign: 236, board: 134, perRow: 3, rows: 1, pitch: 68 },
    arena: { x: 98, y: 384, sign: 484, board: 134, perRow: 3, rows: 1, pitch: 68 },
    harbour: { x: 542, y: 384, sign: 484, board: 134, perRow: 3, rows: 1, pitch: 68 },
    meadow: { x: 320, y: 556, sign: 664, board: 124, perRow: 6, rows: 1, pitch: 68 },
  },
  bridges: [
    [{ place: 'hall', x: 240, y: 146 }, { place: 'library', x: 172, y: 146 }],
    [{ place: 'hall', x: 400, y: 146 }, { place: 'forge', x: 468, y: 146 }],
    [{ place: 'hall', x: 266, y: 170 }, { place: 'arena', x: 172, y: 377 }],
    [{ place: 'hall', x: 374, y: 170 }, { place: 'harbour', x: 468, y: 377 }],
    [{ place: 'arena', x: 164, y: 423 }, { place: 'meadow', x: 214, y: 522 }],
    [{ place: 'harbour', x: 476, y: 423 }, { place: 'meadow', x: 426, y: 522 }],
  ],
}

const NARROW: Realm = {
  name: 'narrow',
  width: 320,
  height: 1092,
  spots: {
    hall: { x: 160, y: 130, sign: 236, board: 118, perRow: 3, rows: 1, pitch: 76 },
    library: { x: 80, y: 378, sign: 484, board: 88, perRow: 2, rows: 1, pitch: 68 },
    forge: { x: 240, y: 378, sign: 484, board: 88, perRow: 2, rows: 1, pitch: 68 },
    arena: { x: 80, y: 626, sign: 732, board: 88, perRow: 2, rows: 1, pitch: 68 },
    harbour: { x: 240, y: 626, sign: 732, board: 88, perRow: 2, rows: 1, pitch: 68 },
    meadow: { x: 160, y: 910, sign: 1062, board: 100, perRow: 3, rows: 2, pitch: 90 },
  },
  bridges: [
    [{ place: 'hall', x: 102, y: 148 }, { place: 'library', x: 122, y: 358 }],
    [{ place: 'hall', x: 218, y: 148 }, { place: 'forge', x: 198, y: 358 }],
    [{ place: 'library', x: 138, y: 386 }, { place: 'forge', x: 182, y: 386 }],
    [{ place: 'library', x: 132, y: 410 }, { place: 'arena', x: 138, y: 608 }],
    [{ place: 'forge', x: 188, y: 410 }, { place: 'harbour', x: 182, y: 608 }],
    [{ place: 'arena', x: 124, y: 662 }, { place: 'meadow', x: 130, y: 847 }],
    [{ place: 'harbour', x: 196, y: 662 }, { place: 'meadow', x: 190, y: 847 }],
  ],
}

/** From one row of cats to the next, in the map's own units. */
export const ROW = 118
/** How far under the middle of its island a cat has its feet. */
const FEET_UNDER = 18

/** Under this many pixels the islands stand two abreast, not three. */
const WIDE_FROM = 520
const LARGEST = { wide: 720, narrow: 380 }

// A column is one digit of the app's text, eight pixels or a little over. It
// tells of one column until it has measured the panel.
const PIXELS = 8
const UNMEASURED = 20
const USUAL = 38

/** The map for a panel so many columns across, and the size to draw it. */
export const mapFor = (columns: number): { map: Realm; scale: number } => {
  const room = (columns < UNMEASURED ? USUAL : columns) * PIXELS
  const map = room >= WIDE_FROM ? WIDE : NARROW

  return { map, scale: Math.min(room, LARGEST[map.name]) / map.width }
}

/**
 * The cats of an island as they share its seats: each has its own while there is
 * room. When there is not, those of one kind stand as one, the kind with the
 * most of them first.
 */
export const gather = <T>(cats: T[], { perRow, rows }: Spot, kindOf: (cat: T) => string): T[][] => {
  const herds = cats.map(cat => [cat])

  while (herds.length > perRow * rows) {
    const alike = herds
      .map(([first]) => herds.filter(([one]) => kindOf(one!) === kindOf(first!)))
      .reduce((most, some) => (some.length > most.length ? some : most))

    if (alike.length < 2) {
      break
    }

    herds.splice(herds.indexOf(alike[0]!), 1, alike.flat())
    alike.slice(1).forEach(herd => herds.splice(herds.indexOf(herd), 1))
  }

  return herds
}

/** Where each cat has its feet on an island with so many. */
export const seatsOf = (
  { x, y, perRow, rows, pitch }: Spot,
  cats: number,
): { x: number; y: number }[] => {
  const seated = Math.min(cats, perRow * rows)
  const used = Math.ceil(seated / perRow)

  return Array.from({ length: seated }, (_, at) => {
    const row = Math.floor(at / perRow)
    const inRow = Math.min(perRow, seated - row * perRow)

    return {
      x: x + ((at % perRow) - (inRow - 1) / 2) * pitch,
      y: y + FEET_UNDER + (row - (used - 1) / 2) * ROW,
    }
  })
}

/**
 * The cats of an island in the order of its seats: those who call for the person
 * in the middle of a long row, where their thoughts hang clear of the signs
 * beside it.
 */
export const lineUp = <T>({ perRow, rows }: Spot, callers: T[], others: T[]): T[] => {
  const seated = [...callers, ...others].slice(0, perRow * rows)
  const beside = seated.slice(callers.length)
  const half = rows === 1 ? Math.floor(beside.length / 2) : 0

  return [
    ...beside.slice(0, half),
    ...seated.slice(0, callers.length),
    ...beside.slice(half),
  ]
}

/** The widest a thought is, the least one alone may take, and the gap between two. */
const WIDEST = 200
const LEAST = 110
const APART = 4

/**
 * Where the thoughts of the cats at these seats of an island hang: over its cat
 * where one thinks alone, else side by side, a little wider apart than they are.
 */
export const thoughtsOf = (
  { width: whole }: Realm,
  { x, perRow, pitch }: Spot,
  seats: { x: number; y: number }[],
): { x: number; width: number }[] => {
  const half = Math.min((perRow * pitch) / 2, x, whole - x)

  return seats.map(seat => {
    const row = seats.filter(({ y }) => y === seat.y)
    const middle = row.reduce((sum, one) => sum + one.x, 0) / row.length
    const share =
      row.length === 1
        ? Math.min(WIDEST, Math.max(LEAST, 2 * (half - Math.abs(middle - x))))
        : Math.min(pitch * 1.4, (2 * half) / row.length)
    const reach = half - (share * row.length) / 2
    const from = Math.min(x + reach, Math.max(x - reach, middle))

    return {
      x: from + (row.indexOf(seat) - (row.length - 1) / 2) * share,
      width: share - APART,
    }
  })
}
