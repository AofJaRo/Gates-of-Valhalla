import { catOf } from './cats'
import type { Gear } from '../types'
import type { Painted } from './cats'
import { tileOf } from './gear'
import type { Pose } from './office'

type Act = {
  color: 'success' | 'error' | 'warning' | undefined
  move: string
  /** How the picture's second frame comes and goes. */
  frame: 'blink' | 'snore' | 'talk' | 'cheer'
  /** The painted pose it shows, where that is not its own. */
  picture?: Painted
  /** Drawn over the picture's upper right corner. */
  sign: string
}

const bubble = (inside: string): string =>
  `<g class="float"><g fill="#fff" stroke="#3A4060" stroke-opacity=".25"><rect x="97" y="5" width="31" height="22" rx="11"/><circle cx="99" cy="30" r="2.6"/><circle cx="95" cy="34.5" r="1.6"/></g>${inside}</g>`
const badge = (color: string, mark: string): string =>
  `<g class="pop"><circle cx="116" cy="16" r="11.5" fill="${color}" stroke="#fff" stroke-width="2"/>${mark}</g>`

const chip = (inside: string): string =>
  `<g class="float"><rect x="98" y="6" width="29" height="19" rx="5" fill="#2B3047" stroke="#fff" stroke-opacity=".7"/>${inside}</g>`
const star = (x: number, y: number, size: number, rest: string): string =>
  `<g transform="translate(${x} ${y}) scale(${size})"><path class="${rest}" d="M0-6Q1-1 6 0 1 1 0 6-1 1-6 0-1-1 0-6z" fill="#FFE38A" stroke="#fff" stroke-width=".8"/></g>`
const heart = (x: number, y: number, size: number, rest: string): string =>
  `<g transform="translate(${x} ${y}) scale(${size})"><path class="${rest}" d="M0 5C-9-1-5-7 0-3 5-7 9-1 0 5z" fill="#F58BA0" stroke="#fff" stroke-width=".9"/></g>`

const ACTS: Record<Pose, Act> = {
  idle: {
    color: undefined,
    move: 'still',
    frame: 'snore',
    sign: '<g fill="#fff" stroke="#3A4060" stroke-width="2.6" stroke-linejoin="round" paint-order="stroke" font-family="sans-serif" font-weight="700"><text class="zed" x="97" y="34" font-size="12">z</text><text class="zed late" x="107" y="22" font-size="17">Z</text></g>',
  },
  thinking: {
    color: undefined,
    move: 'sway',
    frame: 'blink',
    sign: bubble(
      '<g fill="#6B7390"><circle class="dot" cx="105.5" cy="16" r="2.7"/><circle class="dot d2" cx="112.5" cy="16" r="2.7"/><circle class="dot d3" cx="119.5" cy="16" r="2.7"/></g>',
    ),
  },
  reading: {
    color: undefined,
    move: 'breathe',
    frame: 'blink',
    sign: '',
  },
  typing: {
    color: undefined,
    move: 'bob',
    frame: 'blink',
    sign: chip(
      '<path d="m103 11.500 4 4-4 4" fill="none" stroke="#7CE0A3" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path class="caret" d="M111 19.500h8" stroke="#fff" stroke-width="2" stroke-linecap="round"/>',
    ),
  },
  writing: {
    color: undefined,
    move: 'sway',
    frame: 'blink',
    sign: '',
  },
  browsing: {
    color: undefined,
    move: 'breathe',
    frame: 'blink',
    sign: star(116, 16, 1.2, 'twinkle') + star(103, 27, 0.7, 'twinkle d2'),
  },
  delegating: {
    color: undefined,
    move: 'bob',
    frame: 'talk',
    sign: '',
  },
  studying: {
    color: undefined,
    move: 'breathe',
    frame: 'blink',
    picture: 'reading',
    sign: '',
  },
  equipped: {
    color: undefined,
    move: 'sway',
    frame: 'blink',
    picture: 'tinkering',
    sign: '',
  },
  painting: {
    color: undefined,
    move: 'sway',
    frame: 'blink',
    picture: 'writing',
    sign: '<g class="float"><path d="M112 5c-9 0-15 5-15 11.500S103 28 111 28c3 0 3-2 2.500-3.500-.8-2.500 1-4 3.500-4h5c4 0 6-2 6-5C128 9 121 5 112 5z" fill="#fff" stroke="#3A4060" stroke-opacity=".3"/><circle class="dot" cx="104" cy="16" r="2.700" fill="#F0899B"/><circle class="dot d2" cx="110" cy="10.500" r="2.700" fill="#F2B544"/><circle class="dot d3" cx="118" cy="11" r="2.700" fill="#6E9BE8"/></g>',
  },
  asking: {
    color: 'warning',
    move: 'sway',
    frame: 'blink',
    sign: bubble(
      '<text x="112.5" y="23" text-anchor="middle" font-family="sans-serif" font-weight="800" font-size="19" fill="#D9842B">?</text>',
    ),
  },
  tinkering: {
    color: undefined,
    move: 'sway',
    frame: 'blink',
    sign: '<g transform="translate(115 17)"><path class="turn" d="M-2.500-10h5l.8 3 2.900 1.200 2.700-1.600 3.500 3.500-1.600 2.700 1.200 2.900 0 0-1.200 2.900 1.600 2.700-3.500 3.500-2.700-1.600-2.900 1.200-.8 3h-5l-.8-3-2.900-1.200-2.700 1.600-3.500-3.500 1.600-2.700-1.200-2.900 1.200-2.900-1.600-2.700 3.500-3.500 2.700 1.600 2.900-1.200z" fill="#AEB6CC" stroke="#fff" stroke-width="1.200"/><circle r="3.600" fill="#fff"/></g>',
  },
  done: {
    color: 'success',
    move: 'jump',
    frame: 'cheer',
    sign: `${heart(20, 40, 1.1, 'rise')}${heart(34, 26, 0.8, 'rise d2')}${heart(98, 36, 1, 'rise d3')}` + badge(
      '#3FAE72',
      '<path d="m110.5 16.5 4 4 7.5-8.5" fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>',
    ),
  },
  failed: {
    color: 'error',
    move: 'still',
    frame: 'blink',
    sign: '<g><path d="M9 20a6 6 0 0 1 2-11.500 8 8 0 0 1 15-1 6.500 6.500 0 0 1 3 12.500z" fill="#fff" stroke="#3A4060" stroke-opacity=".25"/></g><g stroke="#7FB4F0" stroke-width="2" stroke-linecap="round"><path class="drop" d="M13 24v4"/><path class="drop d2" d="M20 24v4"/><path class="drop d3" d="M27 24v4"/></g>' + badge(
      '#D9594C',
      '<path d="M116 9.500v7.500M116 21.800v.4" stroke="#fff" stroke-width="3.4" stroke-linecap="round"/>',
    ),
  },
}

export const colorOf = (pose: Pose): Act['color'] => ACTS[pose].color

// Every move keeps the picture a little larger than its frame, so that no
// edge of it shows.
//
// What goes on without end goes by steps, about eight a second, as a drawn film
// does: moved smoothly, a room of cats is painted anew sixty times a second,
// and scrolling the panel stutters. A sleeper changes twice in four seconds, and
// a cat whose work is over comes to rest.
export const STYLE = `
[class]{transform-box:fill-box;transform-origin:center}
.breathe{animation:breathe 3.4s steps(14) infinite;transform-origin:bottom}
.sway{animation:sway 3.6s steps(14) infinite;transform-origin:bottom}
.bob{animation:bob .8s steps(3) infinite}
.jump{transform:scale(1.02);animation:jump .6s ease-out 3}
.float{animation:float 2.4s steps(10) infinite}
.dot{animation:pulse 1.2s steps(5) infinite}
.d2{animation-delay:.2s}.d3{animation-delay:.4s}
.zed{animation:zed 4s steps(1) infinite}
.late{animation-delay:-2s}
.pop{animation:pop .5s ease-out 1}
.blink,.snore,.talk,.cheer{opacity:0}
.blink{animation:blink 4.6s steps(1) infinite}
.snore{animation:snore 4s steps(1) infinite}
.talk{animation:talk .46s steps(1) infinite}
.cheer{animation:talk .46s steps(1) 8}
.caret{animation:talk 1s steps(1) infinite}
.twinkle{animation:twinkle 1.8s steps(7) infinite}
.turn{animation:turn 5s steps(40) infinite}
.rise{opacity:0;animation:rise 1.5s ease-out 3}
.drop{animation:drop 1.1s ease-in 4}
@keyframes blink{0%{opacity:0}46%{opacity:1}49%{opacity:0}90%{opacity:1}93%{opacity:0}95%{opacity:1}98%{opacity:0}}
@keyframes snore{0%,100%{opacity:0}50%{opacity:1}}
@keyframes talk{0%{opacity:0}50%{opacity:1}}
@keyframes twinkle{0%,100%{opacity:.25;transform:scale(.6)}50%{opacity:1;transform:scale(1.1) rotate(20deg)}}
@keyframes turn{to{transform:rotate(360deg)}}
@keyframes rise{0%{opacity:0;transform:translateY(8px) scale(.5)}30%{opacity:1}100%{opacity:0;transform:translateY(-24px)}}
@keyframes drop{0%{opacity:0;transform:none}30%{opacity:1}100%{opacity:0;transform:translateY(12px)}}
@keyframes breathe{0%,100%{transform:scale(1.01)}50%{transform:scale(1.04)}}
@keyframes sway{0%,100%{transform:scale(1.06) rotate(-1.2deg)}50%{transform:scale(1.06) rotate(1.2deg)}}
@keyframes bob{0%,100%{transform:scale(1.04)}50%{transform:scale(1.04) translateY(-1.4px)}}
@keyframes jump{0%,100%{transform:scale(1.02)}40%{transform:scale(1.13)}}
@keyframes float{50%{transform:translateY(-2px)}}
@keyframes pulse{0%,100%{opacity:1}50%{opacity:.3}}
@keyframes zed{0%,100%{opacity:.35;transform:translateY(3px)}50%{opacity:1;transform:translateY(-2px)}}
@keyframes pop{from{transform:scale(.3)}70%{transform:scale(1.15)}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}
`

/** Turns the color of the enamel alone: what is more green and blue than red. Fire, brass and leather keep theirs. */
export const dyeOf = (hue: number): string =>
  `<filter id="h${hue}" x="0" y="0" width="1" height="1" color-interpolation-filters="sRGB"><feColorMatrix type="hueRotate" values="${hue}"/><feColorMatrix type="saturate" values="1.9" result="dyed"/><feColorMatrix in="SourceGraphic" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -20 14 6 0 -.4" result="enamel"/><feComposite in="dyed" in2="enamel" operator="in" result="coat"/><feMerge><feMergeNode in="SourceGraphic"/><feMergeNode in="coat"/></feMerge></filter>`

/** The painted picture a pose is shown with, and how it moves. */
export const pictureOf = (pose: Pose): { picture: Painted; move: string } => ({
  picture: ACTS[pose].picture ?? (pose as Painted),
  move: ACTS[pose].move,
})

/** What floats over a cat, on a sheet 132 by 98: the gear in use, or its pose's sign. */
export const heldOf = (pose: Pose, gear?: Gear): string =>
  gear === undefined
    ? ACTS[pose].sign
    : `<g transform="translate(97 5) scale(1.25)"><g class="float">${tileOf(gear)}</g></g>`

/**
 * One cat at its desk, as a whole SVG document, 132 by 98. It brings its own
 * rounded frame: a Box with a border is given room inside by the app. Gear in
 * use floats over it.
 */
export const sceneOf = (
  type: string | undefined,
  pose: Pose,
  tone: string,
  gear?: Gear,
): string => {
  const { sheet, moves, hue } = catOf(type)
  const { picture, move } = pictureOf(pose)
  const tint = hue === undefined ? '' : ` filter="url(#h${hue})"`
  const patch = moves[picture]
  const second =
    patch === undefined
      ? ''
      : `<image class="${ACTS[pose].frame}" x="${patch.x}" y="${patch.y}" width="${patch.width}" height="${patch.height}" preserveAspectRatio="none" href="data:image/webp;base64,${patch.webp}"/>`

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 132 98"><style>${STYLE}</style><clipPath id="f"><rect x=".5" y=".5" width="131" height="97" rx="9.5"/></clipPath>${hue === undefined ? '' : dyeOf(hue)}<g clip-path="url(#f)"><g${tint}><g class="${move}"><image width="132" height="98" preserveAspectRatio="xMidYMid slice" href="data:image/webp;base64,${sheet[picture]}"/>${second}</g></g>${heldOf(pose, gear)}</g><rect x=".75" y=".75" width="130.5" height="96.5" rx="9" fill="none" stroke="${tone}" stroke-width="1.5"/></svg>`
}
