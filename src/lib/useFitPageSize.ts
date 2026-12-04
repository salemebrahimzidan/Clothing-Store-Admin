import { useLayoutEffect, useState, type RefObject } from 'react'

const DEFAULT_PAGE_SIZE = 10

// How many items fit between the top of the list and the bottom of the
// window, so a page fills the screen and the rest go to the next page.
// Measures a table's body rows, or a grid's cards (counting its columns).
// Re-measured on window resize, when the list resizes (images loading), and
// when `layout` changes.
export function useFitPageSize(
  listRef: RefObject<HTMLElement | null>,
  { enabled, layout = 'table' }: { enabled: boolean; layout?: 'table' | 'grid' },
) {
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE)

  useLayoutEffect(() => {
    const list = listRef.current
    if (!enabled || !list) return
    const grid = layout === 'grid'

    function fit() {
      if (!list) return
      const items = grid ? Array.from(list.children) : Array.from(list.querySelectorAll('tbody tr'))
      if (!items.length) return
      const first = items[0].getBoundingClientRect()
      // Read the column count from the grid itself: counting the cards in the
      // first row is wrong when the current page shows fewer cards than fit.
      const columns = grid ? Math.max(1, getComputedStyle(list).gridTemplateColumns.split(' ').filter(Boolean).length) : 1
      const rowHeight = first.height + (grid ? 16 : 0)
      if (!rowHeight) return
      // Everything on the page that is not a list row (header, toolbar, table
      // head, scrollbar, page controls, padding), measured from the page itself.
      // The page section keeps its natural height (the screen-height wrapper
      // around it would stretch), so its bottom edge is where the content ends.
      const section = list.closest('section') ?? list
      const main = list.closest('main')
      const below = main ? parseFloat(getComputedStyle(main).paddingBottom) || 0 : 24
      const contentBottom = section.getBoundingClientRect().bottom + window.scrollY + below
      const shownRows = Math.ceil(items.length / columns)
      const chrome = contentBottom - shownRows * rowHeight
      const available = window.innerHeight - chrome
      setPageSize(Math.max(grid ? 1 : 3, Math.floor(available / rowHeight)) * columns)
    }

    fit()
    const observer = new ResizeObserver(fit)
    observer.observe(list)
    window.addEventListener('resize', fit)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', fit)
    }
  }, [listRef, enabled, layout])

  return pageSize
}

// The page number from the URL, kept inside 1..pageCount.
export function clampPage(raw: string | null, pageCount: number) {
  return Math.min(pageCount, Math.max(1, Number(raw) || 1))
}
