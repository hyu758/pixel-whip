// What the crab and the hand get up to between deeds. An SVG can't choose at
// random as it plays, so two minutes of small acts are drawn up from a seed: the
// same seed gives the same acts, a new one a new order and new timing.

import type { Mood } from '../types'

export type Span = readonly [from: number, to: number]

/** Each act, and about how long it takes in milliseconds. */
const ACTS = {
  lookLeft: 1100,
  lookRight: 1100,
  type: 4200,
  think: 2600,
  idea: 1500,
  search: 4200,
  page: 3800,
  watch: 6000,
  whistle: 3200,
  stroll: 4400,
  wave: 1500,
  sleep: 4600,
  // Someone with a whip runs the crab down; it flees, tires, and takes the lash.
  chase: 7000,
} as const
export type Act = keyof typeof ACTS

// What each mood deals from: an act listed twice comes up twice as often.
const DECKS: Record<Mood, readonly Act[]> = {
  think: ['think', 'think', 'think', 'lookLeft', 'lookRight', 'idea', 'stroll', 'whistle', 'wave', 'sleep', 'chase', 'chase'],
  read: ['search', 'page'],
  edit: ['type', 'type', 'type', 'think'],
  run: ['watch', 'watch', 'watch', 'lookLeft'],
}
/** What a crab low on health does in place of thinking hard. */
const TIRED: readonly Act[] = ['think', 'lookLeft', 'sleep', 'chase']
/** Moods with one thing to do, begun at once and with hardly a break. */
const BUSY: readonly Mood[] = ['read', 'edit', 'run']

export type Plan = Record<Act, Span[]> & {
  blink: Span[]
  /** The start on waking from a sleep. */
  startle: Span[]
  twirl: Span[]
}

const PLAN_MS = 120_000

/** Numbers from 0 up to 1, the same run of them for the same seed. */
export const randomFrom = (seed: number) => {
  let state = seed >>> 0

  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)

    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const planFrom = (seed: number, mood: Mood, isTired: boolean): Plan => {
  const random = randomFrom(seed)
  const between = (low: number, high: number) => Math.round(low + random() * (high - low))
  const plan: Plan = {
    lookLeft: [], lookRight: [], type: [], think: [], idea: [], search: [], page: [], watch: [],
    whistle: [], stroll: [], wave: [], sleep: [], chase: [],
    blink: [], startle: [], twirl: [],
  }
  const isBusy = BUSY.includes(mood)
  const cards = isTired && mood === 'think' ? TIRED : DECKS[mood]

  // Acts are dealt like cards, so that each comes up before any comes again.
  let deck: Act[] = []
  let last: Act | undefined
  for (let at = isBusy ? 60 : between(500, 1800); at < PLAN_MS; ) {
    if (deck.length === 0) deck = [...cards]
    // A busy mood opens with its own act, the first of its deck.
    const others = last === undefined && isBusy ? [cards[0]!] : deck.filter(act => act !== last)
    const from = others.length > 0 ? others : deck
    const act = from[Math.floor(random() * from.length)]!
    deck.splice(deck.indexOf(act), 1)
    last = act

    const end = at + Math.round(ACTS[act] * (0.8 + random() * 0.5))
    plan[act].push([at, end])
    if (act === 'sleep') plan.startle.push([end, end + 420])
    at = end + (isBusy ? between(250, 700) : between(700, 2600))
  }

  for (let at = between(600, 2500); at < PLAN_MS; at += between(1400, 4600)) {
    plan.blink.push([at, at + 130])
    if (random() < 0.25) plan.blink.push([at + 260, at + 390])
  }
  // Wide awake as it starts from a sleep.
  plan.blink = plan.blink.filter(([from, to]) => !plan.startle.some(one => from < one[1] && to > one[0]))

  for (let at = between(2500, 7000); at < PLAN_MS; ) {
    const end = at + between(900, 2000)
    plan.twirl.push([at, end])
    at = end + between(4500, 11_000)
  }

  return plan
}
