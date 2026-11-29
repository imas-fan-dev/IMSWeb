import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"

import { installFetchMock, jsonResponse } from "@/tests/unit/support/api-client"
import PolicyPage from "~/pages/policy/index"

const policies = [
  {
    id: "privacy-policy",
    title: "隐私条款与行为准则",
    html: "<p>第一条款正文</p>",
    updatedAt: null,
  },
  {
    id: "community-rules",
    title: "社区规范",
    html: "<ul><li>尊重他人</li></ul>",
    updatedAt: "2026-11-20T04:00:00.000Z",
  },
]

describe("Policy page", () => {
  it("lists folded policies and expands a policy on demand", async () => {
    installFetchMock(async (input) => {
      const url = new URL(String(input), "http://ims.test")
      if (url.pathname === "/api/policy") {
        return jsonResponse({ policies })
      }
      throw new Error(`unexpected request ${url.pathname}`)
    })

    render(<PolicyPage />)

    expect(
      await screen.findByRole("button", { name: /隐私条款与行为准则/ })
    ).toBeVisible()
    expect(screen.getByText("修订于 2026年11月28日")).toBeVisible()
    expect(screen.getByRole("button", { name: /社区规范/ })).toBeVisible()
    expect(screen.getByText("修订于 2026年11月20日")).toBeVisible()
    const content = screen
      .getByText("第一条款正文")
      .closest('[data-slot="collapsible-content"]')
    expect(content).toHaveAttribute("data-closed")

    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: /隐私条款与行为准则/ }))

    expect(await screen.findByText("第一条款正文")).toBeVisible()
    expect(
      screen
        .getByText("第一条款正文")
        .closest('[data-slot="collapsible-content"]')
    ).toHaveAttribute("data-open")
  })
})
