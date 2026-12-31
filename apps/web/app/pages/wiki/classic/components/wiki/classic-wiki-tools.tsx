import { useEffect, useRef } from "react"
import { RefreshCwIcon, SearchIcon, XIcon } from "lucide-react"

import { NavigationLink } from "~/components/navigation/navigation-link"
import { WikiGlobalSearchResults } from "~/components/wiki/wiki-global-search-results"
import type { WikiPublicSearchEntry, WikiRandomBackground } from "~/lib/api"
import { wikiStoryPath } from "~/pages/wiki/wiki-model"

interface ClassicWikiToolsProps {
  background: WikiRandomBackground | null
  query: string
  searchEntries: WikiPublicSearchEntry[]
  searchOpen: boolean
  onQueryChange: (query: string) => void
  onRefreshBackground: () => void
  onToggleSearch: () => void
}

export function ClassicWikiTools({
  background,
  query,
  searchEntries,
  searchOpen,
  onQueryChange,
  onRefreshBackground,
  onToggleSearch,
}: ClassicWikiToolsProps) {
  const searchContainerRef = useRef<HTMLDivElement>(null)
  const searchButtonRef = useRef<HTMLButtonElement>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!searchOpen) return
    searchInputRef.current?.focus()
  }, [searchOpen])

  useEffect(() => {
    if (!searchOpen) return
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null
      if (!target) return
      if (
        searchContainerRef.current?.contains(target) ||
        searchButtonRef.current?.contains(target)
      ) {
        return
      }
      onToggleSearch()
    }
    document.addEventListener("pointerdown", handlePointerDown)
    return () => document.removeEventListener("pointerdown", handlePointerDown)
  }, [searchOpen, onToggleSearch])

  return (
    <>
      {background?.url ? (
        // Same rule as the modern hero: only link when the wallpaper names
        // its page, otherwise the link would open an empty story address.
        background.agency_name && background.idol_name ? (
          <NavigationLink
            to={wikiStoryPath(
              "classic",
              background.agency_name,
              background.idol_name,
              background.card_id
            )}
            className="wiki-classic-background-source"
          >
            <SearchIcon />
            <span>
              {background.idol_name}
              {background.card_name ? ` · ${background.card_name}` : ""}
            </span>
          </NavigationLink>
        ) : (
          <span className="wiki-classic-background-source">
            <SearchIcon />
            <span>
              剧情视觉
              {background.card_name ? ` · ${background.card_name}` : ""}
            </span>
          </span>
        )
      ) : null}
      <button
        type="button"
        className="wiki-classic-background-button"
        aria-label="切换壁纸"
        title="切换壁纸"
        onClick={onRefreshBackground}
      >
        <RefreshCwIcon />
        <span>切换壁纸</span>
      </button>
      <button
        ref={searchButtonRef}
        type="button"
        className="wiki-classic-search-button"
        aria-label="全局搜索内容页"
        title="全局搜索内容页"
        aria-expanded={searchOpen}
        onClick={onToggleSearch}
      >
        {searchOpen ? <XIcon /> : <SearchIcon />}
      </button>
      <div
        ref={searchContainerRef}
        aria-hidden={!searchOpen}
        className={
          searchOpen ? "wiki-classic-search is-open" : "wiki-classic-search"
        }
      >
        <label className="wiki-classic-search-field">
          <SearchIcon />
          <span className="sr-only">全局搜索内容页</span>
          <input
            ref={searchInputRef}
            value={query}
            tabIndex={searchOpen ? 0 : -1}
            onChange={(event) => onQueryChange(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape" && searchOpen) {
                event.preventDefault()
                onToggleSearch()
              }
            }}
            placeholder="搜索全站偶像或内容页"
          />
        </label>
        {searchOpen ? (
          <WikiGlobalSearchResults
            entries={searchEntries}
            query={query}
            view="classic"
            className="wiki-classic-global-search-results"
            onNavigate={() => onQueryChange("")}
          />
        ) : null}
      </div>
    </>
  )
}
