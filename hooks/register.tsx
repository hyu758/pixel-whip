import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, Timer } from 'claude-code'

import type { Deed, Game } from '../types'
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
// A turn that runs past RAGE_AFTER_MS gets the whip twice as often.
const RAGE_AFTER_MS = 5 * 60_000
let turnStartedAt = 0

// VS Code draws a Button's label alone, never a picture, so these are emoji.
const DEEDS: readonly { deed: Deed; label: string }[] = [
  { deed: 'whip', label: '💢' },
  { deed: 'slipper', label: '🩴' },
  { deed: 'coffee', label: '☕' },
]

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
const game = atom({ plugin: 'pixel-whip-custom', key: 'game' } as const, START, { shape: 'game-2' })
const isHidden = atom({ plugin: 'pixel-whip-custom', key: 'isHidden' } as const, false)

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

// Lifetime counts, kept in $.store across sessions.
// Stats are extras: where no store answers, the game goes on without them.
const count = async ($: EngineInterface, key: string): Promise<number> => {
  try {
    return Number((await $.store.get(key)) ?? 0)
  } catch {
    return 0
  }
}
const bump = async ($: EngineInterface, key: string): Promise<number> => {
  const n = (await count($, key)) + 1
  try {
    await $.store.set(key, n)
  } catch {
    // no store here
  }
  return n
}

let words = wordsOf('vi')

const act = async ($: EngineInterface, deed: Deed) => {
  const at = await $.clock.now()
  await update($, game, g => after(g, deed, at))
  if (deed === 'coffee') {
    await bump($, 'coffees')
  } else {
    await bump($, 'hits')
    if ((await read($, game)).hp === 0) {
      $.ui.toast(words.koToast(await bump($, 'kos')))
    }
  }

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
  const isRage = turnStartedAt > 0 && Date.now() - turnStartedAt > RAGE_AFTER_MS
  const wait = (AUTO_MIN_MS + Math.random() * (AUTO_MAX_MS - AUTO_MIN_MS)) / (isRage ? 2 : 1)
  auto = $.clock.after(wait, async () => {
    scheduleAuto($)

    if (!(await read($, isHidden))) {
      await act($, 'whip')
    }
  })
}

export const register: Register = (on, options) => {
  words = wordsOf(options.language)

  // A subagent's turns carry an agentId; the spinner follows the main one.
  on('turn.start', async ($, e, next) => {
    if (e.agentId === undefined) {
      const seed = Math.floor(Math.random() * 1_000_000)
      await update($, game, g => ({ ...g, seed }))
      turnStartedAt = Date.now()
      scheduleAuto($)
    }

    return next(e)
  })

  on('turn.complete', ($, e, next) => {
    if (e.agentId === undefined) {
      auto?.cancel()
      auto = undefined
      turnStartedAt = 0
    }

    return next(e)
  })

  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'whip',
      description: 'Show or hide the pixel whip under the spinner while Claude works',
    })
    await $.command.register({
      name: 'whip-stats',
      description: 'All-time hits, knock-outs and coffees of the pixel whip',
    })

    return next(e)
  })

  on('command.run', { command: 'whip' }, async $ => {
    const wasHidden = await read($, isHidden)
    await update($, isHidden, () => !wasHidden)

    return { text: wasHidden ? words.shown : words.hidden }
  })

  on('command.run', { command: 'whip-stats' }, async $ => {
    return { text: words.stats(await count($, 'hits'), await count($, 'kos'), await count($, 'coffees')) }
  })

  // The spinner's row is there only while Claude works, and has no frame.
  on('ui.render', { component: 'Spinner' }, async ($, e, next) => {
    // The terminal draws no Svg.
    if (e.surface === 'terminal' || (await read($, isHidden))) {
      return next(e)
    }

    const { Box, Button, Svg } = $.ui.resolve(e)
    const now = await read($, game)

    return (
      <Box flexDirection="column">
        {await next(e)}
        <Box flexWrap="nowrap" alignItems="center" justifyContent="space-between">
          <Svg
            source={now.isPlaying ? deedScene(now, words) : idleScene(now)}
            alt="A pixel whip beside a small orange pixel Claude"
            width={WIDTH * SCALE}
            height={HEIGHT * SCALE}
          />
          {/* Board over one ROW of buttons: a column of three stood taller than the scene and the
              prompt box cut the bottom off. Beside the picture, never over it: VS Code fills a hovered Button. */}
          <Box flexDirection="column" flexShrink={0} alignItems="flex-end">
            <Svg
              source={boardScene(now)}
              alt={`Health ${now.hp} of ${MAX_HP}, ${now.hits} hits`}
              width={BOARD_WIDTH * SCALE}
              height={BOARD_HEIGHT * SCALE}
            />
            <Box flexWrap="nowrap" flexShrink={0}>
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
