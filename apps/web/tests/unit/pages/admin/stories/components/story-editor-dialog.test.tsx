import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { Toaster, toast } from "sonner"
import { beforeEach, describe, expect, it, vi } from "vitest"

import {
  installFetchMock,
  requestDetails,
} from "@/tests/unit/support/api-client"
import { setCsrfCookie } from "@/tests/unit/support/auth-cookies"
import { StoryEditorDialog } from "~/pages/admin/stories/components/story-editor-dialog"
import { defaultWikiImageTransform, type WikiAdminStory } from "~/lib/api"
import type { WikiStoryCardMutationResult } from "@imsweb/contracts/wiki"

const category = {
  id: 1,
  name: "enzaP卡",
  storageSlug: "enza_pcard",
  displayOrder: 0,
  showWhenEmpty: true,
  backgroundEligible: false,
  revision: 0,
}

const contentTypes = [
  {
    id: 1,
    name: "剧情",
    iconName: "book-open-text",
    description: "剧情内容",
    displayOrder: 0,
    isActive: true,
    revision: 0,
  },
]

const sourcePlatforms = [
  {
    id: 2,
    name: "其他来源",
    homepageUrl: "",
    description: "其他来源",
    displayOrder: 0,
    isActive: true,
    revision: 0,
  },
]

function storyCardMutation(mediaRevision = 4) {
  return {
    status: "success",
    mediaRevision,
    revision: 0,
    imageFile: null,
    coverAssetId: null,
    imageTransform: defaultWikiImageTransform,
  } satisfies WikiStoryCardMutationResult
}

describe("StoryEditorDialog", () => {
  beforeEach(() => {
    setCsrfCookie("backoffice", "story-editor-test")
    toast.dismiss()
  })

  it("creates one card and multiple source entries in a single request", async () => {
    const fetchMock = installFetchMock().mockResolvedValue(
      Response.json({ status: "success", sourceCount: 2 })
    )
    const onOpenChange = vi.fn()
    const onSaved = vi.fn()
    const user = userEvent.setup()

    render(
      <StoryEditorDialog
        open
        story={null}
        agency="闪耀色彩"
        idol="樱木真乃"
        categories={[category]}
        contentTypes={contentTypes}
        sourcePlatforms={sourcePlatforms}
        defaultCategory="enzaP卡"
        onOpenChange={onOpenChange}
        onSaved={onSaved}
      />
    )

    expect(screen.getByRole("heading", { name: "新增剧情卡片" })).toBeVisible()
    expect(screen.getByLabelText("内容类型")).toHaveTextContent("剧情")
    expect(screen.getByLabelText("来源平台")).toHaveTextContent("其他来源")
    await user.type(screen.getByLabelText("卡片名"), "W.I.N.G.篇")
    await user.type(screen.getByLabelText("剧情备注"), "全话")
    await user.click(screen.getByRole("button", { name: "添加来源" }))

    const urls = screen.getAllByLabelText("内容链接")
    const uploaders = screen.getAllByLabelText("发布者或署名")
    const titles = screen.getAllByLabelText("内容标题")
    expect(urls).toHaveLength(2)
    await user.click(urls[0]!)
    await user.paste("https://example.test/source-one")
    await user.click(uploaders[0]!)
    await user.paste("来源一")
    await user.click(titles[0]!)
    await user.paste("第一视角")
    await user.click(urls[1]!)
    await user.paste("https://example.test/source-two")
    await user.click(uploaders[1]!)
    await user.paste("来源二")
    await user.click(titles[1]!)
    await user.paste("第二视角")
    await user.click(
      screen.getByRole("button", { name: "保存卡片与 2 个来源" })
    )

    await waitFor(() => {
      expect(onOpenChange).toHaveBeenCalledWith(false)
      expect(onSaved).toHaveBeenCalledTimes(1)
    })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const request = requestDetails(fetchMock.mock.calls[0] ?? [])
    expect(request.method).toBe("POST")
    expect(new URL(request.url, window.location.origin).pathname).toBe(
      "/api/wiki/add_story"
    )
    const form = request.body as FormData
    expect(form.get("category_name")).toBe("enzaP卡")
    expect(form.get("card_name")).toBe("【W.I.N.G.篇】")
    expect(form.get("subtitle")).toBe("全话")
    expect(JSON.parse(String(form.get("sources_json")))).toEqual([
      {
        upName: "来源一",
        videoTitle: "第一视角",
        url: "https://example.test/source-one",
        contentTypeId: 1,
        sourcePlatformId: 2,
      },
      {
        upName: "来源二",
        videoTitle: "第二视角",
        url: "https://example.test/source-two",
        contentTypeId: 1,
        sourcePlatformId: 2,
      },
    ])
  })

  it("keeps the shared title and clean link when B站 blocks the lookup", async () => {
    const user = userEvent.setup()
    render(
      <>
        <StoryEditorDialog
          open
          story={null}
          agency="闪耀色彩"
          idol="樱木真乃"
          categories={[category]}
          contentTypes={contentTypes}
          sourcePlatforms={sourcePlatforms}
          defaultCategory="enzaP卡"
          onOpenChange={vi.fn()}
          onSaved={vi.fn()}
        />
        <Toaster />
      </>
    )

    const linkInput = screen.getByLabelText("内容链接")
    await user.click(linkInput)
    await user.paste(
      "【活动剧情-哔哩哔哩】 https://www.bilibili.com/video/BV1xx411c7mD?vd_source=abc"
    )
    await user.click(screen.getByRole("button", { name: "解析" }))
    document.head
      .querySelector('script[src^="https://api.bilibili.com/"]')!
      .dispatchEvent(new Event("error"))

    expect(await screen.findByText("B站接口拒绝了本次解析")).toBeVisible()
    expect(
      screen.getByText("链接已整理好，请手动填写「发布者或署名」。")
    ).toBeVisible()
    expect(screen.getByLabelText("内容链接")).toHaveValue(
      "https://www.bilibili.com/video/BV1xx411c7mD"
    )
    expect(screen.getByLabelText("内容标题")).toHaveValue("活动剧情")
  })

  it("creates a card without source entries", async () => {
    const fetchMock = installFetchMock().mockResolvedValue(
      Response.json({ status: "success", sourceCount: 0 })
    )
    const onSaved = vi.fn()
    const user = userEvent.setup()

    render(
      <StoryEditorDialog
        open
        story={null}
        agency="闪耀色彩"
        idol="樱木真乃"
        categories={[category]}
        contentTypes={contentTypes}
        sourcePlatforms={sourcePlatforms}
        defaultCategory="enzaP卡"
        onOpenChange={() => undefined}
        onSaved={onSaved}
      />
    )

    await user.type(screen.getByLabelText("卡片名"), "待补来源")
    await user.click(screen.getByRole("button", { name: "删除来源 1" }))
    expect(screen.queryByLabelText("内容链接")).toBeNull()
    await user.click(screen.getByRole("button", { name: "仅保存卡片" }))

    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1))
    const form = requestDetails(fetchMock.mock.calls[0] ?? []).body as FormData
    expect(form.get("card_name")).toBe("【待补来源】")
    expect(JSON.parse(String(form.get("sources_json")))).toEqual([])
  })

  it("adds multiple sources to the selected card identity and revision", async () => {
    const fetchMock = installFetchMock().mockResolvedValue(
      Response.json({ status: "success", sourceCount: 2, mediaRevision: 4 })
    )
    const story: WikiAdminStory = {
      id: 21,
      cardId: 11,
      category: "enzaP卡",
      cardName: "【W.I.N.G.篇】",
      upName: "已有投稿者",
      videoTitle: "已有来源",
      url: "https://example.test/existing",
      contentTypeId: 1,
      contentTypeName: "剧情",
      sourcePlatformId: 2,
      sourcePlatformName: "其他来源",
      subtitle: "全话",
      imageFile: null,
      imageUrl: "",
      imageTransform: defaultWikiImageTransform,
      mediaRevision: 4,
      revision: 0,
    }
    const onOpenChange = vi.fn()
    const onSaved = vi.fn()
    const user = userEvent.setup()

    render(
      <StoryEditorDialog
        open
        mode="add-sources"
        story={story}
        agency="闪耀色彩"
        idol="樱木真乃"
        categories={[category]}
        contentTypes={contentTypes}
        sourcePlatforms={sourcePlatforms}
        defaultCategory="enzaP卡"
        onOpenChange={onOpenChange}
        onSaved={onSaved}
      />
    )

    expect(screen.getByRole("heading", { name: "新增剧情来源" })).toBeVisible()
    expect(screen.queryByLabelText("卡片名")).toBeNull()
    expect(screen.getByLabelText("内容链接")).toHaveValue("")
    await user.click(screen.getByRole("button", { name: "添加来源" }))

    const urls = screen.getAllByLabelText("内容链接")
    const uploaders = screen.getAllByLabelText("发布者或署名")
    const titles = screen.getAllByLabelText("内容标题")
    await user.type(urls[0]!, "https://example.test/source-one")
    await user.type(uploaders[0]!, "来源一")
    await user.type(titles[0]!, "第一视角")
    await user.type(urls[1]!, "https://example.test/source-two")
    await user.type(uploaders[1]!, "来源二")
    await user.type(titles[1]!, "第二视角")
    await user.click(screen.getByRole("button", { name: "添加 2 个来源" }))

    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1))
    const request = requestDetails(fetchMock.mock.calls[0] ?? [])
    expect(request.method).toBe("POST")
    expect(new URL(request.url, window.location.origin).pathname).toBe(
      "/api/admin/wiki/cards/11/sources"
    )
    expect(JSON.parse(String(request.body))).toEqual({
      agency: "闪耀色彩",
      idol: "樱木真乃",
      expectedRevision: 4,
      sources: [
        {
          upName: "来源一",
          videoTitle: "第一视角",
          url: "https://example.test/source-one",
          contentTypeId: 1,
          sourcePlatformId: 2,
        },
        {
          upName: "来源二",
          videoTitle: "第二视角",
          url: "https://example.test/source-two",
          contentTypeId: 1,
          sourcePlatformId: 2,
        },
      ],
    })
  })

  it("edits card metadata without sending source fields", async () => {
    const fetchMock = installFetchMock().mockResolvedValue(
      Response.json(storyCardMutation())
    )
    const story: WikiAdminStory = {
      id: 21,
      cardId: 11,
      category: "enzaP卡",
      cardName: "【W.I.N.G.篇】",
      upName: "原投稿者",
      videoTitle: "原标题",
      url: "https://example.test/source",
      contentTypeId: 1,
      contentTypeName: "剧情",
      sourcePlatformId: 2,
      sourcePlatformName: "其他来源",
      subtitle: "旧备注",
      imageFile: null,
      imageUrl: "",
      imageTransform: defaultWikiImageTransform,
      mediaRevision: 4,
      revision: 0,
    }
    const onOpenChange = vi.fn()
    const onSaved = vi.fn()
    const user = userEvent.setup()

    render(
      <StoryEditorDialog
        open
        mode="edit-card"
        story={story}
        agency="闪耀色彩"
        idol="樱木真乃"
        categories={[category]}
        contentTypes={contentTypes}
        sourcePlatforms={sourcePlatforms}
        defaultCategory="enzaP卡"
        onOpenChange={onOpenChange}
        onSaved={onSaved}
      />
    )

    expect(screen.getByRole("heading", { name: "编辑剧情卡片" })).toBeVisible()
    expect(screen.queryByLabelText("内容链接")).toBeNull()
    await user.clear(screen.getByLabelText("卡片名"))
    await user.type(screen.getByLabelText("卡片名"), "W.I.N.G.篇 改")
    await user.clear(screen.getByLabelText("剧情备注"))
    await user.type(screen.getByLabelText("剧情备注"), "新备注")
    await user.click(screen.getByRole("button", { name: "保存修改" }))

    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1))
    const request = requestDetails(fetchMock.mock.calls[0] ?? [])
    expect(request.method).toBe("PATCH")
    expect(new URL(request.url, window.location.origin).pathname).toBe(
      "/api/admin/wiki/cards/11"
    )
    const form = request.body as FormData
    expect(form.get("category_id")).toBe("1")
    expect(form.get("card_name")).toBe("【W.I.N.G.篇 改】")
    expect(form.get("subtitle")).toBe("新备注")
    expect(form.get("expected_revision")).toBe("4")
    expect(form.get("cover_asset_id")).toBe("")
    expect(form.get("remove_image")).toBe("true")
    expect(form.get("up_name")).toBeNull()
    expect(form.get("video_title")).toBeNull()
    expect(form.get("url")).toBeNull()
  })

  it("binds a reusable agency cover without uploading duplicate bytes", async () => {
    const fetchMock = installFetchMock().mockResolvedValue(
      Response.json(storyCardMutation())
    )
    const story: WikiAdminStory = {
      id: 21,
      cardId: 11,
      category: "enzaP卡",
      cardName: "【W.I.N.G.篇】",
      upName: "原投稿者",
      videoTitle: "原标题",
      url: "https://example.test/source",
      contentTypeId: 1,
      contentTypeName: "剧情",
      sourcePlatformId: 2,
      sourcePlatformName: "其他来源",
      subtitle: "",
      imageFile: null,
      imageUrl: "",
      imageTransform: defaultWikiImageTransform,
      mediaRevision: 4,
      revision: 0,
    }
    const user = userEvent.setup()

    render(
      <StoryEditorDialog
        open
        mode="edit-card"
        story={story}
        agency="闪耀色彩"
        idol="樱木真乃"
        categories={[category]}
        contentTypes={contentTypes}
        sourcePlatforms={sourcePlatforms}
        coverAssets={[
          {
            id: 12,
            agencyId: 6,
            name: "共用主线封面",
            imageUrl: "/api/wiki/story-cover-assets/12.webp?v=0",
            presentationPolicy: "contain",
            displayOrder: 0,
            isActive: true,
            revision: 0,
            usageCount: 0,
          },
        ]}
        defaultCategory="enzaP卡"
        onOpenChange={() => undefined}
        onSaved={() => undefined}
      />
    )

    await user.click(screen.getByRole("button", { name: "共享素材" }))
    expect(screen.getByRole("combobox", { name: "共享素材" })).toBeVisible()
    expect(
      screen.getByText("该共享素材始终完整显示，卡片不会单独裁切。")
    ).toBeVisible()
    expect(screen.queryByLabelText("图片适配方式")).not.toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "保存修改" }))

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
    const form = requestDetails(fetchMock.mock.calls[0] ?? []).body as FormData
    expect(form.get("cover_asset_id")).toBe("12")
    expect(form.get("remove_image")).toBeNull()
    expect(form.get("image")).toBeNull()
  })

  it("blocks blank or empty-bracket card names before submitting", async () => {
    const fetchMock = installFetchMock()
    const user = userEvent.setup()

    render(
      <>
        <StoryEditorDialog
          open
          story={null}
          agency="闪耀色彩"
          idol="樱木真乃"
          categories={[category]}
          contentTypes={contentTypes}
          sourcePlatforms={sourcePlatforms}
          defaultCategory="enzaP卡"
          onOpenChange={vi.fn()}
          onSaved={vi.fn()}
        />
        <Toaster />
      </>
    )

    await user.click(screen.getByRole("button", { name: "删除来源 1" }))
    for (const [index, invalidName] of ["   ", "【  】"].entries()) {
      const input = screen.getByLabelText("卡片名")
      await user.clear(input)
      await user.type(input, invalidName)
      await user.click(screen.getByRole("button", { name: "仅保存卡片" }))
      await waitFor(() =>
        expect(screen.getAllByText("卡片名不能为空")).toHaveLength(index + 1)
      )
    }
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("supports placeholder # and uppercase HTTPS in edit-source while rejecting malformed URLs and preserving cardName", async () => {
    const fetchMock = installFetchMock().mockResolvedValue(
      Response.json({ status: "success" })
    )
    const story: WikiAdminStory = {
      id: 21,
      cardId: 11,
      category: "enzaP卡",
      cardName: "旧版无书名号卡片",
      upName: "原投稿者",
      videoTitle: "原标题",
      url: "https://example.test/old",
      contentTypeId: 1,
      contentTypeName: "剧情",
      sourcePlatformId: 2,
      sourcePlatformName: "其他来源",
      subtitle: "",
      imageFile: null,
      imageUrl: "",
      imageTransform: defaultWikiImageTransform,
      mediaRevision: 4,
      revision: 0,
    }
    const onSaved = vi.fn()
    const user = userEvent.setup()

    render(
      <>
        <StoryEditorDialog
          open
          mode="edit-source"
          story={story}
          agency="闪耀色彩"
          idol="樱木真乃"
          categories={[category]}
          contentTypes={contentTypes}
          sourcePlatforms={sourcePlatforms}
          defaultCategory="enzaP卡"
          onOpenChange={vi.fn()}
          onSaved={onSaved}
        />
        <Toaster />
      </>
    )

    const urlInput = screen.getByLabelText("内容链接")
    expect(urlInput).toHaveAttribute(
      "pattern",
      "\\s*(#|[Hh][Tt][Tt][Pp][Ss]?://\\S+)\\s*"
    )

    await user.clear(urlInput)
    await user.type(urlInput, "https://example.test/with space")
    await user.click(screen.getByRole("button", { name: "保存修改" }))
    expect(fetchMock).not.toHaveBeenCalled()

    await user.clear(urlInput)
    await user.type(urlInput, " # ")
    await user.click(screen.getByRole("button", { name: "保存修改" }))

    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1))
    const form = requestDetails(fetchMock.mock.calls[0] ?? []).body as FormData
    expect(form.get("card_name")).toBe("旧版无书名号卡片")
    expect(form.get("old_card_name")).toBe("旧版无书名号卡片")
    expect(form.get("url")).toBe("#")
  })

  it("prevents closing while saving and does not overwrite user input during async Bilibili parsing", async () => {
    let resolveSave!: (response: Response) => void
    const savePending = new Promise<Response>((resolve) => {
      resolveSave = resolve
    })
    installFetchMock().mockReturnValue(savePending)
    const onOpenChange = vi.fn()
    const user = userEvent.setup()

    render(
      <>
        <StoryEditorDialog
          open
          story={null}
          agency="闪耀色彩"
          idol="樱木真乃"
          categories={[category]}
          contentTypes={contentTypes}
          sourcePlatforms={sourcePlatforms}
          defaultCategory="enzaP卡"
          onOpenChange={onOpenChange}
          onSaved={vi.fn()}
        />
        <Toaster />
      </>
    )

    await user.type(screen.getByLabelText("卡片名"), "并发测试")
    await user.type(
      screen.getByLabelText("内容链接"),
      "https://www.bilibili.com/video/BV1xx411c7mD"
    )
    await user.click(screen.getByRole("button", { name: "解析" }))
    // 在 JSONP 返回前，用户先手动填写了发布者
    await user.type(screen.getByLabelText("发布者或署名"), "手写投稿者")

    const script = document.head.querySelector(
      'script[src^="https://api.bilibili.com/"]'
    ) as HTMLScriptElement
    const callbackName = new URL(script.src).searchParams.get("callback")!
    const callback = (
      window as unknown as Record<string, (v: unknown) => void>
    )[callbackName]!
    callback({
      code: 0,
      data: {
        bvid: "BV1xx411c7mD",
        title: "解析出的标题",
        owner: { name: "解析出的UP" },
        pages: [{ page: 1, part: "P1" }],
      },
    })

    await waitFor(() =>
      expect(screen.getByLabelText("内容标题")).toHaveValue("解析出的标题")
    )
    expect(screen.getByLabelText("发布者或署名")).toHaveValue("手写投稿者")

    // 提交保存，保存中取消按钮禁用且按 Escape 不会关闭弹窗
    await user.click(
      screen.getByRole("button", { name: "保存卡片与 1 个来源" })
    )
    expect(screen.getByRole("button", { name: "取消" })).toBeDisabled()
    await user.keyboard("{Escape}")
    expect(onOpenChange).not.toHaveBeenCalledWith(false)

    resolveSave(Response.json({ status: "success", sourceCount: 1 }))
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
  })

  it("replaces the old uploader and title when a new Bilibili link is parsed", async () => {
    const user = userEvent.setup()
    render(
      <StoryEditorDialog
        open
        story={null}
        agency="闪耀色彩"
        idol="樱木真乃"
        categories={[category]}
        contentTypes={contentTypes}
        sourcePlatforms={sourcePlatforms}
        defaultCategory="enzaP卡"
        onOpenChange={vi.fn()}
        onSaved={vi.fn()}
      />
    )
    const urlInput = screen.getByLabelText("内容链接")
    const parse = async (bvid: string, whileParsing?: () => Promise<void>) => {
      await user.clear(urlInput)
      await user.click(urlInput)
      await user.paste(`https://www.bilibili.com/video/${bvid}`)
      await user.click(screen.getByRole("button", { name: "解析" }))
      const script = document.head.querySelector(
        'script[src^="https://api.bilibili.com/"]'
      ) as HTMLScriptElement
      const callbackName = new URL(script.src).searchParams.get("callback")!
      await whileParsing?.()
      const callback = (
        window as unknown as Record<string, (value: unknown) => void>
      )[callbackName]!
      callback({
        code: 0,
        data: {
          bvid,
          title: `标题 ${bvid}`,
          owner: { name: `UP ${bvid}` },
          pages: [],
        },
      })
      await waitFor(() =>
        expect(screen.getByRole("button", { name: "解析" })).toBeEnabled()
      )
    }

    await parse("BV1xx411c7mD")
    expect(screen.getByLabelText("内容标题")).toHaveValue("标题 BV1xx411c7mD")
    await parse("BV1yy411c7mE")
    expect(screen.getByLabelText("内容标题")).toHaveValue("标题 BV1yy411c7mE")
    expect(screen.getByLabelText("发布者或署名")).toHaveValue("UP BV1yy411c7mE")

    // 解析途中又换了链接：这次的结果对不上新链接，什么都不填
    await parse("BV1zz411c7mF", async () => {
      await user.clear(urlInput)
      await user.click(urlInput)
      await user.paste("https://example.test/other")
    })
    expect(urlInput).toHaveValue("https://example.test/other")
    expect(screen.getByLabelText("内容标题")).toHaveValue("标题 BV1yy411c7mE")
  })

  it("skips backfill and toast when the parsing source row is removed before Bilibili resolves", async () => {
    const successSpy = vi.spyOn(toast, "success")
    const user = userEvent.setup()

    render(
      <>
        <StoryEditorDialog
          open
          story={null}
          agency="闪耀色彩"
          idol="樱木真乃"
          categories={[category]}
          contentTypes={contentTypes}
          sourcePlatforms={sourcePlatforms}
          defaultCategory="enzaP卡"
          onOpenChange={vi.fn()}
          onSaved={vi.fn()}
        />
        <Toaster />
      </>
    )

    await user.type(
      screen.getByLabelText("内容链接"),
      "https://www.bilibili.com/video/BV1xx411c7mD"
    )
    await user.click(screen.getByRole("button", { name: "解析" }))
    const script = document.head.querySelector(
      'script[src^="https://api.bilibili.com/"]'
    ) as HTMLScriptElement
    const callbackName = new URL(script.src).searchParams.get("callback")!
    const callback = (
      window as unknown as Record<string, (v: unknown) => void>
    )[callbackName]!

    await user.click(screen.getByRole("button", { name: "删除来源 1" }))
    expect(screen.queryByLabelText("内容链接")).toBeNull()

    callback({
      code: 0,
      data: {
        bvid: "BV1xx411c7mD",
        title: "已删除行的标题",
        owner: { name: "已删除行的UP" },
        pages: [{ page: 1, part: "P1" }],
      },
    })

    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(successSpy).not.toHaveBeenCalled()
    successSpy.mockRestore()
  })

  it("shows inactive suffix on shared cover select and warns before clearing cover when switching to custom without file", async () => {
    const fetchMock = installFetchMock()
    const story: WikiAdminStory = {
      id: 21,
      cardId: 11,
      category: "enzaP卡",
      cardName: "【共享卡】",
      upName: "投稿者",
      videoTitle: "标题",
      url: "https://example.test/source",
      contentTypeId: 1,
      contentTypeName: "剧情",
      sourcePlatformId: 2,
      sourcePlatformName: "其他来源",
      subtitle: "",
      imageFile: null,
      imageUrl: "/api/wiki/story-cover-assets/12.webp?v=0",
      coverAssetId: 12,
      imageTransform: defaultWikiImageTransform,
      mediaRevision: 4,
      revision: 0,
    }
    const user = userEvent.setup()

    render(
      <>
        <StoryEditorDialog
          open
          mode="edit-card"
          story={story}
          agency="闪耀色彩"
          idol="樱木真乃"
          categories={[category]}
          contentTypes={contentTypes}
          sourcePlatforms={sourcePlatforms}
          coverAssets={[
            {
              id: 12,
              agencyId: 6,
              name: "停用素材",
              imageUrl: "/api/wiki/story-cover-assets/12.webp?v=0",
              presentationPolicy: "contain",
              displayOrder: 0,
              isActive: false,
              revision: 0,
              usageCount: 1,
            },
          ]}
          defaultCategory="enzaP卡"
          onOpenChange={vi.fn()}
          onSaved={vi.fn()}
        />
        <Toaster />
      </>
    )

    expect(
      screen.getByRole("combobox", { name: "共享素材" })
    ).toHaveTextContent("停用素材（已停用）")
    await user.click(screen.getByRole("button", { name: "独立上传" }))
    expect(
      screen.getByText(/当前卡片正在使用共享素材，请先选择要上传的新图片/)
    ).toBeVisible()
    await user.click(screen.getByRole("button", { name: "保存修改" }))
    expect(
      await screen.findByText("请先选择要上传的封面图片，或切换为“无封面”")
    ).toBeVisible()
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
