import type { ThemeSetArgs } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'

import { countdown } from '../hooks/countdown'
import { checkColors } from '../hooks/make-colors.js'
import { problems } from '../hooks/register'

test('counts calendar days, the eve, the day and the year after', async () => {
  expect(countdown(new Date(2026, 11, 1, 23, 59))).toBe('🎄 24 days to Christmas 🎁')
  expect(countdown(new Date(2026, 11, 23, 23, 59))).toBe('🎄 2 days to Christmas 🎁')
  expect(countdown(new Date(2026, 11, 24, 0, 0))).toBe('🎅 24h 0m to Christmas 🎁')
  expect(countdown(new Date(2026, 11, 24, 9, 30))).toBe('🎅 14h 30m to Christmas 🎁')
  expect(countdown(new Date(2026, 11, 24, 23, 59, 30))).toBe('🎅 1m to Christmas 🎁')
  expect(countdown(new Date(2026, 11, 25, 0, 0))).toBe('🎅 Merry Christmas · Giáng sinh vui vẻ! 🎄')
  expect(countdown(new Date(2026, 11, 26))).toBe('🎄 364 days to Christmas 🎁')
  expect(countdown(new Date(2026, 5, 25))).toBe('🎄 183 days to Christmas 🎁')
})

test('sets a paintable look, and the line turns over at midnight', async ($, on) => {
  const clock = mock.clock(on, { now: new Date(2026, 11, 24, 23, 58).getTime() })
  const lines: (string | undefined)[] = []
  const looks: ThemeSetArgs[] = []

  on('ui.status', (_, e) => {
    lines.push(e.text)

    return { value: undefined }
  })
  on('theme.set', (_, e) => {
    looks.push(e)

    return { value: { isDrawn: true, requestId: 'theme' } }
  })
  on('session.start', (_, e) => ({ cwd: e.cwd }))

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await clock.advance(120_000)

  expect(lines[0]).toBe('🎅 2m to Christmas 🎁')
  expect(lines[lines.length - 1]).toBe('🎅 Merry Christmas · Giáng sinh vui vẻ! 🎄')
  expect(looks.length).toBe(1)
  expect(problems.filter(line => line.startsWith("Desktop won't paint"))).toEqual([])
  // A misspelled color name paints nothing. Contrast notes, which still paint, read `is 4.30:1`.
  const faults = checkColors(looks[0]?.colors).filter(line => !/ is \d+\.\d+:1 /.test(line))
  expect(faults).toEqual([])
  // The contrast notes left are on borders, switches and button hovers, never on reading text.
  expect(problems.filter(line => line.startsWith('text-'))).toEqual([])
})

test('draws the scene on the desktop and mobile apps', async $ => {
  for (const surface of ['desktop', 'mobile'] as const) {
    const ui = await $.ui.mount({
      plugin: 'christmas-evergreen',
      surface,
      component: 'Backdrop',
      props: { scene: 'christmas', plugin: 'christmas-evergreen', glass: false },
    })

    expect(await ui.find({ type: 'Svg' })).toBeDefined()
    await ui.unmount()
  }
})

const ROW = {
  plugin: 'christmas-evergreen',
  component: 'AbovePrompt',
  props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 10, bodyColumns: 80, scroll: { offset: 0, bodyRows: 10 }, view: {} },
} as const

test('the music row plays, goes on to the next carol, skips and stops', async ($, on) => {
  const clock = mock.clock(on)
  const played: string[] = []

  on('audio.play', async (_, e) => {
    played.push('asset' in e.clip ? String(e.clip.asset) : '?')
    await clock.sleep(20_000)

    return { value: undefined }
  })

  for (const surface of ['desktop', 'terminal'] as const) {
    played.length = 0
    const ui = await $.ui.mount({ ...ROW, surface })
    await ui.press({ key: 'play' })
    await clock.settle()
    expect(await ui.find({ type: 'Text', text: /Jingle Bells/ })).toBeDefined()

    await clock.advance(20_000)
    expect(await ui.find({ type: 'Text', text: /We Wish You/ })).toBeDefined()

    await ui.press({ key: 'next' })
    await clock.settle()
    expect(await ui.find({ type: 'Text', text: /Deck the Halls/ })).toBeDefined()

    await ui.press({ key: 'stop' })
    await clock.advance(60_000)
    expect(await ui.find({ key: 'play' })).toBeDefined()
    expect(played.map(asset => asset.replace(/^.*sounds./, ''))).toEqual(['jingle-bells.mp3', 'we-wish-you.mp3', 'deck-the-halls.mp3'])
    await ui.unmount()
  }
})

test('a computer with no player says so and does not spin', async ($, on) => {
  const clock = mock.clock(on)
  let plays = 0

  on('audio.play', () => {
    plays += 1

    return { value: undefined }
  })

  const ui = await $.ui.mount({ ...ROW, surface: 'desktop' })
  await ui.press({ key: 'play' })
  await clock.settle()
  expect(await ui.find({ type: 'Text', text: /nothing that can play/ })).toBeDefined()
  // The full carol, then its short verse, and no more.
  expect(plays).toBe(2)
  await ui.unmount()
})

test('an app that takes only short clips gets the short verses', async ($, on) => {
  const clock = mock.clock(on)
  const played: string[] = []

  on('audio.play', async (_, e) => {
    const asset = 'asset' in e.clip ? String(e.clip.asset) : '?'
    played.push(asset.replace(/^.*sounds./, ''))

    if (asset.endsWith('.mp3')) {
      throw new Error('PCM WAV only')
    }

    await clock.sleep(20_000)

    return { value: undefined }
  })

  const ui = await $.ui.mount({ ...ROW, surface: 'desktop' })
  await ui.press({ key: 'play' })
  await clock.settle()
  await clock.advance(20_000)
  expect(await ui.find({ type: 'Text', text: /We Wish You/ })).toBeDefined()
  await ui.press({ key: 'stop' })
  await clock.settle()
  expect(played).toEqual(['jingle-bells.mp3', 'jingle-bells.wav', 'we-wish-you.wav'])
  await ui.unmount()
})

test('the gift waits until it is opened, then never comes back', async ($, on) => {
  mock.clock(on)
  const kept = new Map<string, unknown>()
  const panes: string[] = []

  on('store.get', (_, e) => ({ value: kept.get(e.key) as never }))
  on('store.set', (_, e) => {
    kept.set(e.key, e.value)

    return { value: undefined as never }
  })
  on('ui.open', (_, e) => {
    panes.push(e.id)

    return { value: { isPlaced: true } }
  })
  on('ui.close', (_, e) => {
    panes.splice(panes.indexOf(e.id), 1)

    return { value: undefined }
  })
  on('ui.status', () => ({ value: undefined }))
  on('theme.set', () => ({ value: { isDrawn: true, requestId: 'theme' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))

  const start = { cwd: '/', surface: 'desktop', isInteractive: true } as const
  await $.session.start(start)
  const row = await $.ui.mount({ ...ROW, surface: 'desktop' })
  expect(await row.find({ type: 'Text', text: /gift from Jessica/ })).toBeDefined()

  // Left unopened, it is still there in the next chat.
  await $.session.start(start)
  await row.press({ key: 'open-gift' })
  expect(panes).toEqual(['gift'])

  for (const surface of ['desktop', 'terminal'] as const) {
    const pane = await $.ui.mount({
      plugin: 'christmas-evergreen',
      component: 'Pane',
      requestId: 'gift',
      surface,
      props: { title: 'A gift from Jessica', isFocused: true, bodyColumns: 120, placement: 'full', scroll: { offset: 0, bodyRows: 40 }, view: {} },
    })
    expect(await pane.find(surface === 'desktop' ? { type: 'Svg' } : { type: 'Text', text: /With love, Jessica/ })).toBeDefined()

    if (surface === 'terminal') {
      await pane.press({ key: 'thanks' })
    }

    await pane.unmount()
  }

  expect(panes).toEqual([])
  // The music row is back, and stays in every later chat.
  expect(await row.find({ key: 'play' })).toBeDefined()
  await $.session.start(start)
  expect(await row.find({ key: 'open-gift' })).toBeUndefined()
  expect(await row.find({ key: 'play' })).toBeDefined()
  await row.unmount()
})

test('with nowhere to open, the row reads the letter out', async ($, on) => {
  on('store.get', () => ({ value: undefined as never }))
  on('store.set', () => ({ value: undefined as never }))
  on('ui.open', () => ({ value: { isPlaced: false, reason: 'no room' } }))
  on('ui.status', () => ({ value: undefined }))
  on('theme.set', () => ({ value: { isDrawn: true, requestId: 'theme' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  mock.clock(on)

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const row = await $.ui.mount({ ...ROW, surface: 'desktop' })
  await row.press({ key: 'open-gift' })
  expect(await row.find({ type: 'Text', text: /With love, Jessica/ })).toBeDefined()
  await row.press({ key: 'thanks' })
  expect(await row.find({ key: 'play' })).toBeDefined()
  await row.unmount()
})
