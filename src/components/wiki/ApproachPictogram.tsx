import type { ReactNode } from 'react'
import type { ApproachPointKind } from '@/lib/approach-points'

/** 위에서 본 차. 가운데 좌표를 받아 그린다 */
function Car({ x, y, rotate = 0 }: { x: number; y: number; rotate?: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${rotate})`} stroke="none">
      <rect x="-3.5" y="-6" width="7" height="12" rx="2.2" fill="currentColor" />
      <rect x="-2.3" y="-3.2" width="4.6" height="2.4" rx="0.6" fill="var(--pictogram-ground)" />
    </g>
  )
}

/** 옆에서 본 차 */
function SideCar({ x, y, rotate = 0 }: { x: number; y: number; rotate?: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${rotate})`} stroke="none" fill="currentColor">
      <path d="M-8 0v-2.6l3-.7 2-2.7h5l2.4 2.7 3 .7V0z" />
      <circle cx="-4.4" cy="0.4" r="1.9" />
      <circle cx="4.2" cy="0.4" r="1.9" />
    </g>
  )
}

const DRAWINGS: Record<ApproachPointKind, ReactNode> = {
  // 꺾여 올라가는 길 위의 차
  spiral: (
    <>
      <path d="M4 29V17A13 13 0 0 1 17 4h12M17 29v-9a3 3 0 0 1 3-3h9" />
      <Car x={12.3} y={13.5} rotate={40} />
    </>
  ),
  // 좁아지는 벽 사이로 들어가는 차
  narrowEntry: (
    <>
      <path d="M3 29V20l7-7V3M29 29V20l-7-7V3" />
      <Car x={16} y={20} />
    </>
  ),
  // 양쪽에 주차된 칸 사이를 지나는 차
  narrowAisle: (
    <>
      <path d="M10 3v26M22 3v26M3 9.5h7M3 16h7M3 22.5h7M22 9.5h7M22 16h7M22 22.5h7" />
      <Car x={16} y={16} />
    </>
  ),
  // 옆 차와 바짝 붙은 칸
  narrowBay: (
    <>
      <path d="M2 4h28M11 4v22M21 4v22" />
      <Car x={16} y={15} />
      <g opacity="0.45">
        <Car x={6} y={15} />
        <Car x={26} y={15} />
      </g>
    </>
  ),
  slope: (
    <>
      <path d="M3 28h26L29 14z" />
      <SideCar x={14.5} y={17.6} rotate={-28} />
    </>
  ),
  // 위아래로 쌓는 주차기
  mechanical: (
    <>
      <path d="M4 3v26M28 3v26M4 15.5h24M4 28.5h24" />
      <SideCar x={16} y={12.8} />
      <SideCar x={16} y={25.8} />
    </>
  ),
  // 줄 서서 기다리는 차
  crowded: (
    <>
      <path d="M8 3v26M24 3v26" />
      <Car x={16} y={2.5} />
      <Car x={16} y={16} />
      <Car x={16} y={29.5} />
    </>
  ),
  wideEntry: (
    <>
      <path d="M3 3v26M29 3v26M10 16H6m1.5-2L5.5 16l2 2M22 16h4m-1.5-2 2 2-2 2" />
      <Car x={16} y={16} />
    </>
  ),
  wideBay: (
    <>
      <path d="M2 4h28M4 4v23M28 4v23M10 16H7m1.5-2-2 2 2 2M22 16h3m-1.5-2 2 2-2 2" />
      <Car x={16} y={16} />
    </>
  ),
  oneWay: (
    <>
      <path d="M5 3v26M27 3v26M16 12V4m-3.5 3.5L16 4l3.5 3.5" />
      <Car x={16} y={21} />
    </>
  ),
  dark: (
    <>
      <path d="M22 4a6.5 6.5 0 1 0 6 9 5.5 5.5 0 0 1-6-9z" />
      <SideCar x={12} y={26} />
      <path d="M2 29.5h28" />
    </>
  ),
}

/** 진입로·통로·주차 칸 상황을 그린 그림 표지. 한 벌로 같은 굵기와 같은 차를 쓴다 */
export function ApproachPictogram({ kind }: { kind: ApproachPointKind }) {
  return (
    <svg
      viewBox="0 0 32 32"
      aria-hidden="true"
      className="size-9"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {DRAWINGS[kind]}
    </svg>
  )
}
