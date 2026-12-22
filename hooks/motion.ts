// Where the crab and the whip are at any moment, as plain numbers. A press while
// a scene still plays needs that: the next scene picks up from the very pose and
// speed the last one had, so nothing jumps back to a start.

import type { Blow, Body, Game, Rope, Stance } from '../types'
import { planFrom } from './idle'
import type { Plan, Span } from './idle'

export const CRIT_EVERY = 5
export const CRAB_X = 70
/** The hanging whip's sway, and one twirl, which starts and ends at the sway's start. */
export const SWAY_MS = 1800
export const TWIRL_MS = SWAY_MS
/** How long the whip takes from any pose into its sway. */
export const EASE_IN_MS = 360

export const isKo = (blow: Blow) => blow.deed !== 'coffee' && blow.hp === 0
export const isCrit = (blow: Blow) => blow.combo > 0 && blow.combo % CRIT_EVERY === 0

/** How long after the press a deed lands. Quick ones skip most of the wind-up. */
export const landsAfter = (blow: Pick<Blow, 'deed' | 'combo'>) => {
  if (blow.deed === 'coffee') return 320
  if (blow.combo <= 1) return 210

  return blow.combo % CRIT_EVERY === 0 ? 150 : 100
}

// ---- the crab: a body on springs, kicked by each blow

export const STILL: Body = { x: 0, y: 0, r: 0, s: 0, vx: 0, vy: 0, vr: 0, vs: 0, isDown: false }

const STEP = 1 / 240
const GRAVITY = 520
const FLOP = { x: 8, r: 180 }

const clamp = (low: number, value: number, high: number) => Math.min(high, Math.max(low, value))
/** The speed that carries the crab from where it is up to `height`, and no higher. */
const liftTo = (body: Body, height: number) => -Math.sqrt(2 * GRAVITY * Math.max(0, height + body.y))

export type Stroke = 'over' | 'under' | 'side'
const STROKES: readonly Stroke[] = ['under', 'over', 'side', 'over', 'under', 'side']
/** Which way a lash comes in: never the same way twice running. */
export const strokeOf = (blow: Blow): Stroke =>
  isCrit(blow) || blow.combo <= 1 ? 'over' : STROKES[(blow.combo - 2) % STROKES.length]!

/** What a deed does to the crab as it lands. */
const kick = (body: Body, blow: Blow): Body => {
  if (blow.deed === 'coffee') return { ...body, vy: liftTo(body, 4), vs: body.vs + 3 }

  if (isKo(blow)) {
    return { ...body, isDown: true, vx: 70, vy: liftTo(body, 8), vr: 260, vs: -9 }
  }

  if (isCrit(blow)) {
    return { ...body, r: body.r - 360, vx: 80, vy: liftTo(body, 8), vr: 420, vs: -10 }
  }

  const height = 4 + Math.min(blow.combo, 6) * 0.5
  if (blow.deed === 'slipper') {
    return { ...body, vx: Math.min(body.vx + 75, 95), vy: liftTo(body, height), vr: body.vr + 150, vs: body.vs - 7 }
  }

  switch (strokeOf(blow)) {
    // Down on its head: pressed flat, and hardly off the ground.
    case 'over':
      return { ...body, vx: Math.min(body.vx + 55, 85), vy: liftTo(body, height * 0.7), vr: body.vr + 130, vs: body.vs + 7 }
    // From below: up it goes, tipped back.
    case 'under':
      return { ...body, vx: Math.min(body.vx + 35, 75), vy: liftTo(body, height + 2), vr: body.vr - 170, vs: body.vs - 7 }
    // Straight on: shoved along.
    case 'side':
      return { ...body, vx: Math.min(body.vx + 80, 100), vy: liftTo(body, height * 0.5), vr: body.vr + 80, vs: body.vs - 8 }
  }
}

const step = (b: Body): Body => {
  const home = b.isDown ? FLOP : { x: 0, r: 0 }
  const vx = b.vx + (-70 * (b.x - home.x) - 12 * b.vx) * STEP
  const vr = b.vr + (-95 * (b.r - home.r) - 14 * b.vr) * STEP
  const vs = b.vs + (-620 * b.s - 20 * b.vs) * STEP
  const vy = b.vy + GRAVITY * STEP
  const next = {
    ...b,
    vx, vr, vs, vy,
    x: clamp(-6, b.x + vx * STEP, 13),
    r: b.r + vr * STEP,
    s: clamp(-0.32, b.s + vs * STEP, 0.4),
    y: b.y + vy * STEP,
  }
  if (next.y < 0) return next

  // Down again: a hard landing flattens it and bounces, a soft one ends there.
  return { ...next, y: 0, vy: vy > 60 ? -vy * 0.3 : 0, vs: vy > 30 ? vs + vy * 0.05 : vs }
}

/** A deed still to land, `at` milliseconds from now. */
type Due = { at: number; blow: Blow }

/** The crab `ms` from now, and every `every` until then. */
export const runBody = (from: Body, due: readonly Due[], ms: number, every = ms) => {
  const poses: Body[] = [from]
  let body = from
  let landed = 0
  const line = [...due].sort((a, b) => a.at - b.at)
  const steps = Math.round(ms / 1000 / STEP)
  const stride = Math.max(1, Math.round(every / 1000 / STEP))

  for (let i = 1; i <= steps; i += 1) {
    for (; landed < line.length && line[landed]!.at <= i * STEP * 1000; landed += 1) {
      body = kick(body, line[landed]!.blow)
    }
    body = step(body)
    if (i % stride === 0) poses.push(body)
  }

  return { body, poses }
}

// ---- the whip: a cubic curve from the hand to the tip, through a few key poses

type Key = { at: number; rope: Rope }

const HANG: Rope = [20, 19, 33, 18, 20, 33, 40, 29]
const HUNG: Rope = [20, 20, 30, 21, 26, 33, 34, 29]

const mix = (a: Rope, b: Rope, share: (point: number) => number): Rope =>
  a.map((v, i) => v + (b[i]! - v) * share(i >> 1))
const smooth = (t: number) => {
  const u = clamp(0, t, 1)

  return u * u * (3 - 2 * u)
}

/** The hanging whip, the tip a little behind the hand. */
export const swayAt = (clock: number): Rope => {
  const phase = ((clock % SWAY_MS) / SWAY_MS) * Math.PI * 2

  return mix(HANG, HUNG, point => (1 - Math.cos(phase - point * 0.35)) / 2)
}

/** The whip whirled three times overhead, out of its sway and back into it. */
export const twirlAt = (ms: number): Rope => {
  const share = smooth(ms / 380) * smooth((TWIRL_MS - ms) / 480)
  const turn = (ms / TWIRL_MS) * Math.PI * 2 * 3
  const on = (reach: number, lag: number) => [
    26 + Math.cos(turn - lag) * reach,
    10 + Math.sin(turn - lag) * reach * 0.6,
  ]

  return mix(swayAt(ms), [20, 18, ...on(7, 1.6), ...on(13, 0.8), ...on(12, 0)], () => share)
}

const STROKE_KEYS: Record<Stroke, readonly [raised: Rope, coming: Rope, hit: Rope, through: Rope, spent: Rope]> = {
  over: [
    [19, 14, 13, 1, 20, 1, 27, 3], [22, 13, 20, 1, 38, 1, 50, 6], [26, 15, 34, 4, 50, 7, 62, 17],
    [28, 18, 40, 14, 47, 29, 60, 27], [26, 19, 35, 22, 38, 32, 50, 29],
  ],
  under: [
    [18, 20, 14, 27, 20, 32, 30, 30], [22, 20, 28, 30, 40, 33, 51, 28], [26, 18, 38, 26, 50, 26, 62, 19],
    [28, 14, 40, 11, 50, 1, 60, 3], [25, 14, 33, 3, 44, 5, 50, 14],
  ],
  side: [
    [16, 17, 10, 8, 22, 5, 27, 15], [21, 17, 22, 9, 38, 11, 50, 17], [27, 17, 38, 16, 50, 17, 63, 18],
    [26, 17, 36, 22, 46, 13, 58, 22], [24, 18, 34, 20, 40, 27, 50, 28],
  ],
}

/** The poses a deed takes the whip through, from the press on. */
const keysOf = (blow: Blow, aim: Body): Key[] => {
  const hit = landsAfter(blow)
  if (blow.deed === 'coffee') {
    return [{ at: 170, rope: [25, 19, 34, 22, 25, 33, 38, 30] }]
  }
  if (blow.deed === 'slipper') {
    // The hand throws; the whip in it only trails along.
    return [
      { at: hit * 0.4, rope: [16, 14, 12, 21, 18, 31, 25, 28] },
      { at: hit * 0.85, rope: [28, 16, 23, 22, 19, 28, 13, 27] },
      { at: hit + 130, rope: [26, 19, 31, 28, 25, 32, 17, 29] },
    ]
  }

  // At the moment of the blow the tip is where the crab is, however it is thrown about.
  const aimed = (rope: Rope) =>
    rope.map((v, i) => v + (i % 2 === 0 ? aim.x : aim.y * 0.8) * [0, 0.25, 0.7, 1][i >> 1]!)
  const [raised, coming, struck, through, spent] = STROKE_KEYS[strokeOf(blow)]
  const windup: Key[] =
    blow.combo <= 1
      ? [{ at: hit * 0.45, rope: [18, 17, 12, 1, 3, 3, 4, 15] }, { at: hit * 0.68, rope: raised }]
      : [{ at: hit * 0.45, rope: raised }]

  return [
    ...windup,
    { at: hit * 0.8, rope: coming },
    { at: hit, rope: aimed(struck) },
    { at: hit + 70, rope: through },
    { at: hit + 190, rope: spent },
  ]
}

export type Track = { keys: readonly Key[]; speed: Rope; end: number }

/** The whip's way through this scene and back into its sway, from the pose it began in. */
export const trackOf = (game: Game): Track => {
  const { from, since } = game
  const start: Key = { at: 0, rope: from.rope }
  const blow = game.isPlaying ? game.blows.at(-1) : undefined
  if (blow === undefined) {
    return { keys: [start, { at: EASE_IN_MS, rope: swayAt(since + EASE_IN_MS) }], speed: from.speed, end: EASE_IN_MS }
  }

  const aim = runBody(from.body, dueIn(game), landsAfter(blow)).body
  const keys = keysOf(blow, { ...aim, x: clamp(0, aim.x, 10) })
  const end = keys.at(-1)!.at + EASE_IN_MS

  return { keys: [start, ...keys, { at: end, rope: swayAt(since + end) }], speed: from.speed, end }
}

/** The whip `ms` into its track: a smooth curve through the keys that never overshoots one. */
export const ropeOn = ({ keys, speed }: Track, ms: number): Rope => {
  const last = keys.length - 1
  const i = clamp(0, keys.findIndex(key => key.at > ms) - 1, last - 1)
  const [a, b] = [keys[i]!, keys[i + 1]!]
  const span = b.at - a.at
  const t = clamp(0, (ms - a.at) / span, 1)
  const slope = (n: number, k: number) =>
    (keys[n + 1]!.rope[k]! - keys[n]!.rope[k]!) / (keys[n + 1]!.at - keys[n]!.at)
  const tangent = (n: number, k: number) => {
    if (n === last) return 0
    if (n === 0) return clamp(-3 * Math.abs(slope(0, k)) - 0.05, speed[k]!, 3 * Math.abs(slope(0, k)) + 0.05)
    const [before, next] = [slope(n - 1, k), slope(n, k)]

    return before * next <= 0 ? 0 : (2 * before * next) / (before + next)
  }

  return a.rope.map((from, k) => {
    const to = b.rope[k]!
    const [t2, t3] = [t * t, t * t * t]

    return (
      (2 * t3 - 3 * t2 + 1) * from +
      (t3 - 2 * t2 + t) * span * tangent(i, k) +
      (3 * t2 - 2 * t3) * to +
      (t3 - t2) * span * tangent(i + 1, k)
    )
  })
}

// ---- between deeds

export const planOf = ({ seed, turn, hp, mood, since }: Game): Plan => {
  const plan = planFrom(seed + turn * 7919, mood, hp <= 3)
  // A twirl waits for the sway to come round, so that one runs into the other.
  const twirl = plan.twirl.map(([at]) => {
    const start = Math.ceil((since + at) / SWAY_MS) * SWAY_MS - since

    return [start, start + TWIRL_MS] as const
  })

  return { ...plan, twirl: twirl.filter(([at], i) => i === 0 || at > twirl[i - 1]![1]) }
}

/** How far along its walk the crab is, `share` of the way through it. */
export const strollAt = (share: number) => 12 * smooth(share / 0.4) * smooth((0.96 - share) / 0.4)
export const danceAt = (ms: number) => Math.sin((ms / 640) * Math.PI * 2)
export const hopAt = (share: number) => -4 * Math.abs(Math.sin(share * Math.PI * 2)) * (1 - share * 0.4)

const during = (spans: readonly Span[], ms: number) => spans.find(([from, to]) => ms >= from && ms < to)

/** How the crab has moved itself by then, on top of what it was thrown. */
const actingAt = (plan: Plan, ms: number) => {
  const [stroll, dance, hop] = [during(plan.stroll, ms), during(plan.whistle, ms), during(plan.startle, ms)]

  return {
    x: stroll ? strollAt((ms - stroll[0]) / (stroll[1] - stroll[0])) : dance ? danceAt(ms - dance[0]) : 0,
    y: hop ? hopAt((ms - hop[0]) / (hop[1] - hop[0])) : 0,
  }
}

/** The acts that put something in the crab's claws or over its head. */
export const PROPPED = ['type', 'think', 'idea', 'search', 'page', 'watch'] as const

/** The deeds yet to land as this scene begins. */
export const dueIn = (game: Game): Due[] =>
  game.isPlaying
    ? game.blows.map(blow => ({ at: blow.at + landsAfter(blow) - game.since, blow })).filter(one => one.at > 0)
    : []

export const REST: Stance = { body: STILL, rope: [...HANG], speed: HANG.map(() => 0), prop: null }

/** How things stand at `now`, for the next scene to begin from. */
export const stanceAt = (game: Game, now: number): Stance => {
  // Nothing moves on longer than this without the scene being drawn anew.
  const ms = clamp(0, now - game.since, 600_000)
  const track = trackOf(game)
  const plan = game.isPlaying ? undefined : planOf(game)
  const rope = (at: number) => {
    const twirl = plan && during(plan.twirl, at)
    if (at < track.end) return ropeOn(track, at)

    return twirl ? twirlAt(at - twirl[0]) : swayAt(game.since + at)
  }
  const { body } = runBody(game.from.body, dueIn(game), Math.min(ms, 3000))
  const own = plan ? actingAt(plan, ms) : { x: 0, y: 0 }
  const [here, before] = [rope(ms), rope(Math.max(0, ms - 8))]

  return {
    body: { ...body, x: body.x + own.x, y: Math.min(0, body.y + own.y) },
    rope: here.map(v => Math.round(v * 100) / 100),
    speed: here.map((v, i) => (ms < 8 ? game.from.speed[i]! : (v - before[i]!) / 8)),
    prop: (plan && PROPPED.find(act => during(plan[act], ms))) ?? null,
  }
}
