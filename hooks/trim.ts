import { PLAQUE, PURSE, TABLET } from './art/trims'
import { effectIn } from './effect'
import { leastOf, lettersOf, widthOf } from './lettering'

/** The panel's own cat details, drawn since no element has them. */

const paw = (x: number, y: number, size: number, fill: string, rest = ''): string =>
  `<g ${rest} fill="${fill}"><g transform="translate(${x} ${y}) scale(${size})"><path d="M0-1C3-1 6 3 5 6 4 8.5 2 7 0 7S-4 8.5-5 6C-6 3-3-1 0-1z"/><ellipse cx="-6.3" cy="-1.5" rx="1.9" ry="2.6" transform="rotate(-25 -6.3 -1.5)"/><ellipse cx="-2.5" cy="-5" rx="2" ry="2.8"/><ellipse cx="2.5" cy="-5" rx="2" ry="2.8"/><ellipse cx="6.3" cy="-1.5" rx="1.9" ry="2.6" transform="rotate(25 6.3 -1.5)"/></g></g>`

/** A switch whose knob is a paw. */
export const switchOf = (isOn: boolean): string => {
  const x = isOn ? 30 : 12

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 42 24"><style>.k{animation:slide .28s ease-out}@keyframes slide{from{transform:translateX(${isOn ? -18 : 18}px)}}@media (prefers-reduced-motion:reduce){.k{animation:none}}</style><rect x=".5" y=".5" width="41" height="23" rx="11.5" fill="${isOn ? '#F29CAB' : '#9A9A9A'}"/><g class="k"><circle cx="${x}" cy="12" r="10" fill="#fff"/>${paw(x, 11.6, 0.95, isOn ? '#F0899B' : '#B5B5B5')}</g></svg>`
}

/** The ears a card wears, to stand flush on its top edge; at work they flick. */
export const earsOf = (coat: string, isAwake: boolean): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 108 20"><style>g{transform-origin:54px 20px${isAwake ? ';animation:flick 5.2s steps(2) infinite' : ''}}@keyframes flick{0%,86%,94%,100%{transform:none}90%,97%{transform:scaleY(.72)}}@media (prefers-reduced-motion:reduce){g{animation:none}}</style><g><path d="M3 20Q3 2 10 2q6 0 20 11 24-5 48 0Q92 2 98 2q7 0 7 18z" fill="${coat}" fill-opacity=".08"/><path d="M3 20Q3 2 10 2q6 0 20 11 24-5 48 0Q92 2 98 2q7 0 7 18" fill="none" stroke="${coat}" stroke-width="1.6" stroke-linejoin="round"/><path d="M8 18Q8 7 11 7q4 0 12 7-9 1-15 4zM100 18q0-11-3-11-4 0-12 7 9 1 15 4z" fill="${coat}" fill-opacity=".5"/></g></svg>`

const PRINTS = 7

/** Paw prints that light up in turn: at work, with no end known. */
export const trailOf = (coat: string): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 154 18"><style>.p{animation:step 2.8s steps(6) infinite}@keyframes step{0%,100%{opacity:.22}12%{opacity:1}55%{opacity:.22}}@media (prefers-reduced-motion:reduce){.p{animation:none}}</style>${Array.from(
    { length: PRINTS },
    (_, i) =>
      paw(
        11 + i * 22,
        i % 2 === 0 ? 6.5 : 11,
        0.72,
        coat,
        `class="p" style="animation-delay:${(i * 0.4 - 2.8).toFixed(1)}s"`,
      ),
  ).join('')}</svg>`

const DIGIT = 8
const COMMA = 5
const LINE = 18
/** The most digits one place rolls past. */
const MAX_TURN = 14

/**
 * A counter that rolls from one number up to the next, like a car's. It rolls by
 * steps, for the reason the cats move so, and comes to rest before the next one.
 */
export const meterOf = (from: number, to: number): { source: string; width: number } => {
  const places = String(to).length
  let x = 4
  const columns = Array.from({ length: places }, (_, i) => {
    const place = 10 ** (places - 1 - i)
    const [was, is] = [Math.floor(from / place), Math.floor(to / place)]
    const way = Math.max(0, is - was)
    const turn = way > MAX_TURN ? 10 + (way % 5) : way
    const digits = Array.from({ length: turn + 1 }, (_, row) => {
      const digit = (((is - turn + row) % 10) + 10) % 10
      const isBlank = row === 0 && turn > 0 && was === 0 && places - 1 > i

      return isBlank ? '' : `<text y="${row * LINE + 13}">${digit}</text>`
    }).join('')
    const column = `<g transform="translate(${x} 0)"><g class="r" style="--y:${-turn * LINE}px">${digits}</g></g>`
    x += DIGIT
    const isGroupEnd = (places - 1 - i) % 3 === 0 && i < places - 1
    const comma = isGroupEnd ? `<text x="${x}" y="13">,</text>` : ''
    x += isGroupEnd ? COMMA : 0

    return column + comma
  }).join('')
  const width = Math.ceil(x + 4)

  return {
    width,
    source: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${LINE}"><style>.r{transform:translateY(var(--y));animation:roll .8s steps(9) 1}@keyframes roll{from{transform:none}}@media (prefers-reduced-motion:reduce){.r{animation:none}}</style><clipPath id="c"><rect width="${width}" height="${LINE}" rx="5"/></clipPath><g clip-path="url(#c)"><rect width="${width}" height="${LINE}" fill="#2B3047"/><g fill="#fff" font-family="Consolas,Menlo,monospace" font-size="13" font-weight="700">${columns}</g></g></svg>`,
  }
}

/** The two puffs that lead from a cat's head up to its thought. */
export const puffsOf = (coat: string): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 12"><g fill="#fff" stroke="${coat}" stroke-width="1.300"><ellipse cx="9" cy="3.800" rx="4.600" ry="3"/><circle cx="5" cy="9.700" r="1.600"/></g></svg>`

/** A picture as large as it is to be shown. */
export type Trim = { source: string; width: number; height: number }

const piece = (data: string, x: number, y: number, width: number, height: number): string =>
  `<image x="${x}" y="${y}" width="${width}" height="${height}" preserveAspectRatio="none" href="data:image/webp;base64,${data}"/>`

const drawn = (width: number, height: number, inside: string): Trim => ({
  width,
  height,
  source: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}">${inside}</svg>`,
})

/** A painted frame between its two ends; the pieces lap, or a line would show between them. */
const stretched = (
  { left, middle, right }: typeof PLAQUE,
  ends: { left: number; right: number },
  width: number,
  height: number,
): string =>
  piece(middle, ends.left - 0.5, 0, width - ends.left - ends.right + 1, height) +
  piece(left, 0, 0, ends.left, height) +
  piece(right, width - ends.right, 0, ends.right, height)

export const PLATE = 24
const LAUREL = 12
/** What the laurels take of a plaque's width. */
const WREATH = 19

/**
 * A cat's name on blue enamel between laurels, a stone of its own color above.
 * The name is whole at any width: where it cannot be, the plaque passes `most`.
 */
export const plaqueOf = (name: string, coat: string, size: number, most = Infinity): Trim => {
  const width = Math.max(
    Math.ceil(leastOf(name) + WREATH),
    Math.round(Math.min(most, Math.max(46, widthOf(name, size) + 23))),
  )
  const middle = width / 2
  const stone = `<path d="M${middle - 4.5} 1.700H${middle + 4.5}L${middle} 5.600z" fill="${coat}" stroke="#7A4A12" stroke-width=".8" stroke-linejoin="round"/>`

  return drawn(
    width,
    PLATE,
    `<linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset=".25" stop-color="#FFFFFF"/><stop offset="1" stop-color="#FFD98A"/></linearGradient>${stretched(PLAQUE, { left: LAUREL, right: LAUREL }, width, PLATE)}${stone}${lettersOf(name, { x: middle, y: PLATE / 2 + size * 0.42, size, most: width - WREATH }, { fill: 'url(#g)', edge: '#161D42' })}`,
  )
}

const TAG = 20
const COIN = 21
const TAG_END = 9

/** What a cat was paid, on a painted tag with a coin at its left end. */
export const purseOf = (sum: string): Trim => {
  const width = Math.round(COIN + 3 + widthOf(sum, 12) + TAG_END)

  return drawn(
    width,
    TAG,
    stretched(PURSE, { left: COIN, right: TAG_END }, width, TAG) +
      lettersOf(sum, { x: (COIN + width - TAG_END + 3) / 2, y: 14.4, size: 12, most: Infinity }, { fill: '#6B3F08' }),
  )
}

const CORNER = 12

/** The tablet a thought is on, with its heading; an alarm has its color all round. */
export const tabletOf = (
  width: number,
  height: number,
  title: string,
  size: number,
  alarm?: string,
): Trim => {
  const [right, foot] = [width - CORNER, height - CORNER]
  const [across, down] = [right - CORNER + 1, foot - CORNER + 1]
  const edges =
    piece(TABLET.n, CORNER - 0.5, 0, across, CORNER) +
    piece(TABLET.s, CORNER - 0.5, foot, across, CORNER) +
    (down > 1
      ? piece(TABLET.w, 0, CORNER - 0.5, CORNER, down) +
        piece(TABLET.e, right, CORNER - 0.5, CORNER, down)
      : '')
  const corners =
    piece(TABLET.nw, 0, 0, CORNER, CORNER) +
    piece(TABLET.ne, right, 0, CORNER, CORNER) +
    piece(TABLET.sw, 0, foot, CORNER, CORNER) +
    piece(TABLET.se, right, foot, CORNER, CORNER)
  const call = alarm
    ? `<rect x="1.200" y="1.200" width="${width - 2.4}" height="${height - 2.4}" rx="8" fill="none" stroke="${alarm}" stroke-width="2.200"/>`
    : ''

  return drawn(
    width,
    height,
    `<rect x="4" y="4" width="${width - 8}" height="${height - 8}" fill="#FFFDF4"/>${edges}${corners}${call}${lettersOf(title, { x: width / 2, y: 12 + size * 0.36, size, most: width - 18 }, { fill: '#5A3A0C' })}`,
  )
}

/** What a signboard says; the board itself is painted on the land. It glints as work begins there. */
export const signOf = (text: string, width: number, isLit = false): Trim =>
  drawn(
    width,
    20,
    // Behind the letters, which stay as clear as they were.
    (isLit ? effectIn('glint', { x: width - 13, y: 10, wide: 26, times: 3 }) : '') +
      lettersOf(text, { x: width / 2, y: 14.700, size: 13, most: width - 6 }, { fill: '#FFF0C8', edge: '#3A1F0E' }),
  )
