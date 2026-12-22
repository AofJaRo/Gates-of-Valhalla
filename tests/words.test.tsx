import type { AgentInfo, On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'
import { mountCards } from './cards'

import { LANGUAGES, WORDS } from '../hooks/words'

const PANE = {
  plugin: 'gates-of-valhalla',
  component: 'Pane',
  requestId: 'gates-of-valhalla',
  props: {
    title: 'office',
    isFocused: false,
    bodyColumns: 40,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 30 },
    view: {},
  },
} as const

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
const THAI = /[\u0e00-\u0e7f]/
/** Japanese or Chinese left behind in another language's table. */
const HAN_OR_KANA = /[\u3040-\u30ff\u4e00-\u9fff]/
const SURFACES = ['terminal', 'desktop', 'vscode', 'mobile'] as const

/** Every string of a table, its sentences spoken with a number in them. */
const spoken = (value: unknown, path = ''): [string, string][] => {
  if (typeof value === 'function') {
    return path.endsWith('resetsAt')
      ? Array.from({ length: 12 }, (_, month) => [
          path,
          value('7:05', new Date(2026, month, 1 + month)) as string,
        ])
      : [0, 1, 7].map(count => [path, value(count, 7, 7) as string])
  }

  return typeof value === 'object' && value !== null
    ? Object.entries(value).flatMap(([key, one]) => spoken(one, `${path}.${key}`))
    : [[path, String(value)]]
}

test('every language says everything, and none borrows Thai', async () => {
  const quiet = spoken(WORDS.th).filter(([, text]) => text === '').map(([path]) => path)

  for (const { value, label } of LANGUAGES) {
    const all = spoken(WORDS[value])
    expect(label).not.toBe('')
    expect(all.length).toBeGreaterThan(100)
    expect(all.filter(([, text]) => text === '').map(([path]) => path)).toEqual(quiet)
    expect(all.filter(([, text]) => /undefined|NaN|\[object/.test(text))).toEqual([])
    expect(value === 'th' || all.every(([, text]) => !THAI.test(text))).toBe(true)
    expect(/ja|zh/.test(value) || all.every(([, text]) => !HAN_OR_KANA.test(text))).toBe(true)
  }
  expect(LANGUAGES.map(one => one.value).sort()).toEqual(Object.keys(WORDS).sort() as never)
})

test('picking a language turns the whole panel to it, on every surface', async ($, on) => {
  mock.clock(on)
  mock.store(on)
  on('agent.list', () => ({ value: [SCOUT] }))

  for (const surface of SURFACES) {
    const ui = await mountCards($, { ...PANE, surface })
    expect(await ui.find({ type: 'Text', text: /^เฮอร์มีส$/ })).toBeDefined()

    for (const [language, cat, team] of [
      ['en', /^Hermes$/, /^Team$/],
      ['ja', /^ヘルメス$/, /^チーム$/],
      ['zh', /^赫尔墨斯$/, /^团队$/],
      ['ko', /^헤르메스$/, /^팀원$/],
    ] as const) {
      await $.ui.select({ plugin: 'gates-of-valhalla', key: 'language', value: language })
      expect(await ui.find({ type: 'Text', text: cat })).toBeDefined()
      expect(await ui.find({ type: 'Text', text: team })).toBeDefined()
      expect(await ui.findAll({ type: 'Text', text: THAI })).toEqual([])
      for (const button of await ui.findAll({ type: 'Button' })) {
        expect(JSON.stringify(button.props)).not.toMatch(THAI)
      }
    }

    await $.ui.select({ plugin: 'gates-of-valhalla', key: 'language', value: 'th' })
    expect(await ui.find({ type: 'Text', text: /^ลูกทีม$/ })).toBeDefined()
    await ui.unmount()
  }
})

const ready = (on: On, kept: Record<string, unknown>) => {
  const titles: unknown[] = []
  mock.clock(on)
  mock.store(on, { isAntigravityOn: false, ...kept } as never)
  on('agent.list', () => ({ value: [] }))
  on('command.register', () => ({ value: { command: 'gates-of-valhalla' } }))
  on('tool.register', () => ({ value: { tool: 'mcp__gates-of-valhalla__ask_antigravity' } }))
  on('ui.close', () => ({ value: undefined }))
  on('ui.open', (_, e) => {
    titles.push(e.title)

    return { value: { isPlaced: true } }
  })
  on('session.start', (_, e) => ({ cwd: e.cwd }))

  return titles
}
const START = { cwd: '/', surface: 'desktop', isInteractive: true } as const

test('the language is kept for the next session', async ($, on) => {
  const titles = ready(on, { language: 'ja' })
  await $.session.start(START)
  const ui = await mountCards($, { ...PANE, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: /^チーム$/ })).toBeDefined()

  await $.ui.select({ plugin: 'gates-of-valhalla', key: 'language', value: 'en' })
  await $.session.start(START)
  expect(await ui.find({ type: 'Text', text: /^Team$/ })).toBeDefined()
  expect(titles).toEqual([WORDS.ja.title, WORDS.en.title])
  await ui.unmount()
})

test('a language there is not is Thai', async ($, on) => {
  const titles = ready(on, { language: 'xx' })
  await $.session.start(START)
  expect(titles).toEqual([WORDS.th.title])
})
