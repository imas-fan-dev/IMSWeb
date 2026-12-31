import {
  AlertCircleIcon,
  BookOpenIcon,
  CircleXIcon,
  SearchIcon,
} from "lucide-react"
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react"
import { useSearchParams } from "react-router"

import { WikiTransformedImage } from "~/components/shared/wiki-transformed-image"
import { Alert, AlertDescription, AlertTitle } from "~/components/ui/alert"
import { Button } from "~/components/ui/button"
import { Input } from "~/components/ui/input"
import { Skeleton } from "~/components/ui/skeleton"
import { WikiGlobalSearchResults } from "~/components/wiki/wiki-global-search-results"
import { WikiMobileSearch } from "~/components/wiki/wiki-mobile-search"
import { getWikiRandomBackground, type WikiRandomBackground } from "~/lib/api"
import { IS_APP_TARGET } from "~/lib/app-target"
import { cn } from "~/lib/utils"
import {
  useWikiCatalog,
  wikiErrorMessage,
} from "~/pages/wiki/hooks/use-wiki-catalog"
import { WikiAgencyDial } from "~/pages/wiki/modern/components/wiki-agency-dial"
import { WikiGroupFilter } from "~/pages/wiki/modern/components/wiki-group-filter"
import { WikiHero } from "~/pages/wiki/modern/components/wiki-hero"
import { WikiIdolGrid } from "~/pages/wiki/modern/components/wiki-idol-grid"
import { WikiVoicedFilter } from "~/pages/wiki/modern/components/wiki-voiced-filter"
import {
  filterWikiCatalogSelection,
  safeWikiColor,
  wikiCatalogPath,
} from "~/pages/wiki/wiki-model"

export function meta() {
  return [
    { title: "剧情档案 | IMSWeb" },
    {
      name: "description",
      content: "偶像大师各企划内容页、剧情卡片与影像来源档案。",
    },
  ]
}

export function WikiIndexPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const requestedAgency = searchParams.get("agency")?.trim() ?? ""
  const {
    catalog,
    availableCatalog,
    error: catalogError,
    requestIsCurrent,
    retry,
  } = useWikiCatalog(requestedAgency, { keepPreviousOnError: true })
  const [query, setQuery] = useState("")
  const [searchFocused, setSearchFocused] = useState(false)
  const searchBoxRef = useRef<HTMLDivElement | null>(null)
  const deferredQuery = useDeferredValue(query)
  const [hideUnvoiced, setHideUnvoiced] = useState(true)
  const [backgroundRequest, setBackgroundRequest] = useState<{
    key: string
    data: WikiRandomBackground | null
  }>({ key: "", data: null })
  const [backgroundVersion, setBackgroundVersion] = useState(0)
  const backgroundKey = String(backgroundVersion)

  useEffect(() => {
    let active = true
    void getWikiRandomBackground()
      .send()
      .then((data) => {
        if (active) setBackgroundRequest({ key: backgroundKey, data })
      })
      .catch(() => {
        if (active) {
          setBackgroundRequest((current) => ({
            key: backgroundKey,
            data: current.data,
          }))
        }
      })
    return () => {
      active = false
    }
  }, [backgroundKey])

  const loading = !requestIsCurrent
  const backgroundLoading = backgroundRequest.key !== backgroundKey
  const selection = catalog?.selection ?? null

  useEffect(() => {
    document.title = selection
      ? `${selection.agency.name} · 剧情档案 | IMSWeb`
      : "剧情档案 | IMSWeb"
  }, [selection])

  useEffect(() => {
    if (!searchFocused) return
    const handlePointerDown = (event: PointerEvent) => {
      if (
        searchBoxRef.current &&
        !searchBoxRef.current.contains(event.target as Node)
      ) {
        setSearchFocused(false)
      }
    }
    document.addEventListener("pointerdown", handlePointerDown)
    return () => document.removeEventListener("pointerdown", handlePointerDown)
  }, [searchFocused])

  const { groups: visibleGroups, ungroupedIdols: visibleUngroupedIdols } =
    useMemo(
      () => filterWikiCatalogSelection(selection, deferredQuery, hideUnvoiced),
      [deferredQuery, hideUnvoiced, selection]
    )

  function selectAgency(agency: string) {
    setQuery("")
    setSearchParams({ agency }, { preventScrollReset: true })
  }

  return (
    <main id="main-content" data-glass-accent={selection?.agency.code}>
      <WikiHero
        background={backgroundRequest.data}
        loading={backgroundLoading}
        classicHref={
          import.meta.env.VITE_IMS_APP_TARGET === "app"
            ? undefined
            : wikiCatalogPath("classic", requestedAgency)
        }
        onRefresh={() => setBackgroundVersion((current) => current + 1)}
      />

      <section className="border-b bg-card" aria-label="企划选择">
        <div
          className="mx-auto flex w-full max-w-7xl gap-2 overflow-x-auto overscroll-x-contain px-4 py-3 sm:px-6 lg:px-8"
          data-testid="wiki-agency-tabs"
          role="tablist"
          aria-label="偶像大师企划"
          aria-busy={!requestIsCurrent}
        >
          {(availableCatalog?.agencies ?? []).map((agency) => {
            const active = requestIsCurrent
              ? selection?.agency.name === agency.name
              : requestedAgency === agency.name
            const iconUrl = agency.iconUrl ?? ""
            const color = safeWikiColor(agency.color)
            return (
              <button
                key={agency.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => selectAgency(agency.name)}
                className={cn(
                  "relative flex shrink-0 items-center rounded-lg border bg-background font-medium",
                  "transition-colors duration-150 hover:bg-muted",
                  "focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                  "size-11 justify-center gap-0 px-0 text-xs",
                  "sm:h-10 sm:w-auto sm:justify-start sm:gap-1.5 sm:px-2.5 sm:text-sm",
                  "md:h-11 md:gap-2.5 md:px-3"
                )}
                aria-label={agency.name}
                style={
                  active
                    ? {
                        borderColor: color,
                        backgroundColor: `color-mix(in srgb, ${color} 8%, var(--background))`,
                        boxShadow: `inset 0 -2px 0 ${color}`,
                      }
                    : undefined
                }
              >
                <span className="relative flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-md bg-muted/40 sm:size-7 md:size-8">
                  <span
                    className="size-2 rounded-full"
                    style={{ backgroundColor: color }}
                    aria-hidden="true"
                  />
                  {iconUrl ? (
                    <WikiTransformedImage
                      src={iconUrl}
                      alt=""
                      transform={agency.imageTransform}
                      className="absolute inset-0 bg-background p-1 dark:bg-white/90"
                      onError={(event) => {
                        event.currentTarget.hidden = true
                      }}
                    />
                  ) : null}
                </span>
                <span className="hidden sm:inline">{agency.name}</span>
              </button>
            )
          })}
          {loading && !availableCatalog ? (
            <>
              <Skeleton className="size-11 shrink-0 sm:h-10 sm:w-32 md:h-11 md:w-36" />
              <Skeleton className="size-11 shrink-0 sm:h-10 sm:w-32 md:h-11 md:w-36" />
              <Skeleton className="size-11 shrink-0 sm:h-10 sm:w-32 md:h-11 md:w-36" />
            </>
          ) : null}
        </div>
      </section>

      <section className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
        {catalogError ? (
          <Alert variant="destructive">
            <AlertCircleIcon />
            <AlertTitle>剧情档案暂时无法加载</AlertTitle>
            <AlertDescription>
              <p>{wikiErrorMessage(catalogError, "剧情档案暂时无法加载")}</p>
              <Button type="button" variant="outline" size="sm" onClick={retry}>
                重新加载
              </Button>
            </AlertDescription>
          </Alert>
        ) : loading ? (
          <div aria-label="正在加载内容目录">
            <Skeleton className="h-8 w-40" />
            <Skeleton className="mt-5 h-10 w-full max-w-md" />
            <div className="mt-6 grid grid-cols-3 gap-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
              {Array.from({ length: 12 }, (_, index) => (
                <div
                  key={index}
                  className="overflow-hidden rounded-lg border bg-card"
                >
                  <Skeleton
                    data-testid="wiki-idol-avatar-skeleton"
                    className="aspect-square w-full rounded-none"
                  />
                  <div className="flex min-h-13 items-center px-3 py-2.5">
                    <Skeleton className="h-4 w-2/3" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : selection ? (
          <>
            <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
              <div>
                <p className="flex items-center gap-2 text-xs font-semibold tracking-[0.08em] text-muted-foreground uppercase">
                  <BookOpenIcon className="size-4" />
                  {selection.agency.code.toUpperCase()} ARCHIVE
                </p>
                <h2 className="mt-2 text-2xl font-semibold">
                  {selection.agency.name}
                </h2>
              </div>
              {!IS_APP_TARGET ? (
                <div
                  ref={searchBoxRef}
                  className="relative hidden w-full sm:max-w-sm md:block"
                >
                  <label className="relative block">
                    <span className="sr-only">全局搜索内容页</span>
                    <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      value={query}
                      onFocus={() => setSearchFocused(true)}
                      onChange={(event) => {
                        setQuery(event.target.value)
                        setSearchFocused(true)
                      }}
                      onKeyDown={(event) => {
                        if (event.key === "Escape") {
                          setQuery("")
                          setSearchFocused(false)
                        }
                      }}
                      placeholder="搜索全站偶像或内容页"
                      className="px-9"
                    />
                    {query ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label="清除搜索词"
                        onClick={() => {
                          setQuery("")
                          setSearchFocused(false)
                        }}
                        className="absolute top-1/2 right-1 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                      >
                        <CircleXIcon className="size-4" aria-hidden="true" />
                      </Button>
                    ) : null}
                  </label>
                  {searchFocused ? (
                    <WikiGlobalSearchResults
                      entries={availableCatalog?.searchEntries ?? []}
                      query={deferredQuery}
                      view="modern"
                      onNavigate={() => {
                        setQuery("")
                        setSearchFocused(false)
                      }}
                    />
                  ) : null}
                </div>
              ) : null}
            </div>

            <WikiGroupFilter
              groups={visibleGroups}
              ungroupedCount={visibleUngroupedIdols.length}
              action={
                selection.agency.code === "cg" ? (
                  <WikiVoicedFilter
                    hideUnvoiced={hideUnvoiced}
                    onToggle={() => setHideUnvoiced((current) => !current)}
                  />
                ) : null
              }
            />

            <div className="mt-6">
              {visibleGroups.length || visibleUngroupedIdols.length ? (
                <WikiIdolGrid
                  agency={selection.agency.name}
                  groups={visibleGroups}
                  ungroupedIdols={visibleUngroupedIdols}
                />
              ) : (
                <div className="rounded-lg border border-dashed px-6 py-14 text-center">
                  <p className="font-medium">没有匹配的内容页</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {query
                      ? "清除搜索词后可查看当前范围内的完整目录。"
                      : "当前企划还没有可展示的内容页。"}
                  </p>
                  {query ? (
                    <Button
                      type="button"
                      variant="link"
                      size="sm"
                      onClick={() => {
                        setQuery("")
                        setSearchFocused(false)
                      }}
                      className="mt-2"
                    >
                      清除搜索词
                    </Button>
                  ) : null}
                </div>
              )}
            </div>
          </>
        ) : (
          <div className="rounded-lg border border-dashed px-6 py-14 text-center">
            <p className="font-medium">当前没有可展示的 Wiki 数据</p>
          </div>
        )}
      </section>
      <WikiAgencyDial
        agencies={availableCatalog?.agencies ?? []}
        selectedAgency={selection?.agency.name || requestedAgency || null}
        disabled={!requestIsCurrent}
        view="modern"
        visibilityClassName={IS_APP_TARGET ? "" : undefined}
        onSelectAgency={selectAgency}
      />
      <WikiMobileSearch
        entries={availableCatalog?.searchEntries ?? []}
        view="modern"
        className={IS_APP_TARGET ? "" : "md:hidden"}
      />
    </main>
  )
}

export default WikiIndexPage
