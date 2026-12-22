/** What the person does to the crab: lash it, throw a slipper, or hand it a coffee. */
export type Deed = 'whip' | 'slipper' | 'coffee'

/** What Claude is at, for the crab to act out: thinking, or running a tool that
 * reads files, edits them or runs a command. */
export type Mood = 'think' | 'read' | 'edit' | 'run'

export type Game = {
  /** Deeds so far this session: tells one playing of a scene from the next. */
  turn: number
  /** Picked at random as each of Claude's turns starts: orders the idle acts. */
  seed: number
  /** Blows landed this session. */
  hits: number
  /** Blows in a row, each soon after the one before. */
  combo: number
  /** The crab's health now, and before the last deed. */
  hp: number
  hpBefore: number
  /** The last deed, and when it was in milliseconds since the epoch. */
  deed: Deed
  at: number
  /** Whether the last deed is still being played. */
  isPlaying: boolean
}

declare module 'claude-code' {
  interface PluginState {
    'pixel-whip-custom': { game: Shaped<Game>; mood: Shaped<Mood>; isHidden: boolean }
  }
}
