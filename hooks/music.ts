import { atom, update } from 'claude-code'
import type { EngineInterface } from 'claude-code'

import type { Music } from '../types'

export const SONGS = [
  { title: 'Jingle Bells', asset: 'sounds/jingle-bells.wav' },
  { title: 'We Wish You a Merry Christmas', asset: 'sounds/we-wish-you.wav' },
  { title: 'Deck the Halls', asset: 'sounds/deck-the-halls.wav' },
  { title: 'Joy to the World', asset: 'sounds/joy-to-the-world.wav' },
  { title: 'Silent Night', asset: 'sounds/silent-night.wav' },
] as const

const music = atom({ plugin: 'christmas-evergreen', key: 'music' } as const, null)

let playing: AbortController | undefined

/** Plays the carols one after another from `first`, round and round until stopped. */
export async function play($: EngineInterface, first: number): Promise<void> {
  playing?.abort()
  const mine = new AbortController()
  playing = mine

  for (let song = first % SONGS.length; !mine.signal.aborted; song = (song + 1) % SONGS.length) {
    const { asset } = SONGS[song] ?? SONGS[0]
    const now: Music = { song }
    await update($, music, () => now)
    const startedAt = await $.clock.now()
    let canPlay = true

    try {
      await $.audio.play({ asset }, { gain: 0.45, signal: mine.signal })
    } catch (error) {
      canPlay = false
      $.ui.log(String(error))
    }

    // A computer with no player skips the clip at once: stop there, or this would spin.
    const wasSkipped = (await $.clock.now()) - startedAt < 1_000

    if (!mine.signal.aborted && (!canPlay || wasSkipped)) {
      mine.abort()
      await update($, music, () => 'unavailable' as const)
    }
  }
}

export async function stop($: EngineInterface): Promise<void> {
  playing?.abort()
  playing = undefined
  await update($, music, () => null)
}
