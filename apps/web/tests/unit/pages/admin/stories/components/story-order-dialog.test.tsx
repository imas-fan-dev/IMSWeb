import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { Toaster } from "sonner"
import { beforeEach, describe, expect, it, vi } from "vitest"

import {
  installFetchMock,
  requestDetails,
} from "@/tests/unit/support/api-client"
import { setCsrfCookie } from "@/tests/unit/support/auth-cookies"
import { defaultWikiImageTransform, type WikiAdminStories } from "~/lib/api"
import { StoryOrderDialog } from "~/pages/admin/stories/components/story-order-dialog"

function category(id: number, name: string) {
  return {
    id,
    name,
    storageSlug: `category_${id}`,
    displayOrder: id,
    showWhenEmpty: true,
    backgroundEligible: false,
    revision: 0,
  }
}

function card(cardId: number, categoryName: string, cardName: string) {
  return {
    cardId,
    category: categoryName,
    cardName,
    subtitle: "",
    imageFile: null,
    imageUrl: "",
    imageTransform: defaultWikiImageTransform,
    mediaRevision: 0,
    revision: 0,
  }
}

const stories: WikiAdminStories = {
  status: "success",
  agency: { id: 6, code: "sc", name: "闪耀色彩", color: "#8dbbff" },
  idol: {
    id: 10,
    agencyId: 6,
    name: "樱木真乃",
    folderName: "sakuragi_mano",
    color: "#f1b0c9",
    wikiUrl: null,
    textColor: "#ffffff",
    displayOrder: 0,
    imageUrl: "",
    imageFit: "cover",
    imageTransform: defaultWikiImageTransform,
    mediaRevision: 0,
    entryKind: "idol",
    entrySubtype: null,
  },
  categories: [category(1, "主线"), category(2, "P卡"), category(3, "活动")],
  contentTypes: [],
  sourcePlatforms: [],
  cards: [
    card(21, "P卡", "【一】"),
    card(30, "活动", "【活动卡】"),
    card(22, "P卡", "【二】"),
    card(23, "P卡", "【三】"),
  ],
  stories: [],
}

describe("StoryOrderDialog", () => {
  beforeEach(() => {
    setCsrfCookie("backoffice", "story-order-test")
  })

  it("saves the new category order", async () => {
    const fetchMock = installFetchMock().mockResolvedValue(
      Response.json({ status: "success" })
    )
    const onOpenChange = vi.fn()
    const onSaved = vi.fn()
    const user = userEvent.setup()
    render(
      <StoryOrderDialog
        stories={stories}
        category={null}
        onOpenChange={onOpenChange}
        onSaved={onSaved}
      />
    )

    const save = screen.getByRole("button", { name: "保存顺序" })
    expect(save).toBeDisabled()
    expect(screen.getByText("3 张卡片")).toBeVisible()
    await user.click(screen.getByRole("button", { name: "移到最前 活动" }))
    await user.click(screen.getByRole("button", { name: "下移 主线" }))
    await user.click(save)

    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1))
    expect(onOpenChange).toHaveBeenCalledWith(false)
    const request = requestDetails(fetchMock.mock.calls[0] ?? [])
    expect(JSON.parse(String(request.body))).toEqual({
      categoryId: null,
      ids: [3, 2, 1],
      expectedIds: [1, 2, 3],
    })
  })

  it("orders only the cards of the chosen category and reloads after a conflict", async () => {
    const fetchMock = installFetchMock().mockResolvedValue(
      Response.json(
        { status: "error", msg: "分类或卡片已被其他操作更新" },
        { status: 409 }
      )
    )
    const onOpenChange = vi.fn()
    const onSaved = vi.fn()
    const user = userEvent.setup()
    render(
      <>
        <StoryOrderDialog
          stories={stories}
          category={stories.categories[1]!}
          onOpenChange={onOpenChange}
          onSaved={onSaved}
        />
        <Toaster />
      </>
    )

    expect(screen.queryByText("【活动卡】")).not.toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "上移 【三】" }))
    await user.click(screen.getByRole("button", { name: "保存顺序" }))

    expect(await screen.findByText("分类或卡片已被其他操作更新")).toBeVisible()
    expect(onOpenChange).toHaveBeenCalledWith(false)
    expect(onSaved).toHaveBeenCalledTimes(1)
    const request = requestDetails(fetchMock.mock.calls[0] ?? [])
    expect(JSON.parse(String(request.body))).toEqual({
      categoryId: 2,
      ids: [21, 23, 22],
      expectedIds: [21, 22, 23],
    })
  })

  it("shows empty/single-item state when fewer than 2 items exist", () => {
    render(
      <StoryOrderDialog
        stories={{
          ...stories,
          categories: [category(1, "主线")],
        }}
        category={null}
        onOpenChange={vi.fn()}
        onSaved={vi.fn()}
      />
    )

    expect(screen.getByText("无需调整分类顺序")).toBeVisible()
    expect(screen.getByText(/至少需要 2 项才可排序/)).toBeVisible()
    expect(screen.getByRole("button", { name: "保存顺序" })).toBeDisabled()
  })

  it("transfers focus to the opposite move button when reaching the top or bottom boundary", async () => {
    const user = userEvent.setup()
    render(
      <StoryOrderDialog
        stories={stories}
        category={null}
        onOpenChange={vi.fn()}
        onSaved={vi.fn()}
      />
    )

    const moveTopButton = screen.getByRole("button", { name: "移到最前 活动" })
    await user.click(moveTopButton)
    expect(moveTopButton).toBeDisabled()
    expect(screen.getByRole("button", { name: "下移 活动" })).toHaveFocus()

    const moveBottomButton = screen.getByRole("button", {
      name: "移到最后 活动",
    })
    await user.click(moveBottomButton)
    expect(moveBottomButton).toBeDisabled()
    expect(screen.getByRole("button", { name: "上移 活动" })).toHaveFocus()
  })

  it("cancels keyboard drag on a single Escape press without Tooltip swallowing it or closing the dialog", async () => {
    const onOpenChange = vi.fn()
    const user = userEvent.setup()
    render(
      <StoryOrderDialog
        stories={stories}
        category={null}
        onOpenChange={onOpenChange}
        onSaved={vi.fn()}
      />
    )

    const handle = screen.getByRole("button", { name: "拖动排序：主线" })
    await user.tab()
    handle.focus()
    expect(handle).toHaveFocus()

    // 启动键盘拖拽并按方向键，此时拖动手柄 Tooltip 应强制关闭
    await user.keyboard(" ")
    expect(screen.queryByText("拖动排序")).not.toBeInTheDocument()
    await user.keyboard("{ArrowDown}")

    // 第一次按 Escape 应仅取消拖拽，弹窗保持打开且顺序未改变
    await user.keyboard("{Escape}")
    expect(onOpenChange).not.toHaveBeenCalled()
    expect(screen.getByRole("dialog")).toBeVisible()
    expect(screen.getByRole("button", { name: "保存顺序" })).toBeDisabled()

    // 拖拽结束后再次按 Escape 才关闭弹窗
    await user.keyboard("{Escape}")
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })
})
