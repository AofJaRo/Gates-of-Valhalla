import type { AgentStatus, Elements, RenderElement } from 'claude-code'

import type {
  Activity,
  Answer,
  Inquiry,
  Language,
  Limits,
  Log,
  Model,
  Spent,
  Step,
} from '../types'
import { landOf } from './art/land'
import { colorOf, sceneOf } from './cast'
import { ANTIGRAVITY, catOf, tradeOf } from './cats'
import { colorOfGear, iconOf } from './gear'
import { EFFECTS } from './art/effects'
import { type Effect, SIGHTS, effectOf } from './effect'
import { FEET, FIGURE, figureOf, walkerOf } from './figure'
import { type Place, type Realm, gather, isBeside, lineUp, mapFor, placeOf, seatsOf, thoughtsOf } from './map'
import {
  NOTHING,
  type Pose,
  gearInHand,
  isFinished,
  needsLook,
  poseOfStep,
  short,
  shortName,
  totalOf,
} from './office'
import { widthOf } from './lettering'
import {
  PLATE,
  type Trim,
  earsOf,
  meterOf,
  plaqueOf,
  puffsOf,
  purseOf,
  signOf,
  switchOf,
  tabletOf,
  trailOf,
} from './trim'
import type { Seat, Stander, Walk } from './walk'
import { LANGUAGES, WORDS, type Words, languageOf } from './words'

/** Whoever sits at a desk: Claude, a subagent, or a guest. */
export type Member = {
  id: string
  /** The agent type its character goes by; Claude has none. */
  type?: string
  name: string
  detail: string
  description: string
  startTime: number
  status?: AgentStatus
  /** By the engine's count, for one whose turns the office did not hear. */
  spent?: Spent
  hasTranscript: boolean
}

export type Card = {
  member: Member
  activity?: Activity
  pose: Pose
  /** All that the lead's round came to, its subagents' work included. */
  teamSpent?: Spent
  isUnfolded: boolean
  onFold: () => unknown
  action?: { key: string; label: string; onPress: () => unknown }
}

export type Office = {
  language: Language
  onLanguage: (language: Language) => unknown
  lead: Card
  /** Those with work since the person last asked for something. */
  team: Card[]
  /** The agent types whose cats have none, and sleep. */
  resting: string[]
  /** The finished work of the turns before. */
  earlier: { cards: Card[]; isOpen: boolean; onToggle: () => unknown }
  antigravity: {
    isOn: boolean
    jobs: number
    /** Of the family the picked model belongs to. */
    quota?: Limits
    inquiry: Inquiry
    onReadQuota: () => unknown
    /** There while Antigravity refuses to paint. */
    paintsAgainAt?: number
    onFlip: () => unknown
    models: Model[]
    pick: string
    onPick: (id: string) => unknown
  }
  /** Whether Claude shares its work out among the cats. */
  teamMode: { isOn: boolean; onFlip: () => unknown }
  now: number
  /** Absent where the surface cannot draw one. */
  map?: {
    isOn: boolean
    /** How wide the panel is, in columns. */
    columns: number
    /** The cat whose card the person asked for. */
    chosen: string
    /** Shows the card of this cat, or puts it back when it is the one shown. */
    onChoose: (id: string) => unknown
    /** Shows the card of this cat, however often it is pressed. */
    onTurn: (id: string) => unknown
    onFlip: () => unknown
    /** Told who sits where, tells who is still on the way there. */
    onSeat: (map: Realm, seats: Seat[]) => Record<string, Stander>
  }
}

// Every picture stands in a Box of a height of its own. The app draws the panel
// anew at each turn of the wheel, and takes the pictures out for a moment to use
// them again: were the panel shorter meanwhile, it would jump back up.

/** One answer of Antigravity's, filling the panel. */
export type Page = {
  language: Language
  member: Member
  activity?: Activity
  answer: Answer
  onBack: () => unknown
}

type Ui = Pick<
  Elements['desktop'],
  'Box' | 'Text' | 'Button' | 'Progress' | 'Markdown' | 'Select'
>
type SvgTag = Elements['desktop']['Svg']

const MAX_CARDS = 8
/** How wide the light about a cat is, in units of the figure. */
const AURA = 122
/** The same about its weapon. */
const FLARE = 62
/** And of the petals that fall about one just home. */
const SHOWER = 150
/** For so long after it came home a cat is welcomed: until the last petal is down. */
const WELCOME = 3 * EFFECTS.petals.lasts
const MAX_LIVE_STEPS = 4
const MAX_GEARS = 6

// See-through, so that each sits well on a light page and on a dark one. The
// app's theme names (`surface-1`, `border`) are not colors a drawn Box knows.
const LINE = '#8A94B359'
/** How far above its place on the map a sign's picture begins. */
const SIGN_LOW = 8
const PANEL = '#8A94B312'
const TRAY = '#8A94B31A'

/** Poses that call for the person's eye, over the cat's own coat. */
const ALARMS: Partial<Record<Pose, string>> = {
  asking: '#E0A030',
  failed: '#E0685A',
}

const MARKS: Record<Step['state'], { glyph: string; color?: string }> = {
  running: { glyph: '●' },
  ok: { glyph: '✓', color: 'success' },
  failed: { glyph: '✕', color: 'error' },
}

// No gap that the eye sees. The app takes a gap of 0 for none given, and then
// puts eight pixels of its own above a Box that holds a Button.
const TOUCHING = 0.001

// A row of a Box's height is one line of the app's text: twenty pixels.
const rowsOf = (pixels: number): number => pixels / 20

// A column of its width is one digit of that text: eight pixels, or a little over.
const columnsOf = (pixels: number): number => pixels / 8

/**
 * The picture of each walk under way. It moves by itself: another one put in its
 * place, for one more token counted, would make the cat jump. Whatever takes the
 * map off the panel forgets them: a picture put up anew starts from its beginning.
 */
let underWay = new WeakMap<Walk, { mark: string } & ReturnType<typeof walkerOf>>()
export const forgetWalks = (): void => {
  underWay = new WeakMap()
}

/** As tall as a thought may be, by the lines of its detail; a shorter one hangs at its foot. */
const THOUGHT = { 1: 46, 2: 64 }
/** The part of it that its heading has, and all of one with nothing more to say. */
const HEADING = 26
const PUFFS = { width: 16, height: 12 }

/** From this size on a signboard has room for the island's work too. */
const ROOMY = 0.95

/** From this size on a thought of three lines clears the sign of the island above. */
const LOFTY = 0.97

/** From so many columns on the switches share their rows, for the map to stand higher. */
const SPACIOUS = 80

/** The work an island's sign names beside it; the other two speak for themselves. */
const WORK_OF: Partial<Record<Place, Pose>> = {
  library: 'reading',
  forge: 'writing',
  arena: 'typing',
  harbour: 'browsing',
}

const lasted = (ms: number, words: Words): string => {
  const seconds = Math.max(0, Math.round(ms / 1000))

  return words.lasted(Math.floor(seconds / 60), seconds % 60)
}

/** What was done, by kind: `Read 5 · Run 3`. */
const tallyOf = (activity: Activity, words: Words): string =>
  Object.entries(activity.counts)
    .sort(([, a], [, b]) => b - a)
    .map(([kind, count]) => `${words.poses[kind as Pose].noun} ${count}`)
    .join(' · ')

/**
 * What a cat used since the person's latest message. The engine's own count goes
 * on from one message to the next, so it serves only where no turn was noted.
 */
export const spentBy = ({ member, activity }: Pick<Card, 'member' | 'activity'>) =>
  activity && !activity.isLoose ? activity.spent : member.spent

const costOf = ({
  member,
  activity,
}: Pick<Card, 'member' | 'activity'>, words: Words): string => {
  const spent = spentBy({ member, activity })

  return [
    activity?.phase === 'done' && lasted(activity.endedAt - activity.startedAt, words),
    spent && words.tokens(short(totalOf(spent))),
  ]
    .filter(Boolean)
    .join(' · ')
}

const percent = (share: number): number => Math.round(share * 100)

/** The color of what is left: calm, then a warning, then an alarm. */
const levelOf = (share: number): string =>
  share > 0.25 ? '#6E9BE8' : share > 0.1 ? ALARMS.asking! : ALARMS.failed!

/**
 * When a limit is full again, by the clock on the wall: the panel is drawn
 * only when something changes, so a countdown would stand still and lie.
 */
const resetOf = (at: number, now: number, words: Words): string => {
  if (at <= now) {
    return words.hasReset
  }

  const then = new Date(at)
  const time = `${then.getHours()}:${String(then.getMinutes()).padStart(2, '0')}`

  return then.toDateString() === new Date(now).toDateString()
    ? words.resetsAt(time)
    : words.resetsAt(time, then)
}

/** What the switch's row says of Antigravity, in a few words. */
export const stateOf = ({ antigravity }: Office, words: Words): string => {
  const { isOn, jobs, quota } = antigravity

  if (!isOn) {
    return words.off
  }

  if (jobs > 0) {
    return words.jobsUnderWay(jobs)
  }

  // Until agy has told anything it may not be there, or not signed in.
  if (!quota) {
    return words.on
  }

  const left = Math.min(quota.fiveHour, quota.weekly)

  if (percent(left) === 0) {
    return words.nothingLeft
  }

  return left <= 0.1 ? words.runningLow : words.ready
}

const fileUrl = (path: string): string =>
  `file:///${encodeURI(path.replaceAll('\\', '/').replace(/^\//, ''))
    .replaceAll('&', '%26')
    .replaceAll('?', '%3F')
    .replaceAll('#', '%23')
    .replaceAll('(', '%28')
    .replaceAll(')', '%29')}`

/** Words as they are, with no sign in them read as Markdown: `__init__.py` is no bold `init`. */
const plainly = (text: string): string => text.replace(/[\\`*_~[\]<>&|$]/g, '\\$&')

const nameOf = (path: string): string => path.split(/[\\/]/).at(-1) ?? path

const linksOf = (paths: string[]): string =>
  paths.map(path => `- [${plainly(nameOf(path))}](${fileUrl(path)})`).join('\n')

export const drawAnswer = (
  { Box, Text, Button, Markdown }: Ui,
  { language, member, activity, answer, onBack }: Page,
  Svg?: SvgTag,
): RenderElement => {
  const words = WORDS[language]
  const { coat } = catOf(member.type)
  const pose: Pose = answer.isSuccess ? 'done' : 'failed'
  const tone = ALARMS[pose] ?? coat
  const cost = costOf({ member, activity }, words)
  forgetWalks()

  return (
    <Box flexDirection="column" gap="md">
      <Box>
        <Button key="back" label={`‹ ${words.backToOffice}`} onPress={onBack} />
      </Box>
      <Box gap="md" alignItems="center">
        {Svg && (
          <Box flexShrink={0} minWidth={columnsOf(97)} minHeight={rowsOf(72)}>
            <Svg
              source={sceneOf(member.type, pose, tone)}
              alt={`${member.name} ${words.poses[pose].doing}`}
              width={97}
              height={72}
            />
          </Box>
        )}
        <Box flexDirection="column" flexGrow={1} flexShrink={1} minWidth={0}>
          <Text weight="semibold" wrap="truncate-end" maxLines={2}>
            {member.description || member.name}
          </Text>
          <Text size="caption" dimColor wrap="truncate-end">
            {member.detail}
          </Text>
          <Text size="footnote" weight="medium" color={colorOf(pose)}>
            {words.poses[pose].doing}
          </Text>
          {cost !== '' && (
            <Text size="caption" dimColor tabular wrap="truncate-end">
              {cost}
            </Text>
          )}
        </Box>
      </Box>
      {answer.images.length > 0 && (
        <Markdown text={`**${words.pictures}**\n\n${linksOf(answer.images)}`} />
      )}
      {answer.files.length > 0 && (
        <Markdown text={`**${words.files}**\n\n${linksOf(answer.files)}`} />
      )}
      <Markdown text={answer.text || words.noAnswer} />
    </Box>
  )
}

/** What a step was done to; an MCP step names its tool as well. */
const detailOfStep = ({ gear, tool, detail }: Step): string =>
  gear?.kind === 'mcp'
    ? [shortName(tool), detail].filter(Boolean).join(' · ')
    : (gear?.name ?? detail)

/** What a step is called: by its server or its tool, where its kind says too little. */
const nounOfStep = (step: Step, words: Words): string => {
  const pose = poseOfStep(step)

  return step.gear?.kind === 'mcp'
    ? step.gear.name
    : pose === 'tinkering'
      ? shortName(step.tool)
      : words.poses[pose].noun
}

type Thought = { title: string; detail: string }

/** What goes on in a cat's head: the step it is at, or else what it was sent to do. */
const thoughtOf = (
  { member, activity, pose }: Card,
  words: Words,
): Thought | undefined => {
  if (needsLook(pose)) {
    return { title: words.poses[pose].doing, detail: '' }
  }

  if (!isBusy({ pose })) {
    return undefined
  }

  const step = activity?.steps.findLast(({ state }) => state === 'running')

  return step
    ? { title: nounOfStep(step, words), detail: detailOfStep(step) }
    : { title: words.poses[pose].doing, detail: member.description }
}

const isBusy = ({ pose }: Pick<Card, 'pose'>): boolean =>
  pose !== 'idle' && !isFinished(pose)

export const drawOffice = (
  { Box, Text, Button, Progress, Select }: Ui,
  office: Office,
  Svg?: SvgTag,
): RenderElement => {
  const { lead, team, resting, earlier, antigravity, teamMode, now, map } = office
  const words = WORDS[office.language]

  const stepRow = (step: Step, accent: string) => {
    const mark = MARKS[step.state]
    return (
      <Box key={step.id} gap="xs" alignItems="center">
        <Box flexShrink={0}>
          <Text size="caption" color={mark.color ?? accent}>
            {mark.glyph}
          </Text>
        </Box>
        <Box flexShrink={0}>
          <Text size="caption" weight="medium">
            {nounOfStep(step, words)}
          </Text>
        </Box>
        <Box flexGrow={1} flexShrink={1} minWidth={0}>
          <Text
            size="caption"
            dimColor={step.state !== 'running'}
            wrap="truncate-end"
          >
            {detailOfStep(step)}
          </Text>
        </Box>
      </Box>
    )
  }

  /** The cats with nothing to do, asleep side by side until work wakes them. */
  const bedroom = (types: string[]) => (
    <Box flexWrap="wrap" gap="sm">
      {types.map(type => {
        const { coat } = catOf(type)
        const { name, duty } = words.cats[tradeOf(type)]
        const isOff = type === ANTIGRAVITY && !isOn

        return (
          <Box key={`rest-${type}`} flexDirection="column" width={Svg ? 10 : 20}>
            {Svg && (
              <Box flexShrink={0} minHeight={rowsOf(59)}>
                <Svg
                  source={sceneOf(type, 'idle', coat)}
                  alt={`${name} ${words.poses.idle.doing}`}
                  width={80}
                  height={59}
                />
              </Box>
            )}
            <Text size="caption" weight="medium" wrap="truncate-end">
              {name}
            </Text>
            <Text size="caption" dimColor wrap="truncate-end">
              {isOff ? words.off : duty}
            </Text>
          </Box>
        )
      })}
    </Box>
  )

  /** The skills and MCP servers of the turn, laid out on the desk. */
  const shelf = (gears: Log['gears']) => {
    const inOrder = [
      ...gears.filter(one => one.kind === 'skill'),
      ...gears.filter(one => one.kind === 'mcp'),
    ]

    return (
      <Box flexWrap="wrap" gap="xs" alignItems="center">
        {inOrder.slice(0, MAX_GEARS).map(one => (
          <Box
            key={`${one.kind}-${one.name}`}
            alignItems="center"
            gap="xs"
            paddingX="xs"
            paddingY={0}
            borderStyle="round"
            borderColor={`${colorOfGear(one)}80`}
            backgroundColor={`${colorOfGear(one)}1A`}
          >
            {Svg && (
              <Box flexShrink={0} minWidth={columnsOf(18)} minHeight={rowsOf(18)}>
                <Svg
                  source={iconOf(one)}
                  alt={one.kind === 'skill' ? words.skill : 'MCP'}
                  width={18}
                  height={18}
                />
              </Box>
            )}
            <Text size="caption" weight="medium" tabular wrap="truncate-end">
              {one.count > 1 ? `${one.name} ×${one.count}` : one.name}
            </Text>
          </Box>
        ))}
        {inOrder.length > MAX_GEARS && (
          <Text size="caption" dimColor tabular>
            {`+${inOrder.length - MAX_GEARS}`}
          </Text>
        )}
      </Box>
    )
  }

  const progress = (total: number, coat: string) =>
    Svg ? (
      <Box justifyContent="space-between" alignItems="center" gap="sm">
        <Box flexShrink={0} minWidth={columnsOf(154)} minHeight={rowsOf(18)}>
          <Svg source={trailOf(coat)} alt={words.working} width={154} height={18} />
        </Box>
        <Text size="caption" dimColor tabular wrap="truncate-end">
          {words.progress(total)}
        </Text>
      </Box>
    ) : (
      <Progress
        label={words.working}
        valueText={words.steps(total)}
        color={coat}
      />
    )

  /** What a cat has used so far, its digits rolling up as it works. */
  const counter = (spent: Spent, countedFrom = 0) => {
    const total = totalOf(spent)
    const { source, width } = meterOf(countedFrom, total)

    return Svg ? (
      <Box gap="xs" alignItems="center">
        <Box flexShrink={0} minWidth={columnsOf(width)} minHeight={rowsOf(18)}>
          <Svg source={source} alt={words.tokens(`${total}`)} width={width} height={18} />
        </Box>
        <Text size="caption" dimColor wrap="truncate-end">
          {words.tokenUnit}
        </Text>
      </Box>
    ) : (
      <Text size="caption" dimColor tabular wrap="truncate-end">
        {words.tokens(total.toLocaleString('en-US'))}
      </Text>
    )
  }

  /** What a finished round came to. */
  const bill = ({ member, activity, teamSpent }: Card) => {
    const spent = spentBy({ member, activity })

    return (
      <Box flexDirection="column">
        <Box justifyContent="space-between" gap="sm">
          {spent && (
            <Text size="caption" weight="medium" tabular wrap="truncate-end">
              {words.used(short(totalOf(spent)))}
            </Text>
          )}
          {activity?.phase === 'done' && (
            <Text size="caption" dimColor tabular>
              {lasted(activity.endedAt - activity.startedAt, words)}
            </Text>
          )}
        </Box>
        {spent && (
          <Text size="caption" dimColor tabular wrap="truncate-end">
            {words.split(short(spent.read), short(spent.written), short(spent.reread))}
          </Text>
        )}
        {teamSpent && (
          <Text size="caption" weight="medium" tabular wrap="truncate-end">
            {words.teamUsed(short(totalOf(teamSpent)))}
          </Text>
        )}
      </Box>
    )
  }

  const cardOf = (card: Card) => {
    const { member, activity, pose, isUnfolded, onFold, action } = card
    const { coat } = catOf(member.type)
    const tone = ALARMS[pose] ?? coat
    const isWorking = isBusy(card)
    const gear = isWorking ? gearInHand(activity) : undefined
    const steps = activity?.steps ?? []
    const total = Object.values(activity?.counts ?? {}).reduce((a, b) => a + b, 0)
    const spent = spentBy(card)
    const shown = isWorking
      ? steps.slice(-MAX_LIVE_STEPS)
      : isUnfolded
        ? steps
        : []
    const tally = activity ? tallyOf(activity, words) : ''
    const canFold = !isWorking && steps.length > 0

    return (
      <Box key={member.id} flexDirection="column" gap={TOUCHING}>
        {Svg && (
          <Box
            justifyContent="center"
            alignItems="flex-end"
            flexShrink={0}
            minHeight={rowsOf(20)}
          >
            <Svg source={earsOf(tone, isWorking)} alt=" " width={108} height={20} />
          </Box>
        )}
        <Box
          flexDirection="column"
          gap="sm"
          padding="sm"
          borderStyle="round"
          borderColor={tone}
          backgroundColor={`${tone}14`}
        >
          <Box gap="md" alignItems="center">
            {Svg && (
              <Box flexShrink={0} minWidth={columnsOf(isWorking ? 116 : 97)} minHeight={rowsOf(isWorking ? 86 : 72)}>
                <Svg
                  source={sceneOf(member.type, pose, tone, gear)}
                  alt={`${member.name} ${words.poses[pose].doing}`}
                  width={isWorking ? 116 : 97}
                  height={isWorking ? 86 : 72}
                />
              </Box>
            )}
            <Box flexDirection="column" flexGrow={1} flexShrink={1} minWidth={0}>
              <Text weight="semibold" wrap="truncate-end">
                {member.name}
              </Text>
              <Text size="caption" dimColor wrap="truncate-end" maxLines={3}>
                {member.detail}
              </Text>
              <Text
                size="footnote"
                weight="medium"
                color={colorOf(pose)}
                wrap="truncate-end"
              >
                {gear?.kind === 'mcp' ? words.using(gear.name) : words.poses[pose].doing}
              </Text>
              {isWorking && spent && counter(spent, activity?.countedFrom)}
            </Box>
          </Box>

          {member.description !== '' && (
            <Text size="footnote" wrap="truncate-end" maxLines={2}>
              {member.description}
            </Text>
          )}

          {isWorking && pose !== 'asking' && progress(total, coat)}

          {activity !== undefined &&
            activity.gears.length > 0 &&
            shelf(activity.gears)}

          {tally !== '' && (
            <Text size="caption" dimColor tabular wrap="truncate-end" maxLines={2}>
              {tally}
            </Text>
          )}

          {isFinished(pose) && bill(card)}

          {shown.length > 0 && (
            <Box
              flexDirection="column"
              gap="xs"
              paddingX="sm"
              paddingY="xs"
              borderStyle="round"
              borderColor={LINE}
              backgroundColor={TRAY}
            >
              {total > shown.length && (
                <Text size="caption" dimColor tabular>
                  {words.stepsBefore(total - shown.length)}
                </Text>
              )}
              {shown.map(step => stepRow(step, coat))}
            </Box>
          )}

          {(canFold || action) && (
            <Box gap="sm" justifyContent="flex-end">
              {canFold && (
                <Button
                  key={`fold-${member.id}`}
                  label={isUnfolded ? words.hideSteps : words.showSteps}
                  onPress={onFold}
                />
              )}
              {action && (
                <Button
                  key={action.key}
                  label={action.label}
                  onPress={action.onPress}
                />
              )}
            </Box>
          )}
        </Box>
      </Box>
    )
  }

  /**
   * Lays something over the map, its middle so far across. It hangs in a band of
   * no height, as wide as the map lets it be about that middle: a share of the
   * map is exact where a column of the app's text is not, and what has no height
   * keeps no press from the cats beneath it.
   */
  const hang = (
    key: string,
    across: number,
    top: number,
    child: RenderElement | undefined,
  ) => (
    <Box
      key={key}
      position="absolute"
      top={rowsOf(top)}
      {...(across <= 0.5 ? { left: 0 } : { right: 0 })}
      width={`${Math.round(Math.min(across, 1 - across) * 200)}%`}
      height={0}
      justifyContent="center"
      alignItems="flex-start"
    >
      {child}
    </Box>
  )

  /** A picture that says these words, in a Box that is as large before it is there. */
  const trim = ({ source, width, height }: Trim, says: string) =>
    Svg && (
      <Box flexShrink={0} minHeight={rowsOf(height)}>
        <Svg source={source} alt={says} width={width} height={height} />
      </Box>
    )

  /** A cat's name on its plaque, and under it what it was paid. */
  const plate = (text: string, coat: string, most?: number, count?: string) => (
    <Box flexDirection="column" alignItems="center" gap={TOUCHING}>
      {trim(plaqueOf(text, coat, 13, most), text)}
      {count !== undefined && trim(purseOf(count), count)}
    </Box>
  )

  const cloud = (
    { title, detail }: Thought,
    alarm: string | undefined,
    width: number,
    lines: keyof typeof THOUGHT,
  ) => {
    const inner = Math.max(widthOf(title, 12.5), widthOf(detail, 12))
    const wide = Math.round(Math.min(width, Math.max(54, inner + 22)))
    const isLong = lines > 1 && widthOf(detail, 12) > wide - 18
    const tall = detail === '' ? HEADING : THOUGHT[isLong ? lines : 1]

    return (
      <Box
        width={columnsOf(width)}
        height={rowsOf(THOUGHT[lines])}
        justifyContent="center"
        alignItems="flex-end"
      >
        <Box position="relative" flexShrink={0}>
          {trim(tabletOf(wide, tall, title, 12.5, alarm), title)}
          {detail !== '' && (
            <Box
              position="absolute"
              top={rowsOf(isLong ? HEADING - 7 : HEADING - 5)}
              left={0}
              width="100%"
              paddingX="xs"
              justifyContent="center"
            >
              <Text
                size="caption"
                color="#5B5238"
                // The app counts no lines of a text that is to be cut in one.
                {...(isLong ? { maxLines: lines } : { wrap: 'truncate-end' as const })}
              >
                {detail}
              </Text>
            </Box>
          )}
        </Box>
      </Box>
    )
  }

  /** Whoever stands on an island: a cat with a card, or one asleep. */
  type Islander = { type: string | undefined; card?: Card }

  const islanders: Islander[] = [
    ...[lead, ...team].map(card => ({ type: card.member.type, card })),
    ...resting.map(type => ({ type })),
  ]
  const islandOf = ({ card }: Islander): Place =>
    card ? placeOf(card.pose, card.activity) : 'meadow'

  /** The cats of an island, those that must share a seat together. */
  const herdsOf = (land: Realm, place: Place): Islander[][] =>
    gather(
      islanders.filter(one => islandOf(one) === place),
      land.spots[place],
      ({ type }) => tradeOf(type),
    )

  /** The cards of the cats that stand as one with the cat of this card. */
  const herdOf = (card: Card): Card[] =>
    map === undefined
      ? [card]
      : (herdsOf(mapFor(map.columns).map, placeOf(card.pose, card.activity))
          .map(herd => herd.flatMap(one => one.card ?? []))
          .find(cards => cards.includes(card)) ?? [card])

  /** Shows the first card of these, or puts the shown one back. */
  const press = (cards: Card[]) =>
    map?.onChoose((cards.find(({ member }) => member.id === map.chosen) ?? cards[0]!).member.id)

  const times = (cats: number): string => (cats > 1 ? ` ×${cats}` : '')

  /**
   * On the map a cat goes by its god, so that one sees which it is. A name that
   * Claude gave the agent stands on its card, where there is room for it.
   */
  const godOf = (type: string | undefined): string => words.cats[tradeOf(type)].name

  /** The land, with every cat on the island of the work it is at. */
  const realm = () => {
    if (!Svg || !map) {
      return undefined
    }

    const { map: land, scale } = mapFor(map.columns)
    /** Pixels to one unit of a cat. */
    const size = Math.min(1.1, Math.max(0.85, scale))
    const tall = Math.round(FIGURE.height * size)
    const width = Math.round(land.width * scale)
    const height = Math.round(land.height * scale)
    const lines = land.name === 'wide' && scale >= LOFTY ? 2 : 1
    const places = Object.keys(land.spots) as Place[]

    const portrait = (source: string, alt: string) => (
      <Box flexShrink={0} minHeight={rowsOf(tall)}>
        <Svg
          source={source}
          alt={alt}
          width={Math.round(FIGURE.width * size)}
          height={tall}
        />
      </Box>
    )

    /** One cat, for all of these cards; it looks as the first of them does. */
    const cat = (key: string, cards: Card[], room: number) => {
      const [{ member, activity, pose }] = cards as [Card]
      const tone = ALARMS[pose] ?? catOf(member.type).coat
      const name = godOf(member.type)
      const doing = `${name}${times(cards.length)} ${words.poses[pose].doing}`
      const paid = cards
        .filter(isBusy)
        .reduce((sum, one) => sum + totalOf(spentBy(one) ?? NOTHING), 0)

      return (
        <Button
          key={`cat-${key}`}
          plain
          label={doing}
          onPress={() => press(cards)}
        >
          <Box flexDirection="column" alignItems="center" gap={TOUCHING}>
            {portrait(
              figureOf(
                member.type,
                pose,
                tone,
                cards.some(one => one.member.id === map.chosen),
                isBusy({ pose }) ? gearInHand(activity) : undefined,
                cards.length,
              ),
              doing,
            )}
            {plate(name, tone, room, paid > 0 ? short(paid) : undefined)}
          </Box>
        </Button>
      )
    }

    const sleeper = (type: string, room: number) => {
      const { name } = words.cats[tradeOf(type)]

      return (
        <Box flexDirection="column" alignItems="center" gap={TOUCHING}>
          {portrait(
            figureOf(type, 'idle', catOf(type).coat, false),
            `${name} ${words.poses.idle.doing}`,
          )}
          {plate(name, catOf(type).coat, room)}
        </Box>
      )
    }

    const standing = places.map(place => {
      const cats = herdsOf(land, place).map(herd => {
        const type = herd[0]!.type
        const cards = herd.flatMap(({ card }) => card ?? [])
        // The one longest here gives the seat its key: others come and go.
        const ids = cards
          .toSorted((one, other) => one.member.startTime - other.member.startTime)
          .map(({ member }) => member.id)
        const key = ids[0] ?? `rest-${type}`

        return {
          key,
          type,
          card: cards[0],
          cards,
          among: ids.slice(1),
          drawn: (room: number) =>
            cards.length > 0 ? cat(key, cards, room) : sleeper(type!, room),
        }
      })
      const spot = land.spots[place]
      const seats = seatsOf(spot, cats.length)
      // Plaques side by side may touch, not lap; a cat alone in its row has all of it.
      const roomAt = (seat: number): number => {
        const isAlone = seats.filter(at => isBeside(at, seats[seat]!)).length === 1

        return Math.round(spot.pitch * scale * (isAlone ? spot.perRow : 1))
      }
      // Whoever calls for the person has a seat before all others.
      const calls = ({ card }: (typeof cats)[number]) => card !== undefined && needsLook(card.pose)
      const inOrder = lineUp(spot, cats.filter(calls), cats.filter(one => !calls(one)))

      const seated = seats.map((at, one) => ({ ...inOrder[one]!, at, room: roomAt(one) }))
      // Below the plaque and the purse of the cats in front.
      const below = place !== 'meadow' ? 42 : land.name === 'wide' ? 28 : 24
      const moreAt = Math.max(...seats.map(({ y }) => y)) * scale + below

      return {
        place,
        /** Those with no seat; only cats at work are ever too many. */
        left: cats.filter(one => !inOrder.includes(one)).flatMap(({ cards }) => cards),
        /** Where that is told; on the sign itself where it would lie over it. */
        moreAt: moreAt + PLATE > spot.sign * scale - SIGN_LOW ? undefined : moreAt,
        seated,
      }
    })

    /** Tells of those with no seat, and shows the card of one after the other. */
    const more = (left: Card[], child: RenderElement | undefined) => {
      const at = left.findIndex(({ member }) => member.id === map.chosen)

      return (
        <Button
          key={`more-${left[0]!.member.id}`}
          plain
          label={words.andMore(left.length)}
          onPress={() =>
            left.length > 1 ? map.onTurn(left[(at + 1) % left.length]!.member.id) : press(left)
          }
        >
          {child}
        </Button>
      )
    }

    const [door] = seatsOf(land.spots.hall, 1)
    const standers = map.onSeat(
      land,
      standing.flatMap(({ place, seated }) =>
        seated.map(({ key, type, card, among, at }) => ({
          key,
          kind: tradeOf(type),
          at: { place, ...at },
          ...(among.length > 0 && { among }),
          // The one that hands out the work sends a new cat on its way.
          ...(card && door && { enters: { place: 'hall' as const, ...door } }),
        })),
      ),
    )
    type Seated = (typeof standing)[number]['seated'][number]
    const isThere = ({ key }: Seated) => standers[key]?.walk === undefined
    /** At work where it stands: it has its aura, and its island its sight. */
    const isStill = (one: Seated) => one.card !== undefined && isBusy(one.card) && isThere(one)
    /** Just home from work. One that only moves over for another is not welcomed again. */
    const isBack = ({ key, card }: Seated) => {
      const cameAt = standers[key]?.cameAt

      return card !== undefined && isFinished(card.pose) && cameAt !== undefined && now >= cameAt && now - cameAt < WELCOME
    }
    const lit = new Set(standing.filter(({ seated }) => seated.some(isStill)).map(({ place }) => place))
    /** An effect about a point of the map, so many pixels wide, as far as the map goes. */
    const light = (key: string, effect: Effect, x: number, y: number, wide: number, times?: number) => {
      const left = Math.max(0, x - wide / 2)
      const right = Math.min(width, x + wide / 2)
      const top = Math.max(0, y - wide / 2)
      const share = (at: number, middle: number) => (at - middle) / wide + 0.5
      const part = { left: share(left, x), right: share(right, x), top: share(top, y) }

      return hang(
        key,
        (left + right) / 2 / width,
        top,
        trim(
          {
            source: effectOf(effect, times, part),
            width: Math.round(right - left),
            height: Math.round(y + wide / 2 - top),
          },
          ' ',
        ),
      )
    }
    const pixels = ({ x, y }: { x: number; y: number }) => ({ x: x * scale, y: y * scale })

    /** A cat on its way can be pressed too: work may be over before it is there. */
    const walker = (key: string, type: string | undefined, cards: Card[]) => {
      const [card] = cards
      const walk = standers[key]?.walk

      if (walk === undefined) {
        return undefined
      }

      const name = `${godOf(type)}${times(cards.length)}`
      const errand = card && thoughtOf(card, words)?.title
      // New words have it drawn anew, which may make it stumble: only a call is worth that.
      const mark = `${key} ${name} ${scale} ${card && needsLook(card.pose) ? errand : ''}`
      const before = underWay.get(walk)
      const drawn =
        before?.mark === mark
          ? before
          : {
              mark,
              ...walkerOf(
                type,
                name,
                { ...walk, way: walk.way.map(pixels) },
                size,
                now - walk.startedAt,
                width,
                errand,
              ),
            }
      underWay.set(walk, drawn)
      const picture = (
        <Box flexShrink={0} minHeight={rowsOf(drawn.height)}>
          <Svg source={drawn.source} alt={name} width={drawn.width} height={drawn.height} />
        </Box>
      )

      return hang(
        `walk-${key}`,
        (drawn.x + drawn.width / 2) / width,
        drawn.y,
        card ? (
          <Button
            key={`cat-${key}`}
            plain
            label={`${name} ${words.poses[card.pose].doing}`}
            onPress={() => press(cards)}
          >
            {picture}
          </Button>
        ) : (
          picture
        ),
      )
    }

    const [sheet, ...lower] = landOf(land).map(({ top, height: tall, source }) => ({
      top: top * scale,
      picture: (
        <Box minHeight={rowsOf(tall * scale)}>
          <Svg source={source} alt={top === 0 ? words.title : ' '} width={width} height={tall * scale} />
        </Box>
      ),
    }))

    return (
      <Box justifyContent="center">
        <Box flexShrink={0} position="relative" alignItems="flex-start" minHeight={rowsOf(height)}>
          {sheet?.picture}
          {lower.map(({ top, picture }) => hang(`land-${top}`, 0.5, top, picture))}
          {standing.map(({ place, left, moreAt }) => {
            const { x, sign, board } = land.spots[place]
            const isMore = left.length > 0 && moreAt === undefined
            const work = WORK_OF[place]
            const says = isMore
              ? `${words.places[place]} +${left.length}`
              : land.name === 'wide' && scale >= ROOMY && work
                ? `${words.places[place]} · ${words.poses[work].noun}`
                : words.places[place]
            const written = trim(signOf(says, Math.round(board * scale - 10), lit.has(place)), says)

            return hang(
              `sign-${place}`,
              x / land.width,
              // A little low on the board, which is painted on the rock: paws hold its edge.
              sign * scale - SIGN_LOW,
              isMore ? more(left, written) : written,
            )
          })}
          {standing.flatMap(({ place, seated }) => {
            const { x, y, grass } = land.spots[place]

            return [
              ...((place === 'meadow' ? lit.size > 0 : lit.has(place)) ? SIGHTS[place] : []).map((sight, one) =>
                light(
                  `sight-${place}-${one}`,
                  sight.effect,
                  (x + sight.x * grass) * scale,
                  (y + sight.y * grass) * scale,
                  sight.wide * grass * scale,
                ),
              ),
              ...seated.filter(isStill).map(({ key, type, at }) => {
                const { effect, feet } = catOf(type).aura
                const wide = AURA * size

                return light(`aura-${key}`, effect, at.x * scale, at.y * scale + (0.5 - feet) * wide, wide)
              }),
              // Home from work it holds up its weapon, and that flares as petals fall. If the
              // work failed, it rains.
              ...seated.filter(isBack).flatMap(({ key, type, card, at }) => {
                // By the homecoming: another cat of its kind that joins it gives the seat its name.
                const home = `${standers[key]!.cameAt}-${Math.round(at.x)}-${Math.round(at.y)}`

                if (card!.pose === 'failed') {
                  return [light(`rain-${home}`, 'rain', at.x * scale, (at.y - 34) * scale, SHOWER * size, 6)]
                }

                const { effect, weapon } = catOf(type).aura

                return [
                  light(`petals-${home}`, 'petals', at.x * scale, (at.y - 30) * scale, SHOWER * size, 3),
                  light(
                    `flare-${home}`,
                    effect,
                    at.x * scale + (weapon.x - FIGURE.width / 2) * size,
                    at.y * scale + (weapon.y - FEET) * size,
                    FLARE * size,
                    3,
                  ),
                ]
              }),
            ]
          })}
          {/* Under those who stand, so that none of them is out of reach. */}
          {standing.flatMap(({ seated }) =>
            seated.map(({ key, type, cards }) => walker(key, type, cards)),
          )}
          {standing.flatMap(({ place, seated }) => {
            const thinkers = seated.flatMap(({ key, card, at }) => {
              const thought = card && thoughtOf(card, words)

              return card && thought && standers[key]?.walk === undefined
                ? [{ key, at, thought, alarm: ALARMS[card.pose], tone: ALARMS[card.pose] ?? catOf(card.member.type).coat }]
                : []
            })
            const clouds = thoughtsOf(land, land.spots[place], thinkers.map(({ at }) => at))

            return thinkers.flatMap(({ key, at, thought, alarm, tone }, one) => {
              const { x, width: wide } = clouds[one]!
              const head = at.y * scale - FEET * size + 2
              // Over the ears of the one furthest back, so that none hangs in another's face.
              const over =
                Math.min(...seated.filter(other => isBeside(other.at, at)).map(other => other.at.y)) *
                  scale -
                FEET * size +
                2

              return [
                hang(
                  `thought-${key}`,
                  x / land.width,
                  Math.max(0, over - PUFFS.height - THOUGHT[lines]),
                  cloud(thought, alarm, wide * scale, lines),
                ),
                hang(
                  `puffs-${key}`,
                  at.x / land.width,
                  head - PUFFS.height,
                  <Box flexShrink={0} minHeight={rowsOf(PUFFS.height)}>
                    <Svg source={puffsOf(tone)} alt=" " width={PUFFS.width} height={PUFFS.height} />
                  </Box>,
                ),
              ]
            })
          })}
          {standing.flatMap(({ place, left, moreAt, seated }) => [
            ...seated
              .filter(({ key }) => standers[key]?.walk === undefined)
              // Those in front hide a little of those behind.
              .toSorted((one, other) => one.at.y - other.at.y)
              .map(({ key, at, room, drawn }) =>
                hang(
                  `seat-${key}`,
                  at.x / land.width,
                  at.y * scale - FEET * size,
                  drawn(room),
                ),
              ),
            left.length > 0 &&
              moreAt !== undefined &&
              hang(
                `more-${place}`,
                land.spots[place].x / land.width,
                moreAt,
                more(left, plate(words.andMore(left.length), LINE)),
              ),
          ])}
        </Box>
      </Box>
    )
  }

  const levelRow = (label: string, share: number, resetsAt?: number) => (
    <Box flexDirection="column">
      <Box justifyContent="space-between" gap="xs">
        <Box gap="xs" flexShrink={0}>
          <Text size="caption" dimColor>
            {label}
          </Text>
          <Text size="caption" tabular weight="medium">
            {`${percent(share)}%`}
          </Text>
        </Box>
        {resetsAt !== undefined && (
          <Text size="caption" dimColor tabular wrap="truncate-end">
            {resetOf(resetsAt, now, words)}
          </Text>
        )}
      </Box>
      {Svg && (
        <Box width="100%" height={0.3} backgroundColor={LINE}>
          <Box
            width={`${percent(share)}%`}
            height={0.3}
            backgroundColor={levelOf(share)}
          />
        </Box>
      )}
    </Box>
  )

  type Switch = {
    key: string
    title: string
    state: string
    isOn: boolean
    label: string
    onFlip: () => unknown
  }

  const flipper = (row: Switch) => (
    <Box flexShrink={0}>
      <Button key={row.key} plain label={row.label} onPress={row.onFlip}>
        {Svg && (
          <Svg source={switchOf(row.isOn)} alt={row.label} width={42} height={24} />
        )}
      </Button>
    </Box>
  )

  const switchRow = (row: Switch, beside?: RenderElement | false) => (
    <Box justifyContent="space-between" alignItems="center" gap="sm">
      <Box flexDirection="column" flexGrow={1} flexShrink={1} minWidth={0}>
        <Text weight="semibold" dimColor={!row.isOn} wrap="truncate-end">
          {row.title}
        </Text>
        <Text size="caption" dimColor tabular wrap="truncate-end">
          {row.state}
        </Text>
      </Box>
      {beside}
      {flipper(row)}
    </Box>
  )

  const { isOn, quota, inquiry, onReadQuota, paintsAgainAt, onFlip, models, pick, onPick } =
    antigravity
  const everyone = [lead, ...team]
  const isMap = map?.isOn === true && Svg !== undefined

  if (map?.isOn === false) {
    forgetWalks()
  }

  // Beside the cards the count stands under the team's own heading.
  const counted = isMap ? everyone : team
  const calling = counted.filter(({ pose }) => needsLook(pose)).length
  const busy = counted.filter(card => isBusy(card) && !needsLook(card.pose)).length
  const asleep = resting.length + counted.filter(({ pose }) => pose === 'idle').length
  const headcount = [
    busy > 0 && words.atWork(busy),
    asleep > 0 && words.asleep(asleep),
  ]
    .filter(Boolean)
    .join(' · ')

  const picked = everyone.find(({ member }) => member.id === map?.chosen)

  /** Turns over the cards of cats that stand as one, one job at a time. */
  const turner = (card: Card) => {
    const herd = herdOf(card)
    const at = herd.indexOf(card)
    const turn = (by: number) =>
      map?.onTurn(herd[(at + by + herd.length) % herd.length]!.member.id)

    return herd.length > 1 ? (
      <Box justifyContent="space-between" alignItems="center" gap="sm">
        <Button key="job-before" label={words.jobBefore} onPress={() => turn(-1)} />
        <Text size="caption" weight="medium" tabular>
          {`${godOf(card.member.type)} · ${words.job(at + 1, herd.length)}`}
        </Text>
        <Button key="job-after" label={words.jobAfter} onPress={() => turn(1)} />
      </Box>
    ) : undefined
  }

  const tallyOfTeam = (
    <Box gap="xs">
      {calling > 0 && (
        <Text size="caption" weight="semibold" color="warning" tabular>
          {words.needsLook(calling)}
        </Text>
      )}
      {headcount !== '' && (
        <Text size="caption" dimColor tabular>
          {calling > 0 ? `· ${headcount}` : headcount}
        </Text>
      )}
    </Box>
  )

  const isSpacious = isMap && map.columns >= SPACIOUS
  const modelPicker = isOn && models.length > 0 && (
    <Select
      key="model"
      label={words.model}
      value={pick}
      options={[
        { value: '', label: words.automatic },
        ...models.map(({ id, label }) => ({ value: id, label })),
      ]}
      onSelect={onPick}
    />
  )
  const levels = isOn && quota && [
    levelRow(words.fiveHours, quota.fiveHour, quota.fiveHourResetsAt),
    levelRow(words.week, quota.weekly, quota.weeklyResetsAt),
  ]
  const antigravitySwitch: Switch = {
    key: 'switch',
    title: ANTIGRAVITY,
    state: stateOf(office, words),
    isOn,
    label: isOn ? words.turnOff : words.turnOn,
    onFlip,
  }
  const teamSwitch: Switch = {
    key: 'team-mode',
    title: words.teamMode,
    state: teamMode.isOn ? words.teamModeOn : words.teamModeOff,
    isOn: teamMode.isOn,
    label: teamMode.isOn ? words.turnTeamOff : words.turnTeamOn,
    onFlip: teamMode.onFlip,
  }
  const frameOf = (isLit: boolean) =>
    ({
      paddingX: 'sm',
      borderStyle: 'round',
      borderColor: isLit ? '#F29CAB' : LINE,
      backgroundColor: isLit ? '#F29CAB14' : PANEL,
    }) as const
  const viewButton = map && Svg && (
    <Button
      key="view"
      label={isMap ? words.showCards : words.showMap}
      onPress={map.onFlip}
    />
  )

  return (
    <Box flexDirection="column" gap="md">
      <Box flexDirection="column" gap="xs" paddingY="xs" {...frameOf(isOn)}>
        {switchRow(antigravitySwitch, isSpacious && modelPicker)}
        {!isSpacious && modelPicker}
        {isSpacious && levels ? (
          <Box gap="md">
            {levels.map(level => (
              <Box flexDirection="column" flexGrow={1} flexShrink={1} width="50%" minWidth={0}>
                {level}
              </Box>
            ))}
          </Box>
        ) : (
          levels
        )}
        {isOn && !quota && inquiry !== 'none' && (
          <Box justifyContent="space-between" alignItems="center" gap="xs">
            <Text size="caption" dimColor wrap="truncate-end">
              {inquiry === 'failed' ? words.quotaUnread : words.readingQuota}
            </Text>
            {inquiry === 'failed' && (
              <Button key="read-quota" label={words.readAgain} onPress={onReadQuota} />
            )}
          </Box>
        )}
        {isOn && paintsAgainAt !== undefined && (
          <Box justifyContent="space-between" gap="xs">
            <Box gap="xs" flexShrink={0}>
              <Text size="caption" dimColor>
                {words.painting}
              </Text>
              <Text size="caption" weight="semibold" color={ALARMS.failed!}>
                {words.usedUp}
              </Text>
            </Box>
            <Text size="caption" dimColor tabular wrap="truncate-end">
              {resetOf(paintsAgainAt, now, words)}
            </Text>
          </Box>
        )}
      </Box>

      {isSpacious ? (
        <Box justifyContent="space-between" alignItems="center" gap="sm">
          <Box alignItems="center" gap="sm" minWidth={0} paddingY={0} {...frameOf(teamMode.isOn)}>
            <Box flexShrink={0}>
              <Text size="caption" weight="semibold" dimColor={!teamMode.isOn}>
                {teamSwitch.title}
              </Text>
            </Box>
            <Text size="caption" dimColor wrap="truncate-end">
              {teamSwitch.state}
            </Text>
            {flipper(teamSwitch)}
          </Box>
          <Box alignItems="center" gap="sm" flexShrink={0}>
            {tallyOfTeam}
            {viewButton}
          </Box>
        </Box>
      ) : (
        <Box flexDirection="column" paddingY="xs" {...frameOf(teamMode.isOn)}>
          {switchRow(teamSwitch)}
        </Box>
      )}

      {!isSpacious && viewButton && (
        <Box justifyContent="space-between" alignItems="center" gap="sm">
          {isMap ? tallyOfTeam : <Text> </Text>}
          {viewButton}
        </Box>
      )}

      {isMap && realm()}
      {/* The map says it all; a card comes only when its cat is pressed. */}
      {isMap ? picked && turner(picked) : undefined}
      {isMap ? picked && cardOf(picked) : cardOf(lead)}

      {!isMap && (
        <Box justifyContent="space-between" gap="sm">
          <Text size="footnote" weight="semibold">
            {words.team}
          </Text>
          {tallyOfTeam}
        </Box>
      )}

      {!isMap && team.slice(0, MAX_CARDS).map(cardOf)}
      {!isMap && team.length > MAX_CARDS && (
        <Text size="caption" dimColor>
          {words.andMore(team.length - MAX_CARDS)}
        </Text>
      )}

      {!isMap && resting.length > 0 && bedroom(resting)}

      <Box
        flexWrap="wrap"
        justifyContent="space-between"
        alignItems="center"
        gap="sm"
      >
        {earlier.cards.length > 0 && (
          <Button
            key="earlier"
            label={
              earlier.isOpen
                ? words.hideEarlier
                : words.showEarlier(earlier.cards.length)
            }
            onPress={earlier.onToggle}
          />
        )}
        <Select
          key="language"
          label={words.language}
          value={office.language}
          options={LANGUAGES}
          onSelect={picked => office.onLanguage(languageOf(picked))}
        />
      </Box>
      {earlier.isOpen && earlier.cards.slice(0, MAX_CARDS).map(cardOf)}
      {earlier.isOpen && earlier.cards.length > MAX_CARDS && (
        <Text size="caption" dimColor>
          {words.andMore(earlier.cards.length - MAX_CARDS)}
        </Text>
      )}
    </Box>
  )
}
