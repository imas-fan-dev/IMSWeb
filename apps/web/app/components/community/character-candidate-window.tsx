import { useEffect, useRef } from "react"
import { useVirtualizer } from "@tanstack/react-virtual"
import type { NamecardCharacterCandidate } from "@imsweb/contracts/fudaba/characters"

import { Button } from "~/components/ui/button"

const ROW_HEIGHT = 44
const OVERSCAN = 4

export function CharacterCandidateWindow({
  items,
  loading,
  loadingMore,
  failed,
  hasMore,
  loadMore,
  retry,
  renderCandidate,
}: {
  items: NamecardCharacterCandidate[]
  loading: boolean
  loadingMore: boolean
  failed: boolean
  hasMore: boolean
  loadMore: () => void
  retry: () => void
  renderCandidate: (item: NamecardCharacterCandidate) => React.ReactNode
}) {
  const viewport = useRef<HTMLDivElement>(null)
  // TanStack Virtual owns the viewport measurements and the rendered range.
  // eslint-disable-next-line react-hooks/incompatible-library
  const virtualizer = useVirtualizer({
    count: items.length,
    getScrollElement: () => viewport.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: OVERSCAN,
    getItemKey: (index) => {
      const item = items[index]!
      return item.kind === "character"
        ? `character-${item.character.id}`
        : `unit-${item.unit.id}`
    },
  })
  const rows = virtualizer.getVirtualItems()
  const nearEnd = (rows.at(-1)?.index ?? -1) >= items.length - 2

  useEffect(() => {
    if (hasMore && nearEnd && !failed && !loadingMore) loadMore()
  }, [failed, hasMore, loadMore, loadingMore, nearEnd])

  return (
    <div
      ref={viewport}
      className="h-44 overflow-y-auto overscroll-contain px-2 sm:h-56"
      role="group"
      aria-label="担当角色候选"
      tabIndex={0}
    >
      {items.length ? (
        <div
          className="relative"
          style={{ height: virtualizer.getTotalSize() }}
        >
          {rows.map((row) => (
            <div
              key={row.key}
              className="absolute inset-x-0 top-0"
              style={{
                height: row.size,
                transform: `translateY(${row.start}px)`,
              }}
            >
              {renderCandidate(items[row.index]!)}
            </div>
          ))}
        </div>
      ) : null}
      {failed ? (
        <div
          className="flex min-h-11 items-center justify-center gap-2 text-sm text-muted-foreground"
          role="status"
        >
          角色载入失败。
          <Button type="button" variant="outline" size="sm" onClick={retry}>
            重试
          </Button>
        </div>
      ) : loading ? (
        <p
          className="flex h-full items-center justify-center px-4 text-center text-sm text-muted-foreground"
          role="status"
        >
          正在载入角色目录。
        </p>
      ) : hasMore ? (
        <div className="flex min-h-11 items-center justify-center">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={loadMore}
            disabled={loadingMore}
          >
            {loadingMore ? "正在加载更多角色…" : "加载更多角色"}
          </Button>
        </div>
      ) : !items.length ? (
        <p
          className="flex h-full items-center justify-center px-4 text-center text-sm text-muted-foreground"
          role="status"
        >
          当前企划没有匹配的角色。
        </p>
      ) : null}
    </div>
  )
}
