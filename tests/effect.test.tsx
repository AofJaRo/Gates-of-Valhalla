import type { AgentInfo } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'

import { EFFECTS } from '../hooks/art/effects'
import { catOf } from '../hooks/cats'
import { type Effect, SIGHTS, effectOf } from '../hooks/effect'
import { FIGURE } from '../hooks/figure'
import { purseOf, signOf } from '../hooks/trim'
import { WORDS } from '../hooks/words'

const NAMES = Object.keys(EFFECTS) as Effect[]
const isEffect = (source: string) => source.includes('id="light"')

test('every effect is a strip of whole pictures, and small', async () => {
  for (const name of NAMES) {
    const { pictures, strip } = EFFECTS[name]
    const head = atob(strip.slice(0, 48))
    const at = (byte: number) => (head.charCodeAt(byte) + head.charCodeAt(byte + 1) * 256) & 0x3fff
    // The header of a WebP without an alpha channel.
    expect(head.slice(12, 16), name).toBe('VP8 ')
    expect(at(26), name).toBe(at(28) * pictures)
    // All of the panel is sent at each drawing.
    expect(strip.length, name).toBeLessThan(20_000)
  }
})

test('petals and rain have no grey edge: what is half clear is pale', () => {
  for (const name of ['petals', 'rain'] as const) {
    const rows = /feColorMatrix values="([^"]+)"/.exec(effectOf(name))![1]!.split(' ').map(Number)
    /** What the filter makes of a colour, or of a grey. */
    const of = (red: number, green = red, blue = red) =>
      [0, 5, 10, 15].map(at => rows[at]! * red + rows[at + 1]! * green + rows[at + 2]! * blue + rows[at + 3]! + rows[at + 4]!)
    const [red, green, blue, solid] = of(0.4)
    expect(Math.min(red!, green!, blue!), name).toBeGreaterThan(0.95)
    expect(solid!, name).toBeLessThan(0.6)
    expect(of(0)[3], name).toBeLessThanOrEqual(0)
    // Pink stays pink, and blue blue.
    const [r, g, b] = name === 'petals' ? of(1, 0.7, 0.8) : of(0.6, 0.8, 1)
    expect(name === 'petals' ? r! - g! : b! - r!, name).toBeGreaterThan(0.25)
  }
})

test('an effect goes by steps, for good or so many times, and rests for who wants no motion', async () => {
  for (const name of NAMES) {
    const { pictures, lasts } = EFFECTS[name]
    // Fewer than eight pictures a second: many go on at once.
    expect(lasts / pictures).toBeGreaterThanOrEqual(125)

    const [forGood, thrice] = [effectOf(name), effectOf(name, 3)]
    expect(forGood).toContain(`fx ${lasts}ms steps(${pictures}) infinite`)
    expect(thrice).not.toContain('infinite')
    expect(thrice).toContain(`fx ${lasts}ms steps(${pictures}) 3`)
    // At its end it is gone.
    expect(thrice).toContain('.fx{opacity:0;')
    for (const source of [forGood, thrice]) {
      expect(source).toContain('@media (prefers-reduced-motion:reduce){.fx{animation:none!important}}')
      expect(source).not.toMatch(/NaN|undefined/)
    }
  }
})

test('each god has an effect of its own, at a weapon within its picture', async () => {
  const auras = [undefined, 'Explore', 'Plan', 'general-purpose', 'code-reviewer', 'Antigravity'].map(type => catOf(type).aura)
  expect(new Set(auras.map(({ effect }) => effect)).size).toBe(auras.length)

  for (const { feet, weapon } of auras) {
    expect(feet > 0.5 && feet <= 1).toBe(true)
    expect(weapon.x > 0 && weapon.x < FIGURE.width && weapon.y > 0 && weapon.y < FIGURE.height).toBe(true)
  }
  // And no island looks like a cat.
  const sights = Object.values(SIGHTS).flat().map(({ effect }) => effect)
  expect(sights.some(effect => auras.some(aura => aura.effect === effect))).toBe(false)
})

test('a board glints behind its letters, and only where work begins', async () => {
  const lit = signOf('Forge', 100, true).source
  expect(isEffect(signOf('Forge', 100).source)).toBe(false)
  expect(lit).not.toContain('infinite')
  expect(lit.indexOf('id="light"')).toBeLessThan(lit.lastIndexOf('<path'))
  // The number on a coin moves on each second: nothing that plays may be in its picture.
  expect(purseOf('1.5k').source).not.toContain('animation')
})

test('of an effect at the edge of the map only what is on the map is drawn', async () => {
  const part = effectOf('gale', undefined, { left: 0.25, right: 1, top: 0.5 })
  const [left, top, wide, tall] = /viewBox="([^"]+)"/.exec(part)![1]!.split(' ').map(Number)
  expect([left! / (left! + wide!), top! / (top! + tall!)]).toEqual([0.25, 0.5])
})

const SCOUT: AgentInfo = {
  id: 'a1',
  description: 'find the config',
  type: 'Explore',
  status: 'running',
  kind: 'local_agent',
  hasRow: true,
  taskStatus: 'running',
  label: 'find the config',
  startTime: 1,
  cwd: '/',
  tokenCount: 1500,
  tokenSamples: [],
}

test('on the panel a cat and its island are lit while it works there, and nothing goes on after', { timeoutMs: 20_000 }, async ($, on) => {
  const clock = mock.clock(on)
  mock.store(on)
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', () => ({ text: '' }))
  let team: AgentInfo[] = []
  on('agent.list', () => ({ value: team }))
  const ui = await $.ui.mount({
    plugin: 'gates-of-valhalla',
    component: 'Pane',
    requestId: 'gates-of-valhalla',
    surface: 'desktop',
    props: {
      title: 'office',
      isFocused: false,
      bodyColumns: 82,
      placement: 'dock',
      scroll: { offset: 0, bodyRows: 30 },
      view: {},
    },
  })
  type Node = { key?: string; props?: { source?: string; alt?: string }; children?: Node[] }
  /** Each light on the map, by the key of the Box it hangs in: with another key or source it begins anew. */
  const lights = async () => {
    await ui.press({ key: 'cat-main' })
    const sourceIn = (node: Node): string | undefined => node.props?.source ?? node.children?.map(sourceIn).find(Boolean)

    return ((await ui.findAll({ type: 'Box' })) as Node[]).flatMap(box =>
      /^(aura|sight|flare|petals|rain)-/.test(box.key ?? '') ? [`${box.key} ${sourceIn(box)}`] : [],
    )
  }
  const keys = (shown: string[]) => shown.map(light => light.split(' ')[0]!)
  const kinds = (shown: string[]) => shown.map(light => light.split('-')[0]!)
  const boards = async () =>
    ((await ui.findAll({ type: 'Svg' })) as Node[]).filter(
      ({ props }) => isEffect(props!.source!) && Object.values(WORDS.th.places).some(name => props!.alt!.startsWith(name)),
    ).length

  // Nobody works: nothing is lit.
  expect(await lights()).toEqual([])
  expect(await boards()).toBe(0)

  // Woken it walks first, in no light of its own.
  await $.turn.start({ text: 'go', turnId: 'a1', agentId: 'a1' } as never)
  team = [SCOUT]
  expect(await lights()).toEqual([])

  await clock.advance(20_000)
  const atWork = await lights()
  // The trees of the meadow shed petals while there is work anywhere.
  expect(keys(atWork)).toEqual(['sight-hall-0', 'sight-hall-1', 'aura-a1', 'sight-meadow-0', 'sight-meadow-1'])
  expect(await boards()).toBe(1)
  await clock.advance(1000)
  expect(await lights()).toEqual(atWork)

  // Home from work its weapon flares and petals fall, so many times and no more.
  await $.turn.complete({ text: '', answer: '', turnId: 'a1', agentId: 'a1', reason: 'answer' } as never)
  team = [{ ...SCOUT, status: 'completed', taskStatus: 'completed' } as AgentInfo]
  let home = await lights()
  for (let i = 0; i < 100 && home.length === 0; i += 1) {
    await clock.advance(200)
    home = await lights()
  }
  expect(kinds(home)).toEqual(['petals', 'flare'])
  expect(home.filter(light => light.includes(') infinite'))).toEqual([])
  expect(await boards()).toBe(0)

  // Another that wakes and goes takes nothing from it, nor does it begin anew.
  const second = { ...SCOUT, id: 'b1', type: 'Plan', startTime: 2 }
  team = [...team, second]
  expect((await lights()).filter(light => home.includes(light))).toEqual(home)

  // When that one comes home as well, the first moves over for it and is not welcomed again.
  team = [team[0]!, { ...second, status: 'failed', taskStatus: 'failed' } as AgentInfo]
  const seen = new Set<string>()
  for (let i = 0; i < 24; i += 1) {
    await clock.advance(500)
    const shown = kinds(await lights())
    if (shown.includes('rain')) {
      shown.forEach(kind => seen.add(kind))
    }
  }
  // On that one, whose work failed, it rains.
  expect([...seen]).toEqual(['rain'])

  // Nor is anyone long after, on a panel put up anew.
  await clock.advance(60_000)
  expect(await lights()).toEqual([])
  await ui.unmount()
})
