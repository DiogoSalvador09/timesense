import { expect, mock, test } from 'claude-code/testing'
import { clock, duration, lineWidth, note } from '../hooks/timing'


const answer = 'word '.repeat(450)
const done = {
  answer, durationMs: 1, isAborted: false, turnId: 't', reason: 'answer',
} as const

test('durations and notes', () => {
  const at = new Date(2026, 11, 29, 9, 37).getTime()
  expect(lineWidth('Cooked', 84_008, at)).toBe('✻ Cooked for 1m 24s · done 9:37'.length)
  expect(lineWidth('Baked', 17_981, at)).toBe('✻ Baked for 17s · done 9:37'.length)
  expect(clock(7900)).toBe('0:07')
  expect(clock(750_000)).toBe('12:30')
  expect(clock(11_112_000)).toBe('3:05:12')
  expect(duration(6000)).toBe('6s')
  expect(duration(250_000)).toBe('4m 10s')
  expect(duration(11_100_000)).toBe('3h 5m')
  expect(note(0, null, true)).toContain('while you were still working')
  expect(note(9000, { endedAt: 0, words: 5, isAborted: true, sentAt: null }, false))
    .toContain('9s after your turn was interrupted')
})

test('a reply carries the gap; the next without an answer does not', async ($, on) => {
  const clock = mock.clock(on, { now: 1_800_000_000_000 })
  const seen: (readonly string[] | undefined)[] = []
  on('prompt.submit', (_, e) => {
    seen.push(e.context)
    return { text: e.text, context: e.context }
  })
  on('turn.complete', (_, e) => ({ text: e.answer }))
  const say = (origin: object, more = {}) =>
    ($.prompt.submit as any)({ text: 'hi', wait: false, origin, ...more })

  await say({ kind: 'composer' })
  await $.turn.complete(done as any)
  await clock.advance(6000)
  await say({ kind: 'task-notification' })
  await say({ kind: 'composer' }, { turnId: 'x' })
  await say({ kind: 'composer' })
  await say({ kind: 'composer' })

  expect(seen[0]?.[0]).toMatch(/Sent [\d-]+ [\d:]+\.$/)
  expect(seen[1]).toBe(undefined)
  expect(seen[2]?.[0]).toContain('still working')
  expect(seen[3]?.[0]).toContain('6s after your 450-word answer finished')
  expect(seen[4]?.[0]).toMatch(/Sent [\d-]+ [\d:]+\.$/)
})

test('time on screen is given only when believable', () => {
  const last = { endedAt: 20_000, shownAt: 5000, words: 300, isAborted: false, sentAt: null }
  expect(note(26_000, last, false)).toContain('21s after it began to appear.')
  expect(note(26_000, { ...last, shownAt: 19_900 }, false)).toContain('answer finished.')
})

const flat = (node: any): string =>
  typeof node === 'string' ? node : [node.children ?? []].flat(9).map(flat).join('')
const CLOSED = '⢔⡢⣒⠄'
const LINE = { word: 'Cogitated', durationMs: 17_300 }
const mountLoop = ($: any, props: object = LINE) =>
  $.ui.mount({ plugin: 'timesense', component: 'TurnDuration', surface: 'terminal', props })
const hold = (on: any) => {
  const held: { value: object } = { value: {} }
  on('state.get', () => ({ value: { value: held.value, version: 1 } }))
  return (ago: number, sentAt: number | null, more = {}) => {
    held.value = {
      endedAt: Date.now() - ago, words: 450, durationMs: 17_000,
      isAborted: false, sentAt, ...more,
    }
  }
}

test('the loop runs, closes when there was time, and clears on reply', async ($, on) => {
  const set = hold(on)
  const look = async () => {
    const ui = await mountLoop($)
    const drawn = flat(await ui.drawn({ in: 'loop' }))
    await ui.advance(3000)
    await ui.unmount()
    return drawn
  }
  set(150_000, null)
  expect(await look()).toBe(` · ${CLOSED} 2:30`)
  set(20_000, null)
  const running = await look()
  expect(running).toContain(' 0:20')
  expect(running.includes(CLOSED)).toBe(false)
  set(65_000, Date.now() - 5000)
  expect(await look()).toBe(' · 1:00')
})

test('only the newest finished turn gets the loop', async ($, on) => {
  const set = hold(on)
  const has = async (props: object) => {
    const ui = await mountLoop($, props)
    const found = (await ui.find({ type: 'Client' })) !== undefined
    await ui.unmount()
    return found
  }
  set(5000, null)
  expect(await has(LINE)).toBe(true)
  expect(await has({ ...LINE, durationMs: 48_000 })).toBe(false)
  expect(await has({ ...LINE, isExpanded: true })).toBe(false)
  set(5000, null, { isAborted: true })
  expect(await has(LINE)).toBe(false)
  set(5000, null, { durationMs: undefined })
  expect(await has(LINE)).toBe(false)
})

test('it keeps running while the window is not focused', async ($, on) => {
  const at = Date.now()
  hold(on)(20_000, null)
  const ui = await mountLoop($)
  await ui.setWindowFocused(false)
  const before = flat(await ui.drawn({ in: 'loop' }))
  while (Date.now() < at + 1200);
  await ui.advance(100)
  expect(before).toContain('0:20')
  expect(flat(await ui.drawn({ in: 'loop' }))).toContain('0:21')
  await ui.unmount()
})
