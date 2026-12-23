/** 작은 분포 그림. 가운데가 목적지, 바깥 원이 1km, 점이 주차장이다. small 은 주변 전체를 찍어 점을 줄인다 */
export function GuideDotMap({
  dots,
  small = false,
}: {
  dots: [number, number][]
  small?: boolean
}) {
  return (
    <svg
      viewBox="-1.12 -1.12 2.24 2.24"
      aria-hidden="true"
      className={`shrink-0 ${small ? 'size-14' : 'size-[88px] self-start'}`}
    >
      <circle r="1.05" className="fill-accent-tint" />
      <circle r="0.5" className="fill-white/70" />
      {dots.map(([x, y]) => (
        <circle
          key={`${x},${y}`}
          cx={x}
          cy={y}
          r={small ? 0.06 : 0.09}
          strokeWidth={small ? 0 : 0.04}
          className="fill-ink-2 stroke-white"
        />
      ))}
      <circle r="0.13" strokeWidth="0.05" className="fill-primary stroke-white" />
    </svg>
  )
}
