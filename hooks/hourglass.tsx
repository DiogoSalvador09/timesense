import type { ClientSurface } from 'claude-code'

import { braille, COLUMNS, dots, LINES } from './glass'
import { clock } from './timing'

const LABEL = 6
export const WIDTH = LABEL + 1 + COLUMNS

type Props = {
  endedAt: number
  sentAt: number | null
  goalMs: number
  isAborted: boolean
}
type State = { stop?: () => void; pace: number }

const FRAME_MS = 50
const TURN_MS = 600
const SETTLE_MS = 450

const clamp = (v: number) => Math.min(1, Math.max(0, v))
const ease = (v: number) => v * v * (3 - 2 * v)

/** Sand falls while the answer is read; the glass turns over on reply. */
export default function Hourglass(props: Props, surface: ClientSurface<State>) {
  const { Box, Text } = surface.elements
  const { endedAt, sentAt, goalMs, isAborted } = props
  const now = Date.now()
  const isStill = surface.isMotionReduced

  const read = isAborted ? 0 : clamp(((sentAt ?? now) - endedAt) / goalMs)
  const since = sentAt === null ? 0 : now - sentAt
  const isTurning = sentAt !== null && !isStill && since < TURN_MS
  const settled = clamp((since - TURN_MS) / SETTLE_MS)

  const isMoving =
    !isStill &&
    !isAborted &&
    (sentAt === null ? read < 1 : since < TURN_MS + SETTLE_MS)
  // Smooth while something moves, then once a second for the counter.
  const pace = isMoving ? FRAME_MS : sentAt === null ? 1000 : 0
  const { stop, pace: running = 0 } = surface.state ?? {}
  if (pace !== running) {
    stop?.()
    if (pace === 0) surface.setState({ pace })
    else {
      const end = surface.every(pace, () => {
        if (surface.isWindowFocused) surface.setState({ stop: end, pace })
      })
      surface.setState({ stop: end, pace })
    }
  }

  // After the turn, what had fallen is on top again and tops back up.
  const fallen =
    sentAt === null || isTurning
      ? read
      : isStill
        ? 0
        : (1 - read) * (1 - ease(settled))
  const lines = braille(
    dots({
      fallen,
      turn: isTurning ? ease(clamp(since / TURN_MS)) : 0,
      stream: sentAt === null && isMoving ? now / 1000 : null,
    }),
  )

  // Conversation text always wins: no dots are drawn over it.
  const isCovering = (x: number, y: number) =>
    surface.beneath.some(
      b =>
        b.kind === 'conversation' &&
        x + 1 > b.x &&
        x < b.x + b.columns &&
        y + 1 > b.y &&
        y < b.y + b.rows,
    )

  const show = (text: string, left: number, y: number) =>
    [...text].map((c, i) => (isCovering(left + i, y) ? ' ' : c)).join('')
  const time = clock((sentAt ?? now) - endedAt).padStart(LABEL)

  return (
    <Box flexDirection="column">
      {lines.map((line, y) => (
        <Text>
          <Text dimColor>
            {show(y === LINES - 1 ? time : ' '.repeat(LABEL), 0, y)}{' '}
          </Text>
          {show(line, LABEL + 1, y)}
        </Text>
      ))}
    </Box>
  )
}
