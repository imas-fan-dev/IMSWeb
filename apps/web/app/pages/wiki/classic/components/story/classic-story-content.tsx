import { FolderOpenIcon, Layers3Icon, SearchIcon, XIcon } from "lucide-react"
import { type CSSProperties } from "react"

import { WikiTransformedImage } from "~/components/shared/wiki-transformed-image"
import type {
  WikiPublicStories,
  WikiPublicStoryCard,
  WikiPublicStoryCategory,
} from "~/lib/api"
import { cn } from "~/lib/utils"
import {
  hasStorySource,
  isPortraitStoryCategory,
  isWideBannerStoryCategory,
  nonEmptyStoryCategories,
  storyCardAccessibleLabel,
  storyCardAspectRatio,
  storyCardColumns,
  storyCardGap,
  storyCardSourceSummary,
  storyCategoryAnchorId,
} from "~/pages/wiki/wiki-model"

import {
  ClassicSCardCastFilter,
  type ClassicSCardCastFilterProps,
} from "./classic-s-card-cast-filter"

interface ClassicStoryContentProps {
  stories: WikiPublicStories
  categories: WikiPublicStoryCategory[]
  selectedCategory: string
  query: string
  hasActiveFilters: boolean
  cardCount: number
  highlightedCardId: number | null
  castFilter: ClassicSCardCastFilterProps | null
  onQueryChange: (query: string) => void
  onClearFilters: () => void
  onSelectCategory: (category: string) => void
  onSelectCard: (
    category: WikiPublicStoryCategory,
    card: WikiPublicStoryCard
  ) => void
}

export function ClassicStoryContent({
  stories,
  categories,
  selectedCategory,
  query,
  hasActiveFilters,
  cardCount,
  highlightedCardId,
  castFilter,
  onQueryChange,
  onClearFilters,
  onSelectCategory,
  onSelectCard,
}: ClassicStoryContentProps) {
  return (
    <section className="wiki-classic-story-content">
      {castFilter ? (
        <>
          <ClassicSCardCastFilter {...castFilter} />
          <div className="wiki-classic-story-tabs">
            <label className="wiki-classic-story-search">
              <SearchIcon aria-hidden="true" />
              <span className="sr-only">搜索剧情</span>
              <input
                value={query}
                onChange={(event) => onQueryChange(event.target.value)}
                placeholder="搜索卡片、类型、平台或发布者"
              />
              {query ? (
                <button
                  type="button"
                  className="wiki-classic-story-search-clear"
                  aria-label="清除搜索词"
                  onClick={() => onQueryChange("")}
                >
                  <XIcon aria-hidden="true" />
                </button>
              ) : null}
            </label>
          </div>
        </>
      ) : (
        <div className="wiki-classic-story-tabs">
          <div>
            <Layers3Icon />
            <strong>分类筛选</strong>
          </div>
          <label className="wiki-classic-story-search">
            <SearchIcon aria-hidden="true" />
            <span className="sr-only">搜索剧情</span>
            <input
              value={query}
              onChange={(event) => onQueryChange(event.target.value)}
              placeholder="搜索卡片、类型、平台或发布者"
            />
            {query ? (
              <button
                type="button"
                className="wiki-classic-story-search-clear"
                aria-label="清除搜索词"
                onClick={() => onQueryChange("")}
              >
                <XIcon aria-hidden="true" />
              </button>
            ) : null}
          </label>
          <nav aria-label="剧情分类">
            <button
              type="button"
              className={selectedCategory === "all" ? "is-active" : ""}
              onClick={() => onSelectCategory("all")}
            >
              全部展开
              <small>{cardCount}</small>
            </button>
            {nonEmptyStoryCategories(stories).map((category) => (
              <button
                key={category.name}
                type="button"
                className={
                  selectedCategory === category.name ? "is-active" : ""
                }
                onClick={() => onSelectCategory(category.name)}
              >
                {category.name}
                <small>{category.cards.length}</small>
              </button>
            ))}
          </nav>
        </div>
      )}

      <div className="wiki-classic-story-categories">
        {categories.length ? (
          categories.map((category) => {
          // Index-based id: category names contain spaces, which would split
          // an `aria-labelledby` reference into several ids.
          const headingId = `classic-${storyCategoryAnchorId(
            stories.categories,
            category.name
          )}-title`
          return (
            <section
              key={category.name}
              className="wiki-classic-story-category"
              aria-labelledby={headingId}
            >
              <header>
                <h2 id={headingId}>
                  <FolderOpenIcon aria-hidden="true" />
                  <span>{category.name}</span>
                </h2>
                <small>{category.cards.length} 张卡片</small>
              </header>
              {category.cards.length ? (
                <div
                  className="wiki-classic-story-grid"
                  data-card-layout={
                    isPortraitStoryCategory(category.name, stories.agency.code)
                      ? "portrait"
                      : isWideBannerStoryCategory(
                            category.name,
                            stories.agency.code
                          )
                        ? "wide"
                        : "landscape"
                  }
                  style={
                    {
                      "--classic-story-grid-columns": storyCardColumns(
                        category.name,
                        stories.agency.code
                      ),
                      "--classic-story-grid-gap": storyCardGap(
                        category.name,
                        stories.agency.code
                      ),
                    } as CSSProperties
                  }
                >
                  {category.cards.map((card) => {
                    const textOnly = !card.img
                    const hasStory = hasStorySource(card.links)
                    const isTargetCard = card.id === highlightedCardId
                    return (
                      <button
                        key={card.id}
                        id={`story-card-${card.id}`}
                        type="button"
                        className={cn(
                          "wiki-classic-story-card",
                          textOnly && "is-text-only"
                        )}
                        data-story-state={
                          hasStory ? "available" : "unavailable"
                        }
                        data-cover-target={isTargetCard ? "true" : undefined}
                        aria-label={storyCardAccessibleLabel(card)}
                        onClick={() => onSelectCard(category, card)}
                      >
                        {!textOnly ? (
                          <span
                            className="wiki-classic-story-card-image"
                            style={{
                              aspectRatio: storyCardAspectRatio(
                                category.name,
                                stories.agency.code
                              ),
                            }}
                          >
                            <WikiTransformedImage
                              src={card.img || stories.idol.imageUrl}
                              alt=""
                              transform={card.imageTransform}
                              fallbackSrc={stories.idol.imageUrl}
                              fallbackTransform={stories.idol.imageTransform}
                              loading="lazy"
                              decoding="async"
                            />
                          </span>
                        ) : null}
                        <span className="wiki-classic-story-card-body">
                          <strong>{card.name}</strong>
                          {card.subtitle ? (
                            <small>{card.subtitle}</small>
                          ) : null}
                          <span>{storyCardSourceSummary(card.links)}</span>
                        </span>
                      </button>
                    )
                  })}
                </div>
              ) : (
                <p className="wiki-classic-story-empty">此分类下暂无剧情</p>
              )}
            </section>
          )
        })
        ) : (
          <div className="wiki-classic-story-category">
            <p className="wiki-classic-story-empty">
              {hasActiveFilters ? "没有匹配的剧情" : "当前没有已收录剧情"}
            </p>
            {hasActiveFilters ? (
              <div className="wiki-classic-story-empty-actions">
                <button type="button" onClick={onClearFilters}>
                  清除筛选
                </button>
              </div>
            ) : null}
          </div>
        )}
      </div>
    </section>
  )
}
