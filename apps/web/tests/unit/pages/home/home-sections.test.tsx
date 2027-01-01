import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { MemoryRouter } from "react-router"
import { describe, expect, it } from "vitest"

import { installFetchMock } from "@/tests/unit/support/api-client"
import { ActivityHighlights } from "~/pages/home/components/activity-highlights"
import { PortalDirectory } from "~/pages/home/components/home-navigation"
import { RandomIdol } from "~/pages/home/components/random-idol"
import { SiteSupport } from "~/pages/home/components/site-support"
import { HomepageLinksProvider } from "~/pages/home/hooks/use-homepage-links"

const homepageLinks = {
  sections: {
    navigation: [],
    friend: [],
    support: [
      {
        id: "support-1",
        section: "support",
        title: "本站由雨云提供计算服务",
        description: "IMSWeb 当前站点支持",
        href: "https://app.rainyun.com/",
        icon: "external-link",
        accent: "info",
        displayOrder: 0,
      },
      {
        id: "support-2",
        section: "support",
        title: "雨云，新一代云服务提供商",
        description: "云计算服务入口",
        href: "https://app.rainyun.com/",
        icon: "external-link",
        accent: "success",
        displayOrder: 1,
      },
      {
        id: "support-3",
        section: "support",
        title: "国内自主云计算平台",
        description: "服务商官方网站",
        href: "https://app.rainyun.com/",
        icon: "external-link",
        accent: "warning",
        displayOrder: 2,
      },
    ],
  },
}

function randomIdolPayload(
  name = "天海春香",
  agency = "765PRO",
  imageUrl = "/image/765PRO/天海春香/icon.webp",
  agencyIconUrl = name === "天海春香"
    ? "/icon/agencies/1.webp"
    : "/icon/agencies/6.webp"
) {
  return {
    status: "success",
    eligibleCount: 345,
    idol: {
      id: name === "天海春香" ? 1 : 6,
      name,
      color: "#e22b30",
      textColor: "#ffffff",
      imageUrl,
      imageTransform: {
        fit: "cover",
        focalX: 0.35,
        focalY: 0.4,
        zoom: 1.25,
        rotation: 0,
      },
      agency: {
        id: name === "天海春香" ? 1 : 6,
        code: name === "天海春香" ? "765pro" : "sc",
        name: agency,
        color: name === "天海春香" ? "#f34f6d" : "#8dbbff",
        iconUrl: agencyIconUrl,
        imageTransform: {
          fit: "contain",
          focalX: 0.5,
          focalY: 0.5,
          zoom: 1,
          rotation: 0,
        },
      },
    },
  }
}

function stubInformation(
  cards: unknown[],
  randomIdols: unknown[] = [randomIdolPayload()],
  navigation: unknown[] = []
) {
  let randomRequest = 0
  const fetchMock = installFetchMock(async (input: RequestInfo | URL) => {
    const rawUrl = input instanceof Request ? input.url : String(input)
    const url = new URL(rawUrl, window.location.origin)
    const payload =
      url.pathname === "/api/wiki/random_idol"
        ? randomIdols[Math.min(randomRequest++, randomIdols.length - 1)]
        : url.pathname === "/api/homepage-links"
          ? { sections: { ...homepageLinks.sections, navigation } }
          : url.pathname === "/api/community-posts/spotlight"
            ? { items: cards }
            : { cards: [] }
    return new Response(JSON.stringify(payload), {
      headers: { "content-type": "application/json" },
    })
  })
  return fetchMock
}

function HomeSections() {
  return (
    <MemoryRouter>
      <HomepageLinksProvider>
        <ActivityHighlights />
        <RandomIdol />
        <SiteSupport />
      </HomepageLinksProvider>
    </MemoryRouter>
  )
}

describe("home supporting sections", () => {
  it("renders activity highlights only from the community-post spotlight API", async () => {
    stubInformation([
      {
        id: 35,
        category: "activity",
        title: "存储中的活动资讯",
        image_url: "/uploads/articles/stored.webp",
        sort_order: 0,
        cover_transform: { focalX: 0.5, focalY: 0.5, zoom: 1 },
      },
    ])
    render(<HomeSections />)

    expect(
      screen.getByRole("status", { name: "正在加载活动资讯" })
    ).toBeVisible()
    expect(
      screen.getByRole("region", { name: "活动资讯与同人活动" })
    ).toBeVisible()
    const activityLink = await screen.findByRole("link", {
      name: /存储中的活动资讯/,
    })
    expect(activityLink).toHaveAttribute("href", "/events/35")
    expect(activityLink).toHaveClass("min-h-20")
    expect(screen.getByText("存储中的活动资讯")).toHaveClass(
      "line-clamp-2",
      "wrap-anywhere"
    )
    expect(activityLink.closest("article")?.parentElement).toHaveClass(
      "grid-cols-1",
      "min-[360px]:grid-cols-2",
      "md:grid-cols-3"
    )
    expect(screen.getByText("活动资讯")).toBeVisible()
    expect(screen.queryByText("篠泽广研讨会")).not.toBeInTheDocument()
    expect(screen.getAllByRole("link", { name: /雨云|云计算/ })).toHaveLength(3)
  })

  it("opens a bodyless spotlight item at its source URL", async () => {
    stubInformation([
      {
        id: 36,
        category: "activity",
        title: "只有来源链接的活动",
        image_url: "/uploads/articles/source-only.webp",
        sort_order: 0,
        has_body: false,
        source_url: "https://example.test/original",
        cover_transform: { focalX: 0.5, focalY: 0.5, zoom: 1 },
      },
    ])
    render(<HomeSections />)

    const activityLink = await screen.findByRole("link", {
      name: /只有来源链接的活动/,
    })
    expect(activityLink).toHaveAttribute(
      "href",
      "https://example.test/original"
    )
    expect(activityLink).toHaveAttribute("target", "_blank")
    expect(activityLink).toHaveAttribute("rel", "noreferrer")
  })

  it("shows an empty state instead of code-backed activity fallback data", async () => {
    stubInformation([])
    render(<HomeSections />)

    expect(await screen.findByText("当前没有已发布的活动资讯。")).toBeVisible()
    expect(screen.queryByText("篠泽广研讨会")).not.toBeInTheDocument()
  })

  it("renders Wiki-managed idol artwork and selects another Wiki idol", async () => {
    const fetchMock = stubInformation(
      [],
      [
        randomIdolPayload(),
        randomIdolPayload(
          "樱木真乃",
          "闪耀色彩",
          "/image/闪耀色彩/樱木真乃/icon.webp"
        ),
      ]
    )
    const user = userEvent.setup()
    render(<HomeSections />)

    const initialAvatar = await screen.findByRole("img", {
      name: "天海春香头像",
    })
    expect(initialAvatar).toHaveAttribute(
      "src",
      "/image/765PRO/天海春香/icon.webp"
    )
    expect(initialAvatar).toHaveStyle({
      objectPosition: "35% 40%",
      transform: "rotate(0deg) scale(1.25)",
    })
    expect(screen.getByTestId("random-idol-avatar")).toHaveClass(
      "aspect-square"
    )
    expect(screen.getByTestId("random-idol-avatar")).not.toHaveClass(
      "aspect-4/5"
    )
    const initialAgencyIcon = screen
      .getByTestId("random-idol-agency-marker")
      .querySelector("img")
    expect(initialAgencyIcon).toHaveAttribute("src", "/icon/agencies/1.webp")
    expect(initialAgencyIcon).toHaveStyle({
      objectFit: "contain",
      objectPosition: "50% 50%",
    })
    expect(
      screen.getByText("邂逅一位新的担当，前往偶像个人介绍了解她的档案。")
    ).toBeVisible()
    expect(screen.queryByText(/剧情站收录/)).not.toBeInTheDocument()
    expect(screen.getByRole("link", { name: "查看个人介绍" })).toHaveAttribute(
      "href",
      "/idols/profile?agency=765&idol=%E5%A4%A9%E6%B5%B7%E6%98%A5%E9%A6%99"
    )

    await user.click(screen.getByRole("button", { name: "随机选择" }))

    expect(await screen.findByText("樱木真乃")).toBeVisible()
    expect(screen.getByRole("img", { name: "樱木真乃头像" })).toHaveAttribute(
      "src",
      "/image/闪耀色彩/樱木真乃/icon.webp"
    )
    expect(
      screen.getByTestId("random-idol-agency-marker").querySelector("img")
    ).toHaveAttribute("src", "/icon/agencies/6.webp")
    expect(screen.getByRole("link", { name: "查看个人介绍" })).toHaveAttribute(
      "href",
      "/idols/profile?agency=sc&idol=%E6%A8%B1%E6%9C%A8%E7%9C%9F%E4%B9%83"
    )
    expect(
      fetchMock.mock.calls.filter(([input]) => {
        const rawUrl = input instanceof Request ? input.url : String(input)
        return (
          new URL(rawUrl, window.location.origin).pathname ===
          "/api/wiki/random_idol"
        )
      })
    ).toHaveLength(2)
  })

  it("includes idol profiles and four-panel comic links in the portal directory without duplicates", async () => {
    stubInformation([])
    render(
      <MemoryRouter>
        <HomepageLinksProvider>
          <PortalDirectory />
        </HomepageLinksProvider>
      </MemoryRouter>
    )

    const profileLink = await screen.findByRole("link", {
      name: /偶像个人介绍/,
    })
    expect(profileLink).toHaveAttribute("href", "/idols/")
    const komaLink = screen.getByRole("link", { name: /四格漫画/ })
    expect(komaLink).toHaveAttribute("href", "/koma/")
  })

  it("adds only the portal entries that staff have not configured", async () => {
    const link = (id: string, title: string, href: string) => ({
      id,
      section: "navigation",
      title,
      description: title,
      href,
      icon: "external-link",
      accent: "info",
      displayOrder: 0,
    })
    stubInformation([], undefined, [
      link("nav-1", "官方网站", "https://idolmaster-official.jp/"),
      link("nav-2", "四格站", "https://www.example.test/koma/"),
    ])
    render(
      <MemoryRouter>
        <HomepageLinksProvider>
          <PortalDirectory />
        </HomepageLinksProvider>
      </MemoryRouter>
    )

    expect(
      await screen.findByRole("link", { name: /偶像个人介绍/ })
    ).toHaveAttribute("href", "/idols/")
    expect(screen.getByRole("link", { name: /四格站/ })).toBeVisible()
    expect(
      screen.queryByRole("link", { name: /四格漫画/ })
    ).not.toBeInTheDocument()
  })
})
