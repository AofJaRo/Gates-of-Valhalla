import { STYLE, dyeOf, heldOf, pictureOf } from './cast'
import { type Cat, type Painted, catOf } from './cats'
import type { Gear } from '../types'
import { lettersOf } from './lettering'
import type { Pose } from './office'
import { type Point, type Walk, milesOf } from './walk'

/** One cat from ears to feet in every pose, and its walk, four steps side by side. */
export type Figure = Record<Painted | 'walk', string>

/** A standing cat, in its own units: the feet are at the middle of `FEET`. */
export const FIGURE = { width: 76, height: 87 }
export const FEET = 82

const SPRITE = { width: 76, height: 78.5 }
const TOP = FEET + 1 - SPRITE.height

const WALK_STYLE = `
.stride{animation:stride .56s steps(4) infinite}
.tread{animation:tread .28s ease-in-out infinite}
@keyframes stride{to{transform:translateX(-${SPRITE.width * 4}px)}}
@keyframes tread{50%{transform:translateY(-1.6px)}}
`

const webp = (data: string): string => `data:image/webp;base64,${data}`

/** For a cat not yet painted whole: its face in a ring, standing where its feet would. */
const faceOf = ({ sheet, coat }: Cat, picture: Painted, move: string): string =>
  `<clipPath id="f"><circle cx="38" cy="50" r="27"/></clipPath><g clip-path="url(#f)"><g transform="translate(-1.600 20.500) scale(.6)"><image class="${move}" width="132" height="98" preserveAspectRatio="xMidYMid slice" href="${webp(sheet[picture])}"/></g></g><circle cx="38" cy="50" r="27" fill="none" stroke="${coat}" stroke-width="3"/>`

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
  const one = catOf(type)
  const { figure, hue } = one
  const { dye, tint } = tintOf(hue)
  const { picture, move } = pictureOf(pose)
  const { width, height } = FIGURE
  const body = figure
    ? `<image class="${move}" y="${TOP}" width="${SPRITE.width}" height="${SPRITE.height}" href="${webp(figure[picture])}"/>`
    : faceOf(one, picture, move)
  const ring = isPicked
    ? `<ellipse cx="38" cy="${FEET - 2}" rx="27" ry="6.500" fill="${tone}" fill-opacity=".45" stroke="#fff" stroke-width="2"/>`
    : `<ellipse cx="38" cy="${FEET - 2}" rx="22" ry="4.500" fill="#1D2440" opacity=".3"/>`

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}"><style>${STYLE}</style>${dye}${ring}<g${tint}>${body}</g><g transform="translate(-19 ${pose === 'idle' ? 24 : 0}) scale(.72)"><clipPath id="c"><rect x="60" y="-20" width="90" height="140"/></clipPath><g clip-path="url(#c)">${heldOf(pose, gear)}</g></g>${count > 1 ? countOf(count) : ''}</svg>`
}

/** Over the head of a cat on its way, for a line of words. */
const HEADROOM = 14

const line = (y: number, text: string): string =>
  text && lettersOf(text, { x: 0, y, size: 11, most: Infinity }, { fill: '#FFF6DC', edge: '#161D42' })

/**
 * A cat on its way, as one picture as large as the way: it moves by itself, so
 * the panel is drawn once at the start and once at the end. The app may set the
 * picture up anew in between, which would start the walk over: each drawing
 * tells how much of it is `gone`. Lengths are in pixels, `size` of them to one
 * unit of the figure. What it is off to do, its `errand`, goes over its head.
 */
export const walkerOf = (
  type: string | undefined,
  name: string,
  walk: Pick<Walk, 'lasts'> & { way: Point[] },
  size: number,
  gone: number,
  errand = '',
): { source: string; x: number; y: number; width: number; height: number } => {
  const one = catOf(type)
  const { figure, hue } = one
  const { dye, tint } = tintOf(hue)
  const { way } = walk
  const miles = milesOf(way)
  const x = Math.min(...way.map(one => one.x)) - 40 * size
  const y = Math.min(...way.map(one => one.y)) - (FEET + HEADROOM) * size
  const width = Math.max(...way.map(one => one.x)) + 40 * size - x
  const height = Math.max(...way.map(one => one.y)) + 22 * size - y
  const step = ({ x: across, y: down }: Point): string =>
    `transform:translate(${(across - x).toFixed(1)}px,${(down - y).toFixed(1)}px)`
  const shareOf = (at: number): string =>
    `${((miles[at]! / (miles.at(-1)! || 1)) * 100).toFixed(1)}%`
  const go = way.map((one, at) => `${shareOf(at)}{${step(one)}}`).join('')
  // Painted walking to the right, it is turned about for each stretch to the left.
  const look = way
    .slice(1)
    .map((one, at) => `${shareOf(at)}{transform:scaleX(${one.x < way[at]!.x ? -1 : 1})}`)
    .join('')
  const pace = `${walk.lasts}ms linear ${-Math.max(0, Math.round(gone))}ms both`
  // A face stays the right way round; whole cats look where they go.
  const body = figure
    ? `<g class="look"><svg x="-38" y="${TOP - FEET}" width="${SPRITE.width}" height="${SPRITE.height}"><g${tint}><image class="stride" width="${SPRITE.width * 4}" height="${SPRITE.height}" href="${webp(figure.walk)}"/></g></svg></g>`
    : `<g transform="translate(-38 ${-FEET})">${faceOf(one, 'done', '')}</g>`

  return {
    x,
    y,
    width,
    height,
    source: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width.toFixed(1)} ${height.toFixed(1)}"><style>${WALK_STYLE}@keyframes go{${go}}@keyframes look{${look}}.go{${step(way.at(-1)!)};animation:go ${pace}}.look{animation:look ${pace};animation-timing-function:step-end}@media (prefers-reduced-motion:reduce){*{animation:none!important}}</style>${dye}<g class="go"><g transform="scale(${size.toFixed(3)})"><ellipse cy="-1" rx="20" ry="4.500" fill="#1D2440" opacity=".3"/><g class="tread">${body}</g>${line(18, name)}${line(-FEET - 1, errand)}</g></g></svg>`,
  }
}
