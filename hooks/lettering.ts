import { type Letter, MITR } from './art/letters'

// The words on the map. A picture cannot load a font, so the letters of Mitr
// are drawn as outlines, Thai marks put in their places here. What Mitr has no
// letters for, the languages of East Asia among it, is left to the computer's.
const FACES = "'Malgun Gothic','Yu Gothic UI','Microsoft YaHei UI','Segoe UI',system-ui,sans-serif"

/** Of a letter Mitr has not: those of East Asia fill a square. */
const SQUARE = 1000
const ELSE = 600

const BELOW = /[\u0E38-\u0E3A]/
const ABOVE = /[\u0E31\u0E34-\u0E37\u0E47-\u0E4E]/
const TONE = /[\u0E48-\u0E4C]/
/** Their stems reach up into the place of the marks. */
const TALL = /[ปฝฟ]/
/** These lose their feet to a mark below, and the last its curl to one above. */
const FOOTED = /[ญฐฎฏฤฦ]/
/** Of these a part stays, and the mark below is small. */
const DEEP = /[ฎฏฤฦ]/
const CURLED = 'ฬ'

const letterOf = (key: string, form = ''): Letter =>
  (Object.hasOwn(MITR, key + form) ? MITR[key + form] : MITR[key])!

type Placed = { letter: Letter; x: number; y: number }

/** Every outline of the words and where it goes, or nothing where Mitr lacks one. */
const placedOf = (words: string): { placed: Placed[]; wide: number } | undefined => {
  // The vowel am is a ring above and a stroke after it; a tone stands on the ring.
  const signs = words
    .replace(/([\u0E48-\u0E4B]?)\u0E33/g, '\u0E4D$1\u0E32')
    .match(/\u0E4D[\u0E48-\u0E4B]|[^]/gu)
  const placed: Placed[] = []
  let pen = 0
  let base: Placed | undefined
  let stem = ''
  let top: Placed | undefined

  for (const [at, sign] of (signs ?? []).entries()) {
    const first = sign[0]!
    const next = signs![at + 1] ?? ''

    if (!Object.hasOwn(MITR, sign)) {
      return undefined
    }

    if (base && (ABOVE.test(first) || BELOW.test(first))) {
      const isBelow = BELOW.test(first)
      const under: Placed = (!isBelow && top) || base
      const letter = letterOf(
        sign,
        isBelow ? (DEEP.test(stem) ? '.small' : '') : top ? (TONE.test(first) ? '.small' : '') : TALL.test(stem) ? '.narrow' : '',
      )
      const seat = under === top ? top.letter.head : isBelow ? base.letter.down : base.letter.up
      const point = (under === top && letter.foot) || letter.by
      const mark =
        seat && point
          ? { letter, x: under.x + seat[0]! - point[0]!, y: under.y + seat[1]! - point[1]! }
          : { letter, x: pen, y: 0 }
      placed.push(mark)
      top = isBelow ? top : mark
      continue
    }

    const isShort = FOOTED.test(sign) ? BELOW.test(next) : sign === CURLED && ABOVE.test(next[0] ?? '')
    base = { letter: letterOf(sign, isShort ? '.short' : ''), x: pen, y: 0 }
    stem = sign
    top = undefined
    placed.push(base)
    pen += base.letter.wide
  }

  return { placed, wide: pen }
}

/** Signs that no drawing may hold: with one of them it would not show at all. */
const FORBIDDEN = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]|\p{Surrogate}/gu

/** The words as they are drawn: a break is a space, and what no eye sees is left out. */
const cleaned = (words: string): string =>
  words
    .replace(/[\t\n\r\u00A0]/g, ' ')
    .replace(/[\u200B\u2060\uFEFF]/g, '')
    .replace(FORBIDDEN, '')

/** About as wide as these words come out, in the unit of `size`; to the point in Mitr. */
export const widthOf = (text: string, size: number): number =>
  ([...cleaned(text)].reduce(
    (sum, letter) =>
      sum + (Object.hasOwn(MITR, letter) ? MITR[letter]!.wide : letter.codePointAt(0)! > 0x1100 ? SQUARE : ELSE),
    0,
  ) *
    size) /
  1000

const escaped = (text: string): string =>
  text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')

/** Letters narrower than this share of their width are hard to read. */
const TIGHTEST = 0.8
/** And so are letters smaller than this. */
const SMALLEST = 9

/** The least width in which these words can be read whole. */
export const leastOf = (text: string): number => widthOf(text, SMALLEST) * TIGHTEST

/** As many of the letters as can be read in a place too narrow for them all. */
const cutTo = (text: string, size: number, most: number): string => {
  const letters = [...text]

  while (letters.length > 1 && widthOf(`${letters.join('')}…`, size) * TIGHTEST > most) {
    letters.pop()
  }

  return `${letters.join('').trimEnd()}…`
}

/** The size of the type to the width of its edge. */
const EDGE = 7

export type Ink = { fill: string; edge?: string }

/**
 * One line of words about `x`. Where they would pass `most` they are drawn closer
 * together, then smaller, and only then cut.
 */
export const lettersOf = (
  whole: string,
  { x, y, size: full, most }: { x: number; y: number; size: number; most: number },
  { fill, edge }: Ink,
): string => {
  const words = cleaned(whole)
  const size = Math.min(full, Math.max(SMALLEST, most / (widthOf(words, 1) * TIGHTEST)))
  const text = size > SMALLEST || leastOf(words) <= most ? words : cutTo(words, size, most)
  /** Smaller letters stand higher, to have their middle where it was. */
  const foot = y - (full - size) * 0.36
  const squeeze = Math.min(1, most / widthOf(text, size))
  const line = (width: number): string =>
    edge
      ? ` stroke="${edge}" stroke-width="${width.toFixed(2)}" stroke-linejoin="round" paint-order="stroke"`
      : ''
  const mitr = placedOf(text)

  if (mitr) {
    const scale = size / 1000
    const way = mitr.placed
      .map(({ letter, x: across, y: down }) => {
        const [left, top] = letter.at as [number, number]

        return letter.line && `M${left + across} ${top + down}${letter.line}`
      })
      .join('')
    const start = x - (mitr.wide * scale * squeeze) / 2

    return `<path aria-label="${escaped(text)}" transform="translate(${start.toFixed(2)} ${foot.toFixed(2)}) scale(${(scale * squeeze).toFixed(5)} ${scale.toFixed(5)})" fill="${fill}"${line(1000 / EDGE)} d="${way}"/>`
  }

  const fit = squeeze < 1 ? ` textLength="${most.toFixed(1)}" lengthAdjust="spacingAndGlyphs"` : ''

  return `<text aria-label="${escaped(text)}" x="${x.toFixed(1)}" y="${foot.toFixed(1)}" text-anchor="middle" font-family="${FACES}" font-size="${+size.toFixed(2)}" font-weight="700" fill="${fill}"${line(size / EDGE)}${fit}>${escaped(text)}</text>`
}
