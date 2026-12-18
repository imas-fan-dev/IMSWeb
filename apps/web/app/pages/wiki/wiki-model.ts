import type {
  NamecardCharacterCatalog,
  WikiPublicCatalog,
  WikiPublicStories,
  WikiPublicStoryCard,
  WikiPublicStoryCategory,
} from "~/lib/api"
import { shouldKeepCgIdol } from "~/pages/wiki/cg-voiced-idols"

export type WikiViewMode = "modern" | "classic"

const HEX_COLOR = /^#[0-9a-f]{6}$/i
const DARK_WIKI_TEXT = "#202126"
const LIGHT_WIKI_TEXT = "#ffffff"
const MIN_TEXT_CONTRAST = 4.5

type StoryCardLayout = {
  aspectRatio: string
  columns: string
  gap: string
  portrait: boolean
}

const DEFAULT_STORY_CARD_LAYOUT: StoryCardLayout = {
  aspectRatio: "16 / 9",
  columns: "repeat(auto-fill, minmax(240px, 1fr))",
  gap: "18px",
  portrait: false,
}

const PORTRAIT_GRID = "repeat(5, minmax(0, 1fr))"
const WIDE_BANNER: Partial<StoryCardLayout> = {
  aspectRatio: "2.8 / 1",
  columns: "repeat(auto-fill, minmax(280px, 1fr))",
}

/**
 * Card layout per story category, keyed by category name. Every other
 * category uses DEFAULT_STORY_CARD_LAYOUT. Category names are shared with the
 * admin editor and the card importer, so a new layout needs an entry here
 * under the exact category name.
 */
const STORY_CARD_LAYOUTS: Record<string, Partial<StoryCardLayout>> = {
  竖卡: {
    aspectRatio: "4 / 5",
    columns: PORTRAIT_GRID,
    gap: "14px",
    portrait: true,
  },
  P卡: {
    aspectRatio: "9 / 16",
    columns: PORTRAIT_GRID,
    gap: "12px",
    portrait: true,
  },
  亲密度剧情: {
    aspectRatio: "1 / 1",
    columns: "repeat(auto-fill, minmax(160px, 1fr))",
    gap: "12px",
  },
  enza主线: WIDE_BANNER,
  enza组合剧情: WIDE_BANNER,
  enza节日剧情: WIDE_BANNER,
  scsp活动: WIDE_BANNER,
}

const AGENCY_STORY_CARD_LAYOUTS: Record<
  string,
  Record<string, Partial<StoryCardLayout>>
> = {
  gk: {
    活动: WIDE_BANNER,
    特别剧情: WIDE_BANNER,
    生日剧情: WIDE_BANNER,
  },
}

/** Full-width forms, stray spaces and letter case do not change the match. */
function normalizeCategoryName(name: string) {
  return name.normalize("NFKC").trim().toLowerCase()
}

const LAYOUTS_BY_NORMALIZED_NAME = new Map(
  Object.entries(STORY_CARD_LAYOUTS).map(([name, layout]) => [
    normalizeCategoryName(name),
    { ...DEFAULT_STORY_CARD_LAYOUT, ...layout },
  ])
)

const AGENCY_LAYOUTS_BY_NORMALIZED_NAME = new Map(
  Object.entries(AGENCY_STORY_CARD_LAYOUTS).map(([agencyCode, layouts]) => [
    agencyCode.trim().toLowerCase(),
    new Map(
      Object.entries(layouts).map(([name, layout]) => [
        normalizeCategoryName(name),
        { ...DEFAULT_STORY_CARD_LAYOUT, ...layout },
      ])
    ),
  ])
)

export function storyCardLayout(
  categoryName: string,
  agencyCode?: string
): StoryCardLayout {
  const normalizedCategory = normalizeCategoryName(categoryName)
  if (agencyCode) {
    const agencyLayout = AGENCY_LAYOUTS_BY_NORMALIZED_NAME.get(
      agencyCode.trim().toLowerCase()
    )?.get(normalizedCategory)
    if (agencyLayout) {
      return agencyLayout
    }
  }
  return (
    LAYOUTS_BY_NORMALIZED_NAME.get(normalizedCategory) ??
    DEFAULT_STORY_CARD_LAYOUT
  )
}

export function storyCardAspectRatio(
  categoryName: string,
  agencyCode?: string
) {
  return storyCardLayout(categoryName, agencyCode).aspectRatio
}

export function isPortraitStoryCategory(
  categoryName: string,
  agencyCode?: string
) {
  return storyCardLayout(categoryName, agencyCode).portrait
}

export function storyCardGap(categoryName: string, agencyCode?: string) {
  return storyCardLayout(categoryName, agencyCode).gap
}

export function storyCardColumns(categoryName: string, agencyCode?: string) {
  return storyCardLayout(categoryName, agencyCode).columns
}

export function safeWikiColor(value: string | null | undefined) {
  return value && HEX_COLOR.test(value) ? value : "#d9467d"
}

export function readableWikiAccent(value: string | null | undefined) {
  const accent = safeWikiColor(value)
  if (contrastRatio(accent, LIGHT_WIKI_TEXT) >= MIN_TEXT_CONTRAST) {
    return accent
  }

  for (let step = 1; step <= 10; step += 1) {
    const candidate = mixHexColors(accent, DARK_WIKI_TEXT, step / 10)
    if (contrastRatio(candidate, LIGHT_WIKI_TEXT) >= MIN_TEXT_CONTRAST) {
      return candidate
    }
  }

  return DARK_WIKI_TEXT
}

export function contrastingWikiText(
  background: string | null | undefined,
  preferred?: string | null
) {
  const surface = safeWikiColor(background)
  const preferredText =
    preferred && HEX_COLOR.test(preferred) ? preferred : LIGHT_WIKI_TEXT
  if (contrastRatio(surface, preferredText) >= MIN_TEXT_CONTRAST) {
    return preferredText
  }

  return contrastRatio(surface, DARK_WIKI_TEXT) >=
    contrastRatio(surface, LIGHT_WIKI_TEXT)
    ? DARK_WIKI_TEXT
    : LIGHT_WIKI_TEXT
}

function mixHexColors(from: string, to: string, amount: number) {
  const fromRgb = hexToRgb(from)
  const toRgb = hexToRgb(to)
  const channel = (start: number, end: number) =>
    Math.round(start + (end - start) * amount)
      .toString(16)
      .padStart(2, "0")
  return `#${channel(fromRgb[0], toRgb[0])}${channel(fromRgb[1], toRgb[1])}${channel(fromRgb[2], toRgb[2])}`
}

function contrastRatio(first: string, second: string) {
  const firstLuminance = relativeLuminance(first)
  const secondLuminance = relativeLuminance(second)
  const lighter = Math.max(firstLuminance, secondLuminance)
  const darker = Math.min(firstLuminance, secondLuminance)
  return (lighter + 0.05) / (darker + 0.05)
}

function relativeLuminance(color: string) {
  const channels = hexToRgb(color).map((channel) => {
    const normalized = channel / 255
    return normalized <= 0.04045
      ? normalized / 12.92
      : ((normalized + 0.055) / 1.055) ** 2.4
  })
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722
}

function hexToRgb(color: string): [number, number, number] {
  return [
    Number.parseInt(color.slice(1, 3), 16),
    Number.parseInt(color.slice(3, 5), 16),
    Number.parseInt(color.slice(5, 7), 16),
  ]
}

export function safeExternalStoryUrl(value: string) {
  try {
    const url = new URL(value)
    return url.protocol === "http:" || url.protocol === "https:"
      ? url.toString()
      : null
  } catch {
    return null
  }
}

/** Projects whose people the standalone idol profile site covers. */
const IDOL_PROFILE_AGENCY_CODES = new Set([
  "765",
  "876",
  "cg",
  "ml",
  "sc",
  "sidem",
  "gk",
])

/**
 * Story-site pages the profile site has no profile for (checked against the
 * profile site's `/profile` lookup on 2026-12-09), as `<project>:<page>`.
 * Their link would only open a "no profile yet" page, so it is hidden.
 */
const PAGES_WITHOUT_IDOL_PROFILE = new Set([
  "765:音无小鸟",
  "ml:346",
  "sc:七草叶月",
  "gk:根绪亚纱里",
])

/**
 * Link to the idol profile site's lookup for one content page, or `null`
 * when the site is not configured or does not cover that page. The profile
 * site resolves the project code and name to its own detail page.
 */
export function idolProfileUrl(
  configuredOrigin: string | undefined,
  agencyCode: string,
  entryKind: string,
  idolName: string
) {
  const origin = configuredOrigin?.trim() ?? ""
  if (!origin || !idolName.trim()) return null
  if (!IDOL_PROFILE_AGENCY_CODES.has(agencyCode)) return null
  if (entryKind === "story" || entryKind === "unit") {
    return null
  }
  if (PAGES_WITHOUT_IDOL_PROFILE.has(`${agencyCode}:${idolName.trim()}`)) {
    return null
  }
  let base: string
  if (origin.startsWith("/") && !origin.startsWith("//")) {
    // Same host: "/" or a path prefix such as "/idols".
    base = origin.replace(/\/+$/, "")
  } else {
    const url = safeExternalStoryUrl(origin)
    if (!url) return null
    base = url.replace(/\/+$/, "")
  }
  const query = new URLSearchParams({ agency: agencyCode, idol: idolName })
  return `${base}/profile?${query}`
}

/**
 * Story pages that gather guest characters from another project, keyed
 * `<project>:<page>`. Each lists the characters' own project and name so the
 * page can link to their profiles (the page itself has no profile).
 */
const STORY_PAGE_GUEST_PROFILES: Readonly<
  Record<string, readonly { agencyCode: string; name: string }[]>
> = {
  // MLTD x CG collaboration cards.
  "ml:346": [
    { agencyCode: "cg", name: "一之濑志希" },
    { agencyCode: "cg", name: "宫本芙蕾德莉卡" },
  ],
}

export function storyPageGuestProfiles(agencyCode: string, pageName: string) {
  return STORY_PAGE_GUEST_PROFILES[`${agencyCode}:${pageName.trim()}`] ?? []
}

export function isSideMStoryUnit(agencyCode: string, entryKind: string) {
  return agencyCode === "sidem" && entryKind === "unit"
}

function normalizeUnitName(name: string | null) {
  return (name ?? "")
    .normalize("NFKD")
    .replace(/[\p{M}\s]+/gu, "")
    .toLowerCase()
}

export function sideMStoryUnitMembers(
  catalog: NamecardCharacterCatalog,
  unitName: string
) {
  const agency = catalog.agencies.find(({ code }) => code === "sidem")
  if (!agency) return []
  const wanted = normalizeUnitName(unitName)
  if (!wanted) return []
  const unit = catalog.units.find(
    ({ agencyIds, nameCn, nameJa, nameEn, aliases }) =>
      agencyIds.includes(agency.id) &&
      [nameCn, nameJa, nameEn, ...(aliases?.split(/\r?\n/) ?? [])].some(
        (name) => normalizeUnitName(name) === wanted
      )
  )
  if (!unit) return []
  const characters = new Map(
    catalog.characters.map((entry) => [entry.id, entry])
  )
  return unit.memberIds.flatMap((id) => {
    const member = characters.get(id)
    return member ? [member] : []
  })
}

/**
 * Anchor id for one story category, based on its position in the page's full
 * (unfiltered) category list so it stays stable while readers search or
 * filter. Keeps the historical `story-category-<n>` shape for shared links.
 */
export function storyCategoryAnchorId(
  allCategories: readonly WikiPublicStoryCategory[],
  categoryName: string
) {
  const index = allCategories.findIndex(
    (category) => category.name === categoryName
  )
  return `story-category-${Math.max(index, 0)}`
}

export interface ExternalPlayerSite {
  /** Short badge text, e.g. the player's own name. */
  badge: string
  /** Reader-facing name of the site, used in collection titles. */
  title: string
}

/**
 * Online story players: links to them stay visible in the card dialog, but
 * they do not count as an included story video (no card highlight).
 */
const EXTERNAL_PLAYER_SITES: ReadonlyMap<string, ExternalPlayerSite> = new Map([
  [
    "derestory.icedn.com",
    { badge: "CGSS-Story-List", title: "CGSS 在线播放站" },
  ],
])

const DEFAULT_EXTERNAL_PLAYER_SITE: ExternalPlayerSite = {
  badge: "外链播放站",
  title: "外链播放站",
}

function externalPlayerSiteForUrl(value: string) {
  try {
    const hostname = new URL(value).hostname.toLowerCase()
    for (const [host, site] of EXTERNAL_PLAYER_SITES) {
      if (hostname === host || hostname.endsWith(`.${host}`)) return site
    }
    return null
  } catch {
    return null
  }
}

export function isNonStorySourceUrl(value: string) {
  return externalPlayerSiteForUrl(value) !== null
}

/** Site shown on a collapsed group of external player links. */
export function externalPlayerSite(
  links: WikiPublicStoryCard["links"]
): ExternalPlayerSite {
  const sites = new Set(
    links.map((link) => externalPlayerSiteForUrl(link.url) ?? null)
  )
  const [only] = sites
  return sites.size === 1 && only ? only : DEFAULT_EXTERNAL_PLAYER_SITE
}

/**
 * Reference pages such as the CG BWIKI card pages. Like the external players
 * they are outside links, not story sources: they never count as "来源".
 */
const EXTERNAL_REFERENCE_HOSTS: ReadonlySet<string> = new Set([
  "wiki.biligame.com",
])
const EXTERNAL_REFERENCE_CONTENT_TYPES: ReadonlySet<string> = new Set(["wiki"])

function urlHostMatches(value: string, hosts: ReadonlySet<string>) {
  try {
    const hostname = new URL(value).hostname.toLowerCase()
    for (const host of hosts) {
      if (hostname === host || hostname.endsWith(`.${host}`)) return true
    }
    return false
  } catch {
    return false
  }
}

export function isExternalReferenceLink(
  link: WikiPublicStoryCard["links"][number]
) {
  return (
    EXTERNAL_REFERENCE_CONTENT_TYPES.has(
      link.contentType.normalize("NFKC").trim().toLowerCase()
    ) || urlHostMatches(link.url, EXTERNAL_REFERENCE_HOSTS)
  )
}

/**
 * Accessible name for a card without an included story video, or
 * `undefined` when the visible card text already says enough.
 */
export function storyCardAccessibleLabel(card: WikiPublicStoryCard) {
  if (hasStorySource(card.links)) return undefined
  const { externalPlayer, externalReference } = partitionStoryLinks(card.links)
  if (externalPlayer.length) {
    return `${card.name}，暂无剧情视频，可在外链播放站阅读`
  }
  if (externalReference.length) {
    return `${card.name}，暂无剧情视频，仅有外链 Wiki`
  }
  return `${card.name}，暂无剧情来源`
}

export function hasStorySource(links: WikiPublicStoryCard["links"]) {
  return links.some(
    (link) =>
      link.contentType.normalize("NFKC").trim() === "剧情" &&
      !isNonStorySourceUrl(link.url) &&
      !isExternalReferenceLink(link)
  )
}

/**
 * Splits a card's links into story sources (`primary`) and the two kinds of
 * outside links that are shown separately and never counted as sources.
 */
export function partitionStoryLinks(links: WikiPublicStoryCard["links"]) {
  const primary: WikiPublicStoryCard["links"] = []
  const externalReference: WikiPublicStoryCard["links"] = []
  const externalPlayer: WikiPublicStoryCard["links"] = []
  for (const link of links) {
    if (isNonStorySourceUrl(link.url)) {
      externalPlayer.push(link)
    } else if (isExternalReferenceLink(link)) {
      externalReference.push(link)
    } else {
      primary.push(link)
    }
  }
  return { primary, externalReference, externalPlayer }
}

function externalLinkSummary(referenceCount: number, playerCount: number) {
  const parts: string[] = []
  if (referenceCount) parts.push("外链 Wiki")
  if (playerCount > 1) parts.push(`外链播放站（共 ${playerCount} 话）`)
  else if (playerCount === 1) parts.push("外链播放站")
  return parts.join(" · ")
}

export function storyCardSourceSummary(links: WikiPublicStoryCard["links"]) {
  const { primary, externalReference, externalPlayer } =
    partitionStoryLinks(links)
  if (primary.length) {
    const extras = [
      externalReference.length ? "Wiki" : "",
      externalPlayer.length ? "播放站" : "",
    ].filter(Boolean)
    return extras.length
      ? `${primary.length} 个来源 · 含${extras.join("、")}`
      : `${primary.length} 个来源`
  }
  return (
    externalLinkSummary(externalReference.length, externalPlayer.length) ||
    "暂无来源"
  )
}

export function storyCardMatches(
  category: WikiPublicStoryCategory,
  card: WikiPublicStoryCard,
  query: string
) {
  const normalized = query.normalize("NFKC").trim().toLocaleLowerCase("zh-CN")
  if (!normalized) return true
  return [
    category.name,
    card.name,
    card.subtitle,
    ...card.links.flatMap((link) => [
      link.up,
      link.title,
      link.contentType,
      link.sourcePlatform,
    ]),
  ].some((value) =>
    value.normalize("NFKC").toLocaleLowerCase("zh-CN").includes(normalized)
  )
}

export function wikiCatalogPath(
  view: WikiViewMode,
  agencyName?: string | null
) {
  const base = view === "classic" ? "/wiki/classic" : "/wiki"
  const trimmed = agencyName?.trim()
  return trimmed ? `${base}?agency=${encodeURIComponent(trimmed)}` : base
}

export function wikiStoryPath(
  view: WikiViewMode,
  agencyName: string,
  idolName: string,
  cardId?: number | null
) {
  const base = view === "classic" ? "/story/classic" : "/story"
  const query = `agency=${encodeURIComponent(agencyName)}&idol=${encodeURIComponent(idolName)}`
  const hash = cardId ? `#story-card-${cardId}` : ""
  return `${base}?${query}${hash}`
}

type CatalogSelection = NonNullable<WikiPublicCatalog["selection"]>

export function filterWikiCatalogSelection(
  selection: CatalogSelection | null,
  query: string,
  hideUnvoiced: boolean
) {
  if (!selection) {
    return {
      groups: [] as CatalogSelection["groups"],
      ungroupedIdols: [] as CatalogSelection["ungroupedIdols"],
    }
  }
  const normalized = query.normalize("NFKC").trim().toLocaleLowerCase("zh-CN")
  const showOnlyVoiced = hideUnvoiced && selection.agency.code === "cg"
  const groups = selection.groups
    .map((group) => {
      let idols = group.idols
      if (
        normalized &&
        !group.name
          .normalize("NFKC")
          .toLocaleLowerCase("zh-CN")
          .includes(normalized)
      ) {
        idols = idols.filter((idol) =>
          idol.name
            .normalize("NFKC")
            .toLocaleLowerCase("zh-CN")
            .includes(normalized)
        )
      }
      if (showOnlyVoiced) idols = idols.filter(shouldKeepCgIdol)
      return { ...group, idols }
    })
    .filter((group) => group.idols.length)

  let ungroupedIdols = selection.ungroupedIdols
  if (normalized) {
    ungroupedIdols = ungroupedIdols.filter((idol) =>
      idol.name
        .normalize("NFKC")
        .toLocaleLowerCase("zh-CN")
        .includes(normalized)
    )
  }
  if (showOnlyVoiced) ungroupedIdols = ungroupedIdols.filter(shouldKeepCgIdol)

  return { groups, ungroupedIdols }
}

export function countStoryCards(stories: WikiPublicStories | null) {
  return (
    stories?.categories.reduce(
      (sum, category) => sum + category.cards.length,
      0
    ) ?? 0
  )
}

export function countStoryLinks(stories: WikiPublicStories | null) {
  return (
    stories?.categories.reduce(
      (sum, category) =>
        sum +
        category.cards.reduce(
          (count, card) => count + partitionStoryLinks(card.links).primary.length,
          0
        ),
      0
    ) ?? 0
  )
}
