export interface StayFee {
  label: string
  fee: number
}

/** 머무는 시간별 요금표. 막대는 금액 차이를 한눈에 보이는 장식이고 값은 모두 글로 있다 */
export function StayFeeTable({ caption, rows }: { caption: string; rows: StayFee[] }) {
  const max = Math.max(1, ...rows.map((r) => r.fee))
  return (
    <table className="w-full border-collapse text-left text-[17px] tabular-nums">
      <caption className="sr-only">{caption}</caption>
      <thead className="sr-only">
        <tr>
          <th scope="col">주차 시간</th>
          <th scope="col">예상 요금</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.label}>
            <th scope="row" className="w-[68px] py-1.5 font-normal text-ink-2">
              {row.label}
            </th>
            <td className="py-1.5">
              <span className="flex items-center gap-2">
                {row.fee > 0 && (
                  <span
                    aria-hidden="true"
                    className="h-5 min-w-1 shrink-0 rounded-r-[4px] bg-primary"
                    style={{ width: `calc((100% - 96px) * ${(row.fee / max).toFixed(4)})` }}
                  />
                )}
                <span
                  className={`whitespace-nowrap font-bold ${row.fee === 0 ? 'text-good' : 'text-ink'}`}
                >
                  {row.fee.toLocaleString('ko-KR')}원
                </span>
              </span>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
