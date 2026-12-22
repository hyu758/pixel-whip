import { expect, mock, test } from 'claude-code/testing'

import { planFrom } from '../hooks/idle'
import { LANGUAGES, MAX_CHARS, wordsOf } from '../hooks/lang'
import { stanceAt } from '../hooks/motion'
import { START, after, goOn, rest } from '../hooks/rules'
import { boardScene, deedScene, idleScene } from '../hooks/scene'
import type { Deed, Game } from '../types'

const SPINNER = {
  plugin: 'clout',
  component: 'Spinner',
  requestId: 'main',
  props: { word: 'Sauteing', message: null, suffix: '…', mode: 'thinking' },
} as const

test('a press lashes, and the spinner keeps its words', async ($, on) => {
  const clock = mock.clock(on)
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)

    return <Text>engine</Text>
  })

  const ui = await $.ui.mount({ ...SPINNER, surface: 'vscode' })
  const source = async () => (await ui.find({ type: 'Svg' }))?.props.source

  expect(await ui.find({ type: 'Text', text: /engine/ })).toBeDefined()
  expect(await source()).toContain('id="idle-')
  await ui.press({ key: 'whip' })
  expect(await source()).toContain('id="turn-1"')
  await ui.press({ key: 'whip' })
  expect(await source()).toContain('id="turn-2"')
  await clock.advance(3000)
  expect(await source()).toContain('id="idle-')
  await ui.unmount()
})

test('it lashes by itself every 15 to 30 seconds, only during a turn', async ($, on) => {
  const clock = mock.clock(on)
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)

    return <Text>engine</Text>
  })

  const ui = await $.ui.mount({ ...SPINNER, surface: 'vscode' })
  const source = async () => (await ui.find({ type: 'Svg' }))?.props.source
  // Steps through the time, counting each new lash as it is drawn.
  const lashesIn = async (seconds: number) => {
    const seen = new Set<string>()
    for (let i = 0; i < seconds; i += 1) {
      await clock.advance(1000)
      const id = /id="(turn-\d+)"/.exec(String(await source()))?.[1]
      if (id) seen.add(id)
    }

    return seen.size
  }

  expect(await lashesIn(60)).toBe(0)
  await $.turn.start({ text: 'hi', turnId: 't1' })
  expect(await lashesIn(14)).toBe(0)
  expect(await lashesIn(17)).toBeGreaterThan(0)
  const more = await lashesIn(300)
  expect(more).toBeGreaterThan(8)
  expect(more).toBeLessThan(22)

  await $.turn.complete({
    answer: 'done',
    durationMs: 1,
    isAborted: false,
    turnId: 't1',
    reason: 'answer',
  })
  await clock.advance(3000)
  expect(await lashesIn(60)).toBe(0)
  await ui.unmount()
})

test('blows take health, coffee gives it back, and none left is a K.O.', async ($, on) => {
  const clock = mock.clock(on)
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)

    return <Text>engine</Text>
  })

  const ui = await $.ui.mount({ ...SPINNER, surface: 'vscode' })
  const health = async () => (await ui.findAll({ type: 'Svg' })).map(one => String(one.props.alt)).join()
  const press = async (key: string) => {
    await ui.press({ key })
    await clock.advance(3000)
  }

  await press('whip')
  expect(await health()).toContain('Health 9 of')
  await press('slipper')
  expect(await health()).toContain('Health 7 of')
  await press('coffee')
  expect(await health()).toContain('Health 10 of')

  for (let i = 0; i < 4; i += 1) await press('slipper')
  await ui.press({ key: 'slipper' })
  expect(await health()).toContain('Health 0 of')
  await clock.advance(3000)
  expect(await health()).toContain('Health 10 of')
  await ui.unmount()
})

test('every bubble fits its words, in every language', () => {
  for (const [code, words] of Object.entries(LANGUAGES)) {
    const { shown, hidden, ...bubbles } = words
    const long = Object.values(bubbles).flat().filter(one => one.length > MAX_CHARS)
    expect(`${code}: ${long.join()}`).toBe(`${code}: `)
  }
})

for (const [language, shout] of [['en', 'Chop chop!'], ['vi', 'Lẹ lẹ coi!']] as const) {
  test(`it speaks the language chosen: ${language}`, { options: { language } }, async ($, on) => {
    mock.clock(on)
    const ui = await $.ui.mount({ ...SPINNER, surface: 'vscode' })
    await ui.press({ key: 'whip' })
    expect(String((await ui.find({ type: 'Svg' }))?.props.source)).toContain(shout)
    await ui.unmount()
  })
}

test('idle acts never overlap, and another seed gives another order', () => {
  const plans = Array.from({ length: 50 }, (_, seed) => planFrom(seed, 'think', seed % 2 === 0))
  for (const { blink, twirl, startle, ...acts } of plans) {
    const spans = Object.values(acts).flat().sort((a, b) => a[0] - b[0])
    expect(spans.length).toBeGreaterThan(8)
    expect(spans.every((one, i) => i === 0 || one[0] > spans[i - 1]![1])).toBe(true)
  }
  expect(new Set(plans.map(one => JSON.stringify(one))).size).toBe(50)
})

test('the crab acts out what Claude is at, however quick the tool', async ($, on) => {
  const clock = mock.clock(on)
  let takes = 0
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('tool.run', async () => {
    if (takes > 0) await clock.sleep(takes)

    return { result: {} }
  })
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)

    return <Text>engine</Text>
  })

  const ui = await $.ui.mount({ ...SPINNER, surface: 'vscode' })
  const at = async () =>
    /id="idle-([a-z]+)/.exec(String((await ui.find({ type: 'Svg' }))?.props.source))?.[1]
  await $.turn.start({ text: 'hi', turnId: 't1' })
  expect(await at()).toBe('think')

  // Two at once, both over in no time: each still gets its turn on show.
  await $.tool.run({ tool: 'Read', file_path: '/a', tool_use_id: 'u1' })
  await $.tool.run({ tool: 'Edit', file_path: '/a', old_string: 'a', new_string: 'b', tool_use_id: 'u2' })
  expect(await at()).toBe('read')
  await clock.advance(1900)
  expect(await at()).toBe('edit')
  await clock.advance(1900)
  expect(await at()).toBe('think')

  // A long one shows for as long as it runs. All within 15 s: then the whip cracks.
  takes = 8000
  const run = $.tool.run({ tool: 'Bash', command: 'ls', tool_use_id: 'u3' })
  await clock.advance(7000)
  expect(await at()).toBe('run')
  await clock.advance(1000)
  await run
  await clock.advance(700)
  expect(await at()).toBe('think')
  await ui.unmount()
})

const CLOUT = {
  command: 'clout',
  args: '',
  origin: { kind: 'sdk' },
  presentation: { isFullscreen: false, columns: 80 },
} as const

test('/clout hides the scene and brings it back', async ($, on) => {
  mock.clock(on)
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)

    return <Text>engine</Text>
  })
  const ui = await $.ui.mount({ ...SPINNER, surface: 'vscode' })
  expect(await ui.find({ type: 'Svg' })).toBeDefined()
  await $.command.run(CLOUT)
  expect(await ui.find({ type: 'Svg' })).toBeUndefined()
  await $.command.run(CLOUT)
  expect(await ui.find({ type: 'Svg' })).toBeDefined()
  await ui.unmount()
})

test('each scene takes over from where the last one was, however quick the presses', () => {
  const deeds: readonly Deed[] = ['whip', 'whip', 'slipper', 'whip', 'coffee', 'whip', 'whip', 'whip', 'slipper']
  for (const gap of [40, 110, 200, 330, 700, 1500]) {
    let g: Game = { ...START, since: 1_000_000, seed: gap }
    let now = 1_000_000 + 3000
    // Neither the crab nor any point of the whip is elsewhere the moment after a change.
    const same = (next: Game) => {
      const [a, b] = [stanceAt(g, now), stanceAt(next, now)]
      expect(Math.hypot(a.body.x - b.body.x, a.body.y - b.body.y)).toBeLessThan(0.01)
      expect(Math.max(...a.rope.map((v, i) => Math.abs(v - b.rope[i]!)))).toBeLessThan(0.02)
      g = next
    }
    for (const deed of [...deeds, ...deeds]) {
      same(after(g, deed, now, wordsOf('en')))
      expect(stanceAt(g, now + 5000).body.y).toBeGreaterThan(-12)
      now += gap
    }
    now = g.since + 2700
    same(rest(g, now))
    now += 4321
    same({ ...goOn(g, now), mood: 'read' })
  }
})

test('no picture is over what VS Code draws, and the board is a still one', () => {
  let longest = 0
  let g: Game = { ...START, since: 1_000_123 }
  for (let i = 0; i < 40; i += 1) {
    for (const mood of ['think', 'read', 'edit', 'run'] as const) {
      longest = Math.max(longest, idleScene({ ...START, since: 1_000_123, mood, seed: i, hp: i % 11 }).length)
    }
    g = after(g, i % 9 === 8 ? 'coffee' : i % 2 ? 'slipper' : 'whip', g.since + 90 + (i % 7) * 60, wordsOf('vi'))
    const picture = deedScene(g)
    expect(/NaN|undefined|Infinity/.exec(picture)).toBeNull()
    longest = Math.max(longest, picture.length)
  }
  expect(longest).toBeLessThan(131_072)
  expect(boardScene(g)).not.toContain('animation')
})

test('a game an earlier version stored is declined', async ($, on) => {
  // What the code before an update wrote stays through the reload.
  on('state.get', (_, e, next) =>
    e.key === 'game' ? { value: { value: { turn: 3, hp: 4, isPlaying: true }, version: 1 } } : next(e),
  )
  const ui = await $.ui.mount({ ...SPINNER, surface: 'vscode' })
  expect(String((await ui.find({ type: 'Svg' }))?.props.source)).toContain('id="idle-think-')
  await ui.unmount()
})
