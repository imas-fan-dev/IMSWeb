import { useEffect, useState } from "react"

import { getWikiStories, type WikiPublicStories } from "~/lib/api"

const TARGET_CARD_HIGHLIGHT_MS = 1800

export function useWikiStories(agencyName: string, idolName: string) {
  const [request, setRequest] = useState<{
    key: string
    data: WikiPublicStories | null
    error: unknown
  }>({ key: "", data: null, error: null })
  const [refreshVersion, setRefreshVersion] = useState(0)
  const hasTarget = Boolean(agencyName && idolName)
  const requestKey = `${agencyName}\u0000${idolName}\u0000${refreshVersion}`

  useEffect(() => {
    if (!agencyName || !idolName) return
    let active = true
    void getWikiStories(agencyName, idolName)
      .send(refreshVersion > 0)
      .then((data) => {
        if (active) setRequest({ key: requestKey, data, error: null })
      })
      .catch((error: unknown) => {
        if (active) setRequest({ key: requestKey, data: null, error })
      })
    return () => {
      active = false
    }
  }, [agencyName, idolName, refreshVersion, requestKey])

  const requestIsCurrent = request.key === requestKey

  return {
    hasTarget,
    requestKey,
    request,
    requestIsCurrent,
    stories: requestIsCurrent ? request.data : null,
    error: requestIsCurrent ? request.error : null,
    loading: hasTarget && !requestIsCurrent,
    retry: () => setRefreshVersion((current) => current + 1),
  }
}

export function useStoryCardHighlight(
  hash: string,
  requestKey: string,
  request: { key: string; data: WikiPublicStories | null }
) {
  const [highlightedCardId, setHighlightedCardId] = useState<number | null>(
    null
  )
  const targetCardIdMatch = /^#story-card-(\d+)$/.exec(hash)
  const targetCardId = targetCardIdMatch ? Number(targetCardIdMatch[1]) : null

  useEffect(() => {
    let highlightTimer: number | undefined
    const activationTimer = window.setTimeout(() => {
      if (request.key !== requestKey || !request.data || !targetCardId) {
        setHighlightedCardId(null)
        return
      }
      const targetCard = document.getElementById(`story-card-${targetCardId}`)
      if (!targetCard) {
        setHighlightedCardId(null)
        return
      }
      targetCard.focus({ preventScroll: true })
      targetCard.scrollIntoView({
        block: "start",
        inline: "nearest",
        behavior: "auto",
      })
      setHighlightedCardId(targetCardId)
      highlightTimer = window.setTimeout(() => {
        if (document.activeElement === targetCard) targetCard.blur()
        setHighlightedCardId((current) =>
          current === targetCardId ? null : current
        )
      }, TARGET_CARD_HIGHLIGHT_MS)
    }, 0)
    return () => {
      window.clearTimeout(activationTimer)
      if (highlightTimer !== undefined) window.clearTimeout(highlightTimer)
    }
  }, [request, requestKey, targetCardId])

  return highlightedCardId
}
