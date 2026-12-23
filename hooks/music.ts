import { atom, update } from 'claude-code'
import type { EngineInterface } from 'claude-code'

import type { Music } from '../types'

// Each carol is two files: the full arrangement (.mp3), and one short verse (.wav, under 1 MiB)
// for an app that is handed the clip and takes only that.
export const SONGS = [
  { title: 'Jingle Bells', asset: 'sounds/jingle-bells' },
  { title: 'We Wish You a Merry Christmas', asset: 'sounds/we-wish-you' },
  { title: 'Deck the Halls', asset: 'sounds/deck-the-halls' },
  { title: 'Joy to the World', asset: 'sounds/joy-to-the-world' },
  { title: 'Silent Night', asset: 'sounds/silent-night' },
] as const

const music = atom({ plugin: 'christmas-evergreen', key: 'music' } as const, null)

let playing: AbortController | undefined

/** Plays the carols one after another from `first`, round and round until stopped. */
export async function play($: EngineInterface, first: number): Promise<void> {
  playing?.abort()
  const mine = new AbortController()
  playing = mine
  let hasFull = true

  for (let song = first % SONGS.length; !mine.signal.aborted; song = (song + 1) % SONGS.length) {
    const { asset } = SONGS[song] ?? SONGS[0]
    const now: Music = { song }
    await update($, music, () => now)

    if (hasFull && !(await playFile($, `${asset}.mp3`, mine.signal))) {
      hasFull = false
    }

    if (!hasFull && !mine.signal.aborted && !(await playFile($, `${asset}.wav`, mine.signal))) {
      mine.abort()
      await update($, music, () => 'unavailable' as const)
    }
  }
}

/** Plays one file to its end. False where nothing played it: a skipped clip returns at once. */
async function playFile($: EngineInterface, asset: string, signal: AbortSignal): Promise<boolean> {
  const startedAt = await $.clock.now()

  try {
    await $.audio.play({ asset }, { gain: 0.45, signal })
  } catch (error) {
    $.ui.log(String(error))

    return signal.aborted
  }

  return signal.aborted || (await $.clock.now()) - startedAt >= 1_000
}

export async function stop($: EngineInterface): Promise<void> {
  playing?.abort()
  playing = undefined
  await update($, music, () => null)
}
