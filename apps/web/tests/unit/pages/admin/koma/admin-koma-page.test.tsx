import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { AdminKomaOverlay, KomaCatalog } from "~/lib/api"
import AdminKoma from "~/pages/admin/koma"
import {
  filterKomaRows,
  komaRows,
  MAX_KOMA_IMAGE_BYTES,
  titleFromFilename,
  validateKomaImageFile,
  withoutComic,
} from "~/pages/admin/koma/koma-model"

const mocks = vi.hoisted(() => ({
  catalog: vi.fn(),
  overlay: vi.fn(),
  saveTranslation: vi.fn(),
  deleteTranslation: vi.fn(),
  saveComic: vi.fn(),
  deleteComic: vi.fn(),
}))
vi.mock("~/lib/api", async (original) => ({
  ...(await original<typeof import("~/lib/api")>()),
  getKomaCatalog: (series: string) => ({ send: () => mocks.catalog(series) }),
  getAdminKoma: (series: string) => ({ send: () => mocks.overlay(series) }),
  saveAdminKomaTranslation: (...args: unknown[]) => ({
    send: () => mocks.saveTranslation(...args),
  }),
  deleteAdminKomaTranslation: (...args: unknown[]) => ({
    send: () => mocks.deleteTranslation(...args),
  }),
  saveAdminKomaComic: (...args: unknown[]) => ({
    send: () => mocks.saveComic(...args),
  }),
  deleteAdminKomaComic: (...args: unknown[]) => ({
    send: () => mocks.deleteComic(...args),
  }),
}))

const catalog = {
  kinds: { "4koma": "四格", one: "一格" },
  idols: [
    { k: "arisa", n: "松田亚利沙", j: "松田亜利沙" },
    { k: "karen", n: "筱宫可怜", j: "篠宮可憐" },
  ],
  comics: [
    ["4koma_0841", 841, "八四一", [0], "2026-01-01", "4koma"],
    ["4koma_0084", 84, "八四", [1], "2020-01-01", "4koma", 85],
    ["one_202001", "", "", [1], "2020-01", "one"],
  ],
  zh: { "4koma_0084": [480, 1400, "自带的标题", "abc"] },
} as unknown as KomaCatalog
const empty: AdminKomaOverlay = {
  series: "cg",
  updatedAt: null,
  translations: [],
  comics: [],
  withdrawn: [],
}
const entry = {
  image: "/uploads/koma/a.webp",
  thumb: "/uploads/koma/thumb/a.webp",
  width: 480,
  height: 1400,
  sourceHash: "a".repeat(64),
  updatedAt: "2026-12-23T00:00:00.000Z",
}
const png = (name: string) => new File(["x"], name, { type: "image/png" })

function pickFile(id: string, file: File) {
  fireEvent.change(document.getElementById(id) as HTMLInputElement, {
    target: { files: [file] },
  })
}

describe("koma rows", () => {
  it("prefers the uploaded translation and hides a withdrawn built-in one", () => {
    const uploaded = { id: "4koma_0841", title: "后台", ...entry }
    const rows = komaRows("ml", catalog, {
      ...empty,
      translations: [uploaded],
      withdrawn: ["4koma_0084"],
    })
    expect(rows.map((row) => row.translation?.source)).toEqual([
      "admin",
      undefined,
      undefined,
    ])
    expect(komaRows("ml", catalog, empty)[1].translation).toMatchObject({
      source: "site",
      title: "自带的标题",
    })
  })

  it("marks an added comic the catalog has caught up with, ranges included", () => {
    const comic = {
      kind: "4koma",
      title: "",
      date: "",
      cast: ["arisa"],
      ...entry,
    }
    const rows = komaRows("ml", catalog, {
      ...empty,
      comics: [
        { id: "new_4koma_85", number: 85, ...comic },
        { id: "new_4koma_900", number: 900, ...comic },
      ],
    })
    expect(rows.slice(0, 2).map((row) => row.superseded)).toEqual([true, false])
    expect(rows[0].supersededBy).toBe("4koma_0084")
    expect(rows[1].supersededBy).toBeNull()
  })

  it("shows inherited translation on a static catalog row covered by an added comic", () => {
    const rows = komaRows("ml", catalog, {
      ...empty,
      comics: [
        {
          id: "new_4koma_841",
          kind: "4koma",
          number: 841,
          title: "原题",
          date: "",
          cast: ["arisa"],
          ...entry,
        },
      ],
      translations: [{ id: "new_4koma_841", title: "继承标题", ...entry }],
    })
    const added = rows.find((row) => row.id === "new_4koma_841")
    const staticRow = rows.find((row) => row.id === "4koma_0841")
    expect(added?.supersededBy).toBe("4koma_0841")
    expect(staticRow?.translation).toMatchObject({
      source: "inherited",
      inheritedFrom: "new_4koma_841",
      title: "继承标题",
    })
  })

  it("matches a typed number as the exact comic, words as text", () => {
    const rows = komaRows("ml", catalog, empty)
    const find = (query: string) =>
      filterKomaRows(rows, { query, kind: "", state: "all" }).map(
        (row) => row.id
      )
    expect(find("84")).toEqual(["4koma_0084"])
    expect(find("８４")).toEqual(["4koma_0084"])
    expect(find("202001")).toEqual(["one_202001"])
    expect(find("可怜")).toEqual(["4koma_0084", "one_202001"])
    expect(find("100000000000000000000000000000")).toEqual([])
    expect(
      filterKomaRows(rows, { query: "", kind: "4koma", state: "todo" })
    ).toHaveLength(1)
  })

  it("reads the title from 「话数 标题」 filenames only", () => {
    expect(titleFromFilename("841 因为亚里沙也…….png")).toBe("因为亚里沙也……")
    expect(titleFromFilename("特别篇3 标题.webp")).toBe("标题")
    expect(titleFromFilename("moba剧场 12 标题.png")).toBe("标题")
    expect(titleFromFilename("moba剧场第12话　全角标题.png")).toBe("全角标题")
    expect(titleFromFilename("84-85 连号标题.png")).toBe("连号标题")
    expect(titleFromFilename("841.png")).toBe("")
    expect(titleFromFilename("IMG 2026.png")).toBe("")
    expect(titleFromFilename("IMG 2026 截图.png")).toBe("")
    expect(titleFromFilename("2026-12-27 截图.png")).toBe("")
    expect(titleFromFilename("2026-12 截图.png")).toBe("")
  })

  it("validates image size and supported formats before upload", () => {
    expect(validateKomaImageFile(png("ok.png"))).toBe("")
    expect(
      validateKomaImageFile(new File(["x"], "a.avif", { type: "image/avif" }))
    ).toBe("")
    expect(
      validateKomaImageFile(new File(["x"], "a.jfif", { type: "image/jpeg" }))
    ).toBe("")
    expect(
      validateKomaImageFile(new File(["x"], "a.svg", { type: "image/svg+xml" }))
    ).toContain("不支持")
    const huge = new File(["x"], "big.png", { type: "image/png" })
    Object.defineProperty(huge, "size", { value: MAX_KOMA_IMAGE_BYTES + 1 })
    expect(validateKomaImageFile(huge)).toContain("10MB")
  })
})

describe("koma admin page", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    URL.createObjectURL = vi.fn(() => "blob:preview")
    URL.revokeObjectURL = vi.fn()
    mocks.catalog.mockResolvedValue(catalog)
    mocks.overlay.mockResolvedValue(empty)
  })

  it("explains which source failed and retries", async () => {
    mocks.catalog.mockRejectedValueOnce(new Error("offline"))
    render(<AdminKoma />)
    expect(await screen.findByRole("alert")).toHaveTextContent("漫画页面的目录")
    await userEvent.click(screen.getByRole("button", { name: "重新读取" }))
    expect(await screen.findByText("共 3 话")).toBeInTheDocument()
  })

  it("uploads one translation with the title taken from the filename", async () => {
    mocks.saveTranslation.mockResolvedValue({
      success: true,
      translation: { id: "4koma_0841", title: "新标题", ...entry },
    })
    render(<AdminKoma />)
    await userEvent.click(
      await screen.findByRole("button", { name: /^上传译文 四格 第 841 话/ })
    )
    const save = screen.getByRole("button", { name: "保存译文" })
    expect(save).toBeDisabled()
    const file = png("841 新标题.png")
    pickFile("koma-translation-image", file)
    expect(screen.getByLabelText("中文标题")).toHaveValue("新标题")
    await userEvent.click(save)
    expect(mocks.saveTranslation).toHaveBeenCalledWith(
      "cg",
      "4koma_0841",
      { kind: "4koma", title: "新标题" },
      file
    )
    expect(
      await screen.findByRole("button", { name: /^更换译文 四格 第 841 话/ })
    ).toBeInTheDocument()
  })

  it("asks before withdrawing a translation", async () => {
    mocks.deleteTranslation.mockResolvedValue({ success: true })
    render(<AdminKoma />)
    await userEvent.click(
      await screen.findByRole("button", { name: /^更换译文 四格 第 84–85 话/ })
    )
    await userEvent.click(screen.getByRole("button", { name: "撤下译文" }))
    expect(mocks.deleteTranslation).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole("button", { name: "撤下" }))
    await waitFor(() =>
      expect(mocks.deleteTranslation).toHaveBeenCalledWith("cg", "4koma_0084")
    )
    expect(
      await screen.findByRole("button", { name: /^上传译文 四格 第 84–85 话/ })
    ).toBeInTheDocument()
  })

  it("adds a comic with its cast and refuses a number that exists", async () => {
    const user = userEvent.setup()
    const comic = {
      id: "new_4koma_900",
      kind: "4koma",
      number: 900,
      title: "",
      date: "",
      cast: ["karen"],
      ...entry,
    }
    mocks.saveComic.mockResolvedValue({ success: true, comic })
    render(<AdminKoma />)
    await user.click(await screen.findByRole("button", { name: "新增四格" }))
    const file = png("900.png")
    pickFile("koma-comic-image", file)
    await user.type(screen.getByLabelText("话数"), "85")
    await user.type(screen.getByLabelText("出场角色"), "可怜{Enter}")
    await user.click(screen.getByRole("button", { name: "保存" }))
    expect(screen.getByRole("alert")).toHaveTextContent("已经有了")
    await user.clear(screen.getByLabelText("话数"))
    await user.type(screen.getByLabelText("话数"), "900")
    await user.click(screen.getByRole("button", { name: "保存" }))
    expect(mocks.saveComic).toHaveBeenCalledWith(
      "cg",
      "4koma",
      900,
      { title: "", date: "", cast: ["karen"] },
      file,
      "create"
    )
    expect(
      await screen.findByRole("button", { name: "编辑资料 四格 第 900 话" })
    ).toBeInTheDocument()
  })

  it("does not overwrite a manual or existing title when picking a translation file, and blocks oversized files", async () => {
    const user = userEvent.setup()
    render(<AdminKoma />)
    await user.click(
      await screen.findByRole("button", { name: /^上传译文 四格 第 841 话/ })
    )
    const titleInput = screen.getByLabelText("中文标题")
    pickFile("koma-translation-image", png("841 自动标题一.png"))
    expect(titleInput).toHaveValue("自动标题一")
    // 连续换文件时，未手改的自动标题可跟随更新
    pickFile("koma-translation-image", png("841 自动标题二.png"))
    expect(titleInput).toHaveValue("自动标题二")
    // 手动改过之后，再选新文件不能静默覆盖
    await user.clear(titleInput)
    await user.type(titleInput, "手填标题")
    pickFile("koma-translation-image", png("841 别的标题.png"))
    expect(titleInput).toHaveValue("手填标题")
    // 超 10MB 拦截
    const huge = new File(["x"], "841 太大.png", { type: "image/png" })
    Object.defineProperty(huge, "size", { value: MAX_KOMA_IMAGE_BYTES + 1 })
    pickFile("koma-translation-image", huge)
    expect(screen.getByRole("alert")).toHaveTextContent("10MB")
  })

  it("migrates translation safely when deleting a superseded added comic and disables unchanged edits", async () => {
    const user = userEvent.setup()
    mocks.deleteComic.mockResolvedValue({ success: true })
    mocks.overlay.mockResolvedValue({
      ...empty,
      comics: [
        {
          id: "new_4koma_841",
          kind: "4koma",
          number: 841,
          title: "原题",
          date: "2026-01-01",
          cast: ["arisa"],
          ...entry,
        },
      ],
      translations: [{ id: "new_4koma_841", title: "要保留的译文", ...entry }],
    })
    render(<AdminKoma />)
    expect(
      await screen.findByText(
        /删除这条冗余记录后，中文译文会自动迁移保留到目录条目/
      )
    ).toBeInTheDocument()
    await user.click(
      screen.getByRole("button", { name: "编辑资料 四格 第 841 话" })
    )
    // 编辑模式未做任何改动时禁止提交
    expect(screen.getByRole("button", { name: "保存" })).toBeDisabled()
    await user.click(screen.getByRole("button", { name: "删除这一话" }))
    expect(
      await screen.findByText(/中文译文会自动迁移保留到目录条目（不会丢失）/)
    ).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "删除" }))
    await waitFor(() =>
      expect(mocks.deleteComic).toHaveBeenCalledWith("cg", "4koma", 841, {
        migrateTranslationTo: "4koma_0841",
      })
    )
    // 冗余条已消失，静态条目保留译文并显示“更换译文”
    expect(
      screen.queryByRole("button", { name: "编辑资料 四格 第 841 话" })
    ).not.toBeInTheDocument()
    expect(
      screen.getByRole("button", { name: /^更换译文 四格 第 841 话/ })
    ).toBeInTheDocument()
  })

  it.each([
    {
      name: "the catalog row has its own translation",
      number: 84,
      target: "4koma_0084",
      withdrawn: [] as string[],
    },
    {
      name: "the catalog row's translation was withdrawn",
      number: 841,
      target: "4koma_0841",
      withdrawn: ["4koma_0841"],
    },
  ])(
    "keeps the catalog row as it is when $name",
    async ({ number, target, withdrawn }) => {
      const user = userEvent.setup()
      mocks.deleteComic.mockResolvedValue({ success: true })
      const id = `new_4koma_${number}`
      const overlay = {
        ...empty,
        comics: [
          {
            id,
            kind: "4koma",
            number,
            title: "",
            date: "",
            cast: ["arisa"],
            ...entry,
          },
        ],
        translations: [{ id, title: "旧译文", ...entry }],
        withdrawn,
      }
      mocks.overlay.mockResolvedValue(overlay)
      const before = komaRows("cg", catalog, overlay).find(
        (row) => row.id === target
      )?.translation

      render(<AdminKoma />)
      expect(
        await screen.findByText(/页面用的是目录里的，这条可以删掉/)
      ).toBeInTheDocument()
      await user.click(
        screen.getByRole("button", { name: `编辑资料 四格 第 ${number} 话` })
      )
      await user.click(screen.getByRole("button", { name: "删除这一话" }))
      expect(await screen.findByText(/旧译文会一起删掉/)).toBeInTheDocument()
      await user.click(screen.getByRole("button", { name: "删除" }))
      await waitFor(() =>
        expect(mocks.deleteComic).toHaveBeenCalledWith(
          "cg",
          "4koma",
          number,
          undefined
        )
      )
      expect(
        komaRows("cg", catalog, withoutComic(overlay, id)).find(
          (row) => row.id === target
        )?.translation
      ).toEqual(before)
    }
  )

  it("refreshes the workspace from the toolbar", async () => {
    const user = userEvent.setup()
    render(<AdminKoma />)
    expect(await screen.findByText("共 3 话")).toBeInTheDocument()
    expect(mocks.overlay).toHaveBeenCalledTimes(1)
    await user.click(screen.getByRole("button", { name: "刷新" }))
    await waitFor(() => expect(mocks.overlay).toHaveBeenCalledTimes(2))
  })
})
