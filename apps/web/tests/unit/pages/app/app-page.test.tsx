import { screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { getLatestAppRelease } from "~/lib/api"
import AppDownloadPage, { meta } from "~/pages/app"

import { renderPage as renderAtRoute } from "../../support/harness"

vi.mock("~/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("~/lib/api")>()),
  getLatestAppRelease: vi.fn(),
}))

const releases = "https://github.com/imas-fan-dev/IMSWeb/releases"

function renderPage() {
  return renderAtRoute(<AppDownloadPage />, { route: "/app" })
}

describe("App download page", () => {
  beforeEach(() => {
    vi.mocked(getLatestAppRelease).mockReset().mockResolvedValue(null)
  })

  it("shows the returned release date and both platform downloads", async () => {
    vi.mocked(getLatestAppRelease).mockResolvedValue({
      version: "2.3.4",
      releasedOn: "2027-02-01",
      url: `${releases}/tag/app-v2.3.4`,
      downloads: {
        ios: {
          fileName: "imsweb-ios-2.3.4.ipa",
          url: `${releases}/download/app-v2.3.4/imsweb-ios-2.3.4.ipa`,
        },
        android: {
          fileName: "imsweb-android-2.3.4.apk",
          url: `${releases}/download/app-v2.3.4/imsweb-android-2.3.4.apk`,
        },
      },
    })
    renderPage()

    expect(screen.getByRole("status")).toHaveTextContent("正在查询最新版本")
    expect(screen.queryByRole("link", { name: "下载 iOS 版" })).toBeNull()
    expect(await screen.findByText("v2.3.4 · 正式版")).toBeInTheDocument()
    expect(screen.getByText("2027-02-01 发布")).toHaveAttribute(
      "datetime",
      "2027-02-01"
    )
    expect(screen.getByRole("link", { name: "下载 iOS 版" })).toHaveAttribute(
      "href",
      `${releases}/download/app-v2.3.4/imsweb-ios-2.3.4.ipa`
    )
    expect(
      screen.getByRole("link", { name: "下载 Android 版" })
    ).toHaveAttribute(
      "href",
      `${releases}/download/app-v2.3.4/imsweb-android-2.3.4.apk`
    )
    expect(screen.getByRole("link", { name: "查看发布记录" })).toHaveAttribute(
      "href",
      `${releases}/tag/app-v2.3.4`
    )
  })

  it("links to the release list if GitHub cannot be reached", async () => {
    vi.mocked(getLatestAppRelease).mockRejectedValue(new Error("offline"))
    renderPage()

    expect(await screen.findByText(/暂时无法获取版本/)).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "查看发布记录" })).toHaveAttribute(
      "href",
      releases
    )
    expect(
      screen.queryByRole("link", { name: /下载 (iOS|Android) 版/ })
    ).toBeNull()
  })

  it("documents installation and the unsigned iOS limitation when there is no release", async () => {
    renderPage()

    expect(await screen.findByText(/暂无同时提供/)).toBeInTheDocument()
    expect(screen.getByRole("heading", { name: "安装步骤" })).toBeTruthy()
    expect(screen.getAllByText(/iLoader/).length).toBeGreaterThan(0)
    expect(
      screen.getByRole("heading", { name: "iOS：使用 SideStore 自动续签" })
    ).toBeTruthy()
    expect(
      screen.getByText(
        /通过 iLoader 直接安装的 IMSWeb 不会由 SideStore 自动续签/
      )
    ).toBeTruthy()
    expect(
      screen.getAllByText(/免费 Apple ID 的签名有效期为 7 天/).length
    ).toBeGreaterThan(0)
    expect(screen.getByRole("alert")).toHaveTextContent("已知限制")
  })

  it("publishes a canonical URL and title", () => {
    const tags = meta() as unknown as Array<Record<string, string>>

    expect(tags).toContainEqual({ title: "移动 App | IMSWeb" })
    expect(tags).toContainEqual({
      tagName: "link",
      rel: "canonical",
      href: "https://idol-master.top/app",
    })
  })
})
