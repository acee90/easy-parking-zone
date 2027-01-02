export const OPEN_SEARCH_EVENT = 'easy-parking:open-search'

/** 본문에서 머리글의 검색창을 연다 */
export function openSearch() {
  window.dispatchEvent(new Event(OPEN_SEARCH_EVENT))
}
