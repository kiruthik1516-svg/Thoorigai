import { useId } from 'react'

/**
 * The colour: one hue wheel taken from the logo's rainbow, every shard at the same strength.
 * Around the page edge it runs green and teal (top left), blue and violet (top right), magenta and coral
 * (bottom right), amber and orange (bottom left). The navy text and the gold lines are drawn in CSS.
 */
const HUE = {
  magenta: '#e0267a',
  coral: '#f2542d',
  orange: '#f7871f',
  amber: '#f9b928',
  yellow: '#f1d02e',
  lime: '#9ccb3b',
  green: '#28ae6b',
  teal: '#14a3b5',
  blue: '#2f7ced',
  indigo: '#4a4fd8',
  violet: '#7a45d0',
} as const

/** Where a shard's colour starts and ends, as fractions of its own box. */
const RUNS = {
  // The big corner shards fade over half their box, so both colours show in the visible triangle.
  fromTopLeft: { x1: 0, y1: 0, x2: 0.5, y2: 0.5 },
  fromTopRight: { x1: 1, y1: 0, x2: 0.5, y2: 0.5 },
  down: { x1: 0, y1: 0, x2: 1, y2: 1 },
  downFlipped: { x1: 1, y1: 0, x2: 0, y2: 1 },
} as const

type Shard = {
  points: string
  from: string
  to: string
  run: keyof typeof RUNS
  opacity?: number
}

/** Drawn on the 620 x 877 certificate, mirrored left and right: same positions, same depth. */
const SHARDS: readonly Shard[] = [
  // Top corners: two nested triangles each.
  { points: '0,0 240,0 0,200', from: HUE.green, to: HUE.lime, run: 'fromTopLeft' },
  { points: '0,0 150,0 0,125', from: HUE.teal, to: HUE.green, run: 'fromTopLeft' },
  { points: '620,0 380,0 620,200', from: HUE.indigo, to: HUE.blue, run: 'fromTopRight' },
  { points: '620,0 470,0 620,125', from: HUE.violet, to: HUE.indigo, run: 'fromTopRight' },
  // Sides: two wedges each.
  { points: '0,262 0,520 50,392', from: HUE.lime, to: HUE.yellow, run: 'down', opacity: 0.95 },
  { points: '0,474 0,664 56,574', from: HUE.yellow, to: HUE.amber, run: 'down', opacity: 0.95 },
  { points: '620,262 620,520 570,392', from: HUE.violet, to: HUE.indigo, run: 'downFlipped', opacity: 0.95 },
  { points: '620,474 620,664 564,574', from: HUE.magenta, to: HUE.violet, run: 'downFlipped', opacity: 0.95 },
  // Bottom corners run off the bottom edge, like the top ones.
  { points: '0,700 0,877 83,877', from: HUE.amber, to: HUE.orange, run: 'down' },
  { points: '0,770 0,877 56,877', from: HUE.orange, to: HUE.coral, run: 'down', opacity: 0.9 },
  { points: '620,700 620,877 537,877', from: HUE.magenta, to: HUE.coral, run: 'downFlipped' },
  { points: '620,770 620,877 564,877', from: HUE.magenta, to: HUE.violet, run: 'downFlipped', opacity: 0.85 },
]

/** The coloured shards around the certificate's edge. Purely decoration. */
export function CertificateBackdrop() {
  // Two certificates can be on the page at once (the preview and the print copy), so the gradients need their own ids.
  const id = useId()

  return (
    <svg
      className="cert-shards"
      viewBox="0 0 620 877"
      preserveAspectRatio="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <defs>
        {SHARDS.map((shard, i) => (
          <linearGradient key={i} id={`${id}-${i}`} {...RUNS[shard.run]}>
            <stop offset="0" stopColor={shard.from} />
            <stop offset="1" stopColor={shard.to} />
          </linearGradient>
        ))}
      </defs>
      {SHARDS.map((shard, i) => (
        <polygon key={i} points={shard.points} fill={`url(#${id}-${i})`} opacity={shard.opacity} />
      ))}
    </svg>
  )
}
