// A tiny hourglass in braille, 2 by 4 dots to a character. Terminals leave a
// gap between lines about three dots tall, so each bulb gets a line of its own
// and the gap falls where the neck is.
export const COLUMNS = 4
export const LINES = 2
const W = COLUMNS * 2
const H = LINES * 4
const CX = (W - 1) / 2

type Dot = readonly [x: number, y: number]

// Half widths of the upper bulb, row by row; the lower one mirrors it.
const HALF = [3.5, 2.5, 1.5, 0.5]
const half = (y: number) => HALF[y < 4 ? y : H - 1 - y]!

const FRAME: Dot[] = []
const upper: Dot[] = []
const lower: Dot[] = []
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const off = Math.abs(x - CX)
    if (off > half(y)) continue
    if (off === half(y) || y === 0 || y === H - 1) FRAME.push([x, y])
    else (y < 4 ? upper : lower).push([x, y])
  }
}
// Sand leaves the top from the middle, and piles up from the middle.
const off = ([x]: Dot) => Math.abs(x - CX)
upper.sort((a, b) => a[1] - b[1] || off(a) - off(b))
lower.sort((a, b) => b[1] - a[1] || off(a) - off(b))
export const GRAINS = upper.length

export type Glass = {
  /** How much sand has fallen, 0 to 1. */
  fallen: number
  /** How far the glass has turned over, 0 to 1. */
  turn: number
  /** Seconds, moves the falling grain; null for none. */
  stream: number | null
}

/** The lit dots, row by row. */
export function dots({ fallen, turn, stream }: Glass): boolean[] {
  const lit = new Array<boolean>(W * H).fill(false)
  const n = Math.round(fallen * GRAINS)
  const points: Dot[] = [...FRAME, ...upper.slice(n), ...lower.slice(0, n)]

  if (turn === 0 && stream !== null && n < GRAINS) {
    const step = Math.floor(stream * 6)
    points.push([CX - 0.5 + (Math.floor(step / 3) % 2), 4 + (step % 3)])
  }

  // Turns like a card seen from the front: every dot closes in on the neck,
  // then opens out on the other side.
  const cos = Math.cos(turn * Math.PI)
  for (const [x, y] of points) {
    const at = (y - (H - 1) / 2) * cos
    const row = Math.min(3, Math.floor(Math.abs(at)))
    lit[(at < 0 ? 3 - row : 4 + row) * W + x] = true
  }
  return lit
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
