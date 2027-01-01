import {
  AlertCircleIcon,
  ArrowLeftIcon,
  BookOpenIcon,
  CircleXIcon,
  ExternalLinkIcon,
  Link2Icon,
  ListFilterIcon,
  SearchIcon,
  UserRoundIcon,
} from "lucide-react"
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react"
import { useLocation, useSearchParams } from "react-router"

import { NavigationLink } from "~/components/navigation/navigation-link"
import { WikiTransformedImage } from "~/components/shared/wiki-transformed-image"
import { Alert, AlertDescription, AlertTitle } from "~/components/ui/alert"
import { Button, buttonVariants } from "~/components/ui/button"
import { Input } from "~/components/ui/input"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "~/components/ui/sheet"
import { Skeleton } from "~/components/ui/skeleton"
import { StoryUnitProfileLinks } from "~/components/wiki/story-unit-profile-links"
import { WikiViewSwitchIcon } from "~/components/wiki/wiki-view-switch-icon"
import { APP_FLOATING_CONTROL_OFFSET, IS_APP_TARGET } from "~/lib/app-target"
import { webOnly } from "~/lib/navigation/navigation-target"
import { cn } from "~/lib/utils"
import {
  GAKUMAS_S_CARD_ALL_CAST,
  gakumasSCardMatchesCast,
  type GakumasSCardCastFilter,
  isGakumasSCardStories,
} from "~/pages/wiki/gakumas-s-card-cast-model"
import { wikiErrorMessage } from "~/pages/wiki/hooks/use-wiki-catalog"
import {
  useStoryCardHighlight,
  useWikiStories,
} from "~/pages/wiki/hooks/use-wiki-stories"
import { SCardCastFilter } from "~/pages/wiki/modern/components/s-card-cast-filter"
import { StoryCategorySection } from "~/pages/wiki/modern/components/story-category-section"
import { StoryNavigationPanel } from "~/pages/wiki/modern/components/story-navigation-panel"
import { scrollToWikiSection } from "~/pages/wiki/scroll-to-section"
import {
  countStoryCards,
  countStoryLinks,
  idolProfileUrl,
  safeExternalStoryUrl,
  safeWikiColor,
  storyCardMatches,
  storyCategoryAnchorId,
  wikiCatalogPath,
  wikiStoryPath,
} from "~/pages/wiki/wiki-model"

export function meta() {
  return [
    { title: "剧情详情 | IMSWeb" },
    {
      name: "description",
      content: "按分类浏览内容页的剧情卡片与投稿来源。",
    },
  ]
}

export function StoryPage() {
  const location = useLocation()
  const [searchParams] = useSearchParams()
  const agencyName = searchParams.get("agency")?.trim() ?? ""
  const idolName = searchParams.get("idol")?.trim() ?? ""
  const {
    hasTarget,
    requestKey,
    request,
    stories,
    error: storiesError,
    loading,
    retry,
  } = useWikiStories(agencyName, idolName)
  const [queryState, setQueryState] = useState({ key: "", value: "" })
  const [castFilterState, setCastFilterState] = useState<{
    key: string
    selectedCast: GakumasSCardCastFilter
    expanded: boolean
  }>({ key: "", selectedCast: GAKUMAS_S_CARD_ALL_CAST, expanded: true })
  const [mobileNavigationOpen, setMobileNavigationOpen] = useState(false)
  const pendingCategoryAnchorRef = useRef<string | null>(null)
  const storyTargetKey = `${agencyName}\u0000${idolName}`
  // The search belongs to one page: switching to another page starts empty.
  const query = queryState.key === storyTargetKey ? queryState.value : ""
  const setQuery = (value: string) =>
    setQueryState({ key: storyTargetKey, value })
  const deferredQuery = useDeferredValue(query)
  const castFilterIsCurrent = castFilterState.key === storyTargetKey
  const selectedCast = castFilterIsCurrent
    ? castFilterState.selectedCast
    : GAKUMAS_S_CARD_ALL_CAST
  const castFilterExpanded = castFilterIsCurrent
    ? castFilterState.expanded
    : true
  const highlightedCardId = useStoryCardHighlight(
    location.hash,
    requestKey,
    request
  )

  const showsCastFilter = Boolean(stories && isGakumasSCardStories(stories))
  const visibleCategories = useMemo(() => {
    if (!stories) return []
    return stories.categories.flatMap((category) => {
      const cards = category.cards.filter(
        (card) =>
          storyCardMatches(category, card, deferredQuery) &&
          (!showsCastFilter || gakumasSCardMatchesCast(card, selectedCast))
      )
      return cards.length ? [{ ...category, cards }] : []
    })
  }, [deferredQuery, selectedCast, showsCastFilter, stories])
  const profileUrl = stories?.hasIdolProfile
    ? idolProfileUrl(
        import.meta.env.VITE_IMS_IDOL_PROFILE_ORIGIN,
        stories.agency.code,
        stories.idol.entryKind,
        stories.idol.name
      )
    : null
  const safeWikiUrl = stories?.idol.wikiUrl
    ? safeExternalStoryUrl(stories.idol.wikiUrl)
    : null
  const hasActiveFilters = Boolean(
    query || (showsCastFilter && selectedCast !== GAKUMAS_S_CARD_ALL_CAST)
  )
  const categoryCount =
    stories?.categories.filter((category) => category.cards.length > 0)
      .length ?? 0
  const cardCount = countStoryCards(stories)
  const linkCount = countStoryLinks(stories)
  const accentColor = safeWikiColor(
    stories?.idol.color ?? stories?.agency.color
  )

  useEffect(() => {
    document.title = stories
      ? `${stories.idol.name} · 剧情 | IMSWeb`
      : "剧情详情 | IMSWeb"
  }, [stories])

  if (!hasTarget) {
    return (
      <main
        id="main-content"
        className="mx-auto flex min-h-[60svh] w-full max-w-3xl flex-col items-start justify-center px-4 py-16 sm:px-6"
      >
        <BookOpenIcon className="size-8 text-primary" />
        <h1 className="mt-4 text-2xl font-semibold">请选择一个内容页</h1>
        <p className="mt-2 text-muted-foreground">
          剧情地址缺少企划或内容页信息。
        </p>
        <NavigationLink
          to={wikiCatalogPath("modern")}
          className={cn(buttonVariants({ variant: "default" }), "mt-6")}
        >
          返回剧情档案
        </NavigationLink>
      </main>
    )
  }

  return (
    <main id="main-content" data-glass-accent={stories?.agency.code}>
      {storiesError ? (
        <div className="mx-auto w-full max-w-4xl px-4 py-16 sm:px-6">
          <Alert variant="destructive">
            <AlertCircleIcon />
            <AlertTitle>剧情内容暂时无法加载</AlertTitle>
            <AlertDescription>
              <p>{wikiErrorMessage(storiesError, "剧情内容暂时无法加载")}</p>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={retry}
                >
                  重新加载
                </Button>
                <NavigationLink
                  to={wikiCatalogPath("modern", agencyName)}
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                >
                  返回内容目录
                </NavigationLink>
              </div>
            </AlertDescription>
          </Alert>
        </div>
      ) : loading ? (
        <div
          className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6 lg:px-8"
          aria-label="正在加载剧情"
        >
          <Skeleton className="h-36 w-full rounded-lg" />
          <Skeleton className="mt-8 h-10 w-full max-w-md" />
          <div className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: 6 }, (_, index) => (
              <Skeleton key={index} className="aspect-4/3 rounded-lg" />
            ))}
          </div>
        </div>
      ) : stories ? (
        <>
          <section className="relative border-b bg-card">
            <div
              className="h-1 w-full"
              style={{ backgroundColor: accentColor }}
              aria-hidden="true"
            />
            <div
              data-testid="story-profile-grid"
              className="mx-auto grid w-full max-w-7xl grid-cols-[6.5rem_minmax(0,1fr)] items-start gap-4 px-4 py-6 sm:grid-cols-[8rem_minmax(0,1fr)] sm:gap-6 sm:px-6 sm:py-8 md:grid-cols-[10rem_minmax(0,1fr)] lg:px-8"
            >
              <div
                className="aspect-square overflow-hidden rounded-lg border-2 bg-muted shadow-xs"
                style={{ borderColor: accentColor }}
              >
                <WikiTransformedImage
                  src={stories.idol.imageUrl}
                  alt={stories.idol.name}
                  transform={stories.idol.imageTransform}
                />
              </div>
              <div className="min-w-0">
                <NavigationLink
                  to={wikiCatalogPath("modern", stories.agency.name)}
                  className="inline-flex max-w-full items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
                >
                  <ArrowLeftIcon className="size-4 shrink-0" />
                  <span className="truncate">{stories.agency.name}</span>
                </NavigationLink>
                <h1 className="mt-2 min-w-0 text-2xl font-semibold wrap-break-word sm:mt-2.5 sm:text-3xl">
                  {stories.idol.name}
                </h1>
                <p className="mt-2.5 flex flex-wrap gap-2 text-xs text-muted-foreground sm:mt-3 sm:text-sm">
                  <span className="rounded-md bg-muted/70 px-2 py-0.5">
                    {categoryCount} 个分类
                  </span>
                  <span className="rounded-md bg-muted/70 px-2 py-0.5">
                    {cardCount} 张卡片
                  </span>
                  <span className="rounded-md bg-muted/70 px-2 py-0.5">
                    {linkCount} 个内容来源
                  </span>
                </p>
                <div className="mt-3 flex flex-wrap gap-2 sm:mt-4">
                  <NavigationLink
                    to={webOnly(
                      wikiStoryPath(
                        "classic",
                        stories.agency.name,
                        stories.idol.name
                      )
                    )}
                    className={buttonVariants({
                      variant: "outline",
                      size: "sm",
                    })}
                  >
                    <WikiViewSwitchIcon data-icon="inline-start" />
                    经典视图
                  </NavigationLink>
                  {profileUrl ? (
                    <NavigationLink
                      href={profileUrl}
                      target="_blank"
                      rel="noreferrer"
                      className={buttonVariants({
                        variant: "outline",
                        size: "sm",
                      })}
                    >
                      <UserRoundIcon data-icon="inline-start" />
                      个人介绍
                    </NavigationLink>
                  ) : null}
                  {safeWikiUrl ? (
                    <NavigationLink
                      href={safeWikiUrl}
                      target="_blank"
                      rel="noreferrer"
                      className={buttonVariants({
                        variant: "outline",
                        size: "sm",
                      })}
                    >
                      <ExternalLinkIcon data-icon="inline-start" />
                      查看 Wiki
                    </NavigationLink>
                  ) : null}
                </div>
                <StoryUnitProfileLinks stories={stories} />
              </div>
            </div>
          </section>

          {showsCastFilter ? (
            <SCardCastFilter
              selectedCast={selectedCast}
              expanded={castFilterExpanded}
              onSelectCast={(cast) =>
                setCastFilterState((current) => ({
                  key: storyTargetKey,
                  selectedCast: cast,
                  expanded: castFilterIsCurrent ? current.expanded : true,
                }))
              }
              onExpandedChange={(expanded) =>
                setCastFilterState((current) => ({
                  key: storyTargetKey,
                  selectedCast: castFilterIsCurrent
                    ? current.selectedCast
                    : GAKUMAS_S_CARD_ALL_CAST,
                  expanded,
                }))
              }
            />
          ) : null}

          <div
            data-testid="story-search-bar"
            className="border-b bg-card/85 backdrop-blur-md"
          >
            <div className="mx-auto flex w-full max-w-7xl items-center gap-3 px-4 py-3 sm:px-6 lg:px-8">
              <label className="relative block min-w-0 flex-1 sm:max-w-sm">
                <span className="sr-only">搜索剧情</span>
                <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  data-testid="story-primary-search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="搜索卡片、类型、平台或发布者"
                  className="px-9"
                />
                {query ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label="清除搜索词"
                    onClick={() => setQuery("")}
                    className="absolute top-1/2 right-1 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    <CircleXIcon className="size-4" aria-hidden="true" />
                  </Button>
                ) : null}
              </label>
              <nav
                aria-label="剧情分类"
                className="hidden min-w-0 flex-1 gap-1.5 overflow-x-auto lg:flex"
              >
                {visibleCategories.map((category) => (
                  <button
                    key={category.name}
                    type="button"
                    onClick={() =>
                      scrollToWikiSection(
                        storyCategoryAnchorId(stories.categories, category.name)
                      )
                    }
                    className="shrink-0 cursor-pointer rounded-lg border bg-background/90 px-3 py-1.5 text-xs font-medium transition-colors duration-150 hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                  >
                    {category.name}
                  </button>
                ))}
              </nav>
            </div>
          </div>

          <div className="mx-auto grid w-full max-w-7xl gap-8 px-4 py-8 sm:px-6 lg:grid-cols-[minmax(0,1fr)_13.5rem] lg:items-start lg:px-8 lg:py-10">
            <div className="min-w-0 space-y-12">
              {visibleCategories.length ? (
                visibleCategories.map((category) => (
                  <StoryCategorySection
                    key={category.name}
                    agencyCode={stories.agency.code}
                    category={category}
                    categoryId={storyCategoryAnchorId(
                      stories.categories,
                      category.name
                    )}
                    fallbackImage={stories.idol.imageUrl}
                    fallbackTransform={stories.idol.imageTransform}
                    accentColor={accentColor}
                    highlightedCardId={highlightedCardId}
                  />
                ))
              ) : (
                <div className="rounded-lg border border-dashed px-6 py-16 text-center">
                  <Link2Icon className="mx-auto size-7 text-muted-foreground" />
                  <p className="mt-4 font-medium">
                    {hasActiveFilters ? "没有匹配的剧情" : "当前没有已收录剧情"}
                  </p>
                  {hasActiveFilters ? (
                    <Button
                      type="button"
                      variant="link"
                      size="sm"
                      onClick={() => {
                        setQuery("")
                        setCastFilterState({
                          key: storyTargetKey,
                          selectedCast: GAKUMAS_S_CARD_ALL_CAST,
                          expanded: true,
                        })
                      }}
                      className="mt-2"
                    >
                      清除筛选
                    </Button>
                  ) : null}
                </div>
              )}
            </div>

            <aside
              data-testid="story-navigation-sidebar"
              aria-label="快捷导航"
              className="sticky top-20 hidden max-h-[calc(100svh-6rem)] self-start overflow-y-auto rounded-lg border border-l-4 bg-card p-3.5 lg:block"
              style={{ borderLeftColor: accentColor }}
            >
              <p className="mb-3 border-b pb-2 text-sm font-semibold">
                快捷导航
              </p>
              <StoryNavigationPanel
                stories={stories}
                categories={visibleCategories}
                query={query}
                onQueryChange={setQuery}
              />
            </aside>
          </div>

          <Sheet
            open={mobileNavigationOpen}
            onOpenChange={(open) => {
              if (open) pendingCategoryAnchorRef.current = null
              setMobileNavigationOpen(open)
            }}
            onOpenChangeComplete={(open) => {
              if (open) return
              const anchorId = pendingCategoryAnchorRef.current
              if (!anchorId) return
              pendingCategoryAnchorRef.current = null
              scrollToWikiSection(anchorId)
            }}
          >
            <SheetTrigger
              render={
                <Button
                  type="button"
                  className={cn(
                    "fixed bottom-4 left-4 z-40 shadow-lg lg:hidden",
                    // Only the modern story page renders inside a layout, so
                    // only it has a tab bar to clear. `/story/classic` is a
                    // separate standalone module. Inlined to `false` on web.
                    IS_APP_TARGET && APP_FLOATING_CONTROL_OFFSET
                  )}
                  aria-label={`打开${stories.idol.name}剧情导航`}
                />
              }
            >
              <ListFilterIcon data-icon="inline-start" />
              剧情导航
            </SheetTrigger>
            <SheetContent
              side="bottom"
              finalFocus={() => (pendingCategoryAnchorRef.current ? false : true)}
              className={cn(
                "overflow-y-auto rounded-t-lg",
                IS_APP_TARGET
                  ? "max-h-[min(82svh,var(--app-viewport-height))]"
                  : "max-h-[min(82svh,var(--safe-viewport-height))]"
              )}
            >
              <SheetHeader className="border-b pr-14">
                <SheetTitle>{stories.idol.name} · 快捷导航</SheetTitle>
                <SheetDescription className="sr-only">
                  搜索剧情或前往分类
                </SheetDescription>
              </SheetHeader>
              <div className="px-4 pb-6">
                <StoryNavigationPanel
                  stories={stories}
                  categories={visibleCategories}
                  query={query}
                  onQueryChange={setQuery}
                  onNavigate={() => setMobileNavigationOpen(false)}
                  onSelectCategory={(anchorId) => {
                    pendingCategoryAnchorRef.current = anchorId
                    setMobileNavigationOpen(false)
                  }}
                />
              </div>
            </SheetContent>
          </Sheet>
        </>
      ) : null}
    </main>
  )
}

export default StoryPage
