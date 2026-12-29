import { expect, mock, test } from 'claude-code/testing'
import { clock, duration, note } from '../hooks/timing'


const answer = 'word '.repeat(450)
const done = {
  answer, durationMs: 1, isAborted: false, turnId: 't', reason: 'answer',
} as const

test('durations and notes', () => {
  expect(clock(7900)).toBe('₀:₀₇')
  expect(clock(750_000)).toBe('₁₂:₃₀')
  expect(clock(11_112_000)).toBe('₃:₀₅:₁₂')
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

const mountGlass = ($: any, floatRows = 20) =>
  $.ui.mount({
    plugin: 'timesense', component: 'BesidePrompt', surface: 'terminal',
    props: { maxColumns: 20, floatRows, floatColumns: 100, isWorking: false, view: {} },
  })
const flat = (node: any): string =>
  typeof node === 'string' ? node : [node.children ?? []].flat(9).map(flat).join('')
const lines = async (ui: any): Promise<string[]> =>
  (await ui.drawn({ in: 'glass' })).children.map(flat)

test('time on screen is given only when believable', () => {
  const last = { endedAt: 20_000, shownAt: 5000, words: 300, isAborted: false, sentAt: null }
  expect(note(26_000, last, false)).toContain('21s after it began to appear.')
  expect(note(26_000, { ...last, shownAt: 19_900 }, false)).toContain('answer finished.')
})

test('sand falls, the glass turns on reply, then it is full again', async ($, on) => {
  const at = Date.now()
  let value: object = {}
  on('state.get', () => ({ value: { value, version: 1 } }) as any)
  const times: string[] = []
  const look = async (ago: number, sentAt: number | null, more = {}) => {
    value = { endedAt: at - ago, words: 450, isAborted: false, sentAt, ...more }
    const ui = await mountGlass($)
    const drawn = await lines(ui)
    await ui.advance(3000)
    await ui.unmount()
    expect(drawn.length).toBe(2)
    times.push(drawn[0]!.slice(0, 9).trim())
    return drawn.map(line => line.slice(10)).join('\n')
  }
  const full = await look(0, null, { isAborted: true })
  const done = await look(999_000, null)
  expect(done === full).toBe(false)
  expect(await look(300_000, at - 150)).not.toBe(done)
  expect(await look(300_000, at - 5000)).toBe(full)
  expect(await look(60_000, at - 5000)).toBe(full)
  expect(times[4]).toBe('₀:₅₅')
})

test('text beneath is never covered', async ($, on) => {
  const value = { endedAt: 0, words: 450, isAborted: false, sentAt: null }
  on('state.get', () => ({ value: { value, version: 1 } }) as any)
  const ui = await mountGlass($)
  await ui.resize({ columns: 14, rows: 2, in: 'glass' })
  await ui.setBeneath(
    [{ x: 0, y: 0, columns: 14, rows: 1, kind: 'conversation' }], { in: 'glass' })
  await ui.advance(100)
  const drawn = await lines(ui)
  expect(drawn[0]?.trim()).toBe('')
  expect(drawn[1]?.trim() === '').toBe(false)
  await ui.unmount()
})

test('no glass without room for it', async ($, on) => {
  const value = { endedAt: 0, words: 450, isAborted: false, sentAt: null }
  on('state.get', () => ({ value: { value, version: 1 } }) as any)
  const ui = await mountGlass($, 1)
  expect((await ui.find({ type: 'Client' })) === undefined).toBe(true)
  await ui.unmount()
})
