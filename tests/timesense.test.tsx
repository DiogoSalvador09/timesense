import { expect, mock, test } from 'claude-code/testing'
import { duration, note } from '../hooks/timing'


const answer = 'word '.repeat(450)
const done = {
  answer, durationMs: 1, isAborted: false, turnId: 't', reason: 'answer',
} as const

test('durations and notes', () => {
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

const mountBar = ($: any, last: object) => {
  return $.ui.mount({
    plugin: 'timesense', component: 'AbovePrompt', surface: 'terminal',
    props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 10,
      bodyColumns: 100, scroll: { offset: 0, bodyRows: 9 }, view: {} },
  })
}

test('time on screen is counted when known', () => {
  const last = { endedAt: 20_000, shownAt: 5000, words: 300, isAborted: false, sentAt: null }
  expect(note(26_000, last, false)).toContain(
    '6s after your 300-word answer finished and 21s after it began to appear.',
  )
})

test('the bar draws in each phase', async ($, on) => {
  const at = Date.now()
  let value: object = {}
  on('state.get', () => ({ value: { value, version: 1 } }) as any)
  for (const [ago, sent, words] of [
    [500, null, /1s \/ 1m 53s/],
    [20_000, null, /20s \/ 1m 53s/],
    [80_000, null, /1m 20s \/ 1m 53s/],
    [112_700, null, /1m 53s read/],
    [113_000, null, /1m 53s read/],
    [113_350, null, /1m 53s read/],
    [999_000, null, /1m 53s read/],
    [80_000, at - 100, /replied in 1m 20s/],
    [80_000, at - 300, /replied in 1m 20s/],
    [60_000, at - 5000, /replied in 55s/],
  ] as const) {
    value = { endedAt: at - ago, words: 450, isAborted: false, sentAt: sent }
    const ui = await mountBar($, value)
    const label = await ui.find({ type: 'Text', text: words, in: 'bar' })
    expect(label === undefined).toBe(false)
    await ui.advance(5000)
    await ui.unmount()
  }
})

test('short and interrupted answers get no bar', async ($, on) => {
  let value: object = {}
  on('state.get', () => ({ value: { value, version: 1 } }) as any)
  for (const change of [{ words: 5 }, { isAborted: true }]) {
    value = { endedAt: Date.now(), words: 450, isAborted: false, sentAt: null, ...change }
    const ui = await mountBar($, value)
    expect((await ui.find({ type: 'Client' })) === undefined).toBe(true)
    await ui.unmount()
  }
})
