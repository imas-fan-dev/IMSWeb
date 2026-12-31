import {
  type CSSProperties,
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useState,
} from "react"
import { useSearchParams } from "react-router"

import { BackToTop } from "~/components/shared/back-to-top"
import { WikiMobileSearch } from "~/components/wiki/wiki-mobile-search"
import { getWikiRandomBackground } from "~/lib/api"
import {
  useWikiCatalog,
  wikiErrorMessage,
} from "~/pages/wiki/hooks/use-wiki-catalog"
import { WikiAgencyDial } from "~/pages/wiki/modern/components/wiki-agency-dial"
import {
  contrastingWikiText,
  filterWikiCatalogSelection,
  safeWikiColor,
  wikiCatalogPath,
} from "~/pages/wiki/wiki-model"

import { ClassicAgencyNavigation } from "./components/wiki/classic-agency-navigation"
import { ClassicMobileBar } from "./components/wiki/classic-mobile-bar"
import {
  type ClassicBackgroundLayers,
  ClassicWikiBackground,
} from "./components/wiki/classic-wiki-background"
import { ClassicWikiContent } from "./components/wiki/classic-wiki-content"
import { ClassicWikiTools } from "./components/wiki/classic-wiki-tools"
import "./components/wiki/classic-wiki.css"

export function meta() {
  return [
    { title: "经典剧情导航 | IMSWeb" },
    {
      name: "description",
      content: "保留原 Wiki 模板信息层级与交互方式的经典剧情导航。",
    },
  ]
}

export function ClassicWikiPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const requestedAgency = searchParams.get("agency")?.trim() ?? ""
  const {
    availableCatalog: catalog,
    error: catalogError,
    requestIsCurrent,
    retry,
  } = useWikiCatalog(requestedAgency, {
    useTransition: true,
    keepPreviousOnError: true,
  })
  const [backgroundVersion, setBackgroundVersion] = useState(0)
  const [backgroundLayers, setBackgroundLayers] =
    useState<ClassicBackgroundLayers>({
      current: null,
      previous: null,
    })
  const [query, setQuery] = useState("")
  const [searchOpen, setSearchOpen] = useState(false)
  const [hideUnvoiced, setHideUnvoiced] = useState(true)
  const deferredQuery = useDeferredValue(query)

  useEffect(() => {
    let active = true
    void getWikiRandomBackground()
      .send()
      .then((data) => {
        if (!active) return
        setBackgroundLayers(({ current }) => ({
          current: data,
          previous: current?.url === data.url ? null : current,
        }))
      })
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [backgroundVersion])

  useEffect(() => {
    if (!backgroundLayers.previous) return
    const timeout = window.setTimeout(() => {
      setBackgroundLayers(({ current }) => ({ current, previous: null }))
    }, 1050)
    return () => window.clearTimeout(timeout)
  }, [backgroundLayers.current?.url, backgroundLayers.previous])

  const loading = !catalog && !catalogError
  const selection = catalog?.selection ?? null

  useEffect(() => {
    document.title = selection
      ? `${selection.agency.name} · 经典剧情导航 | IMSWeb`
      : "经典剧情导航 | IMSWeb"
  }, [selection])
  const background = backgroundLayers.current
  const pendingAgency = catalog?.agencies.find(
    (agency) => agency.name === requestedAgency
  )
  const accent = safeWikiColor(pendingAgency?.color ?? selection?.agency.color)
  const { groups, ungroupedIdols } = useMemo(
    () => filterWikiCatalogSelection(selection, deferredQuery, hideUnvoiced),
    [deferredQuery, hideUnvoiced, selection]
  )
  const modernWikiAgency = requestIsCurrent
    ? selection?.agency.name
    : requestedAgency
  const modernWikiHref = wikiCatalogPath("modern", modernWikiAgency)
  const style = {
    "--classic-accent": accent,
    "--classic-banner-ink": contrastingWikiText(accent),
  } as CSSProperties

  function selectAgency(agency: string) {
    setQuery("")
    setSearchParams({ agency }, { preventScrollReset: true })
  }

  const toggleSearch = useCallback(() => {
    setSearchOpen((current) => {
      if (current) setQuery("")
      return !current
    })
  }, [])

  return (
    <main id="main-content" className="wiki-classic-shell" style={style}>
      <ClassicWikiBackground layers={backgroundLayers} />
      <ClassicMobileBar modernWikiHref={modernWikiHref} />

      <div className="wiki-classic-window">
        <ClassicAgencyNavigation
          catalog={catalog}
          requestedAgency={requestedAgency}
          requestIsCurrent={requestIsCurrent}
          modernWikiHref={modernWikiHref}
          onSelectAgency={selectAgency}
        />
        <ClassicWikiContent
          errorMessage={
            catalogError
              ? wikiErrorMessage(catalogError, "剧情导航暂时无法加载")
              : null
          }
          loading={loading}
          requestIsCurrent={requestIsCurrent}
          selection={selection}
          groupFilterDisabled={!requestIsCurrent}
          groups={groups}
          ungroupedIdols={ungroupedIdols}
          hideUnvoiced={hideUnvoiced}
          onToggleHideUnvoiced={() => setHideUnvoiced((current) => !current)}
          onQueryChange={setQuery}
          onRetry={retry}
        />
      </div>

      <ClassicWikiTools
        background={background}
        query={query}
        searchEntries={catalog?.searchEntries ?? []}
        searchOpen={searchOpen}
        onQueryChange={setQuery}
        onRefreshBackground={() =>
          setBackgroundVersion((current) => current + 1)
        }
        onToggleSearch={toggleSearch}
      />
      <WikiAgencyDial
        agencies={catalog?.agencies ?? []}
        selectedAgency={requestedAgency || selection?.agency.name || null}
        disabled={!requestIsCurrent}
        visibilityClassName="min-[851px]:hidden"
        view="classic"
        onSelectAgency={selectAgency}
      />
      <WikiMobileSearch
        entries={catalog?.searchEntries ?? []}
        view="classic"
        className="min-[851px]:hidden"
      />
      <BackToTop className="wiki-classic-back-to-top" />
    </main>
  )
}

export default ClassicWikiPage
