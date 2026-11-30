import { useCallback, useEffect, useRef, useState } from "react"

import {
  type NamecardCharacterCandidates,
  type NamecardCharacterCandidatesQuery,
  getNamecardCharacterCandidates,
  sendWithAbort,
} from "~/lib/api"
import { useDebouncedValue } from "~/lib/use-debounced-value"

type Result = {
  key: string
  data: NamecardCharacterCandidates | null
  failed: boolean
  pending: boolean
}

export function useNamecardCharacterCandidates(
  enabled: boolean,
  filters: Omit<NamecardCharacterCandidatesQuery, "after">,
  query: string
) {
  const { agencyCode, category } = filters
  const debounced = useDebouncedValue(query)
  const ready = enabled && debounced === query
  const key = JSON.stringify([agencyCode, category, query])
  const [result, setResult] = useState<Result | null>(null)
  const [metadata, setMetadata] = useState<Pick<
    NamecardCharacterCandidates,
    "agencies" | "categories"
  > | null>(null)
  const request = useRef<AbortController | null>(null)
  const current = ready && result?.key === key ? result : null

  const load = useCallback(
    (after?: string) => {
      if (request.current) return
      const controller = new AbortController()
      request.current = controller
      const params = {
        ...(agencyCode ? { agencyCode } : {}),
        ...(category ? { category } : {}),
        ...(debounced ? { query: debounced } : {}),
        ...(after ? { after } : {}),
      }
      setResult((previous) => ({
        key,
        data: after && previous?.key === key ? previous.data : null,
        failed: false,
        pending: true,
      }))
      void sendWithAbort(
        getNamecardCharacterCandidates(params),
        controller.signal
      )
        .then((page) => {
          if (controller.signal.aborted) return
          setMetadata({ agencies: page.agencies, categories: page.categories })
          setResult((previous) => {
            const items =
              after && previous?.key === key ? (previous.data?.items ?? []) : []
            const candidateKey = (
              item: NamecardCharacterCandidates["items"][number]
            ) =>
              item.kind === "character"
                ? `character-${item.character.id}`
                : `unit-${item.unit.id}`
            const seen = new Set(items.map(candidateKey))
            return {
              key,
              data: {
                ...page,
                items: [
                  ...items,
                  ...page.items.filter((item) => !seen.has(candidateKey(item))),
                ],
              },
              failed: false,
              pending: false,
            }
          })
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            setResult((previous) => ({
              key,
              data: previous?.key === key ? previous.data : null,
              failed: true,
              pending: false,
            }))
          }
        })
        .finally(() => {
          if (request.current === controller) request.current = null
        })
    },
    [agencyCode, category, debounced, key]
  )

  useEffect(() => {
    if (!ready) return
    // Skip React StrictMode's simulated first mount before sending a request.
    let active = true
    queueMicrotask(() => {
      if (active) load()
    })
    return () => {
      active = false
      request.current?.abort()
      request.current = null
    }
  }, [load, ready])

  const after = current?.data?.pageInfo.nextCursor
  return {
    key,
    data: current?.data,
    metadata,
    failed: current?.failed ?? false,
    loading: enabled && !current?.data && !current?.failed,
    hasMore: Boolean(after),
    loadingMore: Boolean(after && current?.pending),
    loadMore: () => {
      if (after) load(after)
    },
    retry: () => load(after ?? undefined),
  }
}
