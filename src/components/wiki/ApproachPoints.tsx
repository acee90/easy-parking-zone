import { ApproachPictogram } from '@/components/wiki/ApproachPictogram'
import type { ApproachPoint } from '@/lib/approach-points'

/** 조심할 점과 편한 점을 표지판처럼 그림으로 늘어놓는다. 색만으로 구분하지 않게 말에 뜻을 담는다 */
export function ApproachPoints({ points }: { points: ApproachPoint[] }) {
  if (points.length === 0) return null
  return (
    <ul className="m-0 grid list-none grid-cols-2 gap-x-3 gap-y-3.5 p-0">
      {points.map((point) => (
        <li key={point.label} className="flex items-center gap-2.5">
          <span
            className={`inline-flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-[10px] ${point.good ? 'bg-good-tint text-good [--pictogram-ground:var(--color-good-tint)]' : 'bg-warn-tint text-warn [--pictogram-ground:var(--color-warn-tint)]'}`}
          >
            <ApproachPictogram kind={point.kind} />
          </span>
          <span className="text-[17px] font-bold leading-[1.35] text-ink">{point.label}</span>
        </li>
      ))}
    </ul>
  )
}
