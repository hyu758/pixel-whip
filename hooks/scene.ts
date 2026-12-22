import type { Blow, Body, Game, Rope, Stance } from '../types'
import type { Span } from './idle'
import {
  CRAB_X,
  STILL,
  SWAY_MS,
  TWIRL_MS,
  danceAt,
  dueIn,
  hopAt,
  isCrit,
  isKo,
  landsAfter,
  planOf,
  ropeOn,
  runBody,

  strollAt,
  swayAt,
  trackOf,
  twirlAt,
} from './motion'

// Draws the whole scene as one SVG string. One SVG unit is one "pixel".
// Nothing is drawn behind it, so its colors have to read on light and dark.
// Everything is timed with CSS, since VS Code shows the SVG as an image. A new
// SVG starts its clock afresh, so what is under way is given a negative delay.

export const WIDTH = 146
export const HEIGHT = 31
export const BOARD_WIDTH = 41
export const BOARD_HEIGHT = 14
export const MAX_HP = 10

const GROUND = 30
// VS Code paints some 30 frames a second, whenever it gets to it: finer steps
// than that keep each of them close to where things really are.
const ROPE_STEP = 1000 / 60
const BODY_STEP = 25

const GLYPHS: Record<string, readonly string[]> = {
  '0': ['111', '101', '101', '101', '111'],
  '1': ['010', '110', '010', '010', '111'],
  '2': ['111', '001', '111', '100', '111'],
  '3': ['111', '001', '111', '001', '111'],
  '4': ['101', '101', '111', '001', '001'],
  '5': ['111', '100', '111', '001', '111'],
  '6': ['111', '100', '111', '101', '111'],
  '7': ['111', '001', '001', '010', '010'],
  '8': ['111', '101', '111', '101', '111'],
  '9': ['111', '101', '111', '001', '111'],
  A: ['010', '101', '111', '101', '101'],
  C: ['111', '100', '100', '100', '111'],
  D: ['110', '101', '101', '101', '110'],
  H: ['101', '101', '111', '101', '101'],
  I: ['111', '010', '010', '010', '111'],
  K: ['101', '101', '110', '101', '101'],
  O: ['111', '101', '101', '101', '111'],
  P: ['111', '101', '111', '100', '100'],
  R: ['110', '101', '110', '101', '101'],
  S: ['111', '100', '111', '001', '111'],
  T: ['111', '010', '010', '010', '010'],
  U: ['101', '101', '101', '101', '111'],
  Z: ['111', '001', '010', '100', '111'],
  X: ['101', '101', '010', '101', '101'],
  '.': ['0', '0', '0', '0', '1'],
  '+': ['000', '010', '111', '010', '000'],
  '-': ['000', '000', '111', '000', '000'],
  '!': ['1', '1', '1', '0', '1'],
  ' ': ['0', '0', '0', '0', '0'],
}
const rect = (x: number, y: number, w: number, h: number, fill: string) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`

const write = (text: string, x: number, y: number, fill: string) => {
  let at = x
  let out = ''

  for (const c of text) {
    const glyph = GLYPHS[c] ?? []
    glyph.forEach((row, dy) =>
      [...row].forEach((bit, dx) => {
        out += bit === '1' ? rect(at + dx, y + dy, 1, 1, fill) : ''
      }),
    )
    at += (glyph[0]?.length ?? 0) + 1
  }

  return out
}

const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;')

/** A chat bubble: its tail points down at the hand, or left at the crab. */
const bubble = (text: string, x: number, y: number, tail: 'down' | 'left', back: string, ink: string) => {
  const w = Math.ceil(text.length * 2.8) + 6

  return (
    rect(x + 1, y, w - 2, 9, back) +
    rect(x, y + 1, w, 7, back) +
    (tail === 'down'
      ? rect(x + 8, y + 9, 3, 1, back) + rect(x + 8, y + 10, 1, 1, back)
      : rect(x - 1, y + 4, 1, 3, back) + rect(x - 2, y + 5, 1, 1, back)) +
    `<text x="${x + w / 2}" y="${y + 6.4}" text-anchor="middle" textLength="${w - 6}" lengthAdjust="spacingAndGlyphs" font-family="Segoe UI,system-ui,sans-serif" font-weight="600" font-size="5.6" fill="${ink}">${escape(text)}</text>`
  )
}

const px = (n: number) => `${Math.round(n * 100) / 100}px`
const percent = (i: number, of: number) => `${Math.round((i / of) * 10_000) / 100}%`

/** Keyframes through `frames`, evenly spread; runs of the same frame are named once or twice. */
const keyframes = (name: string, frames: readonly string[]) =>
  `@keyframes ${name}{` +
  frames
    .map((frame, i) =>
      i > 0 && i < frames.length - 1 && frame === frames[i - 1] && frame === frames[i + 1]
        ? ''
        : `${percent(i, frames.length - 1)}{${frame}}`,
    )
    .join('') +
  '}'

/** The pixels along the whip as path data: the grip, the cord and the tip. */
const pixelsOf = (rope: Rope) => {
  const parts = { grip: '', cord: '', tip: '' }
  const seen = new Set<string>()

  for (let i = 0; i <= 90; i += 1) {
    const t = i / 90
    const u = 1 - t
    const on = (k: 0 | 1) =>
      Math.round(
        u * u * u * rope[k]! + 3 * u * u * t * rope[2 + k]! + 3 * u * t * t * rope[4 + k]! + t * t * t * rope[6 + k]!,
      )
    const [x, y] = [on(0), on(1)]

    if (!seen.has(`${x},${y}`)) {
      seen.add(`${x},${y}`)
      if (t < 0.12) parts.grip += `M${x} ${y}h2v2h-2z`
      else parts[t > 0.9 ? 'tip' : 'cord'] += `M${x} ${y}h1v1h-1z`
    }
  }

  return parts
}

const PARTS = [['cord', '#c98a4b'], ['tip', '#e8b04a'], ['grip', '#7a4a21']] as const

/** One way the whip moves: `at` gives it over `ms`, and `runs` when it does. */
type Move = { name: string; ms: number; step: number; runs: readonly string[]; at: (ms: number) => Rope }

// The sway and the twirl are the same in every scene: worked out once, and kept.
const kept = new Map<string, string>()

const framesOf = ({ name, ms, step, at }: Move) => {
  const ready = kept.get(name)
  if (ready !== undefined) return ready
  const count = Math.ceil(ms / step)
  const ropes = Array.from({ length: count + 1 }, (_, i) => at((i / count) * ms))
  const drawn = ropes.map(pixelsOf)
  const css =
    PARTS.map(([part]) => keyframes(`${name}-${part}`, drawn.map(one => `d:path("${one[part]}")`))).join('') +
    keyframes(
      `${name}-glove`,
      ropes.map(rope => `transform:translate(${px(Math.round(rope[0]!))},${px(Math.round(rope[1]!))})`),
    )
  if (name !== 'lash') kept.set(name, css)

  return css
}

/** The whip and the glove that holds it. Of two moves at once the later one shows. */
const whip = (moves: readonly Move[]) => {
  let css = ''
  const lists: Record<string, string[]> = { cord: [], tip: [], grip: [], glove: [] }

  for (const move of moves) {
    const { name, ms, runs } = move
    if (runs.length === 0) continue
    css += framesOf(move)
    for (const part of Object.keys(lists)) {
      lists[part]!.push(...runs.map(run => `${name}-${part} ${ms}ms ${run} step-end`))
    }
  }

  const still = pixelsOf(moves[0]!.at(0))

  return (
    `<style>${css}</style>` +
    PARTS.map(([part, fill]) => `<path fill="${fill}" d="${still[part]}" style="animation:${lists[part]!.join()}"/>`).join('') +
    `<g style="animation:${lists.glove!.join()}">${GLOVE}</g>`
  )
}

const GLOVE =
  rect(-6, 0, 2, 4, '#5b7fd6') +
  rect(-4, -1, 5, 5, '#d9d3c6') +
  rect(-4, 3, 5, 1, '#a39c8c') +
  rect(0, 0, 1, 1, '#a39c8c')

/** The sway that goes on under everything else, in step from one scene to the next. */
const swaying = (since: number): Move => ({
  name: 'sway',
  ms: SWAY_MS,
  step: 30,
  runs: [`${-(since % SWAY_MS)}ms infinite`],
  at: swayAt,
})

/** The whip's way from where the last scene left it. */
const lashing = (game: Game): Move => {
  const track = trackOf(game)

  return { name: 'lash', ms: track.end, step: ROPE_STEP, runs: ['0ms'], at: ms => ropeOn(track, ms) }
}

/** The air the whip has just cut through, so that a fast lash reads as one sweep. */
const smear = (game: Game, hit: number) => {
  const track = trackOf(game)
  const [from, to] = [hit * 0.72, hit + 45]
  const edge = (ms: number) => {
    const rope = ropeOn(track, Math.max(0, ms))

    return [0.5, 0.65, 0.8, 0.9, 1].map(t => {
      const u = 1 - t
      const on = (k: 0 | 1) =>
        u * u * u * rope[k]! + 3 * u * u * t * rope[2 + k]! + 3 * u * t * t * rope[4 + k]! + t * t * t * rope[6 + k]!

      return `${Math.round(on(0) * 2) / 2} ${Math.round(on(1) * 2) / 2}`
    })
  }
  const count = Math.ceil((to - from) / ROPE_STEP)
  const frames = Array.from({ length: count + 1 }, (_, i) => {
    const ms = from + (i / count) * (to - from)

    return `d:path("M${[...edge(ms), ...edge(Math.max(hit * 0.62, ms - 32)).reverse()].join('L')}z")`
  })

  return (
    `<style>${keyframes('smear', frames)}</style>` +
    `<path fill="#ffdf9a" opacity="0" d="" style="animation:smear ${to - from}ms ${from}ms step-end,haze ${to - from}ms ${from}ms"/>`
  )
}

/** Shows what it holds from `from` to `to` milliseconds, hidden otherwise. */
const during = (from: number, to: number, body: string) =>
  to <= 0
    ? ''
    : `<g opacity="0" style="animation:show ${to - from}ms ${from}ms">${body}</g>`

const body = (fill: string, shade: string) =>
  rect(-8, -13, 16, 10, fill) +
  rect(-10, -9, 2, 3, fill) +
  rect(8, -9, 2, 3, fill) +
  [-7, -4, 2, 5].map(x => rect(x, -3, 2, 3, fill)).join('') +
  rect(-8, -4, 16, 1, shade)

const EYES = rect(-5, -11, 2, 3, '#1f1a17') + rect(3, -11, 2, 3, '#1f1a17')
// "> <"
const HURT =
  [[-6, -12], [-5, -11], [-4, -10], [-5, -9], [-6, -8], [5, -12], [4, -11], [3, -10], [4, -9], [5, -8]]
    .map(([x = 0, y = 0]) => rect(x, y, 1, 1, '#1f1a17'))
    .join('') + rect(-1, -7, 2, 2, '#1f1a17')

const CSS = `
@keyframes show{from,to{opacity:1}}
@keyframes hide{from,to{opacity:0}}
@keyframes haze{0%{opacity:.15}60%{opacity:.5}to{opacity:0}}
@keyframes bob{0%,to{transform:none}50%{transform:translateY(1px)}}
@keyframes in{from{opacity:0;transform:translateY(4px)}}
@keyframes out{to{opacity:0;transform:translateY(4px)}}
@keyframes away{to{opacity:0}}
@keyframes float{0%{opacity:0;transform:none}15%,75%{opacity:1}to{opacity:0;transform:translate(3px,-8px)}}
@keyframes shake{0%,to{transform:none}20%{transform:translate(2px,-1px)}40%{transform:translate(-2px,1px)}60%{transform:translate(1px,1px)}80%{transform:translate(-1px,0)}}
@keyframes fly{from{opacity:1;transform:none}60%{opacity:1}to{opacity:0;transform:translate(var(--x),var(--y))}}
@keyframes rise{0%{opacity:0;transform:translateY(3px)}15%,65%{opacity:1}to{opacity:0;transform:translateY(-7px)}}
@keyframes punch{from{transform:scale(1.5)}}
@keyframes orbit{0%,to{transform:translate(-8px,0)}25%{transform:translate(0,2px)}50%{transform:translate(8px,0)}75%{transform:translate(0,-2px)}}
@keyframes toss{0%{transform:translate(0,0) rotate(0)}50%{transform:translate(calc(var(--x)*.5),calc(var(--y)*.5 - 10px)) rotate(270deg)}to{transform:translate(var(--x),var(--y)) rotate(540deg)}}
@keyframes drop{0%{transform:translate(var(--x),var(--y)) rotate(540deg);animation-timing-function:ease-out}40%{transform:translate(29px,-8px) rotate(360deg);animation-timing-function:ease-in}to{transform:translate(20px,9px) rotate(180deg)}}
@keyframes serve{to{transform:translate(29px,7px)}}
@keyframes drip{0%,60%{opacity:0;transform:none}61%{opacity:1}to{opacity:0;transform:translateY(6px)}}
@keyframes scan{0%,to{transform:none}50%{transform:translateX(-13px)}}
@keyframes glance{0%,to{transform:none}50%{transform:translateX(-4px)}}
@keyframes read{0%{transform:translateX(-1px)}35%{transform:none}65%{transform:translateX(1px)}}
@keyframes fill{from{transform:scaleX(0)}90%,to{transform:none}}
@media (prefers-reduced-motion:reduce){.shake,.flash *{animation:none!important}}`

/** VS Code repaints a picture all the time if any of it moves: the board has no style at all. */
const shell = (inside: string, name: string, width = WIDTH, height = HEIGHT) =>
  `<svg xmlns="http://www.w3.org/2000/svg" id="${name}" width="${width * 3}" height="${height * 3}" viewBox="0 0 ${width} ${height}" shape-rendering="crispEdges">` +
  inside +
  '</svg>'

/** Shows its frames in turn, over and over, each for `ms`. */
const cycle = (frames: readonly string[], ms: number) => {
  const whole = frames.length * ms
  const name = `c${frames.length}`

  return (
    `<style>@keyframes ${name}{0%,${100 / frames.length}%{opacity:1}${100 / frames.length + 0.01}%,to{opacity:0}}</style>` +
    frames
      .map((f, i) => `<g opacity="0" style="animation:${name} ${whole}ms ${i * ms - whole}ms infinite">${f}</g>`)
      .join('')
  )
}

const runs = (name: string, spans: readonly Span[], how = '') =>
  spans.map(([from, to]) => `${name} ${to - from}ms ${from}ms ${how}`).join(',')

/** Shows what it holds in each of the spans, or everywhere but in them. */
const inSpans = (spans: readonly Span[], inside: string) =>
  spans.length === 0 ? '' : `<g opacity="0" style="animation:${runs('show', spans)}">${inside}</g>`
const outOfSpans = (spans: readonly Span[], inside: string) =>
  spans.length === 0 ? inside : `<g style="animation:${runs('hide', spans)}">${inside}</g>`

const SKIN = '#d97757'
const SHADE = '#b85c3e'
const LEGS = [-7, -4, 2, 5].map(x => rect(x, -3, 2, 3, SKIN)).join('')
const TRUNK = rect(-8, -13, 16, 10, SKIN) + rect(-8, -4, 16, 1, SHADE)
const LEFT_ARM = rect(-10, -9, 2, 3, SKIN)
const RIGHT_ARM = rect(8, -9, 2, 3, SKIN)

/** The breath, in step from one scene to the next. */
const bobbing = (inside: string, since: number) =>
  `<g style="animation:bob 1900ms ${-(since % 1900)}ms ease-in-out infinite">${inside}</g>`

/** Shows what it holds from `from` on. */
const afterwards = (from: number, inside: string) =>
  `<g opacity="0" style="animation:show 1ms ${from}ms forwards">${inside}</g>`

const GRAY = '#8b8b8b'
const RED = '#f0443c'
const GOLD = '#f2b632'

const bar = (hp: number) =>
  Array.from({ length: MAX_HP }, (_, i) =>
    rect(
      11 + i * 3,
      0,
      2,
      5,
      i >= hp ? '#7f7f7f55' : hp > 6 ? '#4caf6a' : hp > 3 ? GOLD : RED,
    ),
  ).join('')

/** Health and count, a picture of their own. */
export const boardScene = ({ hp, hits }: Game) =>
  shell(
    write('HP', 0, 0, GRAY) + bar(hp) + write(`HITS ${hits}`, 0, 9, GRAY),
    'board',
    BOARD_WIDTH,
    BOARD_HEIGHT,
  )

const sweat = `<g style="animation:drip 1800ms infinite">${rect(9, -13, 1, 2, '#3f9fee')}</g>`

const CLOSED = rect(-5, -9, 2, 1, '#1f1a17') + rect(3, -9, 2, 1, '#1f1a17')
const eyesAt = (x: number, y: number) => `<g transform="translate(${x} ${y})">${EYES}</g>`

const LAPTOP =
  rect(-6, -8, 12, 7, '#aeb7c2') + rect(-5, -7, 10, 5, '#c9d1da') +
  rect(-1, -6, 2, 2, SKIN) + rect(-7, -1, 14, 1, '#7d8794')
const TAPPING = cycle(
  [rect(-9, -5, 3, 2, SKIN) + rect(6, -3, 3, 2, SKIN), rect(-9, -3, 3, 2, SKIN) + rect(6, -5, 3, 2, SKIN)],
  130,
)
const NOTE = rect(1, 0, 1, 4, '#7c6fe0') + rect(2, 0, 2, 1, '#7c6fe0') + rect(-1, 3, 2, 2, '#7c6fe0')
const WAVING = cycle(
  [9, 11].map(x => rect(8, -9, 3, 2, SKIN) + rect(x, -14, 2, 6, SKIN)),
  170,
)
const STEPS = cycle(
  [
    [-7, 2].map(x => rect(x, -3, 2, 3, SKIN)).join('') + [-4, 5].map(x => rect(x, -3, 2, 2, SKIN)).join(''),
    [-7, 2].map(x => rect(x, -3, 2, 2, SKIN)).join('') + [-4, 5].map(x => rect(x, -3, 2, 3, SKIN)).join(''),
  ],
  140,
)

/** Rises and fades, over and over: notes, a sleeper's Z, bits of code. */
const floating = (x: number, y: number, ms: number, delay: number, inside: string) =>
  `<g transform="translate(${x} ${y})"><g opacity="0" style="animation:float ${ms}ms ${delay}ms infinite">${inside}</g></g>`

// A glass to read with, a page to turn, a bar to watch, a bulb for an idea.
const GLASS =
  rect(1, 0, 4, 1, GRAY) + rect(1, 5, 4, 1, GRAY) + rect(0, 1, 1, 4, GRAY) + rect(5, 1, 1, 4, GRAY) +
  rect(1, 1, 4, 4, '#bfe3ff88') + rect(2, 2, 1, 1, '#ffffff') + rect(5, 5, 2, 2, '#7a4a21') + rect(7, 7, 2, 2, '#7a4a21')
// An open book held up in both hands, its spine in the middle.
const BOOK =
  rect(-9, -8, 18, 6, '#8a4b3a') +
  rect(-8, -8, 8, 5, '#efe8d6') + rect(0, -8, 8, 5, '#f8f3e6') +
  rect(-1, -8, 1, 5, '#d3c9b2') + rect(0, -8, 1, 5, '#e2d9c4') +
  [-7, -5].map((y, i) => rect(-7, y, 5 - i, 1, '#a39a86') + rect(2, y, 5 - i, 1, '#a39a86')).join('') +
  rect(-10, -6, 2, 3, SKIN) + rect(8, -6, 2, 3, SKIN)

/** A page on its way over: how far it reaches from the spine, left of it below 0. */
const leaf = (reach: number) => {
  const width = Math.abs(reach)
  const lift = Math.round((8 - width) / 2)

  return Array.from({ length: width }, (_, i) => {
    const x = reach > 0 ? i : -1 - i
    const rise = Math.round((lift * (i + 1)) / width)
    const isEdge = i === width - 1

    return rect(x, -8 - rise, 1, 5 + Math.round(rise / 2), isEdge ? '#b5ab95' : reach > 0 ? '#ffffff' : '#e4dcc8')
  }).join('')
}
const LEAVES = [7, 5, 3, 1, -1, -3, -5, -7].map(leaf)
const LEAF_MS = 70

/** When each page is turned: after a read of it, and never cut short. */
const turnsIn = (spans: readonly Span[]) =>
  spans.flatMap(([from, to]) => {
    const turns: number[] = []
    for (let at = from + 1100; at + LEAVES.length * LEAF_MS + 300 < to; at += 1900) turns.push(at)

    return turns
  })

const PROGRESS =
  rect(12, -16, 17, 7, '#4b515b') + rect(13, -15, 15, 5, '#23272e') +
  `<g style="transform-origin:14px 0;animation:fill 2600ms infinite">${rect(14, -14, 13, 3, '#4caf6a')}</g>`
const BULB = rect(-2, -21, 4, 3, '#ffd84d') + rect(-1, -18, 2, 1, '#ffd84d') + rect(-1, -17, 2, 1, GRAY) +
  rect(-5, -20, 2, 1, GOLD) + rect(3, -20, 2, 1, GOLD)
const DOTS = cycle(
  [1, 2, 3].map(n => Array.from({ length: n }, (_, i) => rect(-4 + i * 3, -17, 2, 2, GRAY)).join('')),
  380,
)
const letterZ = write('Z', 0, 0, GRAY)

const PROPS: Record<NonNullable<Stance['prop']>, string> = {
  type:
    LAPTOP + TAPPING +
    [-6, -1, 4].map((x, i) => floating(x, -15, 900, -300 * i, rect(0, 0, 2, 1, '#4caf6a'))).join(''),
  think: DOTS,
  idea: BULB,
  search: `<g style="animation:scan 2100ms ease-in-out infinite"><g transform="translate(5 -9)">${GLASS}</g></g>`,
  page: BOOK,
  watch: PROGRESS,
}

/** Brings a prop out at the start of each span, and puts it away at its end. */
const prop = (spans: readonly Span[], inside: string) =>
  spans.length === 0
    ? ''
    : inSpans(
        spans,
        `<g style="animation:${spans.map(([from, to]) => `in 200ms ${from}ms ease-out,out 150ms ${to - 150}ms ease-in`).join()}">${inside}</g>`,
      )

/** What the last scene had out, put away. */
const leaving = ({ from }: Game) =>
  from.prop === null
    ? ''
    : `<g opacity="0" style="animation:show 160ms"><g style="animation:out 160ms ease-in both">${PROPS[from.prop]}</g></g>`

const poseOf = ({ x, y, r, s }: Body) => {
  // Turned over in the air it would dip below the ground at its corners.
  const lift = Math.abs(Math.sin((r * Math.PI) / 180)) * 3.5

  return `transform:translate(${px(x)},${px(y - lift)}) scale(${(1 + s).toFixed(3)},${(1 - s).toFixed(3)}) translate(0,-6.5px) rotate(${r.toFixed(1)}deg) translate(0,6.5px)`
}

/** The crab thrown about for `ms`, from the pose and speed the last scene left it with. */
const thrown = (game: Game, ms: number, inside: string) => {
  const due = dueIn(game)
  if (due.length === 0 && JSON.stringify(game.from.body) === JSON.stringify(STILL)) return inside
  const { poses, body } = runBody(game.from.body, due, ms, BODY_STEP)

  return (
    `<style>${keyframes('thrown', poses.map(poseOf))}</style>` +
    `<g style="animation:thrown ${ms}ms linear${body.isDown ? ' forwards' : ''}">${inside}</g>`
  )
}

/** The scene between deeds: the crab acts out its mood, in an order the seed decides. */
export const idleScene = (game: Game) => {
  const { seed, turn, hp, mood, since } = game
  const isTired = hp <= 3
  const plan = planOf(game)
  const { lookLeft, lookRight, type, think, idea, search, page, watch } = plan
  const { whistle, stroll, wave, sleep, blink, startle, twirl } = plan
  const happy = [...whistle, ...wave, ...idea]
  const faces = [
    ...lookLeft, ...lookRight, ...type, ...page, ...think, ...search, ...watch, ...happy, ...stroll, ...sleep,
  ]

  const face =
    outOfSpans(faces, outOfSpans(blink, EYES) + inSpans(blink, CLOSED)) +
    inSpans([...lookLeft, ...stroll], eyesAt(-2, 0)) +
    inSpans([...lookRight, ...watch], eyesAt(2, 0)) +
    inSpans(type, eyesAt(0, -1)) +
    inSpans(page, `<g style="animation:read 1000ms steps(1) infinite">${EYES}</g>`) +
    inSpans(think, eyesAt(1, -1)) +
    inSpans(search, `<g style="animation:glance 2100ms ease-in-out infinite">${eyesAt(2, 0)}</g>`) +
    inSpans(happy, HAPPY) +
    inSpans(sleep, CLOSED)

  const beside =
    (['think', 'idea', 'search', 'watch', 'type'] as const).map(act => prop(plan[act], PROPS[act])).join('') +
    inSpans(whistle, floating(11, -16, 1300, 0, NOTE) + floating(-13, -14, 1300, -650, NOTE)) +
    inSpans(sleep, floating(9, -19, 1700, 0, letterZ) + floating(12, -15, 1700, -850, letterZ)) +
    inSpans(startle, write('!', 0, -21, RED))

  const crabActing =
    outOfSpans(stroll, LEGS) + inSpans(stroll, STEPS) +
    bobbing(
      TRUNK +
        outOfSpans([...type, ...page], LEFT_ARM) +
        outOfSpans([...type, ...page, ...wave], RIGHT_ARM) +
        inSpans(wave, WAVING) +
        face +
        prop(page, PROPS.page) +
        LEAVES.map((one, i) =>
          inSpans(turnsIn(page).map(at => [at + i * LEAF_MS, at + (i + 1) * LEAF_MS] as const), one),
        ).join('') +
        // A long command makes for a nervous wait.
        (isTired ? sweat : mood === 'run' ? afterwards(12_000, sweat) : ''),
      since,
    ) +
    beside +
    leaving(game)

  // Each span of an act that moves the crab starts its own run of the move.
  const along = (name: string, at: (share: number) => string, steps: number) =>
    keyframes(name, Array.from({ length: steps + 1 }, (_, i) => `transform:${at(i / steps)}`))
  const moved = [
    ...stroll.map(span => runs('stroll', [span], 'linear')),
    ...startle.map(span => runs('hop', [span], 'linear')),
    ...whistle.map(([from, to]) => `dance 640ms ${from}ms linear ${Math.floor((to - from) / 640)}`),
  ].join(',')

  return shell(
    `<style>${CSS}` +
      along('stroll', share => `translateX(${px(strollAt(share))})`, 30) +
      along('hop', share => `translateY(${px(hopAt(share))})`, 16) +
      along('dance', share => `translateX(${px(danceAt(share * 640))})`, 12) +
      '</style>' +
      `<g transform="translate(${CRAB_X} ${GROUND})"><g style="animation:${moved || 'none'}">${thrown(game, 1400, crabActing)}</g></g>` +
      whip([
        swaying(since),
        { name: 'twirl', ms: TWIRL_MS, step: 20, runs: twirl.map(([at]) => `${at}ms`), at: twirlAt },
        lashing(game),
      ]),
    `idle-${mood}-${seed}-${turn}-${since}`,
  )
}

const HEART =
  rect(0, 0, 2, 1, RED) + rect(3, 0, 2, 1, RED) + rect(0, 1, 5, 1, RED) + rect(1, 2, 3, 1, RED) + rect(2, 3, 1, 1, RED)
const CUP =
  rect(0, 0, 6, 1, '#6b4226') + rect(0, 1, 6, 5, '#e9e2d4') + rect(6, 2, 2, 1, '#e9e2d4') +
  rect(7, 3, 1, 1, '#e9e2d4') + rect(6, 4, 2, 1, '#e9e2d4') + rect(0, 5, 6, 1, '#b9b09d')
// "^ ^"
const HAPPY =
  [[-6, -9], [-5, -10], [-4, -9], [3, -9], [4, -10], [5, -9]]
    .map(([x = 0, y = 0]) => rect(x, y, 1, 1, '#1f1a17'))
    .join('') + rect(-1, -7, 2, 1, '#1f1a17')
const SLIPPER =
  rect(-5, 0, 10, 2, '#3f8fd0') +
  rect(-5, 2, 10, 1, '#28618f') +
  rect(-1, -2, 4, 1, GOLD) +
  rect(-2, -1, 1, 1, GOLD) +
  rect(3, -1, 1, 1, GOLD)

/** One thing sent off to (x, y) as it fades. */
const flying = (at: number, ms: number, x: number, y: number, inside: string, times = 1) =>
  at + ms * times <= 0
    ? ''
    : `<g opacity="0" style="--x:${x}px;--y:${y}px;animation:fly ${ms}ms ${at}ms cubic-bezier(.2,.7,.4,1) ${times}">${inside}</g>`

/** The slipper's flight to the crab, landing at `hit`, and its tumble to the ground. */
const throwSlipper = (hit: number, takes: number, x: number, y: number) => {
  const flight = takes * 0.75
  if (hit + 560 <= 0) return ''

  return (
    `<g transform="translate(22 14)"><g opacity="0" style="animation:show ${flight + 560}ms ${hit - flight}ms">` +
    `<g style="--x:${px(38 + x)};--y:${px(3 + y)};animation:toss ${flight}ms ${hit - flight}ms linear,drop 420ms ${hit}ms forwards,away 140ms ${hit + 420}ms forwards">${SLIPPER}</g></g></g>`
  )
}

/** A coffee slid over to the crab, gone again at `end`. */
const serveCoffee = (hit: number, takes: number, end: number) => {
  if (end <= 0) return ''
  const start = hit - takes
  const steam = [1, 4].map((x, i) => flying(hit + i * 90, 700, 1, -5, rect(x, -3, 1, 2, '#a9a9a9'), 2)).join('')

  return (
    `<g transform="translate(22 17)"><g opacity="0" style="animation:show ${end - start}ms ${start}ms">` +
    `<g style="animation:in 120ms ${start}ms,away 140ms ${end - 140}ms forwards">` +
    `<g style="animation:serve ${takes}ms ${start}ms cubic-bezier(.3,.1,.3,1) both">${CUP}${steam}</g></g></g></g>`
  )
}

/** The marks one blow leaves: a burst, sparks, and tears once it is one of many. */
const marks = (blow: Blow, hit: number, x: number, y: number) => {
  const isBig = isCrit(blow) || isKo(blow)
  const count = isBig ? 16 : 8
  const sparks = Array.from({ length: count }, (_, i) => {
    const angle = (i / count) * Math.PI * 2 + blow.turn
    const reach = (isBig ? 17 : 11) + ((i * 7 + blow.turn) % 5)
    const size = i % 4 === 0 ? 2 : 1

    return flying(
      hit,
      360 + (i % 3) * 80,
      Math.round(Math.cos(angle) * reach),
      Math.round(Math.sin(angle) * reach * 0.8),
      rect(61, 18, size, size, [GOLD, RED, '#ff8a5c'][i % 3]!),
    )
  }).join('')

  return (
    `<g transform="translate(${Math.round(x)} ${Math.round(y)})">` +
    during(hit, hit + 50, rect(58, 15, 7, 7, '#ffe9a8')) +
    // One of a quick row makes a smaller one, or they would hide the crab for good.
    during(
      hit + 50,
      hit + 120,
      isBig || blow.combo <= 1
        ? rect(60, 10, 3, 17, GOLD) + rect(53, 17, 17, 3, GOLD) + rect(58, 15, 7, 7, '#ffe9a8')
        : rect(61, 13, 1, 11, GOLD) + rect(56, 18, 11, 1, GOLD) + rect(59, 16, 5, 5, '#ffe9a8'),
    ) +
    sparks +
    '</g>'
  )
}

/** Words that stay for a while and then go. Those already up just stay. */
const said = ({ lines, since }: Game) =>
  lines
    .map(({ who, text, from, to }) => {
      const [start, end] = [from - since, to - since]
      if (end <= 0 || end <= start) return ''

      return (
        `<g opacity="0" style="animation:show ${end - start}ms ${start}ms">` +
        `<g style="animation:in 160ms ${start}ms ease-out,away 160ms ${end - 160}ms forwards">` +
        (who === 'hand' ? bubble(text, 2, 4, 'down', '#5b7fd6', '#ffffff') : bubble(text, 91, 13, 'left', '#d97757', '#ffffff')) +
        '</g></g>'
      )
    })
    .join('')

/** The latest deeds, drawn from where the last scene was, each at its own point in time. */
export const deedScene = (game: Game) => {
  const { blows, since, turn } = game
  const timed = blows.map((blow, i) => {
    const next = blows[i + 1]
    const takes = landsAfter(blow)

    return {
      blow,
      takes,
      hit: blow.at + takes - since,
      nextAt: next ? next.at - since : Infinity,
      nextHit: next ? next.at + landsAfter(next) - since : Infinity,
    }
  })
  const last = timed.at(-1)!
  const due = dueIn(game)
  const placeAt = (ms: number) => runBody(game.from.body, due, Math.max(0, ms)).body

  // The faces the deeds put on it, one after the other.
  const hurt: Span[] = []
  const glad: Span[] = []
  for (const { blow, hit, nextHit } of timed) {
    const lasts = blow.deed === 'coffee' ? 1900 : isKo(blow) ? 60_000 : isCrit(blow) ? 1300 : 800
    const spans = blow.deed === 'coffee' ? glad : hurt
    const before = spans.at(-1)
    const end = Math.min(hit + lasts, nextHit)
    if (before && before[1] >= hit) spans[spans.length - 1] = [before[0], end]
    else spans.push([hit, end])
  }

  let effects = ''
  let flashes = ''
  let words = said(game)
  let shaking = ''
  let flashedAt = -Infinity
  for (const { blow, takes, hit, nextAt, nextHit } of timed) {
    if (blow.deed === 'coffee') {
      effects += serveCoffee(hit, takes, Math.min(hit + 1900, nextAt + 160))
      effects += [-12, -3, 7]
        .map((x, i) => `<g transform="translate(${CRAB_X + x} ${GROUND - 20})">${flying(hit + 200 + i * 160, 900, i - 1, -7, HEART)}</g>`)
        .join('')
      words += popping(hit, 900, 84, write(`+${blow.change}`, 0, 0, '#4caf6a'))
      continue
    }

    const isBig = isCrit(blow) || isKo(blow)
    const { x, y } = hit > 0 ? placeAt(hit - 5) : { x: 3, y: -2 }
    if (blow.deed === 'slipper') effects += throwSlipper(hit, takes, x, y)
    if (hit > -560) effects += marks(blow, hit, x, y)
    // Each number makes way for the next.
    words += during(hit, Math.min(hit + 740, nextHit), popping(hit, 740, 84, write(`-${blow.change}`, 0, 0, '#dd9a1c')))
    // Never more than some three flashes a second, however fast the blows.
    if (hit - flashedAt > 340) {
      flashedAt = hit
      flashes += during(hit, hit + 70, body('#ffd27a', '#ffd27a'))
    }
    if (isBig && hit + 320 > 0) shaking = `shake 320ms ${hit}ms`

    if (blow.combo > 1 || isKo(blow)) {
      const label = isKo(blow) ? 'K.O.!' : isCrit(blow) ? `X${blow.combo} CRIT!` : `X${blow.combo}`
      const end = Math.min(hit + (isKo(blow) ? 2300 : 1400), nextHit)
      if (end > 0) {
        words +=
          `<g opacity="0" style="animation:show ${end - hit}ms ${hit}ms"><g transform="translate(101 6)">` +
          `<g style="animation:punch 170ms ${hit}ms ease-out,away 160ms ${hit + (isKo(blow) ? 2140 : 1240)}ms forwards">` +
          `${write(label, -3, -2, isBig ? RED : '#e8743b')}</g></g></g>`
      }
    }
  }

  const dizzyFrom = last.hit + 600
  const dizzy =
    isKo(last.blow) || isCrit(last.blow)
      ? during(
          dizzyFrom,
          isKo(last.blow) ? 60_000 : dizzyFrom + 700,
          `<g transform="translate(${isKo(last.blow) ? 8 : 0} 0)">` +
            [0, -200, -400]
              .map(d => `<g style="animation:orbit 600ms ${d}ms linear infinite">${rect(-1, -17, 2, 2, GOLD)}</g>`)
              .join('') +
            '</g>',
        )
      : ''
  const tears =
    last.blow.combo >= 3 && !isKo(last.blow)
      ? [-7, 6].map((x, i) => flying(last.hit + 100, 420, i ? 5 : -5, 9, rect(x, -8, 1, 2, '#3f9fee'), 2)).join('')
      : ''

  const crab =
    LEGS +
    bobbing(
      TRUNK + LEFT_ARM + RIGHT_ARM +
        outOfSpans([...hurt, ...glad], EYES) +
        inSpans(hurt, HURT) +
        inSpans(glad, HAPPY),
      since,
    ) +
    `<g class="flash">${flashes}</g>` +
    tears

  return shell(
    `<style>${CSS}</style>` +
      `<g class="shake" style="animation:${shaking || 'none'}">` +
      `<g transform="translate(${CRAB_X} ${GROUND})">${thrown(game, 2600, crab)}${leaving(game)}${dizzy}</g>` +
      (last.blow.deed === 'whip' ? smear(game, last.hit) : '') +
      whip([swaying(since), lashing(game)]) +
      effects +
      words +
      '</g>',
    `turn-${turn}`,
  )
}

/** A number that pops up over the crab, rises and fades. */
const popping = (from: number, ms: number, x: number, inside: string) =>
  from + ms <= 0
    ? ''
    : `<g transform="translate(${x} 5)"><g opacity="0" style="animation:rise ${ms}ms ${from}ms ease-out">${inside}</g></g>`
