import type { Game, Mood } from '../types'
import { planFrom, randomFrom } from './idle'
import type { Span } from './idle'
import type { Words } from './lang'

// Draws the whole scene as one SVG string. One SVG unit is one "pixel".
// Nothing is drawn behind it, so its colors have to read on light and dark.
// Everything is timed with CSS, since VS Code shows the SVG as an image.

export const WIDTH = 146
export const HEIGHT = 31
export const BOARD_WIDTH = 41
export const BOARD_HEIGHT = 14
export const CRIT_EVERY = 5
export const MAX_HP = 10

type Point = readonly [number, number]
type Frame = { from: number; to: number; path: readonly [Point, Point, Point, Point] }

const GROUND = 30
const CRAB_X = 70
const HIT_AT = 300
// A lash that follows quickly skips the wind-up, so fast presses still land.
const QUICK_SKIP = 170
// When a coffee reaches the crab.
const SERVED = 420

// Each path is a cubic curve from the hand to the tip of the whip.
const LASH: readonly Frame[] = [
  { from: 0, to: 90, path: [[19, 19], [10, 7], [3, 9], [4, 21]] },
  { from: 90, to: 170, path: [[18, 16], [14, 0], [4, 0], [3, 9]] },
  { from: 170, to: 240, path: [[21, 13], [14, 0], [34, 0], [44, 4]] },
  { from: 240, to: 300, path: [[25, 14], [30, 0], [46, 2], [56, 12]] },
  { from: 300, to: 440, path: [[28, 17], [40, 10], [48, 22], [62, 18]] },
  { from: 440, to: 540, path: [[27, 18], [38, 15], [42, 30], [54, 24]] },
  { from: 540, to: 680, path: [[24, 19], [32, 23], [34, 31], [48, 29]] },
]
// The whip hanging, from one end of its sway to the other.
const REST: readonly Frame['path'][] = [
  [[20, 19], [33, 18], [20, 33], [40, 29]],
  [[20, 19], [32, 19], [22, 33], [38, 29]],
  [[20, 20], [31, 20], [24, 33], [36, 29]],
  [[20, 20], [30, 21], [26, 33], [34, 29]],
]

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

const pick = (list: readonly string[], turn: number) => list[turn % list.length]!

/** Words that pop up, rise a little and fade. */
const pop = (from: number, ms: number, inside: string) =>
  `<g opacity="0" style="animation:rise ${ms}ms ${from}ms steps(14)">${inside}</g>`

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

/** The whip along a cubic curve, the grip and the glove that holds it. */
const whip = ([a, b, c, d]: Frame['path']) => {
  const seen = new Set<string>()
  let out = ''

  for (let i = 0; i <= 90; i += 1) {
    const t = i / 90
    const u = 1 - t
    const on = (k: 0 | 1) =>
      Math.round(
        u * u * u * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t * t * t * d[k],
      )
    const [x, y] = [on(0), on(1)]
    const isGrip = t < 0.12

    if (!seen.has(`${x},${y}`)) {
      seen.add(`${x},${y}`)
      const fill = isGrip ? '#7a4a21' : t > 0.9 ? '#e8b04a' : '#c98a4b'
      const size = isGrip ? 2 : 1
      out += rect(x, y, size, size, fill)
    }
  }

  return out + glove(a)
}

const glove = ([gripX, gripY]: Point) => {
  const [x, y] = [gripX - 3, gripY - 1]

  return (
    rect(x - 3, y + 1, 2, 4, '#5b7fd6') +
    rect(x - 1, y, 5, 5, '#d9d3c6') +
    rect(x - 1, y + 4, 5, 1, '#a39c8c') +
    rect(x + 3, y + 1, 1, 1, '#a39c8c')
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
@keyframes bob{0%,54%{transform:none}55%,to{transform:translateY(1px)}}
@keyframes float{0%{opacity:0;transform:none}15%,75%{opacity:1}to{opacity:0;transform:translate(3px,-8px)}}
@keyframes dance{0%,49%{transform:translateX(-1px)}50%,to{transform:translateX(1px)}}
@keyframes stroll{0%{transform:none}38%,54%{transform:translateX(12px)}94%,to{transform:none}}
@keyframes blink{0%,94%{transform:none}95%,99%{transform:scaleY(.34)}}
@keyframes breathe{0%,55%{transform:none}56%,to{transform:scale(1.03,.93)}}
@keyframes knock{0%{transform:none}12%{transform:translate(5px,0)}35%{transform:translate(8px,-7px)}60%{transform:translate(6px,0)}76%{transform:translate(3px,-3px)}to{transform:none}}
@keyframes launch{0%{transform:none}10%{transform:translate(5px,0)}40%{transform:translate(8px,-12px)}70%{transform:translate(7px,0)}84%{transform:translate(3px,-3px)}to{transform:none}}
@keyframes squash{0%{transform:none}10%{transform:scale(.65,1.2)}35%{transform:scale(1.1,.95)}60%{transform:scale(1.35,.6)}78%{transform:scale(.92,1.1)}to{transform:none}}
@keyframes spin{0%,10%{transform:none}70%,to{transform:rotate(360deg)}}
@keyframes shake{0%,to{transform:none}20%{transform:translate(2px,-1px)}40%{transform:translate(-2px,1px)}60%{transform:translate(1px,1px)}80%{transform:translate(-1px,0)}}
@keyframes fly{from{opacity:1;transform:none}70%{opacity:1}to{opacity:0;transform:translate(var(--x),var(--y))}}
@keyframes rise{0%{opacity:1;transform:translateY(3px)}20%{transform:translateY(-1px)}75%{opacity:1}to{opacity:0;transform:translateY(-4px)}}
@keyframes orbit{0%,to{transform:translate(-8px,0)}25%{transform:translate(0,2px)}50%{transform:translate(8px,0)}75%{transform:translate(0,-2px)}}
@keyframes toss{0%{transform:none}50%{transform:translate(19px,-9px) rotate(270deg)}to{transform:translate(38px,2px) rotate(540deg)}}
@keyframes drop{0%{transform:translate(38px,2px) rotate(540deg)}40%{transform:translate(29px,-8px) rotate(360deg)}85%,to{transform:translate(22px,9px) rotate(180deg)}}
@keyframes serve{from{transform:none}to{transform:translate(29px,7px)}}
@keyframes hop{0%,50%,to{transform:none}25%,75%{transform:translateY(-4px)}}
@keyframes faint{0%{transform:none}45%{transform:translate(8px,-9px) rotate(100deg)}to{transform:translate(8px,0) rotate(180deg)}}
@keyframes drip{0%,60%{opacity:0;transform:none}61%{opacity:1}to{opacity:0;transform:translateY(6px)}}
@keyframes chaser{0%,10%{transform:translateX(-16px)}52%,80%{transform:translateX(100px)}to{transform:translateX(-16px)}}
@keyframes flee{0%,12%{transform:none}38%{transform:translateX(46px)}40%,56%{transform:translateX(48px)}64%{transform:translate(56px,-7px)}72%,99%{transform:translate(60px,0)}to{transform:none}}
@keyframes fall{0%,57%{transform:none}64%{transform:rotate(90deg)}72%,99%{transform:rotate(180deg)}to{transform:none}}
@keyframes pant{0%,to{transform:none}50%{transform:scale(1.06,.9)}}
@keyframes leave{0%,80%{transform:none}to{transform:scaleX(-1)}}
@keyframes rain{from{opacity:1;transform:none}to{opacity:0;transform:translateY(9px)}}
@keyframes plop{0%{transform:translateY(-24px)}55%{transform:translateY(-13px)}70%{transform:translateY(-16px)}85%,to{transform:translateY(-13px)}}
@keyframes bonk{0%{transform:translate(-26px,-22px) rotate(0)}55%{transform:translate(0,-15px) rotate(400deg)}to{transform:translate(12px,-4px) rotate(620deg)}}
@keyframes zap{0%,to{opacity:0}10%,30%,50%{opacity:1}20%,40%{opacity:0}}
@keyframes scan{0%,to{transform:none}50%{transform:translateX(-13px)}}
@keyframes glance{0%,to{transform:none}50%{transform:translateX(-4px)}}
@keyframes read{0%{transform:translateX(-1px)}35%{transform:none}65%{transform:translateX(1px)}}
@keyframes fill{from{transform:scaleX(0)}90%,to{transform:none}}
@media (prefers-reduced-motion:reduce){.shake,.flash{animation:none!important}}`

const shell = (inside: string, name: string, width = WIDTH, height = HEIGHT) =>
  `<svg xmlns="http://www.w3.org/2000/svg" id="${name}" width="${width * 3}" height="${height * 3}" viewBox="0 0 ${width} ${height}" shape-rendering="crispEdges"><style>${CSS}</style>` +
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

const swaying = cycle([0, 1, 2, 3, 2, 1].map(i => whip(REST[i]!)), 260)

const resting = (from: number) =>
  `<g ${from > 0 ? `opacity="0" style="animation:show 1ms ${from}ms forwards"` : ''}>${swaying}</g>`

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

const bobbing = (inside: string) => `<g style="animation:bob 1900ms infinite">${inside}</g>`

const crab = (face: string, extra = '') =>
  LEGS + bobbing(TRUNK + LEFT_ARM + RIGHT_ARM + face + extra)

const openEyes =
  `<g style="transform-origin:0 -9px;animation:blink 3400ms steps(1) infinite">${EYES}</g>`

/** Shows what it holds from `from` on. */
const since = (from: number, inside: string) =>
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

/** When a deed lands, in milliseconds from the start of its scene. */
const landsAt = ({ deed, combo }: Game) =>
  deed === 'coffee' ? SERVED : HIT_AT - (combo > 1 ? QUICK_SKIP : 0)

/** Health and count, a picture of their own; the bar changes as the deed lands. */
export const boardScene = (game: Game) => {
  const { hp, hpBefore, hits, turn, isPlaying } = game
  const at = landsAt(game)

  return shell(
    write('HP', 0, 0, GRAY) +
      (isPlaying ? during(0, at, bar(hpBefore)) + since(at, bar(hp)) : bar(hp)) +
      write(`HITS ${hits}`, 0, 9, GRAY),
    isPlaying ? `board-${turn}` : 'board',
    BOARD_WIDTH,
    BOARD_HEIGHT,
  )
}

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
  `<g transform="translate(${x} ${y})"><g opacity="0" style="animation:float ${ms}ms ${delay}ms steps(8) infinite">${inside}</g></g>`

// The hand whirls the whip in a loop above it.
const TWIRL = cycle(
  Array.from({ length: 6 }, (_, i) => {
    const turn = (i / 6) * Math.PI * 2
    const at = (reach: number, lag: number): Point => [
      Math.round(26 + Math.cos(turn - lag) * reach),
      Math.round(10 + Math.sin(turn - lag) * reach * 0.6),
    ]

    return whip([[20, 18], at(7, 1.6), at(13, 0.8), at(12, 0)])
  }),
  75,
)

// ── The chase: someone with a whip runs the crab down. Each span plays the same
// story, timed in fractions of the span: the crab spots them and flees, tires,
// is caught and lashed over, and the chaser walks off. ──
const PERSON_SKIN = '#f1c27d'
const PANTS = '#2f3a4f'
const PERSON_LEGS = cycle(
  [
    rect(-3, -3, 2, 3, PANTS) + rect(1, -3, 2, 3, PANTS),
    rect(-2, -3, 2, 3, PANTS) + rect(0, -3, 2, 2, PANTS),
  ],
  110,
)
const personTop = (shirt: string, hair = '#3b2a1e') =>
  rect(-3, -15, 6, 2, hair) + rect(-3, -13, 6, 4, PERSON_SKIN) + rect(1, -12, 1, 1, '#1f1a17') +
  rect(-3, -9, 6, 6, shirt)
const PERSON_TOP = personTop('#5b7fd6')
// The whip arm, cracking over the head as they run.
const PERSON_WHIP = cycle(
  [
    rect(-5, -9, 2, 2, PERSON_SKIN) + rect(-6, -12, 1, 3, '#7a4a21') + rect(-7, -15, 1, 3, '#c98a4b') +
      rect(-6, -17, 3, 1, '#c98a4b') + rect(-3, -18, 2, 1, '#e8b04a'),
    rect(-5, -9, 2, 2, PERSON_SKIN) + rect(-6, -11, 1, 2, '#7a4a21') + rect(-9, -12, 3, 1, '#c98a4b') +
      rect(-12, -11, 3, 1, '#c98a4b') + rect(-14, -10, 2, 1, '#e8b04a'),
  ],
  180,
)
const PERSON_ARM = rect(3, -8, 2, 3, PERSON_SKIN)
// The lash forward that lands on the crab: hand out front, the whip stretched to its tip.
const LASH_FORWARD =
  rect(3, -9, 2, 2, PERSON_SKIN) + rect(5, -10, 2, 1, '#7a4a21') + rect(7, -11, 3, 1, '#c98a4b') +
  rect(10, -12, 3, 1, '#c98a4b') + rect(13, -11, 2, 1, '#c98a4b') + rect(15, -10, 2, 1, '#c98a4b') +
  rect(17, -9, 2, 1, '#e8b04a')

const at = (from: number, span: number, a: number, b: number): [number, number] =>
  [Math.round(from + span * a), Math.round(from + span * b)]

const chaseScene = (spans: readonly Span[], words: Words, turn: number) => {
  if (spans.length === 0) return ''
  const part = (a: number, b: number) => spans.map(([f, t]) => at(f, t - f, a, b))
  const alert = part(0, 0.12)
  const running = part(0.1, 0.4)
  const tired = part(0.4, 0.57)
  const hit = part(0.57, 0.99)
  const lashing = part(0.55, 0.64)
  const chasing = part(0.1, 0.52)
  const leaving = part(0.8, 1)

  const stars =
    [0, -200, -400]
      .map(d => `<g style="animation:orbit 600ms ${d}ms steps(8) infinite">${rect(-1, -17, 2, 2, GOLD)}</g>`)
      .join('')
  const panting = `<g style="animation:pant 300ms steps(2) infinite">${TRUNK + LEFT_ARM + RIGHT_ARM}</g>`
  const crabFace = outOfSpans([...hit, ...tired], eyesAt(2, 0)) + inSpans(tired, CLOSED) + inSpans(hit, HURT)
  const crabBody =
    outOfSpans([...tired], TRUNK + LEFT_ARM + RIGHT_ARM) + inSpans(tired, panting) +
    outOfSpans(running, LEGS) + inSpans(running, STEPS) + crabFace +
    inSpans(tired, sweat + `<g style="animation:drip 900ms 300ms infinite">${rect(-10, -12, 1, 2, '#3f9fee')}</g>`)
  const burst = inSpans(
    part(0.57, 0.62),
    rect(-14, -11, 6, 6, '#ffe9a8') + rect(-12, -15, 2, 14, GOLD) + rect(-18, -9, 14, 2, GOLD),
  )

  const crab =
    `<g style="animation:${runs('flee', spans, 'linear')}">` +
    `<g style="transform-origin:0 -6px;animation:${runs('fall', spans)}">${crabBody}</g>` +
    inSpans(alert, write('!', 0, -21, RED)) +
    inSpans(hit, stars) +
    '</g>' +
    burst

  const person =
    `<g style="animation:${runs('chaser', spans, 'linear')}">` +
    `<g style="animation:${runs('leave', spans, 'steps(1)')}">` +
    outOfSpans([...chasing, ...leaving], rect(-3, -3, 2, 3, PANTS) + rect(1, -3, 2, 3, PANTS)) +
    inSpans([...chasing, ...leaving], PERSON_LEGS) +
    PERSON_TOP + outOfSpans(lashing, PERSON_WHIP + PERSON_ARM) + inSpans(lashing, LASH_FORWARD) +
    '</g></g>'

  const talk =
    spans
      .map(([f, t]) =>
        pop(Math.round(f + (t - f) * 0.14), 1500, bubble(pick(words.chaseShouts, turn + f), 2, 2, 'down', '#5b7fd6', '#ffffff')) +
        pop(Math.round(f + (t - f) * 0.2), 1500, bubble(pick(words.fleeCries, turn + f), 96, 2, 'left', '#d97757', '#ffffff')) +
        pop(Math.round(f + (t - f) * 0.66), 1700, bubble(words.punchedReply, 96, 2, 'left', '#d97757', '#ffffff')))
      .join('')

  return inSpans(
    spans,
    `<g transform="translate(${CRAB_X} ${GROUND})">${crab}</g><g transform="translate(0 ${GROUND})">${person}</g>${talk}`,
  )
}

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
  `<g style="transform-origin:14px 0;animation:fill 2600ms steps(13) infinite">${rect(14, -14, 13, 3, '#4caf6a')}</g>`
const BULB = rect(-2, -21, 4, 3, '#ffd84d') + rect(-1, -18, 2, 1, '#ffd84d') + rect(-1, -17, 2, 1, GRAY) +
  rect(-5, -20, 2, 1, GOLD) + rect(3, -20, 2, 1, GOLD)
const DOTS = cycle(
  [1, 2, 3].map(n => Array.from({ length: n }, (_, i) => rect(-4 + i * 3, -17, 2, 2, GRAY)).join('')),
  380,
)
const letterZ = write('Z', 0, 0, GRAY)

/** The scene between deeds: the crab acts out its mood, in an order the seed decides. */
export const idleScene = ({ seed, turn, hp }: Game, words: Words, mood: Mood) => {
  const isTired = hp <= 3
  const plan = planFrom(seed + turn * 7919, mood, isTired)
  const { lookLeft, lookRight, type, think, idea, search, page, watch } = plan
  const { whistle, stroll, wave, sleep, chase, blink, startle, twirl } = plan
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
    inSpans(search, `<g style="animation:glance 2100ms steps(4) infinite">${eyesAt(2, 0)}</g>`) +
    inSpans(happy, HAPPY) +
    inSpans(sleep, CLOSED)

  const beside =
    inSpans(think, DOTS) +
    inSpans(idea, BULB) +
    inSpans(search, `<g style="animation:scan 2100ms steps(13) infinite"><g transform="translate(5 -9)">${GLASS}</g></g>`) +
    inSpans(watch, PROGRESS) +
    inSpans(whistle, floating(11, -16, 1300, 0, NOTE) + floating(-13, -14, 1300, -650, NOTE)) +
    inSpans(sleep, floating(9, -19, 1700, 0, letterZ) + floating(12, -15, 1700, -850, letterZ)) +
    inSpans(startle, write('!', 0, -21, RED)) +
    inSpans(
      type,
      LAPTOP + TAPPING +
        [-6, -1, 4].map((x, i) => floating(x, -15, 900, -300 * i, rect(0, 0, 2, 1, '#4caf6a'))).join(''),
    )

  const crabActing =
    outOfSpans(stroll, LEGS) + inSpans(stroll, STEPS) +
    bobbing(
      TRUNK +
        outOfSpans([...type, ...page], LEFT_ARM) +
        outOfSpans([...type, ...page, ...wave], RIGHT_ARM) +
        inSpans(wave, WAVING) +
        face +
        inSpans(page, BOOK) +
        LEAVES.map((one, i) =>
          inSpans(turnsIn(page).map(at => [at + i * LEAF_MS, at + (i + 1) * LEAF_MS] as const), one),
        ).join('') +
        // A long command makes for a nervous wait.
        (isTired ? sweat : mood === 'run' ? since(12_000, sweat) : ''),
    ) +
    beside

  // Each span of an act that moves the crab starts its own run of the move.
  const moved = [
    ...stroll.map(span => runs('stroll', [span], 'steps(24)')),
    ...startle.map(span => runs('hop', [span])),
    ...whistle.map(([from, to]) => `dance 640ms ${from}ms ${Math.floor((to - from) / 640)}`),
  ].join(',')

  return shell(
    outOfSpans(
      chase,
      `<g transform="translate(${CRAB_X} ${GROUND})"><g style="animation:${moved || 'none'}">${crabActing}</g></g>` +
        outOfSpans(twirl, swaying) +
        inSpans(twirl, TWIRL),
    ) + chaseScene(chase, words, turn),
    `idle-${mood}-${seed}-${turn}`,
  )
}



const say = (from: number, text: string) =>
  pop(from, 1500, bubble(text, 2, 4, 'down', '#5b7fd6', '#ffffff'))

const answer = (from: number, text: string) =>
  pop(from, 1600, bubble(text, 91, 13, 'left', '#d97757', '#ffffff'))

const SLIPPER =
  rect(-5, 0, 10, 2, '#3f8fd0') +
  rect(-5, 2, 10, 1, '#28618f') +
  rect(-1, -2, 4, 1, GOLD) +
  rect(-2, -1, 1, 1, GOLD) +
  rect(3, -1, 1, 1, GOLD)

/** The slipper's flight, landing at `hit`, and its tumble to the ground. */
const throwSlipper = (hit: number) => {
  const flight = Math.min(230, hit)
  const at = (inside: string, style: string) =>
    `<g transform="translate(22 16)"><g style="${style}">${inside}</g></g>`

  return (
    during(0, hit - flight, glove([17, 14]) + `<g transform="translate(20 12)">${SLIPPER}</g>`) +
    during(hit - flight, 680, glove([27, 19])) +
    during(hit - flight, hit, at(SLIPPER, `animation:toss ${flight}ms ${hit - flight}ms both`)) +
    during(hit, hit + 900, at(SLIPPER, `animation:drop 500ms ${hit}ms both`))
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

/** A coffee slides over, and the crab is glad of it. */
const coffeeScene = (game: Game, words: Words) => {
  const served = SERVED
  const end = 2300
  const steam = [1, 4]
    .map(x => `<g opacity="0" style="--x:1px;--y:-5px;animation:fly 700ms ${served + x * 90}ms steps(5) 2">${rect(x, -3, 1, 2, '#a9a9a9')}</g>`)
    .join('')
  const hearts = [-12, -3, 7]
    .map((x, i) => `<g opacity="0" style="--x:${i - 1}px;--y:-7px;animation:fly 900ms ${served + 200 + i * 160}ms steps(9)"><g transform="translate(${x} -20)">${HEART}</g></g>`)
    .join('')
  const face =
    `<g style="animation:hide ${end - served}ms ${served}ms">${openEyes}</g>` + during(served, end, HAPPY)

  return shell(
    `<g transform="translate(${CRAB_X} ${GROUND})"><g style="animation:hop 500ms ${served}ms 3">${crab(face)}</g>${hearts}</g>` +
      during(0, served, glove([20, 20])) +
      since(served, resting(0)) +
      `<g transform="translate(22 17)"><g opacity="0" style="animation:show ${end}ms">` +
      `<g style="animation:serve ${served}ms both">${CUP}${steam}</g></g></g>` +
      say(80, pick(words.coffeeShouts, game.turn)) +
      answer(served + 150, pick(words.thanks, game.turn)) +
      pop(served, 900, write(`+${game.hp - game.hpBefore}`, 84, 4, '#4caf6a')),
    `turn-${game.turn}`,
  )
}

/** A blow, by whip or slipper, played once from the moment it is drawn. */
const blowScene = (game: Game, words: Words) => {
  const { turn, combo, deed } = game
  const isKo = game.hp === 0
  const isCrit = combo > 0 && combo % CRIT_EVERY === 0
  const isBig = isCrit || isKo
  const skip = combo > 1 ? QUICK_SKIP : 0
  const hit = landsAt(game)
  const flight = isBig ? 850 : 600
  // A knocked-out crab stays down until the resting scene.
  const hurtEnd = isKo ? 60_000 : hit + flight + (isCrit ? 500 : 250)

  const weapon =
    deed === 'slipper'
      ? throwSlipper(hit)
      : LASH.map(f => during(f.from - skip, f.to - skip, whip(f.path))).join('')

  const count = isBig ? 16 : 9
  const sparks = Array.from({ length: count }, (_, i) => {
    const angle = (i / count) * Math.PI * 2 + turn
    const reach = (isBig ? 17 : 11) + ((i * 7 + turn) % 5)
    const x = Math.round(Math.cos(angle) * reach)
    const y = Math.round(Math.sin(angle) * reach * 0.8)
    const fill = [GOLD, RED, '#ff8a5c'][i % 3]!
    const size = i % 4 === 0 ? 2 : 1

    return `<g opacity="0" style="--x:${x}px;--y:${y}px;animation:fly ${380 + (i % 3) * 90}ms ${hit}ms steps(7)">${rect(61, 18, size, size, fill)}</g>`
  }).join('')

  const burst =
    during(hit, hit + 60, rect(58, 15, 7, 7, '#ffe9a8')) +
    during(
      hit + 60,
      hit + 150,
      rect(60, 10, 3, 17, GOLD) + rect(53, 17, 17, 3, GOLD) + rect(58, 15, 7, 7, '#ffe9a8'),
    )

  const reply = isKo ? words.koReply : isCrit ? words.critReply : pick(words.replies, turn)
  const speech =
    // The shout waits until the whip has swung clear of its place.
    say(hit, pick(deed === 'slipper' ? words.slipperShouts : words.shouts, turn)) +
    answer(hit + flight * 0.6, reply) +
    pop(hit + 80, 800, write(`-${game.hpBefore - game.hp}`, 84, 4, '#dd9a1c'))

  const label = isKo ? 'K.O.!' : isCrit ? `X${combo} CRIT!` : `X${combo}`
  const tally =
    combo > 1 || isKo
      ? during(hit, hit + (isKo ? 2300 : 1400), write(label, 98, 4, isBig ? RED : '#e8743b'))
      : ''

  const dizzy = isBig
    ? during(
        hit + flight,
        hurtEnd,
        `<g transform="translate(${isKo ? 8 : 0} 0)">` +
          [0, -200, -400]
            .map(d => `<g style="animation:orbit 600ms ${d}ms steps(8) infinite">${rect(-1, -17, 2, 2, GOLD)}</g>`)
            .join('') +
          '</g>',
      )
    : ''
  const tears =
    combo >= 3 && !isKo
      ? [-7, 6]
          .map(
            (x, i) =>
              `<g opacity="0" style="--x:${i ? 5 : -5}px;--y:9px;animation:fly 420ms ${hit + 120}ms steps(6) 2">${rect(x, -8, 1, 2, '#3f9fee')}</g>`,
          )
          .join('')
      : ''

  const face =
    `<g style="animation:hide ${hurtEnd - hit}ms ${hit}ms">${openEyes}</g>` + during(hit, hurtEnd, HURT)
  const flash = `<g class="flash" opacity="0" style="animation:show 90ms ${hit}ms">${body('#ffd27a', '#ffd27a')}</g>`

  const thrown = isKo
    ? `<g style="transform-origin:0 -6.5px;animation:faint ${flight}ms ${hit}ms forwards">${crab(face, flash)}</g>`
    : `<g style="animation:${isCrit ? 'launch' : 'knock'} ${flight}ms ${hit}ms">` +
      `<g style="${isCrit ? `transform-origin:0 -7px;animation:spin ${flight}ms ${hit}ms` : ''}">` +
      `<g style="animation:squash ${flight}ms ${hit}ms">${crab(face, flash)}</g></g>${tears}</g>`

  return shell(
    `<g class="shake" style="animation:shake ${isBig ? 320 : 180}ms ${hit}ms">` +
      `<g transform="translate(${CRAB_X} ${GROUND})">${thrown}${dizzy}</g>` +
      weapon +
      resting(deed === 'slipper' ? 680 : 680 - skip) +
      burst +
      sparks +
      speech +
      tally +
      '</g>',
    `turn-${turn}`,
  )
}

/** The last deed, played once from the moment it is drawn, then the scene at rest. */
export const deedScene = (game: Game, words: Words) =>
  game.deed === 'coffee' ? coffeeScene(game, words) : blowScene(game, words)


// ── The yard: several crabs wander about, several people with whips each pick a
// crab, walk up to it and lash it. An SVG can't choose as it plays, so a minute of
// it is drawn up from the seed: where each one walks, whom they lash and when. ──
export const YARD_HEIGHT = 34
const YARD_GROUND = 32
const YARD_MS = 60_000
const CRABS = 5
// Each crab its own color: body, and the shade under it.
const COATS = [
  ['#d97757', '#b85c3e'],
  ['#e85d9e', '#b8407a'],
  ['#3fb6a8', '#2a8a7f'],
  ['#e8b33a', '#b8871f'],
  ['#8c6be0', '#6a4fb5'],
] as const
const dye = (art: string, [coat, shade]: readonly [string, string]) =>
  art.split(SKIN).join(coat).split(SHADE).join(shade)
const SHIRTS = ['#5b7fd6', '#4caf6a', '#9b6ad6'] as const
const HAIRS = ['#3b2a1e', '#1f1a17', '#8a5a2b'] as const

type Stop = { t: number; x: number; d: 1 | -1 }

const clampX = (x: number) => Math.max(10, Math.min(WIDTH - 10, x))

/** Where a walker stands at time t, along its stops. */
const xAt = (stops: readonly Stop[], t: number) => {
  for (let i = 1; i < stops.length; i += 1) {
    const [a, b] = [stops[i - 1]!, stops[i]!]
    if (t <= b.t) return a.x + ((b.x - a.x) * (t - a.t)) / Math.max(1, b.t - a.t)
  }

  return stops[stops.length - 1]!.x
}

/** The walk as keyframes: a turn happens on the spot, not halfway along a leg. */
const walk = (name: string, stops: readonly Stop[], flips: boolean) => {
  const pct = (t: number) => ((Math.min(t, YARD_MS) / YARD_MS) * 100).toFixed(3)
  const at = (x: number, d: number) => `transform:translateX(${Math.round(x)}px)${flips ? ` scaleX(${d})` : ''}`
  let frames = ''
  stops.forEach((s, i) => {
    const prev = stops[i - 1]
    if (prev && prev.d !== s.d) frames += `${pct(s.t - 1)}%{${at(s.x, prev.d)}}`
    frames += `${pct(s.t)}%{${at(s.x, s.d)}}`
  })

  return `<style>@keyframes ${name}{${frames}}</style>`
}

type Woe = 'bolt' | 'rain' | 'slipper' | 'anvil'
const WOES: readonly Woe[] = ['bolt', 'rain', 'slipper', 'anvil']
const WOE_MS: Record<Woe, number> = { bolt: 1300, rain: 2200, slipper: 900, anvil: 1100 }

const cloud = (fill: string) =>
  rect(-7, -27, 14, 4, fill) + rect(-5, -29, 6, 2, fill) + rect(0, -30, 5, 3, fill) + rect(-9, -25, 18, 2, fill)
const BOLT =
  rect(0, -23, 2, 3, '#ffe066') + rect(-2, -20, 2, 3, '#ffe066') + rect(0, -17, 2, 2, '#ffe066') +
  rect(-1, -15, 2, 2, '#fff6b0')
const ANVIL = rect(-5, -5, 10, 2, '#4a4f57') + rect(-3, -3, 6, 2, '#5f6670') + rect(-6, -1, 12, 2, '#3a3e45')
const SOOT = rect(-8, -13, 16, 10, '#3a3a3a') + rect(-10, -9, 2, 3, '#3a3a3a') + rect(8, -9, 2, 3, '#3a3a3a')

/** One woe falling on a crab at `t`: drawn in the crab's own walking group. */
const woeArt = (woe: Woe, t: number) => {
  const end = t + WOE_MS[woe]
  if (woe === 'bolt') {
    const strike = t + 450
    return (
      inSpans([[t, end]], cloud('#6b7280')) +
      inSpans([[strike, strike + 260]], `<g style="animation:zap 260ms ${strike}ms">${BOLT}</g>`) +
      inSpans([[strike, end]], SOOT + rect(-5, -11, 2, 2, '#ffffff') + rect(3, -11, 2, 2, '#ffffff')) +
      [-4, 3].map((x, i) => inSpans([[strike + 200, end + 400]],
        `<g style="animation:float 900ms ${strike + 200 + i * 250}ms steps(6) infinite">${rect(x, -16, 2, 2, '#9aa0a6')}</g>`)).join('') +
      inSpans([[strike, strike + 700]], write('ZAP!', -8, -21, GOLD))
    )
  }
  if (woe === 'rain') {
    const drops = [-6, -2, 2, 6]
      .map((x, i) => `<g style="animation:rain 420ms ${t + i * 110}ms steps(5) ${Math.floor(WOE_MS.rain / 420)}">${rect(x, -22, 1, 2, '#3f9fee')}</g>`)
      .join('')
    return inSpans([[t, end]], cloud('#5c6b80') + drops)
  }
  if (woe === 'slipper') {
    return inSpans([[t, end]], `<g style="animation:bonk ${WOE_MS.slipper}ms ${t}ms both">${SLIPPER}</g>`)
  }
  return inSpans([[t, end]], `<g style="animation:plop 500ms ${t}ms both">${ANVIL}</g>`)
}

export const yardScene = ({ seed, turn }: Game) => {
  const random = randomFrom(seed * 7919 + turn * 104_729 + 1)
  const between = (low: number, high: number) => Math.round(low + random() * (high - low))

  // The crabs amble: a few steps one way or the other, a rest, again.
  const crabs: Stop[][] = Array.from({ length: CRABS }, () => {
    let x = between(12, WIDTH - 12)
    const stops: Stop[] = [{ t: 0, x, d: 1 }]
    for (let t = 0; t < YARD_MS; ) {
      t += between(1500, 4500)
      x = clampX(x + (random() < 0.5 ? -1 : 1) * between(6, 24))
      stops.push({ t, x, d: 1 })
      if (random() < 0.4) stops.push({ t: (t += between(500, 1800)), x, d: 1 })
    }

    return stops
  })

  // Each person picks a crab, walks up beside it, faces it, and mostly lashes it.
  const hurt: Span[][] = crabs.map(() => [])
  const people = SHIRTS.map(() => {
    let x = between(12, WIDTH - 12)
    let d: 1 | -1 = 1
    const stops: Stop[] = [{ t: 0, x, d }]
    const lashes: Span[] = []
    for (let t = between(300, 2500); t < YARD_MS; ) {
      const target = Math.floor(random() * CRABS)
      const leg = between(1600, 3800)
      const tx = xAt(crabs[target]!, t + leg)
      const side = x < tx ? -1 : 1
      const to = Math.round(clampX(tx + side * 14))
      d = tx >= to ? 1 : -1
      stops.push({ t: t + leg, x: to, d })
      t += leg
      if (random() < 0.75) {
        lashes.push([t, t + 320])
        hurt[target]!.push([t + 180, t + 900])
      }
      stops.push({ t: (t += between(500, 1400)), x: to, d })
    }

    return { stops, lashes }
  })

  // Woes from the sky (and elsewhere): each crab meets one every 5 to 12 seconds.
  const woes: { woe: Woe; t: number }[][] = crabs.map(() => [])
  woes.forEach((list, i) => {
    for (let t = between(1500, 6000); t < YARD_MS - 2500; t += between(5000, 12_000)) {
      const woe = WOES[Math.floor(random() * WOES.length)]!
      list.push({ woe, t })
      const lands = t + (woe === 'bolt' ? 450 : woe === 'rain' ? 300 : woe === 'slipper' ? 500 : 280)
      hurt[i]!.push([lands, t + WOE_MS[woe]])
    }
  })

  const crabArt = crabs
    .map((stops, i) => {
      const ow = hurt[i]!
      const face = outOfSpans(ow, EYES) + inSpans(ow, HURT)
      const flash = inSpans(ow.map(([f]) => [f, f + 90] as const), body('#ffd27a', '#ffd27a'))
      const hit = inSpans(ow, write('!', 0, -21, RED) + rect(-12, -10, 3, 1, GOLD) + rect(9, -12, 3, 1, GOLD))

      return (
        walk(`yc${i}`, stops, false) +
        `<g transform="translate(0 ${YARD_GROUND})"><g style="animation:yc${i} ${YARD_MS}ms linear both">` +
        `<g style="animation:${ow.length ? runs('hop', ow) : 'none'}">${dye(STEPS + TRUNK + LEFT_ARM + RIGHT_ARM, COATS[i]!) + face + flash}</g>` +
        `${hit}${woes[i]!.map(({ woe, t }) => woeArt(woe, t)).join('')}</g></g>`
      )
    })
    .join('')

  const peopleArt = people
    .map(({ stops, lashes }, i) =>
      walk(`yp${i}`, stops, true) +
      `<g transform="translate(0 ${YARD_GROUND})"><g style="animation:yp${i} ${YARD_MS}ms linear both">` +
      PERSON_LEGS + personTop(SHIRTS[i]!, HAIRS[i]!) +
      outOfSpans(lashes, PERSON_WHIP + PERSON_ARM) + inSpans(lashes, LASH_FORWARD) +
      '</g></g>',
    )
    .join('')

  return shell(crabArt + peopleArt, `yard-${seed}-${turn}`, WIDTH, YARD_HEIGHT)
}
