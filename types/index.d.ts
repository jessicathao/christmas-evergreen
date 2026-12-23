/** What the music row shows: the carol playing now, `null` for none, or `unavailable` where nothing can play. */
export type Music = { song: number } | 'unavailable' | null

/** The welcome gift: `waiting` to be opened, `open` while the row reads the letter, `null` once it is gone. */
export type Gift = 'waiting' | 'open' | null

declare module 'claude-code' {
  interface PluginState {
    'christmas-evergreen': { music: Music; gift: Gift }
  }
}
