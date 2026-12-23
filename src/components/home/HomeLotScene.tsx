import type { HomeLot } from '@/lib/home-lots'

/** 위에서 본 차 (26×46) */
function Car({ x, y, className }: { x: number; y: number; className: string }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x="-13" y="-23" width="26" height="46" rx="8" className={className} />
      <path d="M-9-9q9-5 18 0l-2 8H-7zM-7 12H7l2 6q-9 3-18 0z" className="fill-blue-900" />
    </g>
  )
}

/** 지역을 바꾸면 노란 차가 자리로 들어간다 */
const PARK_IN =
  'motion-safe:animate-in motion-safe:slide-in-from-bottom-16 motion-safe:duration-700 motion-safe:ease-out'

const LINE = 'fill-none stroke-white'
const WINDOWS = [62, 92, 122, 152].flatMap((x) => [36, 62].map((y) => ({ x, y })))

/** 주차장이 길가인지, 바깥 자리인지, 건물 안인지를 그림으로 보여 준다 */
export function HomeLotScene({ scene, moving }: { scene: HomeLot['scene']; moving: boolean }) {
  const park = moving ? PARK_IN : undefined
  return (
    <svg
      viewBox="0 0 176 170"
      preserveAspectRatio="xMaxYMid slice"
      aria-hidden="true"
      className="absolute inset-y-0 right-0 h-full w-44 max-[350px]:-right-9"
    >
      {scene === 'street' && (
        <>
          <path d="M54 0h122v170H54z" className="fill-blue-700" />
          <path
            d="M54 0v170M54 26h46M54 86h46M54 146h46M100 0v170"
            strokeWidth="3"
            className={LINE}
          />
          <path
            d="M144 4v22M144 48v22M144 92v22M144 136v22"
            strokeWidth="3"
            opacity="0.5"
            className={LINE}
          />
          <Car x={77} y={-3} className="fill-blue-300" />
          <g className={park}>
            <Car x={77} y={56} className="fill-yellow-400" />
          </g>
          <Car x={77} y={116} className="fill-white" />
        </>
      )}
      {scene === 'open' && (
        <>
          <path d="M44 0h132v170H44z" className="fill-blue-700" />
          <path
            d="M44 0v64M82 0v64M120 0v64M158 0v64M44 170v-54M82 170v-54M120 170v-54M158 170v-54"
            strokeWidth="3"
            className={LINE}
          />
          <Car x={63} y={34} className="fill-blue-300" />
          <g className={park}>
            <Car x={101} y={34} className="fill-yellow-400" />
          </g>
          <Car x={139} y={34} className="fill-white" />
          <Car x={63} y={146} className="fill-white" />
          <Car x={139} y={146} className="fill-blue-300" />
        </>
      )}
      {scene === 'building' && (
        <>
          <path d="M48 170V20h128v150z" className="fill-blue-700" />
          {WINDOWS.map(({ x, y }) => (
            <rect
              key={`${x},${y}`}
              x={x}
              y={y}
              width="18"
              height="14"
              opacity="0.7"
              className="fill-blue-300"
            />
          ))}
          <path d="M66 170V94h92v76z" className="fill-blue-950" />
          <path d="M66 94h92v10H66z" className="fill-white" />
          <path
            d="M74 94l-7 10M92 94l-7 10M110 94l-7 10M128 94l-7 10M146 94l-7 10"
            strokeWidth="5"
            className="stroke-blue-600"
          />
          <g className={park}>
            <path d="M88 134l7-15q2-4 6-4h22q4 0 6 4l7 15z" className="fill-yellow-400" />
            <path d="M96 131l4-10h24l4 10z" className="fill-blue-900" />
            <rect x="83" y="132" width="58" height="23" rx="7" className="fill-yellow-400" />
            <path d="M89 154h10v9H89zM125 154h10v9h-10z" className="fill-zinc-900" />
            <circle cx="93" cy="143" r="4" className="fill-white" />
            <circle cx="131" cy="143" r="4" className="fill-white" />
          </g>
        </>
      )}
    </svg>
  )
}
