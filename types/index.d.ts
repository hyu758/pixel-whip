/** What the person does to the crab: lash it, throw a slipper, or hand it a coffee. */
export type Deed = 'whip' | 'slipper' | 'coffee'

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
    'pixel-whip-custom': { game: Shaped<Game>; isHidden: boolean }
  }
}
