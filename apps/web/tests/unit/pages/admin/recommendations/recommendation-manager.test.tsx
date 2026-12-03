import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"

import { installFetchMock, jsonResponse } from "@/tests/unit/support/api-client"
import {
  clearCsrfCookie,
  setCsrfCookie,
} from "@/tests/unit/support/auth-cookies"

const bilibili = vi.hoisted(() => ({
  parseBilibiliLink: vi.fn(async () => ({
    status: "success" as const,
    title: "B站解析标题",
    up: "测试UP",
    std_url: "https://www.bilibili.com/video/BV1xx411c7mD",
    cover_url: "https://i0.hdslb.com/bfs/archive/cover.jpg",
  })),
}))

vi.mock("~/lib/bilibili-link", () => bilibili)

import { RecommendationManager } from "~/pages/admin/recommendations/index"

describe("RecommendationManager", () => {
  afterEach(() => {
    clearCsrfCookie("backoffice")
  })

  it("reuses Bilibili parsing to fill and submit the recommendation cover", async () => {
    setCsrfCookie("backoffice", "recommendation-test")
    let submittedForm: FormData | null = null
    installFetchMock(async (input, init) => {
      const request =
        input instanceof Request
          ? input
          : new Request(new URL(String(input), window.location.origin), init)
      const pathname = new URL(request.url).pathname
      if (pathname === "/api/admin/news" && request.method === "POST") {
        submittedForm = await request.clone().formData()
        return jsonResponse({ success: true })
      }
      return jsonResponse({ success: true, data: [] })
    })
    const user = userEvent.setup()

    render(<RecommendationManager />)

    await user.type(
      screen.getByLabelText("跳转链接"),
      "https://www.bilibili.com/video/BV1xx411c7mD"
    )
    await user.click(screen.getByRole("button", { name: "解析 B站" }))

    expect(bilibili.parseBilibiliLink).toHaveBeenCalledWith(
      "https://www.bilibili.com/video/BV1xx411c7mD"
    )
    expect(await screen.findByDisplayValue("B站解析标题")).toBeVisible()
    expect(screen.getByAltText("B站封面预览")).toHaveAttribute(
      "src",
      "https://i0.hdslb.com/bfs/archive/cover.jpg"
    )

    await user.click(screen.getByRole("button", { name: "发布推荐" }))

    await waitFor(() => expect(submittedForm).not.toBeNull())
    expect(submittedForm!.get("title")).toBe("B站解析标题")
    expect(submittedForm!.get("content")).toBe(
      "https://www.bilibili.com/video/BV1xx411c7mD"
    )
    expect(submittedForm!.get("cover_url")).toBe(
      "https://i0.hdslb.com/bfs/archive/cover.jpg"
    )
  })
})
