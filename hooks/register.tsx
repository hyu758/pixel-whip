import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, Timer } from 'claude-code'

import type { Deed, Game, Mood } from '../types'
import { wordsOf } from './lang'
import {
  BOARD_HEIGHT,
  BOARD_WIDTH,
  CRIT_EVERY,
  HEIGHT,
  MAX_HP,
  WIDTH,
  boardScene,
  deedScene,
  idleScene,
} from './scene'

const COMBO_MS = 1600
const PLAY_MS = 2700
const SCALE = 2
const COFFEE_HP = 4
// While Claude works the whip also cracks by itself, this far apart.
const AUTO_MIN_MS = 15_000
const AUTO_MAX_MS = 30_000

// VS Code draws a Button's label alone, never a picture, so these are emoji.
const DEEDS: readonly { deed: Deed; label: string }[] = [
  { deed: 'whip', label: '💢' },
  { deed: 'slipper', label: '🩴' },
  { deed: 'coffee', label: '☕' },
]

// The tools whose runs the crab acts out. WebFetch and WebSearch are left out:
// a hook on either, even one that only looks, keeps it from the background.
const TOOL_MOODS: Readonly<Record<string, Mood>> = {
  Read: 'read',
  Grep: 'read',
  Glob: 'read',
  Edit: 'edit',
  Write: 'edit',
  NotebookEdit: 'edit',
  Bash: 'run',
  PowerShell: 'run',
}
// A mood stays at least this long, so that quick tools don't make it flicker.
const MOOD_MS = 1800

const START: Game = {
  turn: 0,
  seed: 1,
  hits: 0,
  combo: 0,
  hp: MAX_HP,
  hpBefore: MAX_HP,
  deed: 'whip',
  at: 0,
  isPlaying: false,
}
const game = atom({ plugin: 'hurry-crab', key: 'game' } as const, START, { shape: 'game-2' })
const mood = atom({ plugin: 'hurry-crab', key: 'mood' } as const, 'think', { shape: 'mood-1' })
const isHidden = atom({ plugin: 'hurry-crab', key: 'isHidden' } as const, false)

const after = (g: Game, deed: Deed, at: number): Game => {
  // A knocked-out crab is back on its feet, in full health, for the next deed.
  const hpBefore = g.hp === 0 ? MAX_HP : g.hp
  const next = { ...g, turn: g.turn + 1, hpBefore, deed, at, isPlaying: true }

  if (deed === 'coffee') {
    return { ...next, combo: 0, hp: Math.min(MAX_HP, hpBefore + COFFEE_HP) }
  }

  const combo = at - g.at < COMBO_MS ? g.combo + 1 : 1
  const damage = (deed === 'slipper' ? 2 : 1) + (combo % CRIT_EVERY === 0 ? 2 : 0)

  return { ...next, combo, hits: g.hits + 1, hp: Math.max(0, hpBefore - damage) }
}

const reseed = ($: EngineInterface) => {
  const seed = Math.floor(Math.random() * 1_000_000)

  return update($, game, g => ({ ...g, seed }))
}

// The mood on show, since when, and the change that is to come.
let shown: Mood = 'think'
let shownAt = 0
let coming: Timer | undefined
// Tools under way: some run side by side.
let running = 0

const show = async ($: EngineInterface, to: Mood) => {
  coming?.cancel()
  coming = undefined
  shown = to
  shownAt = await $.clock.now()
  await update($, mood, () => to)

  // The tool may have ended while its mood waited to be shown.
  if (to !== 'think' && running === 0) {
    coming = $.clock.after(MOOD_MS, () => show($, 'think'))
  }
}

/** A tool starts: its mood shows at once, or when another tool's has had its time. */
const begin = async ($: EngineInterface, to: Mood) => {
  coming?.cancel()
  coming = undefined
  const left = shown === 'think' || shown === to ? 0 : shownAt + MOOD_MS - (await $.clock.now())

  if (left > 0) {
    coming = $.clock.after(left, () => show($, to))
  } else if (shown !== to) {
    await show($, to)
  }
}

/** A tool ended: back to thinking, unless another runs or a mood is still to come. */
const settle = async ($: EngineInterface) => {
  if (running > 0 || coming !== undefined || shown === 'think') {
    return
  }

  const left = shownAt + MOOD_MS - (await $.clock.now())
  coming = $.clock.after(Math.max(600, left), () => show($, 'think'))
}

const act = async ($: EngineInterface, deed: Deed) => {
  const at = await $.clock.now()
  await update($, game, g => after(g, deed, at))

  // Back to the resting scene, so a later redraw does not replay the deed.
  $.clock.after(PLAY_MS, () =>
    update($, game, g =>
      g.at === at ? { ...g, isPlaying: false, hp: g.hp === 0 ? MAX_HP : g.hp } : g,
    ),
  )
}

let auto: Timer | undefined

const scheduleAuto = ($: EngineInterface) => {
  auto?.cancel()
  const wait = AUTO_MIN_MS + Math.random() * (AUTO_MAX_MS - AUTO_MIN_MS)
  auto = $.clock.after(wait, async () => {
    scheduleAuto($)

    if (!(await read($, isHidden))) {
      await act($, 'whip')
    }
  })
}

export const register: Register = (on, options) => {
  const words = wordsOf(options.language)

  // A subagent's turns carry an agentId; the spinner follows the main one.
  on('turn.start', async ($, e, next) => {
    if (e.agentId === undefined) {
      await reseed($)
      scheduleAuto($)
      running = 0
      await show($, 'think')
    }

    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    if (e.agentId === undefined) {
      auto?.cancel()
      auto = undefined
      coming?.cancel()
      coming = undefined
    }

    return next(e)
  })

  // Only looked at: a run can't be changed here, and each answer is the tool's own.
  on('tool.run', { tool: ['Read', 'Grep', 'Glob', 'Edit', 'Write', 'NotebookEdit', 'Bash', 'PowerShell'] }, async ($, e, next) => {
    const at = TOOL_MOODS[e.tool]
    if (e.agentId !== undefined || at === undefined) {
      return next(e)
    }

    running += 1
    await begin($, at)
    try {
      return await next(e)
    } finally {
      running = Math.max(0, running - 1)
      await settle($)
    }
  })

  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'crab',
      description: 'Show or hide the pixel crab under the spinner while Claude works',
    })

    return next(e)
  })

  on('command.run', { command: 'crab' }, async $ => {
    const wasHidden = await read($, isHidden)
    await update($, isHidden, () => !wasHidden)

    return { text: wasHidden ? words.shown : words.hidden }
  })

  // The spinner's row is there only while Claude works, and has no frame.
  on('ui.render', { component: 'Spinner' }, async ($, e, next) => {
    // The terminal draws no Svg.
    if (e.surface === 'terminal' || (await read($, isHidden))) {
      return next(e)
    }

    const { Box, Button, Svg } = $.ui.resolve(e)
    const now = await read($, game)
    const at = await read($, mood)

    return (
      <Box flexDirection="column">
        {await next(e)}
        <Box flexWrap="nowrap" alignItems="center" justifyContent="space-between">
          <Svg
            source={now.isPlaying ? deedScene(now, words) : idleScene(now, at)}
            alt="A pixel whip beside a small orange pixel Claude"
            width={WIDTH * SCALE}
            height={HEIGHT * SCALE}
          />
          <Box gap="sm" flexWrap="nowrap" flexShrink={0} alignItems="center">
            <Svg
              source={boardScene(now)}
              alt={`Health ${now.hp} of ${MAX_HP}, ${now.hits} hits`}
              width={BOARD_WIDTH * SCALE}
              height={BOARD_HEIGHT * SCALE}
            />
            {/* Beside the picture, never over it: VS Code fills a hovered Button. */}
            <Box flexDirection="column" flexShrink={0}>
              {DEEDS.map(({ deed, label }) => (
                <Button key={deed} label={label} plain onPress={() => act($, deed)} />
              ))}
            </Box>
          </Box>
        </Box>
      </Box>
    )
  })

}
