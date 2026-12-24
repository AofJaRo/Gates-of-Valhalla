import { STYLE, dyeOf, heldOf, pictureOf } from './cast'
import { type Painted, catOf } from './cats'
import type { Gear } from '../types'
import { lettersOf, widthOf } from './lettering'
import type { Pose } from './office'
import { type Leap, type Point, type Walk, comeTo, milesOf } from './walk'

/**
 * One cat from ears to feet in every pose, and its walk, four steps side by
 * side: towards the one who looks, and away. Both go to the right.
 */
export type Figure = Record<Painted | 'walk' | 'away', string>

/** A standing cat, in its own units: the feet are at the middle of `FEET`. */
export const FIGURE = { width: 76, height: 87 }
export const FEET = 82

const SPRITE = { width: 76, height: 78.5 }
const TOP = FEET + 1 - SPRITE.height

/** The pictures of a walk, in the order of the strip: at every other one the feet are together. */
const STEPS = 4
/** How far a cat gets with all four steps, in units of the map. */
const PACES = 88

/** The strip moved along to one of its pictures. */
const showing = (step: number): string =>
  `transform:translateX(-${SPRITE.width * (step % STEPS)}px)`

/** The strip from one picture on, a step at a time. */
const stepping = (from: number): string =>
  Array.from({ length: STEPS + 1 }, (_, at) => `${(100 / STEPS) * at}%{${showing(from + at)}}`).join('')

// One step gives way to the next by degrees: the two add up to one whole cat.
const WALK_STYLE = `
.steps{isolation:isolate}
.to,.from{mix-blend-mode:plus-lighter}
.from{opacity:0}
@keyframes was{${stepping(1)}}
@keyframes at{${stepping(2)}}
@keyframes to{0%{opacity:0}55%,100%{opacity:1}}
@keyframes from{0%{opacity:1}55%,100%{opacity:0}}
@keyframes tread{25%{transform:translateY(-1.6px)}75%{transform:translateY(.6px)}}
`

/**
 * So many whole steps on a way so long, each as long as the next. It begins with
 * the feet together, waits so too, and stands so when it is there.
 */
const gaitOf = (miles: number, lasts: number, delay: number): string => {
  const halves = Math.max(1, Math.round((2 * miles) / PACES))
  const half = lasts / halves
  const run = (name: string, takes: number, times: number, pace: string): string =>
    `.${name}{animation:${name} ${takes.toFixed(1)}ms ${pace} ${delay}ms ${times} backwards}`

  return (
    `.at{${showing(1 + 2 * halves)}}` +
    run('at', half * 2, halves / 2, 'step-end') +
    run('was', half * 2, halves / 2, 'step-end') +
    run('to', half / 2, halves * 2, 'linear') +
    run('from', half / 2, halves * 2, 'linear') +
    run('tread', half, halves, 'ease-in-out')
  )
}

const webp = (data: string): string => `data:image/webp;base64,${data}`

/** What a cat casts on the ground: the sun is at its right, behind the one who looks. */
const SHADE =
  '<g fill="#1D2440"><ellipse cx="-9" cy="-1" rx="25" ry="5" transform="rotate(-9)" opacity=".2"/><ellipse rx="19" ry="4" opacity=".3"/></g>'

const tintOf = (hue: number | undefined) => ({
  dye: hue === undefined ? '' : dyeOf(hue),
  tint: hue === undefined ? '' : ` filter="url(#h${hue})"`,
})

/** At its feet: beside its head are its own mark and that of its neighbor. */
const countOf = (count: number): string => {
  const wide = 15 + 7 * `${count}`.length

  return `<g transform="translate(${FIGURE.width - wide - 3} ${FEET - 20})"><rect x=".75" y=".75" width="${wide}" height="19" rx="9.500" fill="#6B4FC8" stroke="#fff" stroke-width="1.500"/>${lettersOf(`×${count}`, { x: wide / 2 + 0.75, y: 14.6, size: 13, most: Infinity }, { fill: '#fff' })}</g>`
}

/** One cat on its island. The ring under the one whose card is open is its own color. */
export const figureOf = (
  type: string | undefined,
  pose: Pose,
  tone: string,
  isPicked: boolean,
  gear?: Gear,
  /** How many it stands for. */
  count = 1,
): string => {
  const { figure, hue } = catOf(type)
  const { dye, tint } = tintOf(hue)
  const { picture, move } = pictureOf(pose)
  const { width, height } = FIGURE
  const body = `<image class="${move}" y="${TOP}" width="${SPRITE.width}" height="${SPRITE.height}" href="${webp(figure[picture])}"/>`
  const ring = isPicked
    ? `<ellipse cx="38" cy="${FEET - 2}" rx="27" ry="6.500" fill="${tone}" fill-opacity=".45" stroke="#fff" stroke-width="2"/>`
    : `<g transform="translate(38 ${FEET - 2})">${SHADE}</g>`

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}"><style>${STYLE}</style>${dye}${ring}<g${tint}>${body}</g><g transform="translate(-19 ${pose === 'idle' ? 24 : 0}) scale(.72)"><clipPath id="c"><rect x="60" y="-20" width="90" height="140"/></clipPath><g clip-path="url(#c)">${heldOf(pose, gear)}</g></g>${count > 1 ? countOf(count) : ''}</svg>`
}

/** So much higher for each unit across, and a cat is seen from behind. */
const UPHILL = 0.2

/** How a cat is seen on each stretch of its way. */
const looksOf = (way: Point[]): { isLeft: boolean; isAway: boolean }[] => {
  const goes = way.slice(1).map((to, at) => ({ x: to.x - way[at]!.x, y: to.y - way[at]!.y }))
  // Straight up or down it looks as it did before, or as it will.
  let isLeft = (goes.find(({ x }) => Math.abs(x) >= 1)?.x ?? 1) < 0

  return goes.map(({ x, y }) => {
    isLeft = Math.abs(x) < 1 ? isLeft : x < 0

    return { isLeft, isAway: y < -UPHILL * Math.abs(x) }
  })
}

/** Over the head of a cat on its way, for a line of words. */
const HEADROOM = 14

/** How high a cat jumps where there is room over it, and how finely its rise is drawn. */
const LEAP = 62
const RISES = 8

/** A throw's rise and fall, as far as it is within the walk: when, and what part of its height. */
const archOf = ({ from, to }: Leap): { at: number; part: number }[] => {
  const start = Math.max(0, from)

  return Array.from({ length: RISES + 1 }, (_, one) => {
    const at = start + (one / RISES) * (to - start)
    const done = (at - from) / (to - from)

    return { at, part: 4 * done * (1 - done) }
  })
}

const LETTERS = 11
/** As wide as words over or under a cat get: every letter is drawn, and a picture may hold only so much. */
const WIDEST = 200

const line = (y: number, text: string): string =>
  text && lettersOf(text, { x: 0, y, size: LETTERS, most: WIDEST }, { fill: '#FFF6DC', edge: '#161D42' })

/**
 * A cat on its way, as one picture as large as the way: it moves by itself, so
 * the panel is drawn once at the start and once at the end. One that is first
 * drawn later, as when the panel changes its width, tells how much of the walk
 * is `gone`; one that waits before it sets out, less than nothing. Lengths are
 * in pixels, `size` of them to one unit of the figure, and the picture keeps
 * within a map so far `across`. What it is off to do, its `errand`, goes over
 * its head.
 */
export const walkerOf = (
  type: string | undefined,
  name: string,
  walk: Omit<Walk, 'startedAt' | 'way'> & { way: Point[] },
  size: number,
  gone: number,
  across: number,
  errand = '',
): { source: string; x: number; y: number; width: number; height: number } => {
  const { figure, hue } = catOf(type)
  const { dye, tint } = tintOf(hue)
  const { way } = walk
  const miles = milesOf(way)
  // Room for the cat, and for its words where they are wider.
  const side = Math.max(40, ...[name, errand].map(text => Math.min(WIDEST, widthOf(text, LETTERS)) / 2 + 2)) * size
  const x = Math.max(0, Math.min(...way.map(one => one.x)) - side)
  const leaps = walk.leaps.map(leap => {
    const arch = archOf(leap).map(one => ({ ...one, y: comeTo(way, one.at / walk.lasts).y }))
    const room = Math.min(...arch.map(one => one.y)) / size - FEET - HEADROOM
    const height = Math.max(0, Math.min(LEAP, room))

    return arch.map(({ at, part, y }) => ({ at, up: part * height, top: y - part * height * size }))
  })
  const y =
    Math.min(...way.map(one => one.y), ...leaps.flat().map(({ top }) => top)) - (FEET + HEADROOM) * size
  const width = Math.min(across, Math.max(...way.map(one => one.x)) + side) - x
  const height = Math.max(...way.map(one => one.y)) + 22 * size - y
  const step = ({ x: right, y: down }: Point): string =>
    `transform:translate(${(right - x).toFixed(1)}px,${(down - y).toFixed(1)}px)`
  const shareOf = (at: number): string =>
    `${((miles[at]! / (miles.at(-1)! || 1)) * 100).toFixed(1)}%`
  const go = way.map((one, at) => `${shareOf(at)}{${step(one)}}`).join('')
  const delay = -Math.round(gone)
  const pace = `${walk.lasts}ms linear ${delay}ms both`
  // Whole cats look where they go: what changes from stretch to stretch holds
  // until the next, and at the end stays as it is.
  const looks = looksOf(way)
  const held = (name: string, stateOf: (look: (typeof looks)[number]) => string): string => {
    const states = looks.map(stateOf)
    const last = states.at(-1)!

    return `@keyframes ${name}{${states.map((state, at) => `${shareOf(at)}{${state}}`).join('')}100%{${last}}}.${name}{${last};animation:${name} ${pace};animation-timing-function:step-end}`
  }
  const strips = (['fore', 'back'] as const).filter(side =>
    looks.some(({ isAway }) => isAway === (side === 'back')),
  )
  const turns =
    held('look', ({ isLeft }) => `transform:scaleX(${isLeft ? -1 : 1})`) +
    strips
      .map(side => held(side, ({ isAway }) => `opacity:${isAway === (side === 'back') ? 1 : 0}`))
      .join('')
  const rises = leaps
    .flat()
    .map(({ at, up }) => `${((at / walk.lasts) * 100).toFixed(1)}%{transform:translateY(${(-up).toFixed(1)}px)}`)
    .join('')
  const leaping = rises && `@keyframes leap{${rises}}.leap{animation:leap ${pace}}`
  const strip = (side: 'fore' | 'back'): string => {
    const id = `strip-${side}`

    return `<g class="${side}"><g class="from"><g class="was"><image id="${id}" width="${SPRITE.width * STEPS}" height="${SPRITE.height}" href="${webp(figure[side === 'back' ? 'away' : 'walk'])}"/></g></g><g class="to"><g class="at"><use href="#${id}"/></g></g></g>`
  }
  const body = `<g class="look"><svg x="-38" y="${TOP - FEET}" width="${SPRITE.width}" height="${SPRITE.height}"><g${tint}><g class="steps">${strips.map(strip).join('')}</g></g></svg></g>`

  return {
    x,
    y,
    width,
    height,
    source: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width.toFixed(1)} ${height.toFixed(1)}"><style>${WALK_STYLE}${gaitOf(miles.at(-1)! / size, walk.lasts, delay)}@keyframes go{${go}}.go{${step(way.at(-1)!)};animation:go ${pace}}${turns}${leaping}@media (prefers-reduced-motion:reduce){*{animation:none!important}}</style>${dye}<g class="go"><g transform="scale(${size.toFixed(3)})">${SHADE}<g class="leap"><g class="tread">${body}</g>${line(18, name)}${line(-FEET - 1, errand)}</g></g></g></svg>`,
  }
}
