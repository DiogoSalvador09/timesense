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

/** The counter: 0:07, 12:30, 3:05:12. */
export function clock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(s / 3600)
  const m = Math.floor(s / 60) % 60
  return `${h > 0 ? `${h}:${two(m)}` : m}:${two(s % 60)}`
}

/**
 * The length of "✻ Cooked for 1m 24s · done 9:37". The engine's line fills the
 * terminal's width and cannot be resized, so the loop floats this far along it.
 */
export function lineWidth(word: string, ms: number, endedAt: number): number {
  const s = Math.floor(ms / 1000)
  const h = Math.floor(s / 3600)
  const m = Math.floor(s / 60) % 60
  const took = `${h > 0 ? `${h}h ` : ''}${s >= 60 ? `${m}m ` : ''}${s % 60}s`
  const at = new Date(endedAt)

  return `✻ ${word} for ${took} · done ${at.getHours()}:${two(at.getMinutes())}`
    .length
}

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
  const line = `${sent}, ${gap} after your ${last.words}-word answer finished`
  // Some sessions hand the text over all at once; then the start is unknown.
  if (last.shownAt === undefined || last.endedAt - last.shownAt < 1000) {
    return `${line}.`
  }
  return `${line} and ${duration(now - last.shownAt)} after it began to appear.`
}

export const RULES = `# Message timing
A [timing] line beside a user message is added automatically by the user's timesense plugin; the user did not write it. It is evidence about one thing: whether they had time to read your last answer. People read about 240 words a minute, and can start while the answer is still appearing. The time includes typing or dictating.
Use it only when a message is ambiguous, such as a question that could be a real question or a hint that something is wrong. A clear statement, request or complaint means what it says at any speed.
- Far too little time to have read the answer: probably a real question from someone who has not finished reading. Answer it plainly and do not assume criticism.
- Enough time: this proves little, because they may have read it or been away. The question may be real or a hint. Answer it honestly, and offer a fix if there is a problem.
- Sent while you were still working: they had not seen your final answer.
- Hours or more: recheck anything that could have changed.
- Timing says nothing about pictures, designs or anything judged at a glance, or about the first lines of an answer.
Whatever the timing, check the work itself before you answer, and never agree or disagree because of the timing. Do not mention the timing or their speed unless they ask.`
