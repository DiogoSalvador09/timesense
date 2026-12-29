import type { ClientSurface } from 'claude-code'

import { clock } from './timing'

type Props = {
  endedAt: number
  sentAt: number | null
  goalMs: number
}
type State = { stop?: () => void; pace: number }

// One line of braille, 2 by 4 dots to a character. One line only: terminals
// leave a gap between lines that would cut the drawing in two.
const COLUMNS = 5
const LABEL = 8
export const WIDTH = LABEL + 1 + COLUMNS
const FRAME_MS = 50
const DOTS_PER_SECOND = 15
const STREAK = 11
const CLOSE_MS = 700
const WIPE_MS = 500

type Dot = readonly [x: number, y: number]

// The figure of eight in drawing order. Its corners are left out, so both
// ends are round.
const PATH: readonly Dot[] = [
  [4, 1], [3, 0], [2, 0], [1, 0], [0, 1], [0, 2], [1, 3], [2, 3], [3, 3], [4, 2],
  [5, 1], [6, 0], [7, 0], [8, 0], [9, 1], [9, 2], [8, 3], [7, 3], [6, 3], [5, 2],
]
const BITS = [
  [0x01, 0x08],
  [0x02, 0x10],
  [0x04, 0x20],
  [0x40, 0x80],
] as const

const clamp = (v: number) => Math.min(1, Math.max(0, v))

function draw(head: number, length: number): string {
  const cells = new Array<number>(COLUMNS).fill(0)
  for (let k = 0; k < length; k++) {
    const at = (((head - k) % PATH.length) + PATH.length) % PATH.length
    const [x, y] = PATH[at]!
    cells[x >> 1]! |= BITS[y]![x & 1]!
  }
  return cells
    .map(bits => (bits === 0 ? ' ' : String.fromCharCode(0x2800 + bits)))
    .join('')
}

/**
 * Runs while the answer is read, closes when there was time, wipes on reply.
 * The counter beside it stops at the reply time.
 */
export default function Infinity(props: Props, surface: ClientSurface<State>) {
  const { Box, Text } = surface.elements
  const { endedAt, sentAt, goalMs } = props
  const now = Date.now()
  const isStill = surface.isMotionReduced

  const readFor = (sentAt ?? now) - endedAt
  const since = sentAt === null ? 0 : now - sentAt
  const isMoving =
    sentAt === null ? readFor < goalMs + CLOSE_MS : since < WIPE_MS

  // Smooth while the loop moves, then once a second for the counter.
  const pace = isMoving && !isStill ? FRAME_MS : sentAt === null ? 1000 : 0
  const { stop, pace: running = 0 } = surface.state ?? {}
  if (pace !== running) {
    stop?.()
    if (pace === 0) surface.setState({ pace })
    else {
      // Runs on without the window's focus: people read while clicked elsewhere.
      const end = surface.every(pace, () => surface.setState({ stop: end, pace }))
      surface.setState({ stop: end, pace })
    }
  }

  const closed = clamp((readFor - goalMs) / CLOSE_MS)
  const wiped = sentAt === null ? 0 : isStill ? 1 : clamp(since / WIPE_MS)
  const full = STREAK + (PATH.length - STREAK) * closed
  const length = Math.round(full * (1 - wiped))
  const moved = Math.min(readFor, goalMs + CLOSE_MS) + Math.min(since, WIPE_MS)
  const head = isStill ? 0 : Math.floor((moved / 1000) * DOTS_PER_SECOND)

  const time = clock(readFor).padStart(LABEL)
  const used = LABEL - time.trim().length
  // Conversation text always wins: where the two would meet, draw nothing.
  const isBlocked = surface.beneath.some(
    b =>
      b.kind === 'conversation' &&
      b.y < 1 &&
      b.y + b.rows > 0 &&
      b.x < WIDTH &&
      b.x + b.columns > used,
  )
  if (isBlocked) return <Text> </Text>

  return (
    <Box>
      <Text dimColor>{time} </Text>
      <Text>{draw(head, length)}</Text>
    </Box>
  )
}
