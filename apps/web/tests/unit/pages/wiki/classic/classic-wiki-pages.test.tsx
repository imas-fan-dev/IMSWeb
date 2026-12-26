import { defaultWikiImageTransform } from "@imsweb/contracts/wiki"
import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useLocation } from "react-router"
import { afterEach, describe, expect, it, vi } from "vitest"

import { installFetchMock } from "@/tests/unit/support/api-client"
import {
  makeWikiPublicAgency,
  makeWikiPublicCatalog,
  makeWikiPublicGroup,
  makeWikiPublicIdol,
  makeWikiPublicStories,
  makeWikiPublicStoryCard,
  makeWikiPublicStoryLink,
} from "@/mocks/data/wiki"
import { renderPage } from "@/tests/unit/support/harness"
import { ClassicStoryPage } from "~/pages/wiki/classic/classic-story-page"
import { ClassicWikiPage } from "~/pages/wiki/classic/index"

function response(payload: unknown) {
  return Promise.resolve(Response.json(payload))
}

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((complete) => {
    resolve = complete
  })
  return { promise, resolve }
}

function LocationProbe() {
  const location = useLocation()
  return <output data-testid="location-search">{location.search}</output>
}

const agencies = [
  makeWikiPublicAgency({
    id: 1,
    code: "765",
    name: "765PRO",
    color: "#f34f6d",
    bannerTitle: "765PRO ALLSTARS",
    iconUrl: null,
    idolCount: 1,
    entryCount: 1,
  }),
  makeWikiPublicAgency({
    id: 6,
    code: "sc",
    name: "闪耀色彩",
    color: "#8dbbff",
    bannerTitle: "283 Production",
    iconUrl: null,
    idolCount: 2,
    entryCount: 2,
  }),
]

function catalogPayload(
  agencyName = "闪耀色彩",
  duplicateIdolAcrossGroups = false,
  includeUngroupedIdol = false
) {
  const agency = agencies.find((item) => item.name === agencyName)!
  const groups =
    agencyName === "765PRO"
      ? [
          makeWikiPublicGroup({
            id: 1,
            code: "765pro",
            name: "765PRO",
            color: "#f34f6d",
            iconUrl: null,
            idols: [
              makeWikiPublicIdol({
                id: 1,
                name: "天海春香",
                folderName: "amami_haruka",
                color: "#e22b30",
                wikiUrl: null,
                imageUrl: "/image/haruka.webp",
              }),
            ],
          }),
        ]
      : [
          makeWikiPublicGroup({
            id: 31,
            code: "illumination-stars",
            name: "illumination STARS",
            color: "#ffd700",
            iconUrl: null,
            idols: [
              makeWikiPublicIdol({
                id: 6,
                name: "樱木真乃",
                folderName: "sakuragi_mano",
                color: "#f1b0c9",
                wikiUrl: null,
                imageUrl: "/image/mano.webp",
              }),
            ],
          }),
          makeWikiPublicGroup({
            id: 32,
            code: "straylight",
            name: "Straylight",
            color: "#f4bd00",
            iconUrl: null,
            idols: [
              ...(duplicateIdolAcrossGroups
                ? [
                    makeWikiPublicIdol({
                      id: 6,
                      name: "樱木真乃",
                      folderName: "sakuragi_mano",
                      color: "#f1b0c9",
                      wikiUrl: null,
                      imageUrl: "/image/mano.webp",
                    }),
                  ]
                : []),
              makeWikiPublicIdol({
                id: 7,
                name: "芹泽朝日",
                folderName: "serizawa_asahi",
                color: "#f4bd00",
                wikiUrl: null,
                imageUrl: "/image/asahi.webp",
                textColor: "#111111",
              }),
            ],
          }),
        ]
  return makeWikiPublicCatalog({
    agencies,
    searchEntries: [
      {
        id: 1,
        name: "天海春香",
        agencyId: agencies[0]!.id,
        agencyCode: agencies[0]!.code,
        agencyName: agencies[0]!.name,
        agencyColor: agencies[0]!.color,
        entryKind: "idol",
        entrySubtype: null,
      },
      {
        id: 6,
        name: "樱木真乃",
        agencyId: agencies[1]!.id,
        agencyCode: agencies[1]!.code,
        agencyName: agencies[1]!.name,
        agencyColor: agencies[1]!.color,
        entryKind: "idol",
        entrySubtype: null,
      },
      {
        id: 91,
        name: "同名偶像",
        agencyId: agencies[0]!.id,
        agencyCode: agencies[0]!.code,
        agencyName: agencies[0]!.name,
        agencyColor: agencies[0]!.color,
        entryKind: "idol",
        entrySubtype: null,
      },
      {
        id: 92,
        name: "同名偶像",
        agencyId: agencies[1]!.id,
        agencyCode: agencies[1]!.code,
        agencyName: agencies[1]!.name,
        agencyColor: agencies[1]!.color,
        entryKind: "idol",
        entrySubtype: null,
      },
    ],
    selection: {
      agency,
      layoutRevision: 0,
      groups,
      ungroupedIdols:
        agencyName === "闪耀色彩" && includeUngroupedIdol
          ? [
              makeWikiPublicIdol({
                id: 8,
                name: "浅仓透",
                folderName: "asakura_toru",
                color: "#50d0d0",
                wikiUrl: null,
                imageUrl: "/image/toru.webp",
                textColor: "#111111",
              }),
            ]
          : [],
    },
  })
}

function storyPayload(
  includeCardsWithoutStory = false,
  idolColor = "#f1b0c9",
  textColor = "#ffffff",
  wikiUrl: string | null = null
) {
  return makeWikiPublicStories({
    agency: {
      id: 6,
      code: "sc",
      name: "闪耀色彩",
      color: "#8dbbff",
    },
    idol: makeWikiPublicIdol({
      id: 6,
      name: "樱木真乃",
      folderName: "sakuragi_mano",
      color: idolColor,
      wikiUrl,
      imageUrl: "/image/mano.webp",
      textColor,
    }),
    relatedEntries: [],
    categories: [
      {
        name: "enza主线",
        cards: [
          makeWikiPublicStoryCard({
            id: 401,
            name: "【W.I.N.G.編】",
            img: "/image/wing.webp",
            subtitle: "全话",
            links: [
              makeWikiPublicStoryLink({
                id: 1,
                up: "投稿者一",
                title: "卡片剧情",
                url: "https://www.bilibili.com/video/BV1xx411c7mD",
                contentType: "剧情",
                contentTypeIcon: "phone",
                sourcePlatform: "Bilibili",
              }),
              makeWikiPublicStoryLink({
                id: 2,
                up: "投稿者二",
                title: "另一视角",
                url: "https://www.bilibili.com/video/BV1xx411c7mE",
                contentType: "语音",
                contentTypeIcon: "mic-2",
                sourcePlatform: "Bilibili",
              }),
            ],
          }),
          ...(includeCardsWithoutStory
            ? [
                makeWikiPublicStoryCard({
                  id: 402,
                  name: "【仅语音】",
                  img: "/image/audio.webp",
                  subtitle: "语音收录",
                  links: [
                    makeWikiPublicStoryLink({
                      id: 3,
                      up: "投稿者三",
                      title: "语音试听",
                      url: "https://www.bilibili.com/video/BV1xx411c7mF",
                      contentType: "语音",
                      contentTypeIcon: "mic-2",
                      sourcePlatform: "Bilibili",
                    }),
                  ],
                }),
                makeWikiPublicStoryCard({
                  id: 403,
                  name: "【来源待补】",
                  img: "",
                  subtitle: "待编辑",
                  links: [],
                }),
              ]
            : []),
        ],
      },
      { name: "特殊剧情", cards: [] },
    ],
    hasIdolProfile: true,
    idolProfileMembers: [],
  })
}

function gakumasSCardPayload() {
  return makeWikiPublicStories({
    agency: {
      id: 7,
      code: "gk",
      name: "学园偶像大师",
      color: "#f39800",
    },
    idol: makeWikiPublicIdol({
      id: 42,
      name: "S卡",
      folderName: "s_card",
      color: "#f39800",
      wikiUrl: null,
      imageUrl: "/image/s-card.webp",
      entryKind: "story",
      entrySubtype: "special",
    }),
    relatedEntries: [],
    categories: [
      {
        name: "S卡",
        cards: [
          makeWikiPublicStoryCard({
            id: 501,
            name: "咲季与手毬登场",
            img: "",
            subtitle: "出场：咲季, 手毬",
            links: [],
          }),
          makeWikiPublicStoryCard({
            id: 502,
            name: "只有手毬登场",
            img: "",
            subtitle: "出场：手毬",
            links: [],
          }),
          makeWikiPublicStoryCard({
            id: 503,
            name: "尚未登记人物",
            img: "",
            subtitle: "",
            links: [],
          }),
        ],
      },
    ],
    hasIdolProfile: false,
    idolProfileMembers: [],
  })
}

describe("classic Wiki pages", () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it("keeps the template-style navigation and grouped classic story links", async () => {
    let backgroundRequest = 0
    installFetchMock().mockImplementation((input) => {
      const url = new URL(
        input instanceof Request ? input.url : String(input),
        window.location.origin
      )
      if (url.pathname === "/api/wiki/random_bg") {
        backgroundRequest += 1
        return response({
          url:
            backgroundRequest === 1
              ? "/image/background.webp"
              : "/image/background-two.webp",
          card_name: backgroundRequest === 1 ? "【花风Smiley】" : "【映す光】",
          idol_name: "樱木真乃",
          agency_name: "闪耀色彩",
        })
      }
      return response(
        catalogPayload(
          url.searchParams.get("agency") === "765PRO" ? "765PRO" : "闪耀色彩"
        )
      )
    })
    const user = userEvent.setup()

    const { container } = renderPage(<ClassicWikiPage />, {
      route: "/wiki/classic?agency=闪耀色彩",
    })

    expect(
      await screen.findByRole("heading", { name: "illumination STARS" })
    ).toBeVisible()
    expect(screen.getByRole("heading", { name: "Straylight" })).toBeVisible()
    const illuminationSection = screen
      .getByRole("heading", { name: "illumination STARS" })
      .closest("section")!
    const manoLink = within(illuminationSection).getByRole("link", {
      name: /樱木真乃/,
    })
    expect(manoLink).toHaveAttribute(
      "href",
      "/story/classic?agency=%E9%97%AA%E8%80%80%E8%89%B2%E5%BD%A9&idol=%E6%A8%B1%E6%9C%A8%E7%9C%9F%E4%B9%83"
    )
    expect(within(manoLink).queryByText("其他")).not.toBeInTheDocument()
    const desktopViewSwitch = screen.getByRole("link", { name: "新版视图" })
    expect(desktopViewSwitch).toHaveAttribute(
      "href",
      "/wiki?agency=%E9%97%AA%E8%80%80%E8%89%B2%E5%BD%A9"
    )
    expect(desktopViewSwitch.querySelector("img")).toHaveAttribute(
      "src",
      "/brand/wiki-view-switch.png"
    )
    const mobileViewSwitch = screen.getByRole("link", {
      name: "切换到新版视图",
    })
    expect(mobileViewSwitch).toHaveAttribute(
      "href",
      "/wiki?agency=%E9%97%AA%E8%80%80%E8%89%B2%E5%BD%A9"
    )
    expect(mobileViewSwitch.querySelector("img")).toHaveAttribute(
      "src",
      "/brand/wiki-view-switch.png"
    )
    const agencyDialTrigger = screen.getByRole("button", {
      name: "打开企划拨盘",
    })
    expect(agencyDialTrigger).toHaveClass("min-[851px]:hidden")
    await user.click(agencyDialTrigger)
    const agencyDialDialog = screen.getByRole("dialog")
    expect(
      agencyDialDialog.querySelector("[data-wiki-agency-dial-direction]")
    ).toBeInTheDocument()
    expect(
      within(agencyDialDialog).getAllByRole("button", { name: /预览企划/ })
    ).toHaveLength(2)
    await user.click(
      within(agencyDialDialog).getByRole("button", {
        name: "关闭企划拨盘",
      })
    )

    await user.click(screen.getByRole("button", { name: "全局搜索内容页" }))
    expect(
      screen
        .getByRole("textbox", { name: "全局搜索内容页" })
        .closest(".wiki-classic-search")
    ).toHaveClass("is-open")
    await user.type(
      screen.getByRole("textbox", { name: "全局搜索内容页" }),
      "芹泽朝日"
    )
    expect(
      screen.queryByRole("heading", { name: "illumination STARS" })
    ).toBeNull()
    expect(screen.getByRole("link", { name: /芹泽朝日/ })).toBeVisible()

    await user.click(screen.getByRole("button", { name: "切换壁纸" }))
    await waitFor(() => {
      expect(
        container.querySelector(".wiki-classic-background.is-current")
      ).toHaveAttribute("src", "/image/background-two.webp")
    })
    expect(
      container.querySelector(".wiki-classic-background.is-previous")
    ).toHaveAttribute("src", "/image/background.webp")

    const agencyTabs = screen.getByRole("tablist", {
      name: "偶像大师企划",
    })
    const banner = screen
      .getByRole("heading", { name: "283 Production" })
      .closest("header")!
    const mobileSearchButton = screen.getByRole("button", {
      name: "打开全屏搜索",
    })
    const firstGroup = screen
      .getByRole("heading", { name: "Straylight" })
      .closest("section")!
    const mobileBar = container.querySelector<HTMLElement>(
      ".wiki-classic-mobile-bar"
    )!
    const homeLink = within(mobileBar).getByRole("link", {
      name: "返回首页",
    })
    const sidebar = container.querySelector(".wiki-classic-sidebar")!
    expect(homeLink).toHaveAttribute("href", "/")
    expect(homeLink.querySelector(".lucide-house")).toBeInTheDocument()
    expect(sidebar).not.toHaveClass("is-open")
    await user.click(mobileSearchButton)
    const mobileSearchDialog = screen.getByRole("dialog")
    expect(mobileSearchDialog).toBeVisible()
    expect(mobileSearchDialog).toHaveAttribute(
      "data-wiki-mobile-search-dialog",
      "classic"
    )
    expect(mobileSearchDialog).toHaveClass("bg-transparent")
    expect(document.querySelector('[data-slot="dialog-overlay"]')).toHaveClass(
      "supports-backdrop-filter:backdrop-blur-2xl"
    )
    await waitFor(() => {
      expect(
        screen.getByRole("textbox", { name: "移动端全局搜索内容页" })
      ).toHaveFocus()
    })
    const mobileSearchInput = screen.getByRole("textbox", {
      name: "移动端全局搜索内容页",
    })
    await user.type(mobileSearchInput, "天海春香")
    const mobileSearchPanel = document.querySelector(
      '[data-wiki-mobile-search-panel="classic"]'
    )
    expect(mobileSearchPanel).toContainElement(
      screen.getByRole("navigation", { name: "全局搜索结果" })
    )
    await user.click(screen.getByRole("button", { name: "清除搜索词" }))
    expect(mobileSearchInput).toHaveValue("")
    expect(mobileSearchInput).toHaveFocus()
    await user.click(
      document.querySelector(
        '[data-wiki-mobile-search-dismiss="classic"]'
      ) as HTMLElement
    )
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    expect(mobileSearchButton).toHaveFocus()
    expect(
      within(sidebar as HTMLElement).getByRole("link", { name: "返回首页" })
    ).toHaveAttribute("href", "/")
    expect(sidebar).not.toHaveClass("is-open")
    expect(agencyTabs).toBeInTheDocument()
    expect(
      banner.compareDocumentPosition(firstGroup) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).not.toBe(0)
  })

  it("lists duplicate names from every agency in the classic global search", async () => {
    installFetchMock().mockImplementation((input) => {
      const url = new URL(
        input instanceof Request ? input.url : String(input),
        window.location.origin
      )
      return url.pathname === "/api/wiki/random_bg"
        ? response({ url: "" })
        : response(catalogPayload())
    })
    const user = userEvent.setup()

    renderPage(<ClassicWikiPage />, { route: "/wiki/classic?agency=闪耀色彩" })
    await screen.findByRole("link", { name: /樱木真乃/ })
    await user.click(screen.getByRole("button", { name: "全局搜索内容页" }))
    await user.type(
      screen.getByRole("textbox", { name: "全局搜索内容页" }),
      "同名偶像"
    )

    const results = screen.getAllByRole("navigation", {
      name: "全局搜索结果",
    })[0]!
    const links = within(results).getAllByRole("link")
    expect(links).toHaveLength(2)
    expect(links[0]).toHaveAttribute(
      "href",
      "/story/classic?agency=765PRO&idol=%E5%90%8C%E5%90%8D%E5%81%B6%E5%83%8F"
    )
    expect(links[1]).toHaveAttribute(
      "href",
      "/story/classic?agency=%E9%97%AA%E8%80%80%E8%89%B2%E5%BD%A9&idol=%E5%90%8C%E5%90%8D%E5%81%B6%E5%83%8F"
    )
  })

  it("keeps the current series visible while the next catalog loads", async () => {
    const nextCatalog = deferred<Response>()
    installFetchMock().mockImplementation((input) => {
      const url = new URL(
        input instanceof Request ? input.url : String(input),
        window.location.origin
      )
      if (url.pathname === "/api/wiki/random_bg") {
        return response({
          url: "/image/background.webp",
          idol_name: "樱木真乃",
          agency_name: "闪耀色彩",
        })
      }
      if (url.searchParams.get("agency") === "765PRO") {
        return nextCatalog.promise
      }
      return response(catalogPayload("闪耀色彩"))
    })
    const user = userEvent.setup()

    const { container } = renderPage(<ClassicWikiPage />, {
      route: "/wiki/classic?agency=闪耀色彩",
    })

    expect(
      await screen.findByRole("heading", { name: "illumination STARS" })
    ).toBeVisible()

    await user.click(screen.getByRole("tab", { name: /765PRO/ }))

    expect(
      screen.getByRole("heading", { name: "illumination STARS" })
    ).toBeVisible()
    expect(container.querySelector(".wiki-classic-loading")).toBeNull()
    expect(screen.getByRole("tab", { name: /765PRO/ })).toHaveClass(
      "is-pending"
    )
    expect(screen.getByRole("tab", { name: /765PRO/ })).toHaveAttribute(
      "aria-current",
      "page"
    )
    expect(container.querySelector(".wiki-classic-content")).toHaveAttribute(
      "aria-busy",
      "true"
    )
    const pendingGroupNavigation = screen.getByRole("navigation", {
      name: "跳转到组合或分类",
    })
    for (const link of within(pendingGroupNavigation).getAllByRole("link")) {
      expect(link).toHaveAttribute("aria-disabled", "true")
    }

    nextCatalog.resolve(Response.json(catalogPayload("765PRO")))

    expect(
      await screen.findByRole("heading", { name: "765PRO ALLSTARS" })
    ).toBeVisible()
    expect(container.querySelector(".wiki-classic-content")).toHaveAttribute(
      "aria-busy",
      "false"
    )
    expect(
      within(
        screen.getByRole("navigation", { name: "跳转到组合或分类" })
      ).getByRole("link", { name: /765PRO/ })
    ).not.toHaveAttribute("aria-disabled")
  })

  it("keeps a cross-group idol without exposing classic directory counts", async () => {
    installFetchMock().mockImplementation((input) => {
      const url = new URL(
        input instanceof Request ? input.url : String(input),
        window.location.origin
      )
      return url.pathname === "/api/wiki/random_bg"
        ? response({ url: "" })
        : response(catalogPayload("闪耀色彩", true))
    })

    renderPage(<ClassicWikiPage />, { route: "/wiki/classic?agency=闪耀色彩" })

    const illumination = (
      await screen.findByRole("heading", { name: "illumination STARS" })
    ).closest("section")!
    const straylight = screen
      .getByRole("heading", { name: "Straylight" })
      .closest("section")!
    expect(
      within(illumination).getByRole("link", { name: /樱木真乃/ })
    ).toBeVisible()
    expect(
      within(straylight).getByRole("link", { name: /樱木真乃/ })
    ).toBeVisible()

    const agencyTabs = screen.getByRole("tablist", { name: "偶像大师企划" })
    expect(
      within(agencyTabs).getByRole("tab", { name: "闪耀色彩" })
    ).toHaveTextContent(/^闪耀色彩$/)
    const groupNavigation = screen.getByRole("navigation", {
      name: "跳转到组合或分类",
    })
    expect(
      within(groupNavigation).getByRole("link", {
        name: "illumination STARS",
      })
    ).toHaveTextContent(/^illumination STARS$/)
    expect(screen.queryByText(/个内容页/)).not.toBeInTheDocument()
  })

  it("jumps to classic groups without hiding the rest of the directory", async () => {
    installFetchMock().mockImplementation((input) => {
      const url = new URL(
        input instanceof Request ? input.url : String(input),
        window.location.origin
      )
      return url.pathname === "/api/wiki/random_bg"
        ? response({ url: "" })
        : response(catalogPayload("闪耀色彩", false, true))
    })
    renderPage(
      <>
        <ClassicWikiPage />
        <LocationProbe />
      </>,
      { route: "/wiki/classic?agency=闪耀色彩&group=999" }
    )

    const banner = (
      await screen.findByRole("heading", { name: "283 Production" })
    ).closest("header")!
    const groupNavigation = screen.getByRole("navigation", {
      name: "跳转到组合或分类",
    })
    const navigationBar = groupNavigation.closest("section")!
    const straylightLink = within(groupNavigation).getByRole("link", {
      name: "Straylight",
    })

    expect(straylightLink).toHaveAttribute("href", "#classic-group-32")
    expect(
      banner.compareDocumentPosition(navigationBar) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).not.toBe(0)
    expect(
      screen.getByRole("heading", { name: "illumination STARS" })
    ).toBeVisible()
    expect(screen.getByRole("heading", { name: "Straylight" })).toBeVisible()
    expect(screen.getByRole("link", { name: /芹泽朝日/ })).toBeVisible()
    const ungroupedLink = within(groupNavigation).getByRole("link", {
      name: "未归档",
    })
    expect(ungroupedLink).toHaveAttribute("href", "#classic-group-ungrouped")
    expect(screen.getByRole("heading", { name: "未归档" })).toBeVisible()
    expect(screen.getByRole("link", { name: /浅仓透/ })).toBeVisible()
    expect(screen.getByTestId("location-search")).toHaveTextContent("group=999")
  })

  it("places ungrouped idols after every configured classic group", async () => {
    installFetchMock().mockImplementation((input) => {
      const url = new URL(
        input instanceof Request ? input.url : String(input),
        window.location.origin
      )
      return url.pathname === "/api/wiki/random_bg"
        ? response({ url: "" })
        : response(catalogPayload("闪耀色彩", false, true))
    })

    renderPage(<ClassicWikiPage />, { route: "/wiki/classic?agency=闪耀色彩" })

    const straylightHeading = await screen.findByRole("heading", {
      name: "Straylight",
    })
    const ungroupedHeading = screen.getByRole("heading", { name: "未归档" })
    const toruLink = screen.getByRole("link", { name: /浅仓透/ })
    expect(toruLink).toBeVisible()
    expect(within(toruLink).queryByText("其他")).not.toBeInTheDocument()
    expect(
      straylightHeading.compareDocumentPosition(ungroupedHeading) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).not.toBe(0)
  })

  it("filters classic categories and opens every dynamic story source", async () => {
    installFetchMock().mockResolvedValue(Response.json(storyPayload()))
    const user = userEvent.setup()

    renderPage(<ClassicStoryPage />, {
      route: "/story/classic?agency=闪耀色彩&idol=樱木真乃",
    })

    expect(
      await screen.findByRole("heading", { name: "樱木真乃" })
    ).toBeVisible()
    expect(screen.getByText("SC ARCHIVE")).toBeVisible()
    expect(screen.queryByText("其他")).not.toBeInTheDocument()
    expect(
      screen.queryByRole("region", { name: "出场偶像快速筛选" })
    ).not.toBeInTheDocument()
    const modernViewLink = screen.getByRole("link", { name: "新版视图" })
    expect(modernViewLink).toHaveAttribute(
      "href",
      "/story?agency=%E9%97%AA%E8%80%80%E8%89%B2%E5%BD%A9&idol=%E6%A8%B1%E6%9C%A8%E7%9C%9F%E4%B9%83"
    )
    expect(modernViewLink.querySelector("img")).toHaveAttribute(
      "src",
      "/brand/wiki-view-switch.png"
    )
    expect(
      screen.queryByRole("link", { name: "查看 Wiki" })
    ).not.toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: /enza主线/ }))
    expect(screen.queryByRole("heading", { name: /特殊剧情/ })).toBeNull()

    await user.click(screen.getByRole("button", { name: /W\.I\.N\.G/ }))
    expect(await screen.findByRole("dialog")).toBeVisible()
    expect(screen.getByRole("link", { name: /卡片剧情/ })).toHaveAttribute(
      "href",
      "https://www.bilibili.com/video/BV1xx411c7mD"
    )
    expect(screen.getByLabelText("剧情来源")).toBeVisible()
    expect(screen.getByLabelText("语音来源")).toBeVisible()
    await waitFor(() => {
      expect(
        screen
          .getByLabelText("剧情来源")
          .querySelector('[data-lucide-icon="phone"]')
      ).toBeInTheDocument()
    })
    expect(screen.getByRole("link", { name: /另一视角/ })).toBeVisible()
    expect(screen.getByText("剧情", { selector: "span" })).toBeVisible()
    expect(screen.getByText("语音", { selector: "span" })).toBeVisible()
    expect(screen.getAllByText("Bilibili", { selector: "span" })).toHaveLength(
      2
    )
    expect(screen.getByText("来源：投稿者一")).toBeVisible()
    expect(screen.getByText("来源：投稿者二")).toBeVisible()
  })

  it("shows the configured external Wiki link in the classic profile", async () => {
    installFetchMock().mockResolvedValue(
      Response.json(
        storyPayload(
          false,
          "#f1b0c9",
          "#ffffff",
          "https://wiki.example.test/idols/sakuragi-mano"
        )
      )
    )

    renderPage(<ClassicStoryPage />, {
      route: "/story/classic?agency=闪耀色彩&idol=樱木真乃",
    })

    const link = await screen.findByRole("link", { name: "查看 Wiki" })
    expect(link).toHaveAttribute(
      "href",
      "https://wiki.example.test/idols/sakuragi-mano"
    )
    expect(link).toHaveAttribute("target", "_blank")
  })

  it("temporarily filters Gakumas S cards by cast encoded in subtitles", async () => {
    installFetchMock().mockResolvedValue(Response.json(gakumasSCardPayload()))
    const user = userEvent.setup()

    renderPage(<ClassicStoryPage />, {
      route: "/story/classic?agency=学园偶像大师&idol=S卡",
    })

    expect(
      await screen.findByRole("region", { name: "出场偶像快速筛选" })
    ).toBeVisible()
    expect(
      screen.queryByRole("navigation", { name: "剧情分类" })
    ).not.toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "花海咲季" }))
    expect(screen.getByText("咲季与手毬登场")).toBeVisible()
    expect(screen.queryByText("只有手毬登场")).not.toBeInTheDocument()
    expect(screen.queryByText("尚未登记人物")).not.toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "全部显示" }))
    expect(screen.getByText("只有手毬登场")).toBeVisible()
    expect(screen.getByText("尚未登记人物")).toBeVisible()

    const toggle = screen.getByRole("button", {
      name: /出场偶像快速筛选/,
    })
    await user.click(toggle)
    expect(toggle).toHaveAttribute("aria-expanded", "false")
    expect(
      screen.queryByRole("button", { name: "花海咲季" })
    ).not.toBeInTheDocument()
  })

  it("derives readable classic story colors from a pale idol accent", async () => {
    installFetchMock().mockResolvedValue(
      Response.json(storyPayload(false, "#dffaff", "#ffffff"))
    )

    const { container } = renderPage(<ClassicStoryPage />, {
      route: "/story/classic?agency=闪耀色彩&idol=樱木真乃",
    })

    expect(
      await screen.findByRole("heading", { name: "樱木真乃" })
    ).toBeVisible()
    const shell = container.querySelector<HTMLElement>(
      ".wiki-classic-story-shell"
    )!
    expect(shell.style.getPropertyValue("--classic-story-color")).toBe(
      "#dffaff"
    )
    expect(shell.style.getPropertyValue("--classic-story-ink")).not.toBe(
      "#dffaff"
    )
    expect(shell.style.getPropertyValue("--classic-story-on-color")).toBe(
      "#202126"
    )
  })

  it("only keeps classic cards with story sources in full color", async () => {
    installFetchMock().mockResolvedValue(Response.json(storyPayload(true)))
    const user = userEvent.setup()

    renderPage(<ClassicStoryPage />, {
      route: "/story/classic?agency=闪耀色彩&idol=樱木真乃",
    })

    const sourcedCard = await screen.findByRole("button", {
      name: /W\.I\.N\.G/,
    })
    const audioOnlyCard = screen.getByRole("button", {
      name: "【仅语音】，暂无剧情来源",
    })
    const sourcelessCard = screen.getByRole("button", {
      name: "【来源待补】，暂无剧情来源",
    })
    expect(sourcedCard).toHaveAttribute("data-story-state", "available")
    expect(audioOnlyCard).toHaveAttribute("data-story-state", "unavailable")
    expect(sourcelessCard).toHaveAttribute("data-story-state", "unavailable")
    expect(sourcelessCard).toHaveClass(
      "wiki-classic-story-card",
      "is-text-only"
    )

    await user.click(audioOnlyCard)
    expect(screen.getByRole("dialog")).toBeVisible()
    expect(screen.getByRole("link", { name: /语音试听/ })).toBeVisible()
  })

  it("shows unvoiced Cinderella Girls idols in the classic view", async () => {
    const cgAgency = {
      id: 2,
      code: "cg",
      name: "灰姑娘女孩",
      color: "#e5458f",
      bannerTitle: "CINDERELLA GIRLS",
      iconUrl: null,
      idolCount: 2,
      entryCount: 2,
      imageTransform: defaultWikiImageTransform,
    }
    const voiced = {
      id: 2,
      name: "渋谷凛",
      folderName: "shibuya_rin",
      color: "#37b4e5",
      wikiUrl: null,
      imageUrl: "/image/rin.webp",
      imageFit: "cover",
      textColor: "#ffffff",
      entryKind: "idol",
      entrySubtype: null,
      imageTransform: defaultWikiImageTransform,
    }
    const unvoiced = {
      id: 3,
      name: "未付声演示",
      folderName: "unvoiced_demo",
      color: "#999999",
      wikiUrl: null,
      imageUrl: "/image/unvoiced.webp",
      imageFit: "cover",
      textColor: "#ffffff",
      entryKind: "idol",
      entrySubtype: null,
      imageTransform: defaultWikiImageTransform,
    }
    installFetchMock().mockImplementation((input) => {
      const url = new URL(
        input instanceof Request ? input.url : String(input),
        window.location.origin
      )
      return url.pathname === "/api/wiki/random_bg"
        ? response({ url: "" })
        : response({
            status: "success",
            agencies: [cgAgency],
            searchEntries: [],
            selection: {
              agency: cgAgency,
              layoutRevision: 0,
              groups: [
                {
                  id: 2,
                  code: "cute",
                  name: "Cute",
                  color: cgAgency.color,
                  iconUrl: null,
                  imageTransform: defaultWikiImageTransform,
                  idols: [voiced, unvoiced],
                },
              ],
              ungroupedIdols: [],
            },
          })
    })
    const user = userEvent.setup()

    renderPage(<ClassicWikiPage />, {
      route: "/wiki/classic?agency=灰姑娘女孩",
    })

    const voicedLink = await screen.findByRole("link", { name: /渋谷凛/ })
    expect(voicedLink).toBeVisible()
    expect(
      screen.queryByRole("link", { name: /未付声演示/ })
    ).not.toBeInTheDocument()

    const toggle = screen.getByRole("button", { name: "展示未付声" })
    expect(toggle).toHaveAttribute("aria-pressed", "true")
    await user.click(toggle)

    expect(toggle).toHaveAttribute("aria-pressed", "false")
    expect(voicedLink).toBeVisible()
    expect(screen.getByRole("link", { name: /未付声演示/ })).toBeVisible()
  })

  it("keeps project stories separate and hides idol profile links when hasIdolProfile is false", async () => {
    installFetchMock().mockResolvedValue(
      Response.json({
        ...storyPayload(),
        agency: { id: 1, code: "765", name: "765PRO", color: "#f34f6d" },
        idol: { ...storyPayload().idol, id: 1, name: "天海春香" },
        relatedEntries: [
          {
            id: 52,
            name: "天海春香",
            agency: { id: 4, code: "ml", name: "百万现场", color: "#ffc30b" },
          },
        ],
        hasIdolProfile: false,
        idolProfileMembers: [
          { name: "一之濑志希", agencyCode: "cg", color: "#a01b50" },
        ],
      })
    )

    renderPage(<ClassicStoryPage />, {
      route: "/story/classic?agency=765PRO&idol=天海春香",
    })
    await screen.findByRole("heading", { name: "天海春香" })
    expect(
      screen.queryByRole("link", { name: "百万现场剧情" })
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole("link", { name: "个人介绍" })
    ).not.toBeInTheDocument()
    expect(
      within(screen.getByRole("navigation", { name: "角色介绍" })).getByRole(
        "link",
        { name: "一之濑志希" }
      )
    ).toHaveAttribute(
      "href",
      "/idols/profile?agency=cg&idol=%E4%B8%80%E4%B9%8B%E6%BF%91%E5%BF%97%E5%B8%8C"
    )
  })

  it("links to same-origin /idols by default in classic story view when hasIdolProfile is true", async () => {
    installFetchMock().mockResolvedValue(
      Response.json({
        ...storyPayload(),
        agency: { id: 1, code: "765", name: "765PRO", color: "#f34f6d" },
        idol: { ...storyPayload().idol, id: 1, name: "天海春香" },
        hasIdolProfile: true,
        idolProfileMembers: [],
      })
    )

    renderPage(<ClassicStoryPage />, {
      route: "/story/classic?agency=765PRO&idol=天海春香",
    })
    expect(
      await screen.findByRole("link", { name: "个人介绍" })
    ).toHaveAttribute(
      "href",
      "/idols/profile?agency=765&idol=%E5%A4%A9%E6%B5%B7%E6%98%A5%E9%A6%99"
    )
  })

  it("allows VITE_IMS_IDOL_PROFILE_ORIGIN override in classic story view", async () => {
    vi.stubEnv("VITE_IMS_IDOL_PROFILE_ORIGIN", "https://profile.example.test/")
    installFetchMock().mockResolvedValue(
      Response.json({
        ...storyPayload(),
        agency: { id: 1, code: "765", name: "765PRO", color: "#f34f6d" },
        idol: { ...storyPayload().idol, id: 1, name: "天海春香" },
        hasIdolProfile: true,
        idolProfileMembers: [],
      })
    )

    renderPage(<ClassicStoryPage />, {
      route: "/story/classic?agency=765PRO&idol=天海春香",
    })
    expect(
      await screen.findByRole("link", { name: "个人介绍" })
    ).toHaveAttribute(
      "href",
      "https://profile.example.test/profile?agency=765&idol=%E5%A4%A9%E6%B5%B7%E6%98%A5%E9%A6%99"
    )
  })
})
