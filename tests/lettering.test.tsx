import { expect, test } from 'claude-code/testing'

import { MITR } from '../hooks/art/letters'
import { lettersOf, widthOf } from '../hooks/lettering'
import { mapFor } from '../hooks/map'
import { plaqueOf, purseOf, signOf, tabletOf } from '../hooks/trim'
import { WORDS } from '../hooks/words'

const PIECE = /<image x="([\d.-]+)" y="([\d.-]+)" width="([\d.-]+)" height="([\d.-]+)"/g

test('a letter takes the room it needs, and a mark over one takes none', async () => {
  expect(widthOf('ธอร', 10)).toBe(widthOf('ธอร์', 10))
  expect(widthOf('ที่', 10)).toBe(widthOf('ท', 10))
  expect(widthOf('W', 10)).toBeGreaterThan(widthOf('i', 10))
  expect(widthOf('헤르', 10)).toBe(20)
  expect(widthOf('', 10)).toBe(0)
})

const PLAIN = { fill: '#fff' }
const at = { x: 0, y: 0, size: 12 }
const said = (source: string) => /aria-label="([^"]*)"/.exec(source)?.[1]

test('words too long for their place are drawn closer together, and none breaks the picture', async () => {
  const wide = widthOf('Zeus the king', 12)
  expect(lettersOf('Zeus the king', { ...at, most: wide }, PLAIN)).toContain('scale(0.01200 0.01200)')
  const close = lettersOf('Zeus the king', { ...at, most: wide * 0.9 }, PLAIN)
  expect(close).toContain('scale(0.01080 0.01200)')
  expect(said(close)).toBe('Zeus the king')
  // Any closer it could not be read: it is smaller instead, and at last it loses its end.
  const small = lettersOf('Zeus the king', { ...at, most: wide * 0.7 }, PLAIN)
  expect(small).toContain('scale(0.00840 0.01050)')
  expect(said(small)).toBe('Zeus the king')
  const cut = said(lettersOf('AskUserQuestion', { ...at, most: 40 }, PLAIN))!
  expect(cut).toMatch(/^AskU.*…$/)
  expect(widthOf(cut, 9) * 0.8).toBeLessThanOrEqual(40)
  expect(said(lettersOf('a]]>\u0001b\uD83D"c', { ...at, most: 90 }, PLAIN))).toBe('a]]&gt;b&quot;c')
  expect(lettersOf('<😀 & 1', { ...at, most: 90 }, PLAIN)).toContain('>&lt;😀 &amp; 1</text>')
})

test('Thai and English are drawn in Mitr, and other languages by the computer', async () => {
  for (const language of ['th', 'en'] as const) {
    const { cats, places, poses } = WORDS[language]
    const all = [
      ...Object.values(cats).map(({ name }) => name),
      ...Object.values(places),
      ...Object.values(poses).flatMap(({ noun, doing }) => [noun, doing]),
    ]
    expect(all.filter(one => !lettersOf(one, { ...at, most: 900 }, PLAIN).startsWith('<path'))).toEqual([])
  }

  for (const language of ['ja', 'zh', 'ko'] as const) {
    expect(lettersOf(WORDS[language].cats.lead.name, { ...at, most: 900 }, PLAIN)).toStartWith('<text')
  }
})

test('what no eye sees keeps no words out of Mitr, and the computer’s letters are squeezed too', async () => {
  expect(widthOf('งาน\u200Bใหม่', 12)).toBe(widthOf('งานใหม่', 12))
  expect(said(lettersOf('งาน\u200Bใหม่\tone\u00A0two', { ...at, most: 900 }, PLAIN))).toBe('งานใหม่ one two')
  expect(lettersOf('“it’s” — a–b', { ...at, most: 900 }, PLAIN)).toStartWith('<path')
  expect(lettersOf('ゼウス', { ...at, most: 90 }, PLAIN)).not.toContain('textLength')
  expect(lettersOf('ゼウス', { ...at, most: 32 }, PLAIN)).toContain('textLength="32.0"')
})

test('the marks of Thai give way to each other and to a tall letter', async () => {
  /** Where the outlines of these words set out. */
  const drawn = (words: string) => lettersOf(words, { ...at, most: 900 }, PLAIN)
  const has = (words: string, form: string): boolean => drawn(words).includes(MITR[form]!.line)

  expect(has('ก่', '่')).toBe(true)
  expect(has('กี่', '่.small')).toBe(true)
  expect(has('ปี่', 'ี.narrow')).toBe(true)
  expect(has('ปุ่', '่.narrow')).toBe(true)
  expect(has('ญู', 'ญ.short')).toBe(true)
  expect(has('ญี', 'ญ')).toBe(true)
  // The vowel am, its tone typed before it.
  expect(has('น้ำ', 'ํ้')).toBe(true)
  expect(has('ปำ', 'ํ.narrow')).toBe(true)
  expect(has('ทำ', 'า')).toBe(true)

  // A tone over a vowel is higher than the vowel, and a mark alone breaks nothing.
  const topsOf = (words: string) =>
    [...drawn(words).matchAll(/M(-?\d+) (-?\d+)/g)].map(one => Number(one[2]))
  const tops = topsOf('กี่')
  expect(tops).toHaveLength(3)
  expect(tops[2]!).toBeLessThan(tops[1]!)
  // It stands on the vowel, not on the letter, and so as high over any.
  expect(topsOf('ปี่')[2]).toBe(tops[2])
  expect(drawn('่')).not.toContain('NaN')
})

test('a frame of any size is whole: its pieces reach all four edges and none is turned about', async () => {
  const frames = [
    plaqueOf('ซุส', '#fff', 13),
    plaqueOf('Minerva', '#fff', 13, 58),
    purseOf('7'),
    purseOf('1.25M'),
    tabletOf(54, 26, 'x', 12),
    tabletOf(52, 46, 'a heading longer than that', 12, '#f00'),
    tabletOf(260, 64, 'x', 12),
  ]

  for (const { source, width, height } of frames) {
    const pieces = [...source.matchAll(PIECE)].map(one => one.slice(1).map(Number) as [number, number, number, number])
    expect(pieces.every(([, , wide, tall]) => wide > 0 && tall > 0)).toBe(true)
    expect(Math.min(...pieces.map(([x]) => x))).toBe(0)
    expect(Math.min(...pieces.map(([, y]) => y))).toBe(0)
    expect(Math.max(...pieces.map(([x, , wide]) => x + wide))).toBe(width)
    expect(Math.max(...pieces.map(([, y, , tall]) => y + tall))).toBe(height)
    expect(source.length).toBeLessThan(12_000)
  }

  expect(plaqueOf('Minerva', '#fff', 13, 58).width).toBe(58)
})

test('the name of an island is whole from the usual width on, in every language', async () => {
  const { map, scale } = mapFor(32)

  for (const [language, { places }] of Object.entries(WORDS)) {
    for (const place of Object.keys(map.spots) as (keyof typeof map.spots)[]) {
      const board = Math.round(map.spots[place].board * scale - 10)
      expect(said(signOf(places[place], board).source), language).toBe(places[place])
    }
  }
})

test('a god’s name is whole on its plaque in every language, however little room there is', async () => {
  for (const { cats } of Object.values(WORDS)) {
    for (const { name } of Object.values(cats)) {
      for (const room of [34, 46, 54, 60, 72, 200]) {
        const { source, width } = plaqueOf(name, '#fff', 13, room)
        expect(said(source)).toBe(name)
        // Where cats stand two abreast it passes its place by its laurels at most.
        expect(width).toBeLessThanOrEqual(Math.max(room, 56))
      }
    }
  }
})
