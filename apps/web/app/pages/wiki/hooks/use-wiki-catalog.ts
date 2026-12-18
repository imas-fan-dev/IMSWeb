import { startTransition, useEffect, useState } from "react"

import { getWikiCatalog, isApiError, type WikiPublicCatalog } from "~/lib/api"

interface UseWikiCatalogOptions {
  useTransition?: boolean
  keepPreviousOnError?: boolean
}

export function useWikiCatalog(
  requestedAgency: string,
  options: UseWikiCatalogOptions = {}
) {
  const { useTransition = false, keepPreviousOnError = false } = options
  const [request, setRequest] = useState<{
    key: string
    data: WikiPublicCatalog | null
    error: unknown
  }>({ key: "", data: null, error: null })
  const [refreshVersion, setRefreshVersion] = useState(0)
  const requestKey = `${requestedAgency}\u0000${refreshVersion}`

  useEffect(() => {
    let active = true
    void getWikiCatalog(requestedAgency || undefined)
      .send(refreshVersion > 0)
      .then((data) => {
        if (!active) return
        const apply = () => setRequest({ key: requestKey, data, error: null })
        if (useTransition) {
          startTransition(apply)
        } else {
          apply()
        }
      })
      .catch((error: unknown) => {
        if (!active) return
        setRequest((current) => ({
          key: requestKey,
          data: keepPreviousOnError ? current.data : null,
          error,
        }))
      })
    return () => {
      active = false
    }
  }, [
    keepPreviousOnError,
    refreshVersion,
    requestKey,
    requestedAgency,
    useTransition,
  ])

  const requestIsCurrent = request.key === requestKey

  return {
    catalog: requestIsCurrent ? request.data : null,
    availableCatalog: request.data,
    error: requestIsCurrent ? request.error : null,
    requestIsCurrent,
    retry: () => setRefreshVersion((current) => current + 1),
  }
}

export function wikiErrorMessage(error: unknown, fallback: string) {
  return isApiError(error) ? error.message : fallback
}
