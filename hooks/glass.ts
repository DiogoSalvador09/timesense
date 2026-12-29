// An hourglass drawn in braille: each character holds 2 by 4 dots.
export const COLUMNS = 6
export const LINES = 3
const W = COLUMNS * 2
const H = LINES * 4
const CX = (W - 1) / 2
const CY = (H - 1) / 2
const RADIUS = 3.5

type Dot = readonly [x: number, y: number]

/** Half the width of the glass at row y: round bulbs, a narrow neck. */
const wall = (y: number) => {
  const v = Math.min(1, Math.abs(y - CY) / (CY - 1.5))
  return 0.9 + (RADIUS - 0.9) * Math.sin((v * Math.PI) / 2) ** 1.25
}

const FRAME: Dot[] = []
const inside: Dot[] = []
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const dx = Math.abs(x - CX)
    if (y === 0 || y === H - 1) {
      if (dx <= RADIUS + 0.5) FRAME.push([x, y])
    } else if (Math.abs(dx - wall(y)) < 0.5) {
      FRAME.push([x, y])
    } else if (dx < wall(y) - 0.9) {
      inside.push([x, y])
    }
  }
}

const off = ([x]: Dot) => Math.abs(x - CX)
// Sand leaves the middle of the top first, so it sinks into a funnel, and
// lands in the middle of the bottom first, so it builds a cone.
const upper = inside
  .filter(([, y]) => y < CY - 1 && y > 0)
  .sort((a, b) => a[1] + off(a) * 0.45 - (b[1] + off(b) * 0.45))
const lower = inside
  .filter(([, y]) => y > CY + 1)
  .sort((a, b) => b[1] - off(b) * 0.6 - (a[1] - off(a) * 0.6))
export const GRAINS = Math.min(upper.length, lower.length)
const top = upper.slice(upper.length - GRAINS)

export type Glass = {
  /** How much sand has fallen, 0 to 1. */
  fallen: number
  /** How far the glass has turned over, 0 to 1. */
  turn: number
  /** Seconds, moves the falling stream; null for no stream. */
  stream: number | null
}

/** The lit dots, row by row. */
export function dots({ fallen, turn, stream }: Glass): boolean[] {
  const lit = new Array<boolean>(W * H).fill(false)
  const n = Math.round(fallen * GRAINS)
  const pile = lower.slice(0, n)
  const points: Dot[] = [...FRAME, ...top.slice(n), ...pile]

  if (stream !== null && n < GRAINS) {
    const landing = Math.min(H - 2, ...pile.filter(p => off(p) < 1).map(p => p[1]))
    const from = Math.floor(CY) - 1
    const drop = Math.floor(stream * 16)
    for (let y = from; y < landing; y++) {
      if ((y - drop) % 3 !== 0) points.push([Math.floor(CX) + (y % 2), y])
    }
  }

  for (const [x, y] of points) lit[y * W + x] = true
  if (turn === 0) return lit

  // Look up each dot in the upright glass, so turning leaves no holes. The
  // glass draws in a little on the diagonal, where it would be cut off.
  const angle = turn * Math.PI
  const scale = 1 + 0.3 * Math.sin(2 * angle) ** 2
  const cos = Math.cos(angle) * scale
  const sin = Math.sin(angle) * scale
  return lit.map((_, i) => {
    const dx = (i % W) - CX
    const dy = Math.floor(i / W) - CY
    const x = Math.round(CX + dx * cos + dy * sin)
    const y = Math.round(CY - dx * sin + dy * cos)
    return x >= 0 && x < W && y >= 0 && y < H && lit[y * W + x] === true
  })
}

const BITS = [
  [0x01, 0x08],
  [0x02, 0x10],
  [0x04, 0x20],
  [0x40, 0x80],
] as const

/** Packs the dots into lines of braille; an empty cell is a space. */
export function braille(lit: readonly boolean[]): string[] {
  return Array.from({ length: LINES }, (_, line) =>
    Array.from({ length: COLUMNS }, (_, column) => {
      let bits = 0
      BITS.forEach((pair, dy) =>
        pair.forEach((bit, dx) => {
          if (lit[(line * 4 + dy) * W + column * 2 + dx]) bits |= bit
        }),
      )
      return bits === 0 ? ' ' : String.fromCharCode(0x2800 + bits)
    }).join(''),
  )
}
