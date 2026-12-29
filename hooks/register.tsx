import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import type { Last } from '../types'
import { WIDTH } from './infinity'
import { countWords, lineWidth, note, readingMs, RULES } from './timing'

const last = atom({ plugin: 'timesense', key: 'last' } as const, null)

// The line's own figure can differ a little from the turn's.
const SAME_TURN_MS = 1000

export const register: Register = on => {
  let shownAt: number | undefined

  on('turn.start', ($, e, next) => {
    if (e.agentId === undefined) shownAt = undefined

    return next(e)
  })

  // Only watches for the first text of each step; every chunk passes unchanged.
  on('turn.step', async function* ($, e, next) {
    const stream = next(e)
    if (e.agentId !== undefined) return yield* stream

    let isWaiting = true
    while (true) {
      const piece = await stream.next()
      if (piece.done) return piece.value
      if (isWaiting && piece.value.kind === 'text' && piece.value.text.trim()) {
        isWaiting = false
        shownAt = await $.clock.now()
      }
      yield piece.value
    }
  })

  on('prompt.compose', async ($, e, next) => {
    const { sections } = await next(e)

    return {
      sections: [
        ...sections,
        { id: 'timesense:rules', text: RULES, scope: 'session' as const },
      ],
    }
  })

  on('prompt.submit', async ($, e, next) => {
    const isPerson = e.origin.kind === 'composer' || e.origin.kind === 'bridge'
    if (!isPerson || e.isMeta) return next(e)

    const now = await $.clock.now()
    const isMidTurn = e.turnId !== undefined
    const line = note(now, await read($, last), isMidTurn)
    const entered = await next({ ...e, context: [...(e.context ?? []), line] })

    if (entered.drop === undefined && !isMidTurn) {
      await update(
        $,
        last,
        one => (one && one.sentAt === null ? { ...one, sentAt: now } : one),
        { lasts: 'transcript' },
      )
    }

    return entered
  })

  on('turn.complete', async ($, e, next) => {
    if (e.agentId === undefined) {
      const done: Last = {
        endedAt: await $.clock.now(),
        words: countWords(e.answer),
        durationMs: e.durationMs,
        isAborted: e.isAborted,
        sentAt: null,
        ...(shownAt === undefined ? {} : { shownAt }),
      }
      await update($, last, () => done, { lasts: 'transcript' })
    }

    return next(e)
  })

  on('session.end', async ($, e, next) => {
    if (e.reason === 'clear') await update($, last, () => null, { lasts: 'transcript' })

    return next(e)
  })

  // Joins the line that closes the turn: "Cogitated for 17s · done 9:35".
  on('ui.render', { component: 'TurnDuration' }, async ($, e, next) => {
    const one = await read($, last)
    // Every past turn has such a line; only the newest one gets the loop.
    const isNewest =
      one?.durationMs !== undefined &&
      Math.abs(one.durationMs - e.props.durationMs) < SAME_TURN_MS
    const isPlain =
      !isNewest || one.isAborted || e.props.isExpanded || e.props.waitingFor
    if (isPlain || e.surface !== 'terminal') return next(e)

    const { Box, Client } = $.ui.resolve(e)
    const props = {
      endedAt: one.endedAt,
      sentAt: one.sentAt,
      goalMs: readingMs(one.words),
    }
    const left = lineWidth(e.props.word, e.props.durationMs, one.endedAt)

    return (
      <Box>
        {await next(e)}
        <Box position="absolute" bottom={0} left={left}>
          <Client
            key="loop"
            module="./infinity.tsx"
            props={props}
            width={WIDTH}
            height={1}
          />
        </Box>
      </Box>
    )
  })
}
