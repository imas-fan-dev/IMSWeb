import { screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { renderPage } from "@/tests/unit/support/harness"
import IdolMatchPage, { meta } from "~/pages/games/idolmatch/index"

describe("IdolMatchPage", () => {
  it("embeds the standalone game with its own resource root", () => {
    renderPage(<IdolMatchPage />, { route: "/games/idolmatch" })

    const gameFrame = screen.getByTitle(
      "星尘消消乐 · IDOL MATCH — 36 关星光三消舞台"
    )
    expect(gameFrame.tagName).toBe("IFRAME")
    const document = gameFrame.getAttribute("srcdoc") ?? ""
    expect(document).toContain('<base href="/games/idolmatch/" />')
    expect(document).toContain("window.__idolMatchEmbedded = true")
    expect(document).toContain('src="app.js"')
    expect(document).toContain("星尘消消乐 · IDOL MATCH")

    expect(screen.getByRole("link", { name: /返回 IMSWeb/ })).toHaveAttribute(
      "href",
      "/"
    )
    expect(
      screen.getByRole("heading", { name: "星尘消消乐 · IDOL MATCH" })
    ).toBeInTheDocument()
  })

  it("publishes the game metadata", () => {
    expect(meta()).toEqual([
      { title: "星尘消消乐 · IDOL MATCH | IMSWeb" },
      {
        name: "description",
        content: expect.stringContaining("36 关像素三消小游戏"),
      },
    ])
  })
})
