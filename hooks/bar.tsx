import type { ClientSurface } from 'claude-code'

import { duration } from './timing'

type Props = {
  endedAt: number
  sentAt: number | null
  goalMs: number
  dots: number
}
type State = { stop?: () => void }

const FRAME_MS = 60
const BLOOM_MS = 1400
const DRAIN_MS = 800
const ROWS = [0, 1, 2]

// Halftone: a dot grows with its value. Theme colours, so it stays black and
// white on a dark terminal and flips on a light one.
const SIZES = [
  { dot: '·', color: 'promptBorder' },
  { dot: '·', color: 'inactive' },
  { dot: '•', color: 'inactive' },
  { dot: '•', color: 'text' },
  { dot: '●', color: 'text' },
] as const

const clamp = (v: number) => Math.min(1, Math.max(0, v))
const bump = (distance: number, width: number) =>
  Math.exp(-(distance * distance) / (width * width))

/** Dots swell as the answer is read, ripple once when full, shrink on reply. */
export default function Dots(props: Props, surface: ClientSurface<State>) {
  const { Box, Text } = surface.elements
  const { endedAt, sentAt, goalMs, dots } = props
  const now = Date.now()
  const isStill = surface.isMotionReduced

  const readMs = Math.max(0, (sentAt ?? now) - endedAt)
  const reached = Math.min(1, readMs / goalMs)
  const drained =
    sentAt === null ? 0 : isStill ? 1 : Math.min(1, (now - sentAt) / DRAIN_MS)
  const fill = reached * (1 - drained) ** 2
  const isFull = sentAt === null && reached === 1
  const bloom = isStill ? 1 : clamp((readMs - goalMs) / BLOOM_MS)

  const isMoving =
    sentAt === null ? readMs < goalMs + BLOOM_MS : now - sentAt < DRAIN_MS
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

  const middle = (dots - 1) / 2
  const value = (x: number, y: number): number => {
    const off = Math.abs(y - 1)
    if (isFull) {
      const distance = Math.hypot(x - middle, off * 1.6)
      const rest = clamp(1 - distance / (middle + 1))
      const ring = bump(distance - bloom * (middle + 5), 2.2)
      return Math.max(rest * bloom, (1 - bloom) ** 2 * 0.8, bloom < 1 ? ring : 0)
    }
    if (fill === 0) return 0
    const front = fill * (dots + 5) - 2.5 - off * 1.3
    const swell = clamp((front - x) / 6 + 0.5)
    const wave = isStill ? 1 : 0.5 + 0.5 * Math.sin(x * 0.6 - now / 420 + off)
    return swell * (0.55 + 0.45 * wave)
  }

  const label =
    sentAt !== null
      ? `replied in ${duration(readMs)}`
      : isFull
        ? `${duration(goalMs)} read`
        : `${duration(readMs)} / ${duration(goalMs)}`

  return (
    <Box flexDirection="column">
      {ROWS.map(y => (
        <Box>
          {Array.from({ length: dots }, (_, x) => {
            const size = SIZES[Math.round(value(x, y) * (SIZES.length - 1))]!
            return <Text color={size.color}>{size.dot} </Text>
          })}
          {y === 1 ? <Text dimColor> {label}</Text> : null}
        </Box>
      ))}
    </Box>
  )
}
