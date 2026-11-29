import { fireEvent, render, screen, within } from "@testing-library/react"
import { MemoryRouter } from "react-router"
import { describe, expect, it } from "vitest"

import AppDownloadPage, { meta } from "~/pages/app"
import {
  appDownloads,
  appReleaseUrl,
  downloadUrl,
} from "~/pages/app/app-release"

function renderPage() {
  return render(
    <MemoryRouter initialEntries={["/app"]}>
      <AppDownloadPage />
    </MemoryRouter>
  )
}

describe("App download page", () => {
  it("keeps both platform artifacts in the same release", () => {
    renderPage()
    const downloadSection = screen.getByRole("region", {
      name: "选择你的设备",
    })

    for (const download of appDownloads) {
      const card = within(downloadSection)
        .getByRole("heading", { name: download.name })
        .closest("[data-slot='card']")
      expect(card).not.toBeNull()
      expect(
        within(card as HTMLElement).getByText(download.fileName)
      ).toBeTruthy()
      expect(
        within(card as HTMLElement)
          .getByRole("link", {
            name: `下载 ${download.name} 版`,
          })
          .getAttribute("href")
      ).toBe(downloadUrl(download.fileName))
    }

    expect(
      screen.getByRole("link", { name: "查看发布记录" }).getAttribute("href")
    ).toBe(appReleaseUrl)
    expect(appReleaseUrl).toBe(
      "https://github.com/imas-fan-dev/IMSWeb/releases/tag/app-v0.1.0"
    )
  })

  it("introduces the two launched features without the unreleased map", () => {
    renderPage()
    const featureSection = screen.getByRole("region", {
      name: "装进手机之后",
    })

    expect(
      within(featureSection).getByRole("heading", {
        name: /初次见面/,
      })
    ).toBeTruthy()
    expect(
      within(featureSection).getByRole("heading", {
        name: /舞台内外/,
      })
    ).toBeTruthy()
    expect(
      within(featureSection)
        .getByRole("link", { name: "逛逛名片墙" })
        .getAttribute("href")
    ).toBe("/community/cards")
    expect(
      within(featureSection)
        .getByRole("link", { name: "进入剧情站" })
        .getAttribute("href")
    ).toBe("/wiki")
    expect(within(featureSection).queryByText(/交换地图/)).toBeNull()
  })

  it("switches the feature preview manually", () => {
    renderPage()
    const storiesButton = screen.getByRole("button", { name: "剧情站" })
    const storiesChapter = screen
      .getByRole("heading", { name: /舞台内外/ })
      .closest("article")

    expect(storiesChapter).toHaveAttribute("data-active", "false")

    fireEvent.click(storiesButton)

    expect(storiesButton).toHaveAttribute("aria-pressed", "true")
    expect(storiesChapter).toHaveAttribute("data-active", "true")
  })

  it("documents installation and the unsigned iOS limitation", () => {
    renderPage()

    expect(screen.getByRole("heading", { name: "安装步骤" })).toBeTruthy()
    expect(screen.getAllByText(/Sideloadly/).length).toBeGreaterThan(0)
    expect(screen.getByText(/免费 Apple ID 的签名有效期为 7 天/)).toBeTruthy()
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
