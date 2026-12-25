/** What a program writes to color its words on a terminal. */
const COLORING = /\u001B\[[0-?]*[ -/]*[@-~]/g
/** Signs that no text may hold: with one of them the whole panel would not show. */
const FORBIDDEN = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g
/** Half of a sign that takes two, as where a text was cut: no address can be made of it. */
const HALVED = /\p{Surrogate}/gu

/** The same value, and in every text within only what can be drawn. */
export const readable = <T>(value: T): T => {
  const clean = (one: unknown): unknown => {
    if (typeof one === 'string') {
      return one.replace(COLORING, '').replace(/\r\n?/g, '\n').replace(FORBIDDEN, '').replace(HALVED, '')
    }

    if (Array.isArray(one)) {
      return one.map(clean)
    }

    return typeof one === 'object' && one !== null
      ? Object.fromEntries(Object.entries(one).map(([key, part]) => [key, clean(part)]))
      : one
  }

  return clean(value) as T
}
