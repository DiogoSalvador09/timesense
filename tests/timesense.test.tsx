import { expect, mock, test } from 'claude-code/testing'
import { clock, duration, note } from '../hooks/timing'


const answer = 'word '.repeat(450)
const done = {
  answer, durationMs: 1, isAborted: false, turnId: 't', reason: 'answer',
} as const

test('durations and notes', () => {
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
const mountLoop = ($: any) =>
  $.ui.mount({
    plugin: 'timesense', component: 'BesidePrompt', surface: 'terminal',
    props: { maxColumns: 20, floatRows: 9, floatColumns: 90, isWorking: false, view: {} },
  })

test('the loop runs, closes when there was time, and clears on reply', async ($, on) => {
  const at = Date.now()
  let value: object = {}
  on('state.get', () => ({ value: { value, version: 1 } }) as any)
  const look = async (ago: number, sentAt: number | null, more = {}) => {
    value = { endedAt: at - ago, words: 450, isAborted: false, sentAt, ...more }
    const ui = await mountLoop($)
    if ((await ui.find({ type: 'Client' })) === undefined) return 'none'
    const drawn = flat(await ui.drawn({ in: 'loop' }))
    await ui.advance(3000)
    await ui.unmount()
    return drawn
  }
  expect(await look(150_000, null)).toBe('    2:30 ⢎⣉⠶⣉⡱')
  const running = await look(20_000, null)
  expect(running).toContain('0:20 ')
  expect(running.length).toBe(14)
  expect(running.includes('⢎⣉⠶⣉⡱')).toBe(false)
  expect(await look(65_000, at - 5000)).toBe('    1:00      ')
  expect(await look(5000, null, { isAborted: true })).toBe('none')
})

test('text beneath is never covered', async ($, on) => {
  const value = { endedAt: Date.now() - 150_000, words: 450, isAborted: false, sentAt: null }
  on('state.get', () => ({ value: { value, version: 1 } }) as any)
  const ui = await mountLoop($)
  await ui.resize({ columns: 14, rows: 1, in: 'loop' })
  await ui.setBeneath(
    [{ x: 0, y: 0, columns: 6, rows: 1, kind: 'conversation' }], { in: 'loop' })
  await ui.advance(100)
  expect(flat(await ui.drawn({ in: 'loop' }))).toBe(' ')
  await ui.unmount()
})

test('it keeps running while the window is not focused', async ($, on) => {
  const at = Date.now()
  const value = { endedAt: at - 20_000, words: 450, isAborted: false, sentAt: null }
  on('state.get', () => ({ value: { value, version: 1 } }) as any)
  const ui = await mountLoop($)
  await ui.setWindowFocused(false)
  const before = flat(await ui.drawn({ in: 'loop' }))
  while (Date.now() < at + 1200);
  await ui.advance(100)
  const after = flat(await ui.drawn({ in: 'loop' }))
  expect(before).toContain('0:20')
  expect(after).toContain('0:21')
  await ui.unmount()
})
