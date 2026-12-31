import { ArrowLeftIcon, CircleXIcon, HouseIcon, SearchIcon } from "lucide-react"

import { NavigationLink } from "~/components/navigation/navigation-link"
import { Button, buttonVariants } from "~/components/ui/button"
import { Input } from "~/components/ui/input"
import { WikiViewSwitchIcon } from "~/components/wiki/wiki-view-switch-icon"
import type { WikiPublicStories, WikiPublicStoryCategory } from "~/lib/api"
import { webOnly } from "~/lib/navigation/navigation-target"
import { cn } from "~/lib/utils"
import { scrollToWikiSection } from "~/pages/wiki/scroll-to-section"
import {
  storyCategoryAnchorId,
  wikiCatalogPath,
  wikiStoryPath,
} from "~/pages/wiki/wiki-model"

export function StoryNavigationPanel({
  stories,
  categories,
  query,
  onQueryChange,
  onNavigate,
  onSelectCategory,
}: {
  stories: WikiPublicStories
  categories: WikiPublicStoryCategory[]
  query: string
  onQueryChange: (value: string) => void
  onNavigate?: () => void
  onSelectCategory?: (anchorId: string) => void
}) {
  const agencyHref = wikiCatalogPath("modern", stories.agency.name)
  const classicHref = wikiStoryPath(
    "classic",
    stories.agency.name,
    stories.idol.name
  )

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-1">
        <NavigationLink
          to="/"
          onClick={onNavigate}
          className={cn(
            buttonVariants({ variant: "outline", size: "sm" }),
            "min-w-0"
          )}
        >
          <HouseIcon data-icon="inline-start" />
          首页
        </NavigationLink>
        <NavigationLink
          to={agencyHref}
          onClick={onNavigate}
          className={cn(
            buttonVariants({ variant: "outline", size: "sm" }),
            "min-w-0"
          )}
        >
          <ArrowLeftIcon data-icon="inline-start" />
          企划目录
        </NavigationLink>
      </div>

      <NavigationLink
        to={webOnly(classicHref)}
        onClick={onNavigate}
        className={cn(
          buttonVariants({ variant: "outline", size: "sm" }),
          "w-full"
        )}
      >
        <WikiViewSwitchIcon data-icon="inline-start" />
        经典视图
      </NavigationLink>

      <label className="relative block min-w-0">
        <span className="sr-only">快速搜索剧情</span>
        <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          placeholder="快速搜索"
          className="pr-8 pl-9"
        />
        {query ? (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="清除快捷搜索词"
            onClick={() => onQueryChange("")}
            className="absolute top-1/2 right-1 -translate-y-1/2 text-muted-foreground hover:text-foreground"
          >
            <CircleXIcon className="size-4" aria-hidden="true" />
          </Button>
        ) : null}
      </label>

      <nav aria-label="剧情分类" className="grid gap-1">
        {categories.map((category) => (
          <button
            key={category.name}
            type="button"
            onClick={() => {
              const anchorId = storyCategoryAnchorId(
                stories.categories,
                category.name
              )
              if (onSelectCategory) {
                onSelectCategory(anchorId)
                return
              }
              if (onNavigate) {
                onNavigate()
                requestAnimationFrame(() => {
                  scrollToWikiSection(anchorId)
                })
                return
              }
              scrollToWikiSection(anchorId)
            }}
            className="flex min-w-0 cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            <span className="min-w-0 truncate">{category.name}</span>
            <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-xs font-normal text-muted-foreground">
              {category.cards.length}
            </span>
          </button>
        ))}
      </nav>
    </div>
  )
}
