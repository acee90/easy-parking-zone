/** 목록 카드의 작은 분포 그림. 가운데가 목적지, 바깥 원이 1km, 점이 비교한 주차장이다 */
export function GuideDotMap({ dots }: { dots: [number, number][] }) {
  return (
    <svg
      viewBox="-1.12 -1.12 2.24 2.24"
      aria-hidden="true"
      className="size-[88px] shrink-0 self-start"
    >
      <circle r="1.05" className="fill-accent-tint" />
      <circle r="0.5" className="fill-white/70" />
      {dots.map(([x, y]) => (
        <circle
          key={`${x},${y}`}
          cx={x}
          cy={y}
          r="0.09"
          strokeWidth="0.04"
          className="fill-ink-2 stroke-white"
        />
      ))}
      <circle r="0.13" strokeWidth="0.05" className="fill-primary stroke-white" />
    </svg>
  )
}
