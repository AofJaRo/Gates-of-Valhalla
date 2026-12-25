/** A skill the cat reads by, or an MCP server whose tools it takes up. */
export type Gear = { kind: 'skill' | 'mcp'; name: string }

/** One tool use, as the person reads it: what was done, and to what. */
export type Step = {
  id: string
  tool: string
  detail: string
  gear?: Gear
  state: 'running' | 'ok' | 'failed'
}

/** Tokens, told apart as they are paid for. */
export type Spent = {
  /** Read for the first time, or put in the cache for the next request. */
  read: number
  written: number
  /** Read again out of the cache, at a fraction of the price. */
  reread: number
}

/** What a loop has done in its latest turn. */
export type Log = {
  startedAt: number
  /** The latest ones, oldest first. */
  steps: Step[]
  /** How many of each kind of work, the steps no longer kept included. */
  counts: Record<string, number>
  /** The gear of the turn, in the order it was first taken up. */
  gears: (Gear & { count: number })[]
  /**
   * By all its turns since the person's latest message, one under way at that
   * moment counted whole, the lead's only until its next begins; absent until
   * the first of their requests tells.
   */
  spent?: Spent
  /** So much of it by the time the person wrote again while the turn worked. */
  before?: Spent
  /** Begun by a tool with no turn under way, so that no end will be told. */
  isLoose?: true
  /** What the counter stood at before, for its digits to roll on from. */
  countedFrom?: number
}

/** What one agent loop is doing, as its turn events tell it. */
export type Activity = Log &
  (
    | { phase: 'working' }
    | { phase: 'done'; isAnswered: boolean; endedAt: number }
  )

/** By loop: an agent's id, a guest's id, or `main` for the main conversation. */
export type Activities = Record<string, Activity>

/** What Antigravity is asked for: words, a picture, or changes to files. */
export type Work = 'ask' | 'image' | 'edit'

/** What one job of Antigravity's came to. */
export type Answer = {
  isSuccess: boolean
  text: string
  /** Whole paths of the pictures it made. */
  images: string[]
  /** The files it wrote, as it named them. */
  files: string[]
}

/** What is left of Antigravity's limits, each from 0 to 1. */
export type Limits = {
  fiveHour: number
  weekly: number
  /** When each is full again; absent while nothing of it is used. */
  fiveHourResetsAt?: number
  weeklyResetsAt?: number
}

/** The Gemini models' limits, and those the models of others share. */
export type Quota = Limits & { readAt: number; others?: Limits }

/** Where the latest reading of the limits stands. */
export type Inquiry = 'none' | 'under way' | 'failed'

/** One model `agy models` lists. */
export type Model = { id: string; label: string }

/** A language the panel speaks. */
export type Language = 'th' | 'en' | 'ja' | 'zh' | 'ko'

/** How the team is shown. */
export type View = 'map' | 'cards'

/** One job handed to Antigravity, whose agent the engine's list does not know. */
export type Guest = {
  id: string
  /** The loop whose tool call it runs in: it cannot outlive that loop's turn. */
  host: string
  work: Work
  model: string
  description: string
  startTime: number
  /**
   * agy's own id of a run some command or script began. It outlives that
   * command, so no host's end ends it.
   */
  run?: string
  answer?: Answer
}

declare module 'claude-code' {
  interface PluginState {
    'gates-of-valhalla': {
      activities: Shaped<Activities>
      guests: Shaped<Guest[]>
      /** When the person last sent a message. */
      askedAt: number
      isAntigravityOn: boolean
      /** Whether Claude is told to share its work out among the cats. */
      isTeamMode: boolean
      /** The finished cards whose steps the person has unfolded. */
      unfolded: string[]
      quota: Quota | null
      inquiry: Inquiry
      /** When pictures can be painted again; null while nothing speaks against it. */
      paintsAgainAt: number | null
      /** The models on offer; none until agy has told. */
      models: Model[]
      /** The model the person picked; empty to go by the kind of work. */
      pick: string
      language: Language
      /** Whether the cats stand on the map or on cards. */
      view: View
      /** The cat whose card lies under the map; empty for none. */
      chosen: string
      /** How many drawings were asked for to show cats at the end of their walks. */
      arrivals: number
      /** The guest whose answer fills the panel; empty for the office itself. */
      reading: string
    }
  }
}
