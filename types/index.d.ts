/** The last finished answer, and when the person replied to it (null: not yet). */
export type Last = {
  endedAt: number
  /** When its text began to appear; absent if unknown. */
  shownAt?: number
  words: number
  /** How long the turn took: finds its line in the transcript. */
  durationMs?: number
  isAborted: boolean
  sentAt: number | null
}

declare module 'claude-code' {
  interface PluginState {
    timesense: { last: Last | null }
  }
}
