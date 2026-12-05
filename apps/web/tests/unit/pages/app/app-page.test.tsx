import { screen, within } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import AppDownloadPage, { meta } from "~/pages/app"
import { renderPage as renderAtRoute } from "../../support/harness"
import {
  appDownloads,
  appReleaseUrl,
  downloadUrl,
} from "~/pages/app/app-release"

function renderPage() {
  return renderAtRoute(<AppDownloadPage />, { route: "/app" })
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
      "https://github.com/imas-fan-dev/IMSWeb/releases/tag/app-v0.1.1"
    )
  })

  it("documents installation and the unsigned iOS limitation", () => {
    renderPage()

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
