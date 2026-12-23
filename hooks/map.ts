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
  /** From its middle to the end of its grass, to the left and to the right. */
  grass: number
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

// The land is seen from the south, from high above: a square island looks like a
// diamond, 0.577 as high as it is wide, and most bridges run along its sides.

// Two rows of three, wider than high, so that all of it shows without scrolling.
const WIDE: Realm = {
  name: 'wide',
  width: 720,
  height: 614,
  spots: {
    hall: { x: 360, y: 150, sign: 258, board: 124, perRow: 3, rows: 1, pitch: 72, grass: 118 },
    library: { x: 112, y: 174, sign: 282, board: 134, perRow: 3, rows: 1, pitch: 72, grass: 110 },
    forge: { x: 608, y: 174, sign: 282, board: 134, perRow: 3, rows: 1, pitch: 72, grass: 110 },
    arena: { x: 112, y: 452, sign: 560, board: 134, perRow: 3, rows: 1, pitch: 72, grass: 110 },
    harbour: { x: 608, y: 452, sign: 560, board: 134, perRow: 3, rows: 1, pitch: 72, grass: 110 },
    meadow: { x: 360, y: 452, sign: 592, board: 124, perRow: 3, rows: 2, pitch: 80, grass: 128 },
  },
  bridges: [
    [{ place: 'library', x: 192, y: 187 }, { place: 'hall', x: 280, y: 166 }],
    [{ place: 'forge', x: 528, y: 187 }, { place: 'hall', x: 440, y: 166 }],
    [{ place: 'library', x: 164, y: 204 }, { place: 'meadow', x: 264, y: 400 }],
    [{ place: 'forge', x: 556, y: 204 }, { place: 'meadow', x: 456, y: 400 }],
    [{ place: 'arena', x: 192, y: 462 }, { place: 'meadow', x: 256, y: 438 }],
    [{ place: 'harbour', x: 528, y: 462 }, { place: 'meadow', x: 464, y: 438 }],
  ],
}

const NARROW: Realm = {
  name: 'narrow',
  width: 320,
  height: 1204,
  spots: {
    hall: { x: 160, y: 130, sign: 236, board: 118, perRow: 3, rows: 1, pitch: 76, grass: 96 },
    library: { x: 80, y: 392, sign: 498, board: 88, perRow: 2, rows: 1, pitch: 68, grass: 85 },
    forge: { x: 240, y: 484, sign: 590, board: 88, perRow: 2, rows: 1, pitch: 68, grass: 85 },
    arena: { x: 80, y: 644, sign: 750, board: 88, perRow: 2, rows: 1, pitch: 68, grass: 85 },
    harbour: { x: 240, y: 736, sign: 842, board: 88, perRow: 2, rows: 1, pitch: 68, grass: 85 },
    meadow: { x: 160, y: 1020, sign: 1172, board: 100, perRow: 3, rows: 2, pitch: 90, grass: 160 },
  },
  bridges: [
    [{ place: 'hall', x: 118, y: 164 }, { place: 'library', x: 124, y: 376 }],
    [{ place: 'library', x: 118, y: 414 }, { place: 'forge', x: 202, y: 462 }],
    [{ place: 'forge', x: 198, y: 506 }, { place: 'arena', x: 122, y: 622 }],
    [{ place: 'arena', x: 118, y: 666 }, { place: 'harbour', x: 202, y: 714 }],
    [{ place: 'harbour', x: 192, y: 760 }, { place: 'meadow', x: 192, y: 926 }],
  ],
}

/** Whether a cat can put its feet there. The meadow is nearly round, the others are diamonds. */
export const isOnGrass = ({ spots }: Pick<Realm, 'spots'>, { place, x, y }: Stop): boolean => {
  const spot = spots[place]
  const [across, down] = [Math.abs(x - spot.x) / spot.grass, Math.abs(y - spot.y) / spot.grass]

  return place === 'meadow' ? across < 0.9 && down < 0.6 : across + down / 0.577 < 1
}

/** From one row of cats to the next, in the map's own units. */
export const ROW = 118
/** How far under the middle of its island a cat has its feet. */
const FEET_UNDER = 18
/** How far every other cat of a row stands back, and those between them forward. */
const STAGGER = 9

/** Under this many pixels the islands stand two abreast, not three. */
const WIDE_FROM = 540
const LARGEST = { wide: 840, narrow: 380 }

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

/** Two seats of one row, though one stands a little further back. */
export const isBeside = (one: { y: number }, other: { y: number }): boolean =>
  Math.abs(one.y - other.y) < ROW / 2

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
    const lean = inRow === 1 ? 0 : (at % perRow) % 2 === 0 ? -STAGGER : STAGGER

    return {
      x: x + ((at % perRow) - (inRow - 1) / 2) * pitch,
      y: y + FEET_UNDER + (row - (used - 1) / 2) * ROW + lean,
    }
  })
}

/**
 * The cats of an island in the order of its seats: those who call for the person
 * in the middle of the row furthest back, where a thought has the most room.
 */
export const lineUp = <T>({ perRow, rows }: Spot, callers: T[], others: T[]): T[] => {
  const seated = [...callers, ...others].slice(0, perRow * rows)
  const beside = seated.slice(callers.length)
  const behind = Math.min(perRow, seated.length) - callers.length
  const half = Math.max(0, Math.floor(behind / 2))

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
    const row = seats.filter(other => isBeside(seat, other))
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
