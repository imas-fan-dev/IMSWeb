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

vi.mock("~/lib/bilibili-link", async (importOriginal) => ({
  ...(await importOriginal<typeof import("~/lib/bilibili-link")>()),
  ...bilibili,
}))

import { Toaster } from "sonner"
import { BilibiliLinkError } from "~/lib/bilibili-link"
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

  it("keeps the cleaned link and explains what to fill when parsing fails", async () => {
    setCsrfCookie("backoffice", "recommendation-test")
    installFetchMock(async () => jsonResponse({ success: true, data: [] }))
    bilibili.parseBilibiliLink.mockRejectedValueOnce(
      new BilibiliLinkError("B站接口拒绝了本次解析", {
        url: "https://www.bilibili.com/video/BV1xx411c7mD",
        title: "",
      })
    )
    const user = userEvent.setup()

    render(
      <>
        <RecommendationManager />
        <Toaster />
      </>
    )

    await user.type(
      screen.getByLabelText("跳转链接"),
      "https://www.bilibili.com/video/BV1xx411c7mD?vd_source=abc"
    )
    await user.click(screen.getByRole("button", { name: "解析 B站" }))

    expect(await screen.findByText("B站接口拒绝了本次解析")).toBeVisible()
    expect(
      screen.getByText(
        "链接已整理好，请手动填写「推荐标题」，封面需要自己上传。"
      )
    ).toBeVisible()
    expect(screen.getByLabelText("跳转链接")).toHaveValue(
      "https://www.bilibili.com/video/BV1xx411c7mD"
    )
  })

  it("ignores stale parse results when the URL changes during parsing and preserves manually edited titles", async () => {
    setCsrfCookie("backoffice", "recommendation-test")
    installFetchMock(async () => jsonResponse({ success: true, data: [] }))
    let resolveFirst!: (value: {
      status: "success"
      title: string
      up: string
      std_url: string
      cover_url: string
    }) => void
    let resolveSecond!: (value: {
      status: "success"
      title: string
      up: string
      std_url: string
      cover_url: string
    }) => void
    let rejectThird!: (reason: unknown) => void
    bilibili.parseBilibiliLink
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveFirst = resolve
          })
      )
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveSecond = resolve
          })
      )
      .mockImplementationOnce(
        () =>
          new Promise((_resolve, reject) => {
            rejectThird = reject
          })
      )
    const user = userEvent.setup()

    render(<RecommendationManager />)

    const urlInput = screen.getByLabelText("跳转链接")
    const titleInput = screen.getByLabelText("推荐标题")

    // 1. 解析途中修改链接：旧结果返回后不得覆盖新链接、标题或封面
    await user.click(urlInput)
    await user.paste("https://www.bilibili.com/video/BV1xx411c7mD")
    await user.click(screen.getByRole("button", { name: "解析 B站" }))
    await user.clear(urlInput)
    await user.click(urlInput)
    await user.paste("https://example.test/manual")
    resolveFirst({
      status: "success",
      title: "过期的 B站标题",
      up: "测试UP",
      std_url: "https://www.bilibili.com/video/BV1xx411c7mD",
      cover_url: "https://i0.hdslb.com/bfs/archive/stale.jpg",
    })
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(urlInput).toHaveValue("https://example.test/manual")
    expect(titleInput).toHaveValue("")
    expect(screen.queryByAltText("B站封面预览")).toBeNull()

    // 2. 链接不变但解析途中手动填写标题：保留手写标题，仍整理链接和封面
    await user.clear(urlInput)
    await user.click(urlInput)
    await user.paste("https://www.bilibili.com/video/BV1yy411c7mE?vd_source=1")
    await user.click(screen.getByRole("button", { name: "解析 B站" }))
    await user.click(titleInput)
    await user.paste("手动编辑的推荐标题")
    resolveSecond({
      status: "success",
      title: "接口返回的标题",
      up: "测试UP",
      std_url: "https://www.bilibili.com/video/BV1yy411c7mE",
      cover_url: "https://i0.hdslb.com/bfs/archive/fresh.jpg",
    })
    await waitFor(() =>
      expect(urlInput).toHaveValue("https://www.bilibili.com/video/BV1yy411c7mE")
    )
    expect(titleInput).toHaveValue("手动编辑的推荐标题")
    expect(screen.getByAltText("B站封面预览")).toHaveAttribute(
      "src",
      "https://i0.hdslb.com/bfs/archive/fresh.jpg"
    )

    // 3. 失败草稿分支延迟返回且期间改了链接：不得覆盖新链接与标题
    await user.clear(urlInput)
    await user.click(urlInput)
    await user.paste("https://www.bilibili.com/video/BV1zz411c7mF?vd_source=2")
    await user.click(screen.getByRole("button", { name: "解析 B站" }))
    await user.clear(urlInput)
    await user.click(urlInput)
    await user.paste("https://example.test/newer")
    rejectThird(
      new BilibiliLinkError("B站接口拒绝了本次解析", {
        url: "https://www.bilibili.com/video/BV1zz411c7mF",
        title: "过期草稿标题",
      })
    )
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(urlInput).toHaveValue("https://example.test/newer")
    expect(titleInput).toHaveValue("手动编辑的推荐标题")
  })
})
