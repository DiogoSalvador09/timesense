import type { ClientSurface } from 'claude-code'

import { braille, dots } from './glass'

type Props = {
  endedAt: number
  sentAt: number | null
  goalMs: number
  isAborted: boolean
}
type State = { stop?: () => void }

const FRAME_MS = 50
const TURN_MS = 900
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
    !isAborted &&
    (sentAt === null ? read < 1 : !isStill && since < TURN_MS + SETTLE_MS)
  const stop = surface.state?.stop
  if (isMoving && stop === undefined) {
    const end = surface.every(isStill ? 1000 : FRAME_MS, () => {
      if (surface.isWindowFocused) surface.setState({ stop: end })
    })
    surface.setState({ stop: end })
  } else if (!isMoving && stop !== undefined) {
    stop()
    surface.setState({})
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
      stream: sentAt === null && isMoving && !isStill ? now / 1000 : null,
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

  return (
    <Box flexDirection="column">
      {lines.map((line, y) => (
        <Text>
          {[...line].map((cell, x) => (isCovering(x, y) ? ' ' : cell)).join('')}
        </Text>
      ))}
    </Box>
  )
}
