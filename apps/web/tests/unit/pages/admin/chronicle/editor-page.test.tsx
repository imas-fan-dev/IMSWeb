import { fireEvent, screen, waitFor } from "@testing-library/react"
import type { ComponentProps } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { ApiError } from "~/lib/api"
import { makeEditorialArticle } from "@/mocks/data/editorial"
import { renderPage } from "@/tests/unit/support/harness"
import AdminChronicleEditorPage from "~/pages/admin/chronicle/editor-page"

const mocks = vi.hoisted(() => ({
  createChronicle: vi.fn(),
  getChronicle: vi.fn(),
  getLiveEvents: vi.fn(),
  navigate: vi.fn(),
  setStatus: vi.fn(),
  toastError: vi.fn(),
  updateChronicle: vi.fn(),
  uploadAsset: vi.fn(),
  blockerWhen: false,
  blockerReturn: { state: "unblocked" } as
    | { state: "unblocked" }
    | { state: "blocked"; proceed: () => void; reset: () => void },
  proceed: vi.fn(),
  reset: vi.fn(),
}))

vi.mock("~/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("~/lib/api")>()),
  createAdminEditorialChronicle: mocks.createChronicle,
  getAdminEditorialChronicle: mocks.getChronicle,
  getLiveEvents: mocks.getLiveEvents,
  setAdminEditorialStatus: mocks.setStatus,
  updateAdminEditorialChronicle: mocks.updateChronicle,
  uploadEditorialAsset: mocks.uploadAsset,
}))

vi.mock("~/lib/navigation/use-navigation", () => ({
  useNavigation: () => mocks.navigate,
}))

vi.mock("react-router", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react-router")>()),
  useBlocker: (when: boolean) => {
    mocks.blockerWhen = when
    return mocks.blockerReturn
  },
}))

vi.mock("sonner", () => ({
  toast: { error: mocks.toastError, success: vi.fn() },
}))

function renderEditor() {
  const props = {
    params: { entryId: "43" },
  } as ComponentProps<typeof AdminChronicleEditorPage>
  return renderPage(<AdminChronicleEditorPage {...props} />, {
    route: "/admin/chronicle/43",
  })
}

describe("AdminChronicleEditorPage", () => {
  beforeEach(() => {
    mocks.createChronicle.mockReset()
    mocks.getChronicle.mockReset()
    mocks.getLiveEvents.mockReset()
    mocks.getLiveEvents.mockReturnValue({
      send: () => Promise.resolve([]),
    })
    mocks.toastError.mockReset()
    mocks.updateChronicle.mockReset()
    mocks.uploadAsset.mockReset()
    mocks.blockerWhen = false
    mocks.blockerReturn = { state: "unblocked" }
    mocks.proceed.mockReset()
    mocks.reset.mockReset()
  })

  it("does not show the draft form until the chronicle has loaded", async () => {
    let resolveLoad: (
      value: ReturnType<typeof makeEditorialArticle>
    ) => void = () => undefined
    const pending = new Promise<ReturnType<typeof makeEditorialArticle>>(
      (resolve) => {
        resolveLoad = resolve
      }
    )
    mocks.getChronicle.mockReturnValue({ send: () => pending })
    renderEditor()

    expect(screen.getByText("正在打开编年史编辑器")).toBeVisible()
    expect(
      screen.queryByRole("button", { name: "保存草稿" })
    ).not.toBeInTheDocument()

    resolveLoad(
      makeEditorialArticle({
        id: 43,
        article_id: 43,
        title: "已载入的编年史",
      })
    )

    expect(await screen.findByDisplayValue("已载入的编年史")).toBeVisible()
    expect(screen.getByRole("button", { name: "已保存" })).toBeDisabled()
    expect(screen.getByDisplayValue("已载入的编年史")).toHaveAttribute(
      "maxlength",
      "160"
    )
    expect(screen.getByText(/摘要（\d+\/1000）/)).toBeVisible()
    expect(
      screen.getByText("文章内容").closest('[data-slot="card"]')
    ).toHaveClass("overflow-visible")
    expect(mocks.createChronicle).not.toHaveBeenCalled()
    expect(mocks.blockerWhen).toBe(false)

    fireEvent.change(screen.getByDisplayValue("已载入的编年史"), {
      target: { value: "改了标题" },
    })
    expect(mocks.blockerWhen).toBe(true)
    expect(screen.getByRole("button", { name: "保存草稿" })).toBeEnabled()
  })

  it("offers an overwrite save with the server revision after a conflict", async () => {
    mocks.getChronicle.mockReturnValue({
      send: () =>
        Promise.resolve(
          makeEditorialArticle({
            id: 43,
            article_id: 43,
            title: "有冲突的草稿",
          })
        ),
    })
    mocks.updateChronicle
      .mockReturnValueOnce({
        send: () =>
          Promise.reject(
            new ApiError("请求失败（HTTP 409）", {
              kind: "http",
              status: 409,
              payload: { error: "内容已被其他操作更新", revision: 7 },
            })
          ),
      })
      .mockReturnValueOnce({ send: () => Promise.resolve({ revision: 8 }) })
    renderEditor()

    fireEvent.change(await screen.findByDisplayValue("有冲突的草稿"), {
      target: { value: "有冲突的标题" },
    })
    fireEvent.click(screen.getByRole("button", { name: "保存草稿" }))

    await waitFor(() =>
      expect(mocks.toastError).toHaveBeenCalledWith(
        "内容已被其他操作更新",
        expect.objectContaining({
          action: expect.objectContaining({ label: "覆盖保存" }),
        })
      )
    )
    const options = mocks.toastError.mock.calls[0]?.[1] as {
      action: { onClick: () => void }
    }
    options.action.onClick()

    await waitFor(() => expect(mocks.updateChronicle).toHaveBeenCalledTimes(2))
    expect(mocks.updateChronicle.mock.calls[1]?.[1]).toEqual(
      expect.objectContaining({ revision: 7 })
    )
  })

  it("uploads a cover image for a saved chronicle", async () => {
    mocks.getChronicle.mockReturnValue({
      send: () =>
        Promise.resolve(makeEditorialArticle({ id: 43, article_id: 43 })),
    })
    mocks.uploadAsset.mockReturnValue({
      send: () =>
        Promise.resolve({
          id: 9,
          public_path: "/uploads/articles/43/cover.webp",
          alt_text: "编年史封面",
        }),
    })

    renderEditor()

    fireEvent.change(await screen.findByLabelText("上传封面文件"), {
      target: {
        files: [new File(["cover"], "cover.webp", { type: "image/webp" })],
      },
    })

    await waitFor(() =>
      expect(mocks.uploadAsset).toHaveBeenCalledWith(
        43,
        expect.any(File),
        "cover",
        expect.stringContaining("封面")
      )
    )
    expect(
      await screen.findByDisplayValue("/uploads/articles/43/cover.webp")
    ).toBeVisible()
  })

  it("explains the missing publish requirement", async () => {
    mocks.getChronicle.mockReturnValue({
      send: () =>
        Promise.resolve(
          makeEditorialArticle({ id: 43, occurred_on: "", status: "draft" })
        ),
    })

    renderEditor()

    expect(
      await screen.findByText("发布前请填写标题和发生日期。")
    ).toBeVisible()
    expect(screen.getByRole("button", { name: "发布" })).toBeDisabled()
  })

  it("asks before leaving with unsaved chronicle edits", async () => {
    mocks.getChronicle.mockReturnValue({
      send: () =>
        Promise.resolve(makeEditorialArticle({ id: 43, article_id: 43 })),
    })
    mocks.blockerReturn = {
      state: "blocked",
      proceed: mocks.proceed,
      reset: mocks.reset,
    }

    renderEditor()

    fireEvent.click(await screen.findByRole("button", { name: "放弃并离开" }))
    expect(mocks.proceed).toHaveBeenCalledOnce()
  })

  it("shows a retry state instead of a draft that could create a duplicate", async () => {
    mocks.getChronicle.mockReturnValue({
      send: () => Promise.reject(new Error("network unavailable")),
    })
    renderEditor()

    expect(await screen.findByText("无法打开编年史")).toBeVisible()
    expect(
      screen.queryByRole("button", { name: "保存草稿" })
    ).not.toBeInTheDocument()
    expect(mocks.createChronicle).not.toHaveBeenCalled()
  })
})
