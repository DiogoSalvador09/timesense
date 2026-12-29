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

test('time on screen is given only when believable', () => {
  const last = { endedAt: 20_000, shownAt: 5000, words: 300, isAborted: false, sentAt: null }
  expect(note(26_000, last, false)).toContain('21s after it began to appear.')
  expect(note(26_000, { ...last, shownAt: 19_900 }, false)).toContain('answer finished.')
})

test('the loop runs, closes when there was time, and clears on reply', async ($, on) => {
  const at = Date.now()
  let value: object = {}
  on('state.get', () => ({ value: { value, version: 1 } }) as any)
  const look = async (ago: number, sentAt: number | null, more = {}) => {
    value = { endedAt: at - ago, words: 450, isAborted: false, sentAt, ...more }
    const ui = await ($.ui.mount as any)({
      plugin: 'timesense', component: 'AbovePrompt', surface: 'terminal',
      props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 9,
        bodyColumns: 90, scroll: { offset: 0, bodyRows: 8 }, view: {} },
    })
    if ((await ui.find({ type: 'Client' })) === undefined) return 'none'
    const drawn: any = await ui.drawn({ in: 'loop' })
    await ui.advance(3000)
    await ui.unmount()
    return [drawn.children ?? []].flat(3).join('')
  }
  const closed = await look(999_000, null)
  expect(closed).toBe('⢎⣉⠶⣉⡱')
  const running = await look(20_000, null)
  expect(running.length).toBe(5)
  expect(running === closed).toBe(false)
  expect(await look(300_000, at - 5000)).toBe('')
  expect(await look(5000, null, { isAborted: true })).toBe('none')
})
