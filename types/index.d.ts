/** What the music row shows: the carol playing now, `null` for none, or `unavailable` where nothing can play. */
export type Music = { song: number } | 'unavailable' | null

declare module 'claude-code' {
  interface PluginState {
    'christmas-evergreen': { music: Music }
  }
}
