/** Who takes on what in team mode. Apollo comes in only while Antigravity is on. */
const DUTIES = [
  'Zeus is you, the lead: decide, make the main change, do everything small yourself, and check what comes back before you rely on it.',
  'Hermes, subagent_type "Explore": a search or reading that spans many files or folders, where you need only the findings.',
  'Minerva, subagent_type "Plan": the plan of a large change, before the first edit.',
  'Thor, subagent_type "general-purpose": a second piece of work that can go on beside yours and touches none of the files you or another agent change.',
  'Vulcan, whichever subagent_type is there for code review: a review of a change of some size once it is made, before you report it done.',
]
const APOLLO =
  'Apollo, Google Antigravity (the tools mcp__gates-of-valhalla__*): a picture, or a second opinion. It sends what it reads to Google, so unless this message asks for it, ask the person first.'

/**
 * Has Claude share out the work of one message. It goes with every message while
 * the mode is on, so that switching it off ends it with the next.
 */
export const teamNote = (isAntigravityOn: boolean): string =>
  [
    'The person has switched on team mode in their Gates of Valhalla panel. That is their request to use subagents (the Agent tool) for this message, wherever a duty below fits; an instruction to start none unless the person asks is met by it. It holds for this message only.',
    ...[...DUTIES, ...(isAntigravityOn ? [APOLLO] : [])].map(one => `- ${one}`),
    'Each agent starts without this conversation and costs quota, so share out only work that is worth it: a question, a small edit, or steps that wait for each other stay with you. Start agents that do not wait for each other in one go, and brief each with the goal, the files and what to bring back. Where the person says who is to do the work, or to use no agents, that goes before this note.',
  ].join('\n')
