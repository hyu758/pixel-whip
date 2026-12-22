/** What the person does to the crab: lash it, throw a slipper, or hand it a coffee. */
export type Deed = 'whip' | 'slipper' | 'coffee'

/** What Claude is at, for the crab to act out: thinking, or running a tool that
 * reads files, edits them or runs a command. */
export type Mood = 'think' | 'read' | 'edit' | 'run'

/** The crab's place, lean and squash off its resting ones, and the speed of each. */
export type Body = {
  x: number
  y: number
  /** Lean in degrees. */
  r: number
  /** Squash: wider and lower above 0, narrower and taller below. */
  s: number
  vx: number
  vy: number
  vr: number
  vs: number
  /** Knocked out, on its back. */
  isDown: boolean
}

/** The four points of the whip's curve, hand to tip: x, y, x, y… */
export type Rope = readonly number[]

/** How things stood as a scene began. */
export type Stance = {
  body: Body
  rope: Rope
  /** How fast each number of `rope` was changing, per millisecond. */
  speed: Rope
  /** The act whose prop was out: it is put away, not dropped. */
  prop: 'type' | 'think' | 'idea' | 'search' | 'page' | 'watch' | null
}

/** One deed, kept while any trace of it is still in the air. */
export type Blow = {
  /** When it was pressed, in milliseconds since the epoch. */
  at: number
  turn: number
  deed: Deed
  combo: number
  /** Health after it, and what it took or gave. */
  hp: number
  change: number
}

/** Words said, and from when to when they are up, in milliseconds since the epoch. */
export type Line = { who: 'hand' | 'crab'; text: string; from: number; to: number }

export type Game = {
  /** Deeds so far this session: tells one playing of a scene from the next. */
  turn: number
  /** Picked at random as each of Claude's turns starts: orders the idle acts. */
  seed: number
  mood: Mood
  /** Blows landed this session. */
  hits: number
  /** Blows in a row, each soon after the one before. */
  combo: number
  /** The crab's health. */
  hp: number
  /** The latest deeds, the last one last. */
  blows: readonly Blow[]
  lines: readonly Line[]
  /** Whether the last deed is still being played. */
  isPlaying: boolean
  /** When the scene on show began, in milliseconds since the epoch, and from what. */
  since: number
  from: Stance
}

declare module 'claude-code' {
  interface PluginState {
    'clout': { game: Shaped<Game>; isHidden: boolean }
  }
}
