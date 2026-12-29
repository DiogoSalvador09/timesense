import type { Last } from '../types'

const WORDS_PER_MINUTE = 240

export const countWords = (text: string) =>
  text.split(/\s+/).filter(word => /[\p{L}\p{N}]/u.test(word)).length

export const readingMs = (words: number) =>
  Math.max(3000, (words / WORDS_PER_MINUTE) * 60_000)

export function duration(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000))
  if (s < 60) return `${s}s`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m}m ${s % 60}s`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}h ${m % 60}m`
  return `${Math.floor(h / 24)}d ${h % 24}h`
}

const two = (n: number) => String(n).padStart(2, '0')

export function stamp(ms: number): string {
  const d = new Date(ms)
  const day = `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`
  return `${day} ${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}`
}

/** The one line Claude reads beside a message. */
export function note(now: number, last: Last | null, isMidTurn: boolean): string {
  const sent = `[timing] Sent ${stamp(now)}`
  if (isMidTurn) return `${sent}, while you were still working.`
  if (last === null || last.sentAt !== null) return `${sent}.`
  const gap = duration(now - last.endedAt)
  if (last.isAborted) return `${sent}, ${gap} after your turn was interrupted.`
  return `${sent}, ${gap} after your ${last.words}-word answer finished.`
}

export const RULES = `# Message timing
A [timing] line beside a user message is added automatically by the user's timesense plugin; the user did not write it. It gives the time between your last answer finishing and their message being sent, which includes typing or dictating. Most people read about 240 words a minute.
- Gap far too short to have read the answer: they may not have read it yet. Take a question about it as a plain question, not as a hint that something is wrong. Answer it directly, and do not change the work because of it.
- Gap long enough to read it: a question may well point at a real problem, so check.
- Gap of hours or more: open with one line on where things stand if that helps, and recheck anything that could have changed.
- Sent while you were still working: they had not seen your final answer.
The gap is weak evidence: they may have skimmed, read while you were writing, or stepped away. Their words always outweigh it. A short answer read quickly means nothing. Do not mention the timing or their speed unless they ask.`
