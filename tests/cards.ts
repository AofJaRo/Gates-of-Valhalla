import type { test } from 'claude-code/testing'

import { WORDS } from '../hooks/words'

type Body = Extract<Parameters<typeof test>[1], (...args: never) => unknown>
export type Engine = Parameters<Body>[0]

const ASKS_FOR_CARDS = Object.values(WORDS).map(words => words.showCards)

/** Mounts the panel with the cats on cards: where it opens on the map, turns it. */
export const mountCards = async (
  $: Engine,
  pane: Parameters<Engine['ui']['mount']>[0],
): ReturnType<Engine['ui']['mount']> => {
  const ui = await $.ui.mount(pane)
  const flip = await ui.find({ type: 'Button', key: 'view' })

  if (ASKS_FOR_CARDS.includes((flip?.props as { label?: string })?.label ?? '')) {
    await ui.press({ key: 'view' })
  }

  return ui
}
