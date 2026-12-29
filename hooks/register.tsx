import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import type { Last } from '../types'
import { WIDTH } from './infinity'
import { countWords, note, readingMs, RULES } from './timing'

const last = atom({ plugin: 'timesense', key: 'last' } as const, null)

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

  // Floats at the right, just above the prompt: no line or width of its own.
  on('ui.render', { component: 'BesidePrompt' }, async ($, e, next) => {
    const one = await read($, last)
    const hasClient = e.surface === 'terminal' || e.surface === 'desktop'
    const isRoomy = e.props.floatRows >= 1 && e.props.floatColumns >= WIDTH
    if (one === null || one.isAborted || !hasClient || !isRoomy) return next(e)

    const { Box, Client } = $.ui.resolve(e)
    const props = {
      endedAt: one.endedAt,
      sentAt: one.sentAt,
      goalMs: readingMs(one.words),
    }

    return (
      <Box position="absolute" anchor="above" right={1}>
        <Client
          key="loop"
          module="./infinity.tsx"
          props={props}
          width={WIDTH}
          height={1}
        />
      </Box>
    )
  })
}
