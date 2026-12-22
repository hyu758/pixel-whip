// What a deed does to the game. A deed can come at any moment of the one before
// it, so each scene takes over from the exact point that one had reached.

import type { Blow, Deed, Game, Line } from '../types'
import type { Words } from './lang'
import { CRIT_EVERY, REST, isCrit, isKo, landsAfter, stanceAt } from './motion'
import { MAX_HP } from './scene'

const COMBO_MS = 1600
const COFFEE_HP = 4
// A deed's marks are all gone by then, so it needs no more drawing.
const TRACE_MS = 2600

export const START: Game = {
  turn: 0,
  seed: 1,
  mood: 'think',
  hits: 0,
  combo: 0,
  hp: MAX_HP,
  blows: [],
  lines: [],
  isPlaying: false,
  since: 0,
  from: REST,
}
const pick = (list: readonly string[], turn: number) => list[turn % list.length]!

/** What is said from now on: words just begun are let finish, so quick blows don't chop them up. */
const linesAfter = (lines: readonly Line[], blow: Blow, words: Words): Line[] => {
  const { at, turn, deed, combo } = blow
  const hit = at + landsAfter(blow)
  const cut = (line: Line): Line => ({ ...line, to: Math.min(line.to, at + 140) })
  const up = lines.filter(line => line.to > at && line.from < at)
  const hand = up.filter(line => line.who === 'hand').map(cut)
  const crab = lines.filter(line => line.who === 'crab' && line.to > at)

  if (deed === 'coffee') {
    return [
      ...up.map(cut),
      { who: 'hand', text: pick(words.coffeeShouts, turn), from: at + 150, to: at + 1700 },
      { who: 'crab', text: pick(words.thanks, turn), from: hit + 150, to: hit + 1800 },
    ]
  }

  // The hand speaks up once the whip is clear of its words: after a row of blows, not amid it.
  const from = combo > 1 ? hit + 650 : hit + 40
  const shout: Line = {
    who: 'hand',
    text: pick(deed === 'slipper' ? words.slipperShouts : words.shouts, turn),
    from,
    to: from + 1450,
  }
  const isBig = isKo(blow) || isCrit(blow)
  const speaking = crab.at(-1)

  if (!isBig && speaking && at - speaking.from < 900) {
    const lasting = { ...speaking, to: Math.min(speaking.from + 1900, Math.max(speaking.to, hit + 900)) }

    return [...hand, shout, ...crab.slice(0, -1), lasting]
  }

  const reply = isKo(blow) ? words.koReply : isCrit(blow) ? words.critReply : pick(words.replies, turn)
  const start = combo > 1 || isBig ? hit + 60 : hit + 280

  return [...hand, shout, ...up.filter(line => line.who === 'crab').map(cut), { who: 'crab', text: reply, from: start, to: start + 1500 }]
}

/** The next scene begins at `now`, from just how things stand in this one. */
export const goOn = (g: Game, now: number): Game => ({ ...g, since: now, from: stanceAt(g, now) })

/** Knocked out no more: a hop, and it turns right side up. */
const getUp = (g: Game): Game =>
  g.from.body.isDown
    ? { ...g, from: { ...g.from, body: { ...g.from.body, isDown: false, vy: -75 } } }
    : g

export const after = (g: Game, deed: Deed, at: number, words: Words): Game => {
  // A knocked-out crab is back on its feet, in full health, for the next deed.
  const hpBefore = g.hp === 0 ? MAX_HP : g.hp
  const last = g.blows.at(-1)
  const isBlow = deed !== 'coffee'
  const combo = !isBlow ? 0 : last && at - last.at < COMBO_MS ? g.combo + 1 : 1
  const damage = (deed === 'slipper' ? 2 : 1) + (combo % CRIT_EVERY === 0 ? 2 : 0)
  const hp = isBlow ? Math.max(0, hpBefore - damage) : Math.min(MAX_HP, hpBefore + COFFEE_HP)
  const blow: Blow = { at, turn: g.turn + 1, deed, combo, hp, change: Math.abs(hp - hpBefore) }

  return {
    ...getUp(goOn(g, at)),
    turn: blow.turn,
    combo,
    hp,
    hits: g.hits + (isBlow ? 1 : 0),
    blows: [...g.blows.filter(one => at - one.at < TRACE_MS), blow].slice(-10),
    lines: linesAfter(g.lines, blow, words),
    isPlaying: true,
  }
}

/** The deed has been played out: on with the resting scene. */
export const rest = (g: Game, now: number): Game => ({
  ...getUp(goOn(g, now)),
  isPlaying: false,
  lines: [],
  hp: g.hp === 0 ? MAX_HP : g.hp,
})
