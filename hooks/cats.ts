import { ASTRO, ASTRO_MOVES } from './art/astro'
import { BUILDER, BUILDER_MOVES } from './art/builder'
import { HELPER, HELPER_MOVES } from './art/helper'
import { KING, KING_MOVES } from './art/king'
import { ROBOT, ROBOT_MOVES } from './art/robot'
import { SCOUT, SCOUT_MOVES } from './art/scout'
import * as FIGURES from './art/walkers'
import type { Aura } from './effect'
import type { Figure } from './figure'
import type { Pose } from './office'
import type { Trade } from './words'

/** The poses painted; the others borrow one of these. */
export type Painted = Exclude<Pose, 'painting' | 'studying' | 'equipped'>

/** One cat in every pose, each a WebP picture in base64. */
export type Sheet = Record<Painted, string>

/** The part of a picture that moves, in the scene's own units. */
export type Patch = {
  x: number
  y: number
  width: number
  height: number
  webp: string
}
export type Moves = Partial<Record<Painted, Patch>>

export type Cat = {
  /** The color of its card, its ears and its paw prints. */
  coat: string
  sheet: Sheet
  moves: Moves
  /** The cat as it stands and walks on the map. */
  figure: Figure
  aura: Aura
  /** How far the color of its enamel is turned, in degrees. */
  hue?: number
}

export const ANTIGRAVITY = 'Antigravity'

const LEAD: Cat = { coat: '#F0924F', sheet: KING, moves: KING_MOVES, figure: FIGURES.KING_FIGURE, aura: { effect: 'storm', feet: 0.7, weapon: { x: 18, y: 30 } } }

const BY_TYPE: Record<string, Cat> = {
  Explore: { coat: '#62B57A', sheet: SCOUT, moves: SCOUT_MOVES, figure: FIGURES.SCOUT_FIGURE, aura: { effect: 'gale', feet: 0.78, weapon: { x: 13, y: 18 } } },
  Plan: { coat: '#E3AC2B', sheet: BUILDER, moves: BUILDER_MOVES, figure: FIGURES.BUILDER_FIGURE, aura: { effect: 'wisdom', feet: 0.86, weapon: { x: 11, y: 13 } } },
  'general-purpose': {
    coat: '#A78BE6',
    sheet: HELPER, moves: HELPER_MOVES, figure: FIGURES.HELPER_FIGURE,
    aura: { effect: 'thunder', feet: 0.7, weapon: { x: 11, y: 18 } },
  },
  [ANTIGRAVITY]: { coat: '#6E9BE8', sheet: ASTRO, moves: ASTRO_MOVES, figure: FIGURES.ASTRO_FIGURE, aura: { effect: 'sun', feet: 0.86, weapon: { x: 14, y: 30 } } },
}

/** Stands for every agent type with no cat of its own. */
const OTHERS = 'subagent'

const FIRE: Aura = { effect: 'forgefire', feet: 0.84, weapon: { x: 9, y: 16 } }

const ROBOTS: Cat[] = [
  { coat: '#3FA9B5', sheet: ROBOT, moves: ROBOT_MOVES, figure: FIGURES.ROBOT_FIGURE, aura: FIRE },
  { coat: '#D977A8', sheet: ROBOT, moves: ROBOT_MOVES, figure: FIGURES.ROBOT_FIGURE, aura: FIRE, hue: 145 },
  { coat: '#8C7BE0', sheet: ROBOT, moves: ROBOT_MOVES, figure: FIGURES.ROBOT_FIGURE, aura: FIRE, hue: 70 },
  { coat: '#6FAE52', sheet: ROBOT, moves: ROBOT_MOVES, figure: FIGURES.ROBOT_FIGURE, aura: FIRE, hue: -75 },
]

/** An agent type with no cat of its own keeps one robot, by its name. */
export const catOf = (type?: string): Cat => {
  if (type === undefined) {
    return LEAD
  }

  const known = Object.hasOwn(BY_TYPE, type) ? BY_TYPE[type] : undefined

  if (known !== undefined) {
    return known
  }

  const sum = [...type].reduce((all, one) => all + one.charCodeAt(0), 0)

  return ROBOTS[sum % ROBOTS.length]!
}

const TRADES: Record<string, Trade> = {
  Explore: 'Explore',
  Plan: 'Plan',
  'general-purpose': 'general-purpose',
  [ANTIGRAVITY]: 'Antigravity',
}

/** The trade of an agent type's cat; the lead of the team has no type. */
export const tradeOf = (type?: string): Trade =>
  type === undefined
    ? 'lead'
    : ((Object.hasOwn(TRADES, type) ? TRADES[type] : undefined) ?? 'subagent')

const kindOf = (type: string): string =>
  Object.hasOwn(BY_TYPE, type) ? type : OTHERS

/** The team's cats that none of these agent types keeps awake. */
export const restingBeside = (awake: string[]): string[] => {
  const kinds = new Set(awake.map(kindOf))

  return [...Object.keys(BY_TYPE), OTHERS].filter(kind => !kinds.has(kind))
}
