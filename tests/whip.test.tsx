import { expect, mock, test } from 'claude-code/testing'

import { planFrom } from '../hooks/idle'
import { LANGUAGES, MAX_CHARS } from '../hooks/lang'

const SPINNER = {
  plugin: 'pixel-whip-custom',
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
  const plans = Array.from({ length: 50 }, (_, seed) => planFrom(seed, seed % 2 === 0))
  for (const { blink, twirl, startle, ...acts } of plans) {
    const spans = Object.values(acts).flat().sort((a, b) => a[0] - b[0])
    expect(spans.length).toBeGreaterThan(8)
    expect(spans.every((one, i) => i === 0 || one[0] > spans[i - 1]![1])).toBe(true)
  }
  expect(new Set(plans.map(one => JSON.stringify(one))).size).toBe(50)
})
