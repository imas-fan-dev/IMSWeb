import { AlertCircleIcon, Layers3Icon } from "lucide-react"
import {
  type CSSProperties,
  useDeferredValue,
  useEffect,
  useMemo,
  useState,
} from "react"
import { useLocation, useSearchParams } from "react-router"

import { NavigationLink } from "~/components/navigation/navigation-link"
import { BackToTop } from "~/components/shared/back-to-top"
import type { WikiPublicStoryCard, WikiPublicStoryCategory } from "~/lib/api"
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
import {
  contrastingWikiText,
  countStoryCards,
  nonEmptyStoryCategories,
  readableWikiAccent,
  safeWikiColor,
  storyCardMatches,
  wikiCatalogPath,
} from "~/pages/wiki/wiki-model"

import { ClassicStoryContent } from "./components/story/classic-story-content"
import { ClassicStoryDialog } from "./components/story/classic-story-dialog"
import { ClassicStoryProfile } from "./components/story/classic-story-profile"
import "./components/story/classic-story.css"

interface SelectedStoryCard {
  category: WikiPublicStoryCategory
  card: WikiPublicStoryCard
}

export function meta() {
  return [
    { title: "经典剧情详情 | IMSWeb" },
    {
      name: "description",
      content: "保留原 Wiki 模板分类与剧情卡片交互方式的经典视图。",
    },
  ]
}

export function ClassicStoryPage() {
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
  const [categoryState, setCategoryState] = useState({ key: "", name: "all" })
  const [castFilterState, setCastFilterState] = useState<{
    key: string
    selectedCast: GakumasSCardCastFilter
    collapsed: boolean
  }>({ key: "", selectedCast: GAKUMAS_S_CARD_ALL_CAST, collapsed: false })
  const [selectedCardState, setSelectedCardState] = useState<{
    key: string
    selected: SelectedStoryCard | null
  }>({ key: "", selected: null })
  const storyTargetKey = `${agencyName}\u0000${idolName}`
  const query = queryState.key === storyTargetKey ? queryState.value : ""
  const setQuery = (value: string) =>
    setQueryState({ key: storyTargetKey, value })
  const deferredQuery = useDeferredValue(query)
  const selectedCard =
    selectedCardState.key === storyTargetKey ? selectedCardState.selected : null
  // A category choice belongs to one page; another page (e.g. after the
  // 本家/百万 switch) may not have that category, so it starts from "all".
  const selectedCategory =
    categoryState.key === storyTargetKey ? categoryState.name : "all"
  const setSelectedCategory = (name: string) =>
    setCategoryState({ key: storyTargetKey, name })
  const castFilterIsCurrent = castFilterState.key === storyTargetKey
  const selectedCast = castFilterIsCurrent
    ? castFilterState.selectedCast
    : GAKUMAS_S_CARD_ALL_CAST
  const castFilterCollapsed = castFilterIsCurrent
    ? castFilterState.collapsed
    : false
  const highlightedCardId = useStoryCardHighlight(
    location.hash,
    requestKey,
    request
  )

  const accent = safeWikiColor(stories?.idol.color ?? stories?.agency.color)
  const showsCastFilter = Boolean(stories && isGakumasSCardStories(stories))
  const hasActiveFilters = Boolean(
    query.trim() ||
      (showsCastFilter && selectedCast !== GAKUMAS_S_CARD_ALL_CAST)
  )

  useEffect(() => {
    document.title = stories
      ? `${stories.idol.name} · 经典剧情 | IMSWeb`
      : "经典剧情详情 | IMSWeb"
  }, [stories])

  const visibleCategories = useMemo(
    () => nonEmptyStoryCategories(stories),
    [stories]
  )

  const categories = useMemo(() => {
    if (!stories) return []
    const selectedCategories =
      selectedCategory === "all"
        ? visibleCategories
        : visibleCategories.filter(
            (category) => category.name === selectedCategory
          )

    if (!deferredQuery.trim() && (!showsCastFilter || selectedCast === GAKUMAS_S_CARD_ALL_CAST)) {
      return selectedCategories
    }

    return selectedCategories.flatMap((category) => {
      const cards = category.cards.filter(
        (card) =>
          storyCardMatches(category, card, deferredQuery) &&
          (!showsCastFilter || gakumasSCardMatchesCast(card, selectedCast))
      )
      return cards.length ? [{ ...category, cards }] : []
    })
  }, [
    deferredQuery,
    selectedCast,
    selectedCategory,
    showsCastFilter,
    stories,
    visibleCategories,
  ])
  const cardCount = countStoryCards(stories)
  const style = {
    "--classic-story-color": accent,
    "--classic-story-ink": readableWikiAccent(accent),
    "--classic-story-on-color": contrastingWikiText(
      accent,
      stories?.idol.textColor
    ),
    "--classic-story-tint": `color-mix(in srgb, ${accent} 9%, white)`,
  } as CSSProperties

  if (!hasTarget) {
    return (
      <main
        id="main-content"
        className="wiki-classic-story-shell"
        style={style}
      >
        <div className="wiki-classic-story-status">
          <Layers3Icon />
          <h1>请选择一个内容页</h1>
          <p>剧情地址缺少企划或内容页信息。</p>
          <NavigationLink to={wikiCatalogPath("classic")}>
            返回经典剧情导航
          </NavigationLink>
        </div>
      </main>
    )
  }

  return (
    <main id="main-content" className="wiki-classic-story-shell" style={style}>
      {storiesError ? (
        <div className="wiki-classic-story-status is-error">
          <AlertCircleIcon />
          <h1>剧情内容暂时无法加载</h1>
          <p>{wikiErrorMessage(storiesError, "剧情内容暂时无法加载")}</p>
          <div>
            <button type="button" onClick={retry}>
              重新加载
            </button>
            <NavigationLink to={wikiCatalogPath("classic", agencyName)}>
              返回内容目录
            </NavigationLink>
          </div>
        </div>
      ) : loading ? (
        <div
          className="wiki-classic-story-loading"
          aria-label="正在加载经典剧情"
        >
          <span />
          <span />
          <span />
        </div>
      ) : stories ? (
        <div className="wiki-classic-story-layout">
          <ClassicStoryProfile stories={stories} cardCount={cardCount} />
          <ClassicStoryContent
            stories={stories}
            categories={categories}
            selectedCategory={selectedCategory}
            query={query}
            hasActiveFilters={hasActiveFilters}
            cardCount={cardCount}
            highlightedCardId={highlightedCardId}
            castFilter={
              showsCastFilter
                ? {
                    collapsed: castFilterCollapsed,
                    selectedCast,
                    onSelectCast: (cast) =>
                      setCastFilterState({
                        key: storyTargetKey,
                        selectedCast: cast,
                        collapsed: castFilterCollapsed,
                      }),
                    onToggleCollapsed: () =>
                      setCastFilterState({
                        key: storyTargetKey,
                        selectedCast,
                        collapsed: !castFilterCollapsed,
                      }),
                  }
                : null
            }
            onQueryChange={setQuery}
            onClearFilters={() => {
              setQuery("")
              setCastFilterState({
                key: storyTargetKey,
                selectedCast: GAKUMAS_S_CARD_ALL_CAST,
                collapsed: castFilterCollapsed,
              })
            }}
            onSelectCategory={setSelectedCategory}
            onSelectCard={(category, card) =>
              setSelectedCardState({
                key: storyTargetKey,
                selected: { category, card },
              })
            }
          />
        </div>
      ) : null}

      <ClassicStoryDialog
        selected={selectedCard}
        style={style}
        onClose={() =>
          setSelectedCardState({ key: storyTargetKey, selected: null })
        }
      />
      <BackToTop />
    </main>
  )
}

export default ClassicStoryPage
