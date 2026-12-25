import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'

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

/** What Claude reads beside each message. */
const hear = (on: On, kept: Record<string, unknown> = {}) => {
  const heard: string[] = []
  mock.clock(on)
  mock.store(on, kept)
  on('agent.list', () => ({ value: [] }))
  on('session.id', () => ({ value: 's1' }))
  on('prompt.submit', (_, e) => {
    heard.push((e.context ?? []).join('\n\n'))

    return { text: e.text }
  })

  return heard
}

const typed = (text: string, more = {}) =>
  ({ text, wait: false, origin: { kind: 'composer' }, ...more }) as never

test('only while team mode is on does a message ask Claude to share its work out', async ($, on) => {
  const heard = hear(on)

  for (const surface of ['terminal', 'desktop', 'vscode', 'mobile'] as const) {
    heard.length = 0
    const ui = await $.ui.mount({ ...PANE, surface })
    expect(await ui.find({ type: 'Text', text: /^ให้ซุสเลือกเอง$/ })).toBeDefined()
    await $.prompt.submit(typed('fix it'))

    await ui.press({ key: 'team-mode' })
    expect(await ui.find({ type: 'Text', text: /^ซุสแจกงานให้ทีม/ })).toBeDefined()
    await $.prompt.submit(typed('fix it'))

    await ui.press({ key: 'team-mode' })
    await $.prompt.submit(typed('fix it'))
    expect(heard[0]).toBe('')
    expect(heard[1]).toMatch(/"Explore"[\s\S]*"Plan"[\s\S]*"general-purpose"/)
    expect(heard[2]).toBe('')
    await ui.unmount()
  }
})

test('in team mode a cat called by name is still told apart, and no machine is asked', async ($, on) => {
  const heard = hear(on)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'team-mode' })

  await $.prompt.submit(typed('ให้ธอร์จัดไฟล์', { context: ['mine'] }))
  await $.prompt.submit(typed('/plan it', { command: { name: 'plan', args: 'it' } }))
  await $.prompt.submit(typed('done', { origin: { kind: 'task-notification' } }))
  expect(heard[0]).toMatch(/^mine\n\n[\s\S]*team mode[\s\S]*Thor takes on any task/)
  expect(heard.slice(1)).toEqual(['', ''])

  // A stored prompt may name a cat, but nobody may be there to allow the rest.
  await $.prompt.submit(typed('ให้ธอร์จัดไฟล์', { origin: { kind: 'scheduled-trigger' } }))
  expect(heard[3]).toContain('Thor takes on any task')
  expect(heard[3]).not.toContain('team mode')

  await $.prompt.submit(typed('ให้ธอร์จัดไฟล์', { origin: { kind: 'projects-relay' } }))
  expect(heard[4]).toBe('')
  await ui.unmount()
})

test('Apollo gets no work while Antigravity is off', async ($, on) => {
  const heard = hear(on)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'team-mode' })
  await $.prompt.submit(typed('fix it'))
  await ui.press({ key: 'switch' })
  await $.prompt.submit(typed('fix it'))
  expect(heard[0]).toContain('Apollo')
  expect(heard[1]).toContain('Hermes')
  expect(heard[1]).not.toContain('Apollo')
  await ui.unmount()
})

test('a new session keeps team mode as it was left', async ($, on) => {
  const heard = hear(on, { isTeamMode: true })
  on('command.register', () => ({ value: { command: 'gates-of-valhalla' } }))
  on('tool.register', (_, e) => ({ value: { tool: e.name } }) as never)
  on('ui.close', () => ({ value: undefined }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.prompt.submit(typed('fix it'))
  expect(heard[0]).toContain('team mode')
})
