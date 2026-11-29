import { screen } from "@testing-library/react"
import type { ComponentProps } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { makeEditorialArticle } from "@/mocks/data/editorial"
import { renderPage } from "@/tests/unit/support/harness"
import AdminChronicleEditorPage from "~/pages/admin/chronicle/editor-page"

const mocks = vi.hoisted(() => ({
  createChronicle: vi.fn(),
  getChronicle: vi.fn(),
  getLiveEvents: vi.fn(),
  navigate: vi.fn(),
  setStatus: vi.fn(),
  updateChronicle: vi.fn(),
  uploadAsset: vi.fn(),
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
  })

  it("does not show the draft form until the chronicle has loaded", async () => {
    let resolveLoad: (value: ReturnType<typeof makeEditorialArticle>) => void =
      () => undefined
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
    expect(screen.getByRole("button", { name: "保存草稿" })).toBeVisible()
    expect(mocks.createChronicle).not.toHaveBeenCalled()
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
