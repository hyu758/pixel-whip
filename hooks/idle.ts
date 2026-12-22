// What the crab and the hand get up to between deeds. An SVG can't choose at
// random as it plays, so a minute of small acts is drawn up from a seed: the
// same seed gives the same minute, a new one a new order and new timing.

export type Span = readonly [from: number, to: number]

const CRAB_ACTS = {
  lookLeft: 1100,
  lookRight: 1100,
  type: 4200,
  think: 2600,
  whistle: 3200,
  stroll: 4400,
  wave: 1500,
  sleep: 4600,
  // Someone with a whip runs the crab down; it flees, tires, and takes the lash.
  chase: 7000,
} as const
type CrabAct = keyof typeof CRAB_ACTS

const FRESH: readonly CrabAct[] = [
  'lookLeft', 'lookRight', 'type', 'type', 'think', 'whistle', 'stroll', 'wave', 'sleep', 'chase', 'chase',
]
const TIRED: readonly CrabAct[] = ['lookLeft', 'think', 'type', 'sleep', 'sleep', 'chase']

export type Plan = Record<CrabAct, Span[]> & {
  blink: Span[]
  /** The start on waking from a sleep. */
  startle: Span[]
  twirl: Span[]
}

const LENGTH_MS = 60_000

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

export const planFrom = (seed: number, isTired: boolean): Plan => {
  const random = randomFrom(seed)
  const between = (low: number, high: number) => Math.round(low + random() * (high - low))
  const plan: Plan = {
    lookLeft: [], lookRight: [], type: [], think: [], whistle: [], stroll: [], wave: [],
    sleep: [], chase: [], blink: [], startle: [], twirl: [],
  }

  // Acts are dealt like cards, so that each comes up before any comes again.
  let deck: CrabAct[] = []
  let last: CrabAct | undefined
  for (let at = between(500, 1800); at < LENGTH_MS; ) {
    if (deck.length === 0) deck = [...(isTired ? TIRED : FRESH)]
    const others = deck.filter(act => act !== last)
    const act = (others.length > 0 ? others : deck)[Math.floor(random() * (others.length || deck.length))]!
    deck.splice(deck.indexOf(act), 1)
    last = act

    const end = at + Math.round(CRAB_ACTS[act] * (0.8 + random() * 0.5))
    plan[act].push([at, end])
    if (act === 'sleep') plan.startle.push([end, end + 420])
    at = end + between(700, 2600)
  }

  for (let at = between(600, 2500); at < LENGTH_MS; at += between(1400, 4600)) {
    plan.blink.push([at, at + 130])
    if (random() < 0.25) plan.blink.push([at + 260, at + 390])
  }

  // Wide awake as it starts from a sleep.
  plan.blink = plan.blink.filter(([from, to]) => !plan.startle.some(one => from < one[1] && to > one[0]))

  for (let at = between(2500, 7000); at < LENGTH_MS; ) {
    const end = at + between(900, 2000)
    plan.twirl.push([at, end])
    at = end + between(4500, 11_000)
  }

  return plan
}
