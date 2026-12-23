import { useState } from 'react'
import { StarDisplay } from './StarDisplay'

interface StarRatingInputProps {
  value: number
  onChange: (next: number) => void
  size?: 'sm' | 'md' | 'lg' | 'xl'
}

/** 0.5점 단위 입력. 별 하나가 통째로 누르는 자리이고, 같은 별을 다시 누르면 반 점이 된다 */
export function StarRatingInput({ value, onChange, size = 'lg' }: StarRatingInputProps) {
  const [hover, setHover] = useState<number | null>(null)
  const display = hover ?? value

  const handleKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault()
      onChange(Math.max(0.5, value - 0.5))
    } else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault()
      onChange(Math.min(5, value + 0.5))
    } else if (e.key === 'Home') {
      e.preventDefault()
      onChange(0.5)
    } else if (e.key === 'End') {
      e.preventDefault()
      onChange(5)
    }
  }

  return (
    <div
      role="slider"
      aria-label="평점"
      aria-valuemin={0.5}
      aria-valuemax={5}
      aria-valuenow={value}
      aria-valuetext={`${value}점 / 5점`}
      tabIndex={0}
      onKeyDown={handleKey}
      onMouseLeave={() => setHover(null)}
      className="relative inline-flex items-center gap-0.5 rounded outline-none focus-visible:ring-2 focus-visible:ring-yellow-400"
    >
      <StarDisplay score={display} size={size} />
      <div className="absolute inset-0 flex">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            tabIndex={-1}
            aria-label={`${n}점`}
            onMouseEnter={() => setHover(n)}
            onClick={() => {
              setHover(null)
              // 같은 별을 한 번 더 누르면 반 점을 뺀다
              onChange(value === n ? n - 0.5 : n)
            }}
            className="flex-1 cursor-pointer"
          />
        ))}
      </div>
    </div>
  )
}
