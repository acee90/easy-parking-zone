import { Link } from '@tanstack/react-router'
import { ArrowUpRight, MapPin, Search, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { getDifficultyIcon, getEvidencedScore } from '@/lib/geo-utils'
import { OPEN_SEARCH_EVENT } from '@/lib/open-search'
import { makeParkingSlug } from '@/lib/slug'
import { searchDestinations } from '@/server/destinations'
import { searchParkingLots } from '@/server/parking'
import type { DestinationSummary, ParkingLot } from '@/types/parking'

function useSearch() {
  const [query, setQuery] = useState('')
  const [lotResults, setLotResults] = useState<ParkingLot[]>([])
  const [destResults, setDestResults] = useState<DestinationSummary[]>([])
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const queryRef = useRef('')

  const doSearch = useCallback(async (q: string) => {
    const trimmed = q.trim()
    if (trimmed.length < 2) {
      setLoading(false)
      setLotResults([])
      setDestResults([])
      setOpen(false)
      return
    }
    setLoading(true)
    try {
      const [lots, dests] = await Promise.all([
        searchParkingLots({ data: { query: trimmed } }),
        // 발행된 목적지 페이지(#166). "석촌역" 을 치면 "석촌역 근처 주차장" 페이지 한 줄이 맨 위에 뜬다
        searchDestinations({ data: { query: trimmed } }).catch(() => []),
      ])
      if (queryRef.current.trim() !== trimmed) return
      setLotResults(lots)
      setDestResults(dests)
      setOpen(true)
    } finally {
      if (queryRef.current.trim() === trimmed) setLoading(false)
    }
  }, [])

  const handleChange = useCallback(
    (value: string) => {
      setQuery(value)
      queryRef.current = value
      clearTimeout(timerRef.current)
      timerRef.current = setTimeout(() => doSearch(value), 300)
    },
    [doSearch],
  )

  const handleSelect = (name: string) => {
    setQuery(name)
    queryRef.current = name
    setOpen(false)
  }

  const handleClear = useCallback(() => {
    clearTimeout(timerRef.current)
    setLoading(false)
    setQuery('')
    queryRef.current = ''
    setLotResults([])
    setDestResults([])
    setOpen(false)
  }, [])

  return {
    query,
    lotResults,
    destResults,
    open,
    loading,
    setOpen,
    handleChange,
    handleSelect,
    handleClear,
  }
}

/** 검색 결과 리스트 (inline dropdown / dialog 공용) */
function SearchResults({
  loading,
  lotResults,
  destResults = [],
  onSelect,
  maxHeight,
}: {
  loading: boolean
  lotResults: ParkingLot[]
  destResults?: DestinationSummary[]
  onSelect: (name: string) => void
  maxHeight?: string
}) {
  if (loading) {
    return <div className="px-3 py-4 text-sm text-muted-foreground text-center">검색 중...</div>
  }

  if (lotResults.length === 0 && destResults.length === 0) {
    return (
      <div className="px-3 py-4 text-sm text-muted-foreground text-center">
        검색 결과가 없습니다
      </div>
    )
  }

  return (
    <>
      <div
        className="search-dropdown-scroll overscroll-contain flex-1"
        style={maxHeight ? { maxHeight } : undefined}
      >
        {destResults.length > 0 && (
          <>
            <div className="px-3 py-1.5 text-[11px] font-medium text-muted-foreground bg-gray-50 sticky top-0">
              목적지별 주차장 안내
            </div>
            {destResults.map((d) => (
              <Link
                key={d.id}
                to="/near/$slug"
                params={{ slug: d.slug }}
                onClick={() => onSelect(d.name)}
                className="group flex w-full items-center gap-2 px-3 py-2.5 text-left hover:bg-gray-50 border-b last:border-b-0 transition-colors"
              >
                <ArrowUpRight className="size-3.5 text-primary shrink-0" />
                <span className="text-sm font-medium truncate">{d.name} 근처 주차장</span>
                <span className="shrink-0 text-[11px] text-muted-foreground">
                  {d.lotCount}곳{d.freeCount > 0 ? ` · 무료 ${d.freeCount}` : ''}
                </span>
              </Link>
            ))}
          </>
        )}
        {lotResults.length > 0 && (
          <>
            <div className="px-3 py-1.5 text-[11px] font-medium text-muted-foreground bg-gray-50 sticky top-0">
              주차장 바로가기
            </div>
            {lotResults.map((lot) => {
              const score = getEvidencedScore(lot.difficulty)
              return (
                <Link
                  key={lot.id}
                  to="/wiki/$slug"
                  params={{ slug: makeParkingSlug(lot.name, lot.id) }}
                  onClick={() => onSelect(lot.name)}
                  className="block w-full text-left px-3 py-2.5 hover:bg-gray-50 border-b last:border-b-0 transition-colors"
                >
                  <div className="flex items-center gap-2">
                    <MapPin className="size-3.5 text-primary shrink-0" />
                    <span className="text-sm font-medium truncate">{lot.name}</span>
                    {score !== null && (
                      <span className="shrink-0 text-xs">{getDifficultyIcon(score)}</span>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground truncate pl-5.5">{lot.address}</p>
                </Link>
              )
            })}
          </>
        )}
      </div>
      {lotResults.length > 0 && (
        <div className="shrink-0 border-t bg-gray-50 px-3 py-1 text-[11px] text-muted-foreground text-right">
          주차장 {lotResults.length}건
        </div>
      )}
    </>
  )
}

export function SearchBar() {
  const search = useSearch()
  const containerRef = useRef<HTMLDivElement>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const dialogInputRef = useRef<HTMLInputElement>(null)

  // Close inline dropdown on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        search.setOpen(false)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [search])

  useEffect(() => {
    const open = () => setDialogOpen(true)
    window.addEventListener(OPEN_SEARCH_EVENT, open)
    return () => window.removeEventListener(OPEN_SEARCH_EVENT, open)
  }, [])

  // Dialog 열릴 때 input에 포커스
  useEffect(() => {
    if (dialogOpen) {
      setTimeout(() => dialogInputRef.current?.focus(), 100)
    } else {
      search.handleClear()
    }
  }, [dialogOpen, search.handleClear])

  const handleDialogSelect = (name: string) => {
    search.handleSelect(name)
    setDialogOpen(false)
  }

  return (
    <>
      {/* 모바일: 검색 아이콘 버튼 */}
      <button
        type="button"
        aria-label="주차장 및 목적지 검색"
        onClick={() => setDialogOpen(true)}
        className="relative sm:hidden flex size-8 shrink-0 items-center justify-center rounded-full hover:bg-gray-100 transition-colors before:absolute before:-inset-1.5 before:content-['']"
      >
        <Search className="size-4 text-muted-foreground" />
      </button>

      {/* 데스크탑: 인라인 검색바 */}
      <div ref={containerRef} className="relative flex-1 max-w-sm hidden sm:block">
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
          <Input
            value={search.query}
            onChange={(e) => search.handleChange(e.target.value)}
            onFocus={() =>
              (search.lotResults.length > 0 || search.destResults.length > 0) &&
              search.setOpen(true)
            }
            placeholder="목적지 또는 주차장 검색"
            className="pl-8 pr-8 h-8 text-sm"
          />
          {search.query && (
            <button
              type="button"
              onClick={search.handleClear}
              className="absolute right-2 top-1/2 -translate-y-1/2"
            >
              <X className="size-3.5 text-muted-foreground" />
            </button>
          )}
        </div>

        {search.open && (
          <div className="absolute top-full left-0 right-0 mt-1 z-50 rounded-md border bg-white shadow-lg flex flex-col max-h-72">
            <SearchResults
              loading={search.loading}
              lotResults={search.lotResults}
              destResults={search.destResults}
              onSelect={search.handleSelect}
            />
          </div>
        )}
      </div>

      {/* 모바일: 검색 다이얼로그 */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent
          showCloseButton={false}
          className="top-[12%] translate-y-0 p-0 gap-0 w-[calc(100%-2rem)] max-w-md rounded-xl"
        >
          <DialogTitle className="sr-only">주차장 검색</DialogTitle>
          <div className="relative p-3 border-b">
            <Search className="absolute left-5.5 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
            <Input
              ref={dialogInputRef}
              value={search.query}
              onChange={(e) => search.handleChange(e.target.value)}
              placeholder="목적지 또는 주차장 검색"
              className="pl-8 pr-8 h-10 text-base"
            />
            {search.query && (
              <button
                type="button"
                onClick={search.handleClear}
                className="absolute right-5.5 top-1/2 -translate-y-1/2"
              >
                <X className="size-4 text-muted-foreground" />
              </button>
            )}
          </div>
          <div className="flex flex-col max-h-[60vh]">
            {search.query.trim().length > 1 ? (
              <SearchResults
                loading={search.loading}
                lotResults={search.lotResults}
                destResults={search.destResults}
                onSelect={handleDialogSelect}
                maxHeight="55vh"
              />
            ) : (
              <div className="px-4 py-6 text-sm text-muted-foreground text-center">
                목적지명, 주차장명 또는 주소를 검색하세요
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
