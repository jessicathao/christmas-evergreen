import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, ThemeSetArgs, ThemeSound } from 'claude-code'

import { countdown } from './countdown'
import { GIFT } from './gift'
import { makeColors } from './make-colors.js'
import { SONGS, play, stop } from './music'
import { SCENE } from './scene'

// The same value music.ts writes: each file has to declare what it reads.
const music = atom({ plugin: 'christmas-evergreen', key: 'music' } as const, null)

// The gift from Jessica: waiting to be opened, open, or null once it has been.
const gift = atom({ plugin: 'christmas-evergreen', key: 'gift' } as const, null)
const GIFT_PANE = 'gift'
// Kept across every chat on the computer, so the gift comes once.
const GIFT_OPENED = 'giftOpened'
const GIFT_WORDS =
  'Merry Christmas! Thank you for inviting my Tiny Lives friends into your chats. I hope they keep you company and make every day a little cozier. Giáng sinh vui vẻ! With love, Jessica'

export const { theme, problems } = makeColors({
  label: 'Tiny Lives Christmas',
  only: 'dark',
  roles: {
    accent: '#c9a557', // muted gold
    danger: '#c8405c', // cranberry
    success: '#6fa77a', // fir
    warning: '#d98b45', // candle amber
    pro: '#b08bb5', // sugar plum
  },
  dark: {
    gray: {
      anchors: {
        'surface-0': '#0d1f18',
        'surface-1': '#11251d',
        'surface-2': '#152b22',
        'surface-3': '#172d24',
        'text-primary': '#f5ecd9',
        'text-secondary': '#d9cfb9',
        'text-muted': '#b0ab95',
      },
    },
    git: {
      added: '#8cc997',
      removed: '#f08a9d',
      modified: '#e0bd6c',
      merged: '#cbb0d0',
      closed: '#f08a9d',
      conflicting: '#f0a35e',
      draft: '#c0bba6',
    },
  },
})

const COLORS: ThemeSetArgs = {
  colors: {
    ...theme,
    inputs: {
      dark: {
        ...theme.inputs.dark,
        // The person's own messages sit on deep cranberry.
        'bg-user-message': '#54182a',
        'text-user-message': '#f8eedb',
      },
    },
  },
  overrideColorScheme: 'dark',
}

const IVORY = '#fff6e6'
const BUBBLE = { color: IVORY, radius: 18, borderWidth: 2, paddingX: 16, paddingY: 10 } as const

const LOOK: ThemeSetArgs = {
  ...COLORS,
  // The app lays this glass over the whole conversation, so keep it thin: thicker, it fogs the characters.
  backdrop: { scene: 'christmas', glass: { blur: 1, tint: '#0d1f18', opacity: 0.28 } },
  style: {
    Heading: { color: '#ffd86b' },
    // Solid, so a sticker that ends up behind a reply never shows through its words.
    AssistantMessage: { color: '#f5ecd9', backgroundColor: '#10251d', borderColor: '#b98a35', borderWidth: 1, radius: 14, paddingX: 16, paddingY: 12 },
    ToolUse: { color: '#d9cfb9', backgroundColor: '#10251d', borderColor: '#8f1a34', borderWidth: 1, radius: 8, paddingX: 8 },
    // Each message takes one wrapping paper and keeps it.
    UserMessage: [
      // Red velvet with a gold edge.
      { ...BUBBLE, backgroundColor: '#8f1a34', fill: { gradient: { angle: 135, stops: ['#a81f3c', '#6d0f25'] } }, borderColor: '#ffd86b' },
      // Gold foil with a red edge, and dark words.
      { ...BUBBLE, color: '#3a0a14', backgroundColor: '#f0bf4c', fill: { gradient: { angle: 135, stops: ['#ffe9a3', '#f0bf4c', '#dfa437'] } }, borderColor: '#c22a48' },
      { ...BUBBLE, backgroundColor: '#6d0f25', fill: { gradient: { angle: 135, stops: ['#7d1530', '#4a0819'] } }, borderColor: '#e2a92f' },
      // One pine green, so the red and gold stand out.
      { ...BUBBLE, backgroundColor: '#17603f', fill: { gradient: { angle: 135, stops: ['#17603f', '#0d4029'] } }, borderColor: '#ffd86b' },
    ],
  },
}

// Heard once the person turns on the speaker in the session's title bar. The tunes are the
// residents' own from Tiny Lives, an octave up: Dot answers a message, Biscuit ends a turn.
const SOUND: ThemeSound = {
  cues: {
    send: { layers: [{ wave: 'bell', notes: ['G5', 'G5', 'C6', 'G5'], step: 0.13, gain: 0.16 }] },
    done: { layers: [{ wave: 'bell', notes: ['C5', 'E5', 'G5', 'C6', 'G5'], step: 0.14, gain: 0.2 }], reverb: 0.3 },
    click: { layers: [{ wave: 'bell', notes: ['C5', 'D5', 'E5', 'G5', 'A5', 'C6', 'D6', 'E6', 'G6'], gain: 0.25 }], reverb: 0.3 },
  },
}

const HELPERS = ['🐶 Biscuit', '🐱 Miso', '🐥 Dot', '🐰 Juniper', '🦉 Olive', '🐭 Pip', '🐭 Squeak', '🦔 Bramble', '👵 Nora', '🔭 Leo'] as const

/** Who in the house is on a job: the same one each time it is drawn. */
export function helperFor(job: string): string {
  let sum = 0

  for (const character of job) {
    sum += character.codePointAt(0) ?? 0
  }

  return HELPERS[sum % HELPERS.length] ?? HELPERS[0]
}

async function dress($: EngineInterface): Promise<void> {
  // An older build may refuse `sound` or `style`, so try with less each time. Without the
  // style's solid panels the scene could sit behind words, so the last try is the colors alone.
  for (const look of [{ ...LOOK, sound: SOUND }, LOOK, COLORS]) {
    try {
      await $.theme.set(look)

      return
    } catch (error) {
      $.ui.log(String(error))
    }
  }
}

/** Puts the gift out if it was never opened, and takes it away if another chat opened it. */
async function checkGift($: EngineInterface): Promise<void> {
  try {
    const wasOpened = (await $.store.get(GIFT_OPENED)) === true
    const now = await update($, gift, was => (was === 'open' ? was : wasOpened ? null : 'waiting'))

    if (now === 'waiting') {
      // A gift tab left from before would only be renamed, out of sight, by the next open.
      await $.ui.close({ id: GIFT_PANE })
    }
  } catch (error) {
    // No gift is better than one that comes back every time.
    $.ui.log(String(error))
  }
}

/** The gift's size in CSS pixels where a pane has to be told one, estimated from its text cells. */
export function giftSize(columns: number, rows: number): { width: number; height: number } {
  const width = Math.round(Math.max(300, Math.min(1500, columns * 7.5 - 24, (rows * 18 - 84) * (1000 / 640))))

  return { width, height: Math.round(width * 0.64) }
}

async function openGift($: EngineInterface): Promise<void> {
  // The row reads the letter out until the person is done with it: the pane may be hidden.
  await update($, gift, () => 'open' as const)
  await $.ui.close({ id: GIFT_PANE })
  await $.ui.open({ id: GIFT_PANE, title: 'A gift from Jessica', placement: 'full', focus: true, closeOnEscape: true, holdToasts: true, backgroundColor: '#12281f' })
}

/** The letter has been read: the gift goes, for good. */
async function finishGift($: EngineInterface): Promise<void> {
  await update($, gift, () => null)

  try {
    await $.store.set(GIFT_OPENED, true)
  } catch (error) {
    $.ui.log(String(error))
  }
}

async function thankJessica($: EngineInterface): Promise<void> {
  await finishGift($)
  await $.ui.close({ id: GIFT_PANE })
}

let shown: string | undefined
let timer: { cancel: () => void } | undefined

async function tick($: EngineInterface): Promise<void> {
  const line = countdown(new Date(await $.clock.now()))

  if (line !== shown) {
    shown = line
    $.ui.status(line)
  }
}

export const register: Register = on => {
  on('ui.render', { component: 'Backdrop' }, ($, e, next) => {
    if (e.props.plugin !== $.plugin.name || (e.surface !== 'desktop' && e.surface !== 'mobile')) {
      return next(e)
    }

    const { Svg } = $.ui.resolve(e)

    return Svg({
      source: SCENE,
      alt: 'Christmas at the Tiny Lives house: Nora and Leo by the tree, Santa with his sack, and Olive, Juniper, Miso, Pip, Squeak, Dot, Bramble and Biscuit in Santa hats',
      isInteractive: true,
    })
  })

  on('ui.render', { component: 'Spinner' }, ($, e, next) =>
    next({ ...e, props: { ...e.props, word: `${helperFor(e.props.word)} · ${e.props.word}` } }),
  )

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey || e.plugin !== $.plugin.name) {
      return next(e)
    }

    const { Box, Button, Text } = $.ui.resolve(e)
    const present = await read($, gift)

    if (present === 'waiting') {
      return (
        <Box gap="sm" justifyContent="space-between">
          <Text bold color="#ffd86b">🎁 You have a gift from Jessica!</Text>
          <Button key="open-gift" label="🎀 Open it" onPress={() => openGift($)} />
        </Box>
      )
    }

    if (present === 'open') {
      return (
        <Box gap="sm" justifyContent="space-between">
          <Text>💌 {GIFT_WORDS}</Text>
          <Box gap="sm">
            <Button key="open-gift" label="🎀 Open it again" onPress={() => openGift($)} />
            <Button key="thanks" label="Thank you 💛" onPress={() => thankJessica($)} />
          </Box>
        </Box>
      )
    }

    const now = await read($, music)

    if (now === 'unavailable') {
      return <Text dimColor>🎵 This computer has nothing that can play the carols.</Text>
    }

    if (now === null) {
      return (
        <Box gap="sm" justifyContent="space-between">
          <Text>🎹 Carols at the Tiny Lives house</Text>
          {/* Not awaited: the music outlives the press. */}
          <Button key="play" label="▶ Play music" onPress={() => void play($, 0)} />
        </Box>
      )
    }

    return (
      <Box gap="sm" justifyContent="space-between">
        <Text wrap="end">🎶 {SONGS[now.song]?.title ?? 'Christmas carols'}</Text>
        <Box gap="sm">
          <Button key="next" label="⏭ Next" onPress={() => void play($, now.song + 1)} />
          <Button key="stop" label="⏹ Stop" onPress={() => stop($)} />
        </Box>
      </Box>
    )
  })

  on('ui.render', { component: 'Pane', requestId: GIFT_PANE }, ($, e) => {
    const thanks = () => thankJessica($)

    if (e.surface === 'terminal') {
      const { Box, Button, Text } = $.ui.resolve(e)

      return (
        <Box flexDirection="column" gap={1}>
          <Text>💌 {GIFT_WORDS}</Text>
          <Button key="thanks" label="Thank you 💛" onPress={thanks} />
        </Box>
      )
    }

    const { Box, Button, Svg } = $.ui.resolve(e)
    const alt = `A present opens and a letter rises out of it. ${GIFT_WORDS}`
    // `e.viewport` is the chat's own column: the pane's size is in its props.
    const { bodyColumns, scroll } = e.props
    const size = giftSize(bodyColumns, scroll.bodyRows)

    return (
      <Box flexDirection="column" alignItems="center" gap="md" width="100%">
        {e.surface === 'desktop' ? (
          // A frame as tall as the pane less the button. The drawing is asked to be wider than
          // any pane, which the app cuts to the frame, and stretches to the frame's height.
          <Box width="100%" height={Math.max(12, scroll.bodyRows - 4)} alignItems="stretch" justifyContent="center">
            <Svg source={GIFT} width={4096} alt={alt} isInteractive />
          </Box>
        ) : (
          <Svg source={GIFT} width={size.width} height={size.height} alt={alt} isInteractive />
        )}
        <Button key="thanks" label="Thank you, Jessica 💛" onPress={thanks} />
      </Box>
    )
  })

  // Closing the gift by hand is a thank-you too.
  on('ui.close', { id: GIFT_PANE }, async ($, e, next) => {
    const result = await next(e)

    if (e.origin.kind === 'person') {
      await finishGift($)
    }

    return result
  })

  on('session.start', async ($, e, next) => {
    // After a reload nothing is playing any more, whatever the row last said.
    await stop($)
    shown = undefined
    await tick($)
    timer?.cancel()
    timer = $.clock.every(60_000, () => tick($))
    await dress($)
    await checkGift($)

    return next(e)
  })
}
