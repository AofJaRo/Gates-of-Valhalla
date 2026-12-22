import type { Gear } from '../types'

/** What a server is for, by which its icon is chosen. */
type Family = { color: string; glyph: string; names: RegExp }

// Glyphs are drawn in white on a 24 by 24 tile, between 6 and 20.
const line = (d: string): string =>
  `<path d="${d}" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`

const SKILL = {
  color: '#A06CD5',
  glyph: line('M12 9.500C10.500 8 8.500 7.800 6.500 8v9.500c2-.2 4 0 5.500 1.500 1.500-1.500 3.500-1.700 5.500-1.500V8c-2-.2-4 0-5.500 1.500zM12 9.500V19'),
}

const OTHER = {
  color: '#7D879C',
  glyph: line('M9.500 7v3.500M14.500 7v3.500M7.500 10.500h9v2a4.500 4.500 0 0 1-9 0zM12 17v3'),
}

/** The first that fits a server's name wins. */
const FAMILIES: Family[] = [
  {
    // SAP and what is built on it
    names: /\b(sap|abap|adt|neptune|planet9|cds|cap|ui5|fiori|b1|rfc)\b/,
    color: '#2F7FD6',
    glyph: line('M6.500 19V11l4 2.500V11l4 2.500V7.500h3V19zM10 16.500h.01M13.500 16.500h.01'),
  },
  {
    names: /\b(chrome|browser|playwright|devtools|firecrawl)\b/,
    color: '#E08A3C',
    glyph: line('M6 8h12v11H6zM6 11.500h12M8.200 9.800h.01M10.500 9.800h.01'),
  },
  {
    names: /\b(computer|terminal|filesystem|desktop)\b/,
    color: '#4F6078',
    glyph: line('M6 8h12v8H6zM9.500 19h5M12 16v3'),
  },
  {
    names: /\b(blender|figma|unity|canva|cloudinary)\b/,
    color: '#E0679A',
    glyph: line('M12 7l5.500 3v6.500L12 19.500l-5.500-3V10zM6.500 10l5.500 3 5.500-3M12 13v6.500'),
  },
  {
    names:
      /\b(mongodb|planetscale|neon|cosmos|cosmosdb|pinecone|prisma|bigquery|cockroachdb|sanity|postgres|sqlite|supabase)\b/,
    color: '#3F9B6E',
    glyph: line('M6.500 9.500c0-1.400 2.500-2.500 5.500-2.500s5.500 1.100 5.500 2.500S15 12 12 12s-5.500-1.100-5.500-2.500zM6.500 9.500v7c0 1.400 2.500 2.500 5.500 2.500s5.500-1.100 5.500-2.500v-7M6.500 13c0 1.400 2.500 2.500 5.500 2.500s5.500-1.100 5.500-2.500'),
  },
  {
    names: /\b(slack|discord|telegram|gmail|outlook|zoom|intercom|calendar|imessage)\b/,
    color: '#38A3A5',
    glyph: line('M6 8h12v8h-6l-3 3v-3H6zM9 12h.01M12 12h.01M15 12h.01'),
  },
  {
    names: /\b(github|gitlab|sentry|linear|atlassian|semgrep|sourcegraph|aikido)\b/,
    color: '#5B5F97',
    glyph: line('M9.500 9L6 13l3.500 4M14.500 9l3.500 4-3.500 4'),
  },
  {
    names: /\b(context7|docs|learn|notion|mintlify|artifacts|knowledge|drive)\b/,
    color: '#C79A2B',
    glyph: line('M8 7h5.500l3 3v9H8zM10.500 12.500h4M10.500 15.500h4'),
  },
  {
    names: /\b(azure|aws|awsknowledge|vercel|cloudflare|firebase|netlify|railway)\b/,
    color: '#5AA9E6',
    glyph: line('M9 17.500a3 3 0 0 1 0-6 4 4 0 0 1 7.500 1 2.600 2.600 0 0 1 0 5z'),
  },
]

const SHOUTED = new Set(
  'sap gui abap adt cds cap ui5 b1 dxp api rpt rw aws'.split(' '),
)
const DROPPED = new Set(['mcp', 'server', 'claude', 'in', 'plugin', 'ai', 'com'])

/** `sap-gui` as a person writes it: `SAP GUI`. */
const spoken = (server: string): string => {
  // A connector added by hand goes by an id alone.
  if (/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(server)) {
    return 'Connector'
  }

  const words = server.split(/[-_. ]+/).filter(Boolean)
  const telling = words.filter(word => !DROPPED.has(word.toLowerCase()))

  return (telling.length > 0 ? telling : words)
    .map(word =>
      SHOUTED.has(word.toLowerCase())
        ? word.toUpperCase()
        : word[0]!.toUpperCase() + word.slice(1),
    )
    .join(' ')
}

/** `mcp__plugin_azure_context7__query` is served by `context7`. */
const serverOf = (tool: string): string | undefined => {
  const server = tool.startsWith('mcp__') ? tool.split('__')[1] : undefined

  return server?.startsWith('plugin_')
    ? server.slice(server.lastIndexOf('_') + 1)
    : server
}

/** The app's own tools and this mod's: no gear the cat went to fetch. */
const isOwn = (server: string): boolean =>
  /^(ccd_|gates-of-valhalla$|visualize$)/.test(server)

const SKILL_FILE = /([^\\/"'\s]+)[\\/]SKILL\.md/i
/** A shell line that reads a file out, not one that only names it. */
const READ_OUT = /^\s*(cat|head|tail|less|more|bat|sed -n|type|gc|get-content)\b[^\n;|&]*/i

const skillFileIn = (
  tool: string,
  input: Record<string, unknown>,
): string | undefined => {
  if (tool === 'Read') {
    return SKILL_FILE.exec(String(input.file_path ?? ''))?.[1]
  }

  if (tool === 'Bash' || tool === 'PowerShell') {
    const [read = ''] = READ_OUT.exec(String(input.command ?? '')) ?? []

    return SKILL_FILE.exec(read)?.[1]
  }

  return undefined
}

/** `slide-deck:slide-deck` and its folder's name are one skill: `slide-deck`. */
export const skillGear = (name: string): Gear => ({
  kind: 'skill',
  name: (name.split(':').at(-1) || name).slice(0, 40),
})

/** The skill or MCP server a tool call draws on, if it does. */
export const gearOf = (
  tool: string,
  input: Record<string, unknown>,
): Gear | undefined => {
  if (tool === 'Skill') {
    return skillGear(String(input.skill ?? ''))
  }

  // Some skills are loaded by reading their file.
  const read = skillFileIn(tool, input)

  if (read !== undefined && !/[*$<>{}]/.test(read)) {
    return skillGear(read)
  }

  const server = serverOf(tool)

  return server === undefined || server === '' || isOwn(server)
    ? undefined
    : { kind: 'mcp', name: spoken(server) }
}

const lookOf = ({ kind, name }: Gear): { color: string; glyph: string } =>
  kind === 'skill'
    ? SKILL
    : (FAMILIES.find(({ names }) => names.test(name.toLowerCase())) ?? OTHER)

export const colorOfGear = (gear: Gear): string => lookOf(gear).color

/** A tile with cat ears, 24 by 24. */
export const tileOf = (gear: Gear): string => {
  const { color, glyph } = lookOf(gear)

  return `<path d="M3 11L4 1.500 9.500 5h5L20 1.500 21 11z" fill="${color}" stroke="${color}" stroke-width="1.500" stroke-linejoin="round"/><rect x="2.200" y="4.500" width="19.600" height="18" rx="5.500" fill="${color}"/>${glyph}`
}

export const iconOf = (gear: Gear): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">${tileOf(gear)}</svg>`
