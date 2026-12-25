import type { Trade } from './words'

/** What Claude is to do when the person calls on a cat, and how its name is spelled. */
type Call = { called: RegExp; meaning: string }

// The person may type or dictate it, in any script. Thai puts no space between
// words; `トール` is also the end of `インストール`, so there the word must
// stand alone. A Korean particle follows its word: `토르에게` calls on Thor, `토르소` is a torso.
const CALLS: Record<Trade, Call> = {
  lead: {
    called: /\bzeus\b|(?<!เปกา)ซุส|(?<!เพอร์|โอดิส)ซีอุส|ゼウス|宙斯(?!盾)|제우스/i,
    meaning: 'Zeus is you, Claude, the lead of the team: do the work yourself',
  },
  Explore: {
    called: /\bhermes\b|เฮ(?:อร์|อ|ร์)?(?:มีส|มิส(?!เฟีย)|เมส)|ヘルメス|赫尔墨斯|헤르메스/i,
    meaning: 'Hermes finds files and reads code: the Agent tool with subagent_type "Explore"',
  },
  Plan: {
    called: /\bminerva\b|มิเนอ(?:ร์)?ว[า่้]+|ミネルヴァ|ミネルバ|密涅瓦|미네르바/i,
    meaning: 'Minerva plans: the Agent tool with subagent_type "Plan"',
  },
  'general-purpose': {
    called: /\bthor\b|ธอร์|(?<![ァ-ヺー])トール(?![ァ-ヺー])|托尔(?!斯泰)|索尔(?!仁)|(?<![가-힣])토르(?!소|티|크)/i,
    meaning: 'Thor takes on any task: the Agent tool with subagent_type "general-purpose"',
  },
  Antigravity: {
    called: /\bapollo\b|อะ?พอ?ลโล่?|アポロ(?!ジー|ギー)|阿波罗|아폴로/i,
    meaning:
      'Apollo is Google Antigravity: the tool mcp__gates-of-valhalla__ask_antigravity, or antigravity_image for a picture and antigravity_edit for changes to files',
  },
  subagent: {
    called: /\bvulcan\b|วัลแคน|วัลคัน|ウルカヌス|バルカン(?!半島|諸国)|伏尔甘|불카누스/i,
    meaning:
      'Vulcan does special jobs: the Agent tool with whichever other subagent_type fits the job best',
  },
}

/** Tells Claude which cats a message may call on; undefined where it names none. */
export const noteOn = (text: string): string | undefined => {
  const called = Object.values(CALLS).filter(one => one.called.test(text))

  return called.length === 0
    ? undefined
    : [
        "The cats in the person's Gates of Valhalla panel each stand for an agent and go by a god's name. This message may call on:",
        ...called.map(one => `- ${one.meaning}.`),
        'Where the message asks a cat by name to do something, that is the person asking for that agent: hand it that work. Where the word means anything else (a library, a product, the god), or only talks about the cat, this note does not apply.',
      ].join('\n')
}
