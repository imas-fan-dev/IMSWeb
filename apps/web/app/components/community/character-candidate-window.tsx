import { useEffect, useRef } from "react"
import type { ReactNode } from "react"
import { useVirtualizer } from "@tanstack/react-virtual"
import type { NamecardCharacterCandidate } from "@imsweb/contracts/fudaba/characters"

import { Button } from "~/components/ui/button"
import { Separator } from "~/components/ui/separator"
import {
  candidateSections,
  type CandidateCharacter,
  type CandidateUnit,
} from "./character-candidate-list"

const ROW_HEIGHT = 44
const HEADING_HEIGHT = 32
const SEPARATOR_HEIGHT = 17
const HINT_HEIGHT = 24
const OVERSCAN = 4

type DisplayRow =
  | { kind: "heading"; key: string; label: string }
  | { kind: "separator"; key: string }
  | { kind: "hint"; key: string }
  | { kind: "unit"; key: string; unit: CandidateUnit }
  | { kind: "character"; key: string; character: CandidateCharacter }

function displayRows(
  items: readonly NamecardCharacterCandidate[],
  fallbackHint: boolean
): DisplayRow[] {
  const { units, characters, fallbacks } = candidateSections(items)
  const rows: DisplayRow[] = []
  if (units.length) {
    rows.push({ kind: "heading", key: "heading-units", label: "组合" })
    rows.push(
      ...units.map((unit) => ({
        kind: "unit" as const,
        key: `unit-${unit.id}`,
        unit,
      }))
    )
    if (characters.length) {
      rows.push({ kind: "separator", key: "separator-units" })
    }
  }
  rows.push(
    ...characters.map((character) => ({
      kind: "character" as const,
      key: `character-${character.id}`,
      character,
    }))
  )
  if (fallbacks.length) {
    rows.push({
      kind: "heading",
      key: "heading-fallbacks",
      label: "兜底条目",
    })
    if (fallbackHint) rows.push({ kind: "hint", key: "hint-fallbacks" })
    rows.push(
      ...fallbacks.map((character) => ({
        kind: "character" as const,
        key: `character-${character.id}`,
        character,
      }))
    )
  }
  return rows
}

export function CharacterCandidateWindow({
  items,
  loading,
  loadingMore,
  failed,
  hasMore,
  fallbackHint = false,
  loadMore,
  retry,
  renderUnit,
  renderCharacter,
}: {
  items: NamecardCharacterCandidate[]
  loading: boolean
  loadingMore: boolean
  failed: boolean
  hasMore: boolean
  fallbackHint?: boolean
  loadMore: () => void
  retry: () => void
  renderUnit: (unit: CandidateUnit) => ReactNode
  renderCharacter: (entry: CandidateCharacter) => ReactNode
}) {
  const viewport = useRef<HTMLDivElement>(null)
  const rows = displayRows(items, fallbackHint)
  // TanStack Virtual owns the viewport measurements and the rendered range.
  // eslint-disable-next-line react-hooks/incompatible-library
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => viewport.current,
    estimateSize: (index) => {
      const row = rows[index]
      if (!row) return ROW_HEIGHT
      if (row.kind === "heading") return HEADING_HEIGHT
      if (row.kind === "separator") return SEPARATOR_HEIGHT
      if (row.kind === "hint") return HINT_HEIGHT
      return ROW_HEIGHT
    },
    overscan: OVERSCAN,
    getItemKey: (index) => rows[index]?.key ?? index,
  })
  const measuredRows = virtualizer.getVirtualItems()
  const rowSize = (row: DisplayRow | undefined) => {
    if (!row) return ROW_HEIGHT
    if (row.kind === "heading") return HEADING_HEIGHT
    if (row.kind === "separator") return SEPARATOR_HEIGHT
    if (row.kind === "hint") return HINT_HEIGHT
    return ROW_HEIGHT
  }
  // jsdom has no layout, so the virtualizer reports an empty range. Render the
  // rows in flow there; the browser keeps the measured window.
  let offset = 0
  const fallbackRows = rows.map((row, index) => {
    const start = offset
    const size = rowSize(row)
    offset += size
    return { index, key: row.key, start, size }
  })
  const virtualRows = measuredRows.length ? measuredRows : fallbackRows
  const totalSize = measuredRows.length
    ? virtualizer.getTotalSize()
    : offset
  const nearEnd =
    (virtualRows.at(-1)?.index ?? -1) >= rows.length - 2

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
      {rows.length ? (
        <div
          className="relative"
          style={{ height: totalSize }}
        >
          {virtualRows.map((row) => {
            const item = rows[row.index]
            if (!item) return null
            return (
              <div
                key={row.key}
                className="absolute inset-x-0 top-0"
                style={{
                  height: row.size,
                  transform: `translateY(${row.start}px)`,
                }}
              >
                {item.kind === "heading" ? (
                  <p className="px-2 py-1 text-xs font-medium text-muted-foreground">
                    {item.label}
                  </p>
                ) : item.kind === "separator" ? (
                  <Separator className="my-1" />
                ) : item.kind === "hint" ? (
                  <p className="px-2 pb-1 text-xs text-muted-foreground">
                    没有匹配的角色，可选择以下兜底条目。
                  </p>
                ) : item.kind === "unit" ? (
                  renderUnit(item.unit)
                ) : (
                  renderCharacter(item.character)
                )}
              </div>
            )
          })}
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
