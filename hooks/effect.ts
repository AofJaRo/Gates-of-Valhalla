import { EFFECTS } from './art/effects'
import type { Place } from './map'

export type Effect = keyof typeof EFFECTS

/** The side of a picture, in its own units. */
const SIDE = 96

// What is bright is solid and what is dark is clear: the strips are light on
// black, a quarter of what they would be with an alpha channel.
const GLOW = '1.1 0 0 0 .13 0 1.1 0 0 .13 0 0 1.1 0 .13 .75 .6 .55 0 -.06'
/**
 * Petals and rain are things in the light, not lights: a half clear edge has to
 * be pale and not grey. Only how far a colour falls short of the strongest counts.
 */
const PALE: Partial<Record<Effect, string>> = {
  petals: '0 0 0 0 1 -1.8 1.8 0 0 1 -1.8 0 1.8 0 1 .7 .45 .4 0 -.2',
  rain: '1 0 -1 0 1 0 1 -1 0 1 0 0 0 0 1 .4 .5 .8 0 -.2',
}

const lightOf = (effect: Effect): string =>
  `<filter id="light" filterUnits="userSpaceOnUse" x="0" y="0" width="${SIDE}" height="${SIDE}" color-interpolation-filters="sRGB"><feColorMatrix values="${PALE[effect] ?? GLOW}"/></filter>`

/**
 * An effect as a part of a drawing, about a point and so wide. It goes on by
 * steps, as all here does: for good, or so many `times` and is gone then. A
 * drawing holds one at most.
 */
export const effectIn = (
  effect: Effect,
  { x, y, wide, times }: { x: number; y: number; wide: number; times?: number },
): string => {
  const { pictures, lasts, strip } = EFFECTS[effect]
  const run = `fx ${lasts}ms steps(${pictures}) ${times ?? 'infinite'}`
  const lit = times === undefined ? '' : `,lit ${lasts * times}ms step-end`

  return `<style>.fx{${times === undefined ? '' : 'opacity:0;'}animation:${run}${lit}}@keyframes fx{to{transform:translateX(-${SIDE * pictures}px)}}@keyframes lit{0%,to{opacity:1}}@media (prefers-reduced-motion:reduce){.fx{animation:none!important}}</style>${lightOf(effect)}<svg x="${x - wide / 2}" y="${y - wide / 2}" width="${wide}" height="${wide}" viewBox="0 0 ${SIDE} ${SIDE}"><g filter="url(#light)"><image class="fx" width="${SIDE * pictures}" height="${SIDE}" href="data:image/webp;base64,${strip}"/></g></svg>`
}

/** An effect as a drawing of its own, or the part of it between these shares of its side. */
export const effectOf = (
  effect: Effect,
  times?: number,
  { left, right, top } = { left: 0, right: 1, top: 0 },
): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${left * SIDE} ${top * SIDE} ${(right - left) * SIDE} ${(1 - top) * SIDE}">${effectIn(effect, { x: SIDE / 2, y: SIDE / 2, wide: SIDE, times })}</svg>`

/** What a cat has about it while it works. */
export type Aura = {
  effect: Effect
  /** How far down its picture the cat has its feet, from 0 to 1. */
  feet: number
  /** The middle of the head of its weapon, in units of the figure. */
  weapon: { x: number; y: number }
}

/**
 * What an island does while a cat is at work there, or the meadow while one is anywhere:
 * from its middle, in shares of its grass.
 */
export const SIGHTS: Record<Place, { effect: Effect; x: number; y: number; wide: number }[]> = {
  hall: [
    { effect: 'torch', x: 0.42, y: -0.38, wide: 0.3 },
    { effect: 'torch', x: 0.13, y: -0.24, wide: 0.3 },
  ],
  library: [{ effect: 'stars', x: 0.05, y: -0.75, wide: 1.5 }],
  forge: [{ effect: 'embers', x: 0.05, y: -0.7, wide: 1.1 }],
  arena: [{ effect: 'ring', x: 0, y: 0.09, wide: 1.15 }],
  harbour: [{ effect: 'tide', x: 0.42, y: -0.05, wide: 0.75 }],
  // From its two trees in blossom.
  meadow: [
    { effect: 'petals', x: -0.28, y: -0.38, wide: 0.5 },
    { effect: 'petals', x: 0.66, y: -0.28, wide: 0.45 },
  ],
}
