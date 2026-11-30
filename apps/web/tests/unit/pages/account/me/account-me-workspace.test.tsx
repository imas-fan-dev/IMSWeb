import { act, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import {
  createMemoryRouter,
  MemoryRouter,
  Route,
  RouterProvider,
  Routes,
  Link,
  ScrollRestoration,
  useLocation,
  useNavigate,
  useParams,
} from "react-router"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { ApiError, type PlatformProfile } from "~/lib/api"
import { resetNamecardCharacterCatalogCache } from "~/lib/use-namecard-character-catalog"
import AccountMeSectionPage from "~/pages/account/me/account-me-section-page"
import { AccountMeWorkspace } from "~/pages/account/me/account-me-workspace"
import { isProfileWorkspaceSection } from "~/pages/account/me/profile-workspace-navigation"
import { ProfileEditor } from "~/pages/account/me/profile/profile-editor"
import { ExchangeManagementDialog } from "~/pages/community/exchange/components/exchange-management-dialog"
import {
  makeNamecardCharacterCandidates,
  makeNamecardCharacterCatalog,
} from "@/mocks/data/characters"
import { makeCardPage, makeNamecardCardLayout } from "@/mocks/data/namecards"

const sessionMocks = vi.hoisted(() => ({
  usePlatformSession: vi.fn(),
  acceptProfile: vi.fn(),
  reload: vi.fn(),
}))

const cropMocks = vi.hoisted(() => ({
  cropAvatarImage: vi.fn(),
}))

const apiMocks = vi.hoisted(() => ({
  getPlatformProfile: vi.fn(),
  getFudabaOwnerSeries: vi.fn(),
  getFudabaOwnerCards: vi.fn(),
  getCardLayout: vi.fn(),
  getFudabaOwnerCard: vi.fn(),
  getFudabaClaimEnvelopes: vi.fn(),
  getWikiCatalog: vi.fn(),
  getNamecardCharacterCatalog: vi.fn(),
  getNamecardCharacterCandidates: vi.fn(),
  updatePlatformProfile: vi.fn(),
  uploadPlatformAvatar: vi.fn(),
  removePlatformAvatar: vi.fn(),
  createFudabaCard: vi.fn(),
  updateFudabaCard: vi.fn(),
  replaceFudabaCardMedia: vi.fn(),
  deleteFudabaCard: vi.fn(),
  sendProfile: vi.fn(),
  sendSeries: vi.fn(),
  sendCards: vi.fn(),
  sendCardLayout: vi.fn(),
  sendCard: vi.fn(),
  sendCatalog: vi.fn(),
  sendCharacterCatalog: vi.fn(),
  sendEnvelopes: vi.fn(),
  sendProfileUpdate: vi.fn(),
  sendAvatarUpload: vi.fn(),
  sendAvatarRemoval: vi.fn(),
  sendCreate: vi.fn(),
  sendUpdate: vi.fn(),
  sendMediaReplace: vi.fn(),
  sendDelete: vi.fn(),
}))

vi.mock("react-easy-crop", async () => {
  const React = await vi.importActual<typeof import("react")>("react")

  function EasyCrop({
    onCropComplete,
  }: {
    onCropComplete: (area: unknown, pixels: unknown) => void
  }) {
    const completedRef = React.useRef(false)
    React.useEffect(() => {
      if (completedRef.current) return
      completedRef.current = true
      onCropComplete({}, { height: 480, width: 480, x: 20, y: 10 })
    }, [onCropComplete])

    return React.createElement("div", { "data-testid": "avatar-cropper" })
  }

  return { default: EasyCrop }
})

vi.mock("~/lib/media/crop-avatar-image", () => ({
  cropAvatarImage: cropMocks.cropAvatarImage,
  CropAvatarImageError: class CropAvatarImageError extends Error {},
}))

vi.mock("~/components/platform/platform-session-provider", () => ({
  usePlatformSession: sessionMocks.usePlatformSession,
  useOptionalPlatformSession: sessionMocks.usePlatformSession,
}))

vi.mock("~/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("~/lib/api")>()
  return {
    ...actual,
    hasPlatformSessionHint: () => false,
    getPlatformProfile: apiMocks.getPlatformProfile,
    getFudabaOwnerSeries: apiMocks.getFudabaOwnerSeries,
    getFudabaOwnerCards: apiMocks.getFudabaOwnerCards,
    getCardLayout: apiMocks.getCardLayout,
    getFudabaOwnerCard: apiMocks.getFudabaOwnerCard,
    getFudabaClaimEnvelopes: apiMocks.getFudabaClaimEnvelopes,
    getWikiCatalog: apiMocks.getWikiCatalog,
    getNamecardCharacterCatalog: apiMocks.getNamecardCharacterCatalog,
    getNamecardCharacterCandidates: apiMocks.getNamecardCharacterCandidates,
    updatePlatformProfile: apiMocks.updatePlatformProfile,
    uploadPlatformAvatar: apiMocks.uploadPlatformAvatar,
    removePlatformAvatar: apiMocks.removePlatformAvatar,
    createFudabaCard: apiMocks.createFudabaCard,
    updateFudabaCard: apiMocks.updateFudabaCard,
    replaceFudabaCardMedia: apiMocks.replaceFudabaCardMedia,
    deleteFudabaCard: apiMocks.deleteFudabaCard,
  }
})

const profile: PlatformProfile = {
  displayName: "春香P",
  avatarUrl: null,
  homeCity: "上海",
  bio: "周末交换",
  uid: 1,
  pageSlug: null,
  updatedAt: 10,
}

const series = {
  id: 1,
  code: "765",
  displayName: "765PRO",
  color: "#f34f6d",
  iconUrl: "/icon/agencies/1.webp",
  imageTransform: {
    fit: "contain" as const,
    focalX: 0.5,
    focalY: 0.5,
    zoom: 1,
    rotation: 0 as const,
  },
  displayOrder: 0,
  activeOfficeCount: 1,
}

const card = {
  id: "card-1",
  cardNumber: 1,
  producerName: "周末交换名片",
  seriesCodes: ["765"],
  favoriteCharacters: [{ id: 1, name: "天海春香", seriesCode: "765" }],
  frontImageUrl: "/api/community/exchange/me/cards/card-1/media/front?v=3",
  backImageUrl: "/api/community/exchange/me/cards/card-1/media/back?v=3",
  pages: [
    // This card is a 960×640 scan, so its size is spelled out.
    makeCardPage({
      pageId: "page-front",
      role: "front",
      order: 1,
      url: "/api/community/exchange/me/cards/card-1/media/front?v=3",
      width: 960,
      height: 640,
    }),
    makeCardPage({
      pageId: "page-back",
      role: "back",
      order: 2,
      url: "/api/community/exchange/me/cards/card-1/media/back?v=3",
      width: 960,
      height: 640,
    }),
  ],
  accent: "#f34e6c",
  bio: "上海地区制作人",
  tradeNote: "周末现场交换",
  exchangeMode: "manual",
  madeOn: null,
  groupName: null,
  producerReading: null,
  isOriginal: false,
  madeWithAi: false,
  visible: true,
  credits: [],
  publicationStatus: "draft" as const,
  revision: 3,
  createdAt: "2026-08-02T08:00:00.000Z",
  updatedAt: "2026-08-02T09:00:00.000Z",
}

function deferred<T>() {
  let resolvePromise!: (value: T) => void
  let rejectPromise!: (error: unknown) => void
  const promise = new Promise<T>((resolve, reject) => {
    resolvePromise = resolve
    rejectPromise = reject
  })
  return {
    promise,
    resolve: (value: T) => resolvePromise(value),
    reject: (error: unknown) => rejectPromise(error),
  }
}

/**
 * jsdom never loads image sources, so the editor's front/back aspect probe
 * would await forever. The stand-in answers every source with the same size,
 * which is what matching two-sided artwork looks like.
 */
function stubArtworkSizes(width = 640, height = 960) {
  class ImmediateImage {
    onload: (() => void) | null = null
    onerror: (() => void) | null = null
    naturalWidth = width
    naturalHeight = height
    set src(_value: string) {
      this.onload?.()
    }
  }
  vi.stubGlobal("Image", ImmediateImage)
}

function authenticatedSession(
  status: "authenticated" | "restricted" = "authenticated",
  accountId = "platform-1"
) {
  return {
    status,
    session: {
      success: true,
      account: {
        id: accountId,
        status: status === "restricted" ? "restricted" : "active",
      },
      profile: {
        displayName: profile.displayName,
        avatarUrl: null,
        homeCity: profile.homeCity,
        bio: profile.bio,
      },
    },
    error: null,
    acceptProfile: sessionMocks.acceptProfile,
    reload: sessionMocks.reload,
    logout: vi.fn(),
  }
}

function WorkspaceRoute() {
  const { section } = useParams()
  const requestedSection = section ?? null
  return (
    <AccountMeWorkspace
      section={
        isProfileWorkspaceSection(requestedSection)
          ? requestedSection
          : undefined
      }
    />
  )
}

function pageTree() {
  return (
    <MemoryRouter initialEntries={["/account/me"]}>
      <Routes>
        <Route path="/account/me/:section?" element={<WorkspaceRoute />} />
      </Routes>
    </MemoryRouter>
  )
}

function renderPage() {
  return render(pageTree())
}

function renderAccountSection(section = "profile") {
  return render(
    <MemoryRouter initialEntries={[`/account/me/${section}`]}>
      <Routes>
        <Route path="/account/me" element={<div>帐号首页</div>} />
        <Route path="/account/me/:section" element={<AccountMeSectionPage />} />
      </Routes>
    </MemoryRouter>
  )
}

function CardNavigationHarness() {
  const location = useLocation()
  const navigate = useNavigate()
  return (
    <>
      <output aria-label="current-url">{location.search}</output>
      <Link to="?card=card-1&keep=yes">open A</Link>
      <Link to="?card=card-2&keep=yes">open B</Link>
      <Link to="?card=unowned&keep=yes">unowned</Link>
      <button onClick={() => navigate(-1)}>back</button>
      <button onClick={() => navigate(1)}>forward</button>
      <AccountMeSectionPage />
    </>
  )
}

describe("AccountMeWorkspace", () => {
  beforeEach(() => {
    resetNamecardCharacterCatalogCache()
    vi.clearAllMocks()
    sessionMocks.usePlatformSession.mockReturnValue(authenticatedSession())
    apiMocks.getPlatformProfile.mockReturnValue({ send: apiMocks.sendProfile })
    apiMocks.getFudabaOwnerSeries.mockReturnValue({ send: apiMocks.sendSeries })
    apiMocks.getFudabaOwnerCards.mockReturnValue({ send: apiMocks.sendCards })
    apiMocks.getCardLayout.mockReturnValue({ send: apiMocks.sendCardLayout })
    apiMocks.sendCardLayout.mockResolvedValue(makeNamecardCardLayout())
    apiMocks.getFudabaOwnerCard.mockReturnValue({ send: apiMocks.sendCard })
    apiMocks.getFudabaClaimEnvelopes.mockReturnValue({
      send: apiMocks.sendEnvelopes,
    })
    apiMocks.getWikiCatalog.mockReturnValue({ send: apiMocks.sendCatalog })
    apiMocks.sendCharacterCatalog.mockResolvedValue(
      makeNamecardCharacterCatalog()
    )
    apiMocks.getNamecardCharacterCatalog.mockReturnValue({
      send: apiMocks.sendCharacterCatalog,
    })
    apiMocks.getNamecardCharacterCandidates.mockReturnValue({
      send: vi.fn().mockResolvedValue(makeNamecardCharacterCandidates({})),
      abort: vi.fn().mockResolvedValue(undefined),
    })
    // jsdom doesn't measure the scroll viewport for the virtualized picker.
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(640)
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(224)
    apiMocks.updatePlatformProfile.mockReturnValue({
      send: apiMocks.sendProfileUpdate,
    })
    apiMocks.uploadPlatformAvatar.mockReturnValue({
      send: apiMocks.sendAvatarUpload,
    })
    apiMocks.removePlatformAvatar.mockReturnValue({
      send: apiMocks.sendAvatarRemoval,
    })
    apiMocks.createFudabaCard.mockReturnValue({ send: apiMocks.sendCreate })
    apiMocks.updateFudabaCard.mockReturnValue({ send: apiMocks.sendUpdate })
    apiMocks.replaceFudabaCardMedia.mockReturnValue({
      send: apiMocks.sendMediaReplace,
    })
    apiMocks.deleteFudabaCard.mockReturnValue({ send: apiMocks.sendDelete })

    apiMocks.sendProfile.mockResolvedValue({
      success: true,
      account: { id: "platform-1", status: "active" },
      capabilities: { fudabaWrite: true },
      profile,
    })
    apiMocks.sendSeries.mockResolvedValue({ items: [series] })
    apiMocks.sendCatalog.mockResolvedValue({
      status: "success",
      agencies: [
        {
          id: 1,
          code: "765",
          name: "765PRO",
          color: "#f34f6d",
          bannerTitle: "765PRO",
          iconUrl: null,
          idolCount: 1,
          entryCount: 1,
          imageTransform: {
            fit: "cover",
            focalX: 0.5,
            focalY: 0.5,
            zoom: 1,
            rotation: 0,
          },
        },
      ],
      searchEntries: [
        {
          id: 1,
          name: "天海春香",
          agencyId: 1,
          agencyCode: "765",
          agencyName: "765PRO",
          agencyColor: "#f34f6d",
          entryKind: "idol",
          entrySubtype: null,
        },
      ],
      selection: null,
    })
    apiMocks.sendEnvelopes.mockResolvedValue({ items: [] })
    apiMocks.sendCards.mockResolvedValue({ items: [card] })
    apiMocks.sendCard.mockResolvedValue({ card })
    apiMocks.sendProfileUpdate.mockResolvedValue({
      success: true,
      profile: { ...profile, displayName: "更新后的制作人", updatedAt: 11 },
    })
    cropMocks.cropAvatarImage.mockImplementation(
      async (source: File) =>
        new File(["cropped"], `cropped-${source.name}`, { type: "image/webp" })
    )
    apiMocks.sendAvatarUpload.mockResolvedValue({
      success: true,
      profile: {
        ...profile,
        avatarUrl: "https://public-media.example.test/platform/avatars/11.webp",
        updatedAt: 11,
      },
    })
    apiMocks.sendAvatarRemoval.mockResolvedValue({
      success: true,
      profile: { ...profile, avatarUrl: null, updatedAt: 11 },
    })
    apiMocks.sendUpdate.mockResolvedValue({
      success: true,
      card: { ...card, producerName: "更新后的名片", revision: 4 },
    })
    apiMocks.sendMediaReplace.mockResolvedValue({
      success: true,
      card: { ...card, revision: 4 },
    })
    apiMocks.sendCreate.mockResolvedValue({
      success: true,
      card: { ...card, id: "card-new", revision: 0 },
    })
    apiMocks.sendDelete.mockResolvedValue({ success: true, revision: 4 })
  })

  it("does not open a card dialog in an inactive personal section", async () => {
    renderAccountSection("profile?card=card-1")
    await screen.findByRole("textbox", { name: "显示名称" })
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
  })

  it("restores the owned selection on a document remount from its query", async () => {
    const user = userEvent.setup()
    const view = renderAccountSection("namecards")
    await user.click(
      await screen.findByRole("button", { name: /周末交换名片/ })
    )
    await screen.findByRole("dialog")
    view.unmount()
    renderAccountSection("namecards?card=card-1&keep=yes")
    await screen.findByRole("dialog")
    expect(screen.getByRole("textbox", { name: "制作人名称" })).toHaveValue(
      card.producerName
    )
  })

  it("asks before a manual refresh drops an unsaved namecard draft", async () => {
    const user = userEvent.setup()
    // 已发布才有复选框；这个 fixture 默认还是草稿。
    apiMocks.sendCards.mockResolvedValue({
      items: [{ ...card, publicationStatus: "published" }],
    })
    render(
      <MemoryRouter initialEntries={["/account/me?section=namecards"]}>
        <Routes>
          <Route path="/account/me/:section?" element={<WorkspaceRoute />} />
        </Routes>
      </MemoryRouter>
    )

    await user.click(await screen.findByRole("button", { name: "编辑模式" }))
    // 移动端批量区默认折叠（用户口径）：先展开，才按得到批量按钮。
    await user.click(screen.getByRole("button", { name: "批量操作" }))
    await user.click(screen.getByRole("checkbox", { name: /周末交换名片/ }))
    await user.click(screen.getByRole("button", { name: "隐藏" }))

    // 手动刷新会把 CardManager 整个卸掉：有脏草稿时先确认。
    expect(apiMocks.sendCards).toHaveBeenCalledTimes(1)
    await user.click(screen.getByRole("button", { name: "刷新个人档案" }))

    const dialog = await screen.findByRole("alertdialog", {
      name: "放弃未保存的名片改动并刷新？",
    })
    await user.click(within(dialog).getByRole("button", { name: "继续编辑" }))

    // 取消就是真的不加载：草稿与列表都还在。
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull())
    expect(apiMocks.sendCards).toHaveBeenCalledTimes(1)
    expect(screen.getByRole("button", { name: "保存" })).toBeEnabled()

    await user.click(screen.getByRole("button", { name: "刷新个人档案" }))
    await user.click(
      within(
        await screen.findByRole("alertdialog", {
          name: "放弃未保存的名片改动并刷新？",
        })
      ).getByRole("button", { name: "放弃并刷新" })
    )

    await waitFor(() => expect(apiMocks.sendCards).toHaveBeenCalledTimes(2))
  })

  it("opens a card addressed by its wall number instead of the internal id", async () => {
    apiMocks.sendCards.mockResolvedValue({
      items: [{ ...card, cardNumber: 793 }],
    })
    renderAccountSection("namecards?card=793")
    await screen.findByRole("dialog", { name: "名片详情与编辑" })
    expect(screen.getByRole("textbox", { name: "制作人名称" })).toHaveValue(
      card.producerName
    )
  })

  it("synchronizes close, explicit navigation, rows and history with owned cards", async () => {
    const user = userEvent.setup()
    apiMocks.sendCards.mockResolvedValue({
      items: [card, { ...card, id: "card-2", producerName: "Second Card" }],
    })
    render(
      <MemoryRouter
        initialEntries={["/account/me/namecards?card=card-1&keep=yes"]}
      >
        <Routes>
          <Route
            path="/account/me/:section"
            element={<CardNavigationHarness />}
          />
        </Routes>
      </MemoryRouter>
    )
    await screen.findByRole("dialog", { name: "名片详情与编辑" })
    await user.keyboard("{Escape}")
    expect(screen.getByLabelText("current-url")).toHaveTextContent("?keep=yes")
    await user.click(screen.getByRole("link", { name: "open B" }))
    await screen.findByRole("dialog", { name: "名片详情与编辑" })
    expect(screen.getByRole("textbox", { name: "制作人名称" })).toHaveValue(
      "Second Card"
    )
    await user.keyboard("{Escape}")
    await user.click(screen.getByRole("link", { name: "open A" }))
    await screen.findByRole("dialog")
    await user.keyboard("{Escape}")
    await user.click(screen.getByRole("button", { name: /Second Card/ }))
    expect(screen.getByLabelText("current-url")).toHaveTextContent(
      "card=card-2"
    )
    await user.keyboard("{Escape}")
    await user.click(screen.getByRole("button", { name: "back" }))
    await screen.findByRole("dialog")
    await act(async () =>
      screen.getByRole("button", { name: "forward", hidden: true }).click()
    )
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    )
    await user.click(screen.getByRole("button", { name: "back" }))
    await screen.findByRole("dialog")
    await user.keyboard("{Escape}")
    await user.click(screen.getByRole("button", { name: "back" }))
    await screen.findByRole("dialog")
    await user.keyboard("{Escape}")
    await user.click(screen.getByRole("link", { name: "unowned" }))
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    )
  }, 20_000)

  it("saves profile and card metadata with their current versions", async () => {
    const user = userEvent.setup()
    renderPage()

    expect(
      await screen.findByRole("heading", { name: "个人档案" })
    ).toBeVisible()
    expect(
      screen.queryByRole("textbox", { name: "制作人名称" })
    ).not.toBeInTheDocument()

    const profileName = screen.getByRole("textbox", { name: "显示名称" })
    await user.clear(profileName)
    await user.type(profileName, "更新后的制作人")
    await user.click(screen.getByRole("button", { name: "保存资料" }))

    await waitFor(() => {
      expect(apiMocks.updatePlatformProfile).toHaveBeenCalledWith({
        displayName: "更新后的制作人",
        homeCity: "上海",
        bio: "周末交换",
        pageSlug: null,
        expectedUpdatedAt: 10,
      })
    })
    expect(await screen.findByText("制作人资料已保存。")).toBeVisible()

    await user.click(screen.getByRole("link", { name: "名片管理" }))
    await user.click(
      await screen.findByRole("button", { name: /周末交换名片/ })
    )
    // 编辑器标题区也带状态徽标：清单与标题区各出现一次。
    expect(screen.getAllByText("草稿")).toHaveLength(2)
    expect(
      screen.queryByRole("textbox", { name: "显示名称" })
    ).not.toBeInTheDocument()

    const cardName = screen.getByRole("textbox", { name: "制作人名称" })
    await user.clear(cardName)
    await user.type(cardName, "更新后的名片")
    await user.click(screen.getByRole("button", { name: "保存并提交" }))

    await waitFor(() => {
      expect(apiMocks.updateFudabaCard).toHaveBeenCalledWith(
        "card-1",
        expect.objectContaining({
          producerName: "更新后的名片",
          expectedRevision: 3,
        })
      )
    })
    expect(await screen.findByText("名片资料已保存。")).toBeVisible()
  })

  it.each([
    ["Web workspace", renderPage],
    ["App profile section", renderAccountSection],
  ])(
    "propagates an uploaded avatar and its revision through the %s",
    async (_label, renderProfilePage) => {
      const user = userEvent.setup()
      renderProfilePage()

      await screen.findByRole("heading", { name: "个人资料" })
      await user.upload(
        screen.getByLabelText("头像"),
        new File(["avatar"], "avatar.png", { type: "image/png" })
      )
      await user.click(
        await screen.findByRole("button", { name: "使用此头像" })
      )
      await user.click(screen.getByRole("button", { name: "保存头像" }))

      const savedProfile = {
        ...profile,
        avatarUrl: "https://public-media.example.test/platform/avatars/11.webp",
        updatedAt: 11,
      }
      await waitFor(() => {
        expect(sessionMocks.acceptProfile).toHaveBeenCalledWith(
          "platform-1",
          savedProfile
        )
      })
      expect(screen.getByRole("button", { name: "移除头像" })).toBeVisible()

      const profileName = screen.getByRole("textbox", { name: "显示名称" })
      await user.clear(profileName)
      await user.type(profileName, "更新后的制作人")
      await user.click(screen.getByRole("button", { name: "保存资料" }))
      await waitFor(() => {
        expect(apiMocks.updatePlatformProfile).toHaveBeenCalledWith(
          expect.objectContaining({ expectedUpdatedAt: 11 })
        )
      })
    }
  )

  it("propagates avatar removal and its revision to local and session state", async () => {
    const profileWithAvatar = {
      ...profile,
      avatarUrl: "https://public-media.example.test/platform/avatars/10.webp",
    }
    apiMocks.sendProfile.mockResolvedValue({
      success: true,
      account: { id: "platform-1", status: "active" },
      capabilities: { fudabaWrite: true },
      profile: profileWithAvatar,
    })
    const user = userEvent.setup()
    renderPage()

    await user.click(await screen.findByRole("button", { name: "移除头像" }))
    expect(
      screen.getByRole("heading", { name: "移除当前头像？" })
    ).toBeVisible()
    await user.click(screen.getByRole("button", { name: "确认移除" }))

    const savedProfile = { ...profile, avatarUrl: null, updatedAt: 11 }
    await waitFor(() => {
      expect(apiMocks.removePlatformAvatar).toHaveBeenCalledWith(10)
      expect(sessionMocks.acceptProfile).toHaveBeenCalledWith(
        "platform-1",
        savedProfile
      )
    })
    expect(
      screen.queryByRole("button", { name: "移除头像" })
    ).not.toBeInTheDocument()

    const profileName = screen.getByRole("textbox", { name: "显示名称" })
    await user.clear(profileName)
    await user.type(profileName, "移除头像后的制作人")
    await user.click(screen.getByRole("button", { name: "保存资料" }))
    await waitFor(() => {
      expect(apiMocks.updatePlatformProfile).toHaveBeenCalledWith(
        expect.objectContaining({ expectedUpdatedAt: 11 })
      )
    })
  })

  it("keeps a failed avatar upload out of local and session state", async () => {
    apiMocks.sendAvatarUpload.mockRejectedValue(new Error("upload failed"))
    const user = userEvent.setup()
    renderPage()

    await screen.findByRole("heading", { name: "个人资料" })
    await user.upload(
      screen.getByLabelText("头像"),
      new File(["avatar"], "avatar.png", { type: "image/png" })
    )
    await user.click(await screen.findByRole("button", { name: "使用此头像" }))
    await user.click(screen.getByRole("button", { name: "保存头像" }))

    expect(await screen.findByText(/头像上传失败/)).toBeVisible()
    expect(sessionMocks.acceptProfile).not.toHaveBeenCalled()
    expect(
      screen.queryByRole("button", { name: "移除头像" })
    ).not.toBeInTheDocument()
  })

  it("suppresses a mutation failure after its workspace generation expires", async () => {
    const staleSave = deferred<never>()
    apiMocks.sendProfileUpdate.mockReset().mockReturnValue(staleSave.promise)
    let operationCurrent = true
    const onWriteClosed = vi.fn()
    const user = userEvent.setup()
    render(
      <MemoryRouter>
        <ProfileEditor
          profile={profile}
          readOnly={false}
          readOnlyReason={null}
          onSaved={() => true}
          onReload={vi.fn()}
          isOperationCurrent={() => operationCurrent}
          onWriteClosed={onWriteClosed}
        />
      </MemoryRouter>
    )

    await user.click(screen.getByRole("button", { name: "保存资料" }))
    await waitFor(() =>
      expect(apiMocks.sendProfileUpdate).toHaveBeenCalledOnce()
    )
    operationCurrent = false
    await act(async () => {
      staleSave.reject(
        new ApiError("Not Found", {
          kind: "http",
          status: 404,
          payload: "Not Found",
        })
      )
      await Promise.resolve()
    })

    expect(onWriteClosed).not.toHaveBeenCalled()
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
  })

  it("preserves conflict feedback when a stale reload fails", async () => {
    const staleReload = deferred<PlatformProfile>()
    apiMocks.sendProfileUpdate.mockReset().mockRejectedValueOnce(
      new ApiError("资料版本冲突", {
        kind: "http",
        status: 409,
        code: "PLATFORM_PROFILE_CONFLICT",
        payload: { updatedAt: 11 },
      })
    )
    let operationCurrent = true
    const user = userEvent.setup()
    render(
      <MemoryRouter>
        <ProfileEditor
          profile={profile}
          readOnly={false}
          readOnlyReason={null}
          onSaved={() => true}
          onReload={() => staleReload.promise}
          isOperationCurrent={() => operationCurrent}
          onWriteClosed={vi.fn()}
        />
      </MemoryRouter>
    )

    await user.click(screen.getByRole("button", { name: "保存资料" }))
    await user.click(
      await screen.findByRole("button", { name: "载入最新资料" })
    )
    operationCurrent = false
    await act(async () => {
      staleReload.reject(new Error("stale reload failed"))
      await Promise.resolve()
    })

    expect(screen.getByText("资料版本冲突")).toBeVisible()
    expect(screen.queryByText("stale reload failed")).not.toBeInTheDocument()
  })

  it("ignores an avatar upload that completes after the account changes", async () => {
    const avatarUpload = deferred<{
      success: true
      profile: typeof profile
    }>()
    const nextWorkspace = deferred<{
      success: true
      account: { id: string; status: "active" }
      capabilities: { fudabaWrite: true }
      profile: typeof profile
    }>()
    apiMocks.sendProfile
      .mockReset()
      .mockResolvedValueOnce({
        success: true,
        account: { id: "platform-1", status: "active" },
        capabilities: { fudabaWrite: true },
        profile,
      })
      .mockReturnValueOnce(nextWorkspace.promise)
    apiMocks.sendAvatarUpload.mockReset().mockReturnValue(avatarUpload.promise)

    const user = userEvent.setup()
    const view = renderPage()
    await screen.findByRole("heading", { name: "个人资料" })
    await user.upload(
      screen.getByLabelText("头像"),
      new File(["avatar"], "avatar.png", { type: "image/png" })
    )
    await user.click(await screen.findByRole("button", { name: "使用此头像" }))
    await user.click(screen.getByRole("button", { name: "保存头像" }))
    await waitFor(() =>
      expect(apiMocks.sendAvatarUpload).toHaveBeenCalledOnce()
    )
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "保存资料" })).toBeDisabled()
    )

    sessionMocks.usePlatformSession.mockReturnValue(
      authenticatedSession("authenticated", "platform-2")
    )
    view.rerender(pageTree())
    await waitFor(() => expect(apiMocks.sendProfile).toHaveBeenCalledTimes(2))

    await act(async () => {
      avatarUpload.resolve({
        success: true,
        profile: {
          ...profile,
          avatarUrl:
            "https://public-media.example.test/platform/avatars/11.webp",
          updatedAt: 11,
        },
      })
      await avatarUpload.promise
    })
    expect(sessionMocks.acceptProfile).not.toHaveBeenCalled()

    const nextProfile = {
      ...profile,
      displayName: "千早P",
      homeCity: "东京",
      updatedAt: 20,
    }
    await act(async () => {
      nextWorkspace.resolve({
        success: true,
        account: { id: "platform-2", status: "active" },
        capabilities: { fudabaWrite: true },
        profile: nextProfile,
      })
      await nextWorkspace.promise
    })
    expect(await screen.findByDisplayValue("千早P")).toBeVisible()
    expect(
      screen.queryByRole("button", { name: "移除头像" })
    ).not.toBeInTheDocument()
  })

  it("ignores a profile reload that completes after the account changes", async () => {
    const staleReload = deferred<{
      success: true
      account: { id: string; status: "active" }
      capabilities: { fudabaWrite: true }
      profile: typeof profile
    }>()
    const nextWorkspace = deferred<{
      success: true
      account: { id: string; status: "active" }
      capabilities: { fudabaWrite: true }
      profile: typeof profile
    }>()
    apiMocks.sendProfile
      .mockReset()
      .mockResolvedValueOnce({
        success: true,
        account: { id: "platform-1", status: "active" },
        capabilities: { fudabaWrite: true },
        profile,
      })
      .mockReturnValueOnce(staleReload.promise)
      .mockReturnValueOnce(nextWorkspace.promise)
    apiMocks.sendProfileUpdate.mockRejectedValueOnce(
      new ApiError("资料版本冲突", {
        kind: "http",
        status: 409,
        code: "PLATFORM_PROFILE_CONFLICT",
        payload: { updatedAt: 11 },
      })
    )

    const user = userEvent.setup()
    const view = renderPage()
    await screen.findByRole("heading", { name: "个人资料" })
    await user.click(screen.getByRole("button", { name: "保存资料" }))
    await user.click(
      await screen.findByRole("button", { name: "载入最新资料" })
    )
    await waitFor(() => expect(apiMocks.sendProfile).toHaveBeenCalledTimes(2))

    sessionMocks.usePlatformSession.mockReturnValue(
      authenticatedSession("authenticated", "platform-2")
    )
    view.rerender(pageTree())
    await waitFor(() => expect(apiMocks.sendProfile).toHaveBeenCalledTimes(3))

    const nextProfile = {
      ...profile,
      displayName: "千早P",
      homeCity: "东京",
      updatedAt: 20,
    }
    await act(async () => {
      nextWorkspace.resolve({
        success: true,
        account: { id: "platform-2", status: "active" },
        capabilities: { fudabaWrite: true },
        profile: nextProfile,
      })
      await nextWorkspace.promise
    })
    expect(await screen.findByDisplayValue("千早P")).toBeVisible()

    await act(async () => {
      staleReload.resolve({
        success: true,
        account: { id: "platform-1", status: "active" },
        capabilities: { fudabaWrite: true },
        profile: { ...profile, displayName: "迟到的春香P", updatedAt: 11 },
      })
      await staleReload.promise
    })
    expect(screen.getByDisplayValue("千早P")).toBeVisible()
    expect(screen.queryByDisplayValue("迟到的春香P")).not.toBeInTheDocument()
  })

  it("preserves card input and offers reload after a revision conflict", async () => {
    apiMocks.sendUpdate.mockRejectedValue(
      new ApiError("名片版本冲突", {
        kind: "http",
        status: 409,
        code: "FUDABA_CARD_CONFLICT",
        payload: { revision: 4 },
      })
    )
    const user = userEvent.setup()
    renderPage()

    await user.click(await screen.findByRole("link", { name: "名片管理" }))
    await user.click(
      await screen.findByRole("button", { name: /周末交换名片/ })
    )
    const cardName = await screen.findByRole("textbox", { name: "制作人名称" })
    await user.clear(cardName)
    await user.type(cardName, "仍需保留的输入")
    await user.click(screen.getByRole("button", { name: "保存并提交" }))

    expect(await screen.findByText("名片版本冲突")).toBeVisible()
    expect(cardName).toHaveValue("仍需保留的输入")
    expect(screen.getByRole("button", { name: "载入最新名片" })).toBeVisible()
  })

  it("locks the artwork rotation while the card save is in flight", async () => {
    apiMocks.sendUpdate.mockReturnValue(new Promise(() => {}))
    const user = userEvent.setup()
    renderPage()

    await user.click(await screen.findByRole("link", { name: "名片管理" }))
    await user.click(
      await screen.findByRole("button", { name: /周末交换名片/ })
    )
    const rotate = await screen.findByRole("button", {
      name: "向左旋转 90 度",
    })
    expect(rotate).toBeEnabled()

    await user.click(screen.getByRole("button", { name: "保存并提交" }))

    // 提交后窗口刷新期间画布不能再改：按钮要跟着保存态一起禁用。
    await waitFor(() => expect(rotate).toBeDisabled())
  })

  it("replaces the ordered artwork set and keeps local changes until save", async () => {
    stubArtworkSizes()
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole("link", { name: "名片管理" }))
    await user.click(
      await screen.findByRole("button", { name: /周末交换名片/ })
    )

    expect(
      await screen.findByRole("button", { name: "第 1 张（正面）" })
    ).toBeVisible()
    expect(
      screen.getByRole("button", { name: "第 2 张（背面）" })
    ).toBeVisible()

    await user.click(screen.getByRole("button", { name: "第 2 张（背面）" }))
    await user.click(screen.getByRole("button", { name: "更换" }))
    await user.upload(
      screen.getByLabelText("选择名片图片"),
      new File(["back"], "back-next.png", { type: "image/png" })
    )
    // Choosing a page only touches the local slot list; nothing is written yet.
    expect(apiMocks.replaceFudabaCardMedia).not.toHaveBeenCalled()

    apiMocks.sendMediaReplace.mockRejectedValueOnce(
      new ApiError("名片版本冲突", {
        kind: "http",
        status: 409,
        code: "FUDABA_CARD_CONFLICT",
        payload: { revision: 4 },
      })
    )
    await user.click(screen.getByRole("button", { name: "保存并提交" }))

    expect(
      await screen.findByText(
        "名片已在其他窗口更新。当前输入仍保留，请载入最新版本后再继续。"
      )
    ).toBeVisible()
    expect(apiMocks.replaceFudabaCardMedia).toHaveBeenCalledWith(
      card.id,
      {
        images: [expect.objectContaining({ name: "back-next.png" })],
        order: ["#0", "@0"],
      },
      card.revision
    )
    expect(apiMocks.updateFudabaCard).not.toHaveBeenCalled()

    apiMocks.sendCard.mockResolvedValueOnce({ card: { ...card, revision: 4 } })
    apiMocks.sendMediaReplace.mockResolvedValueOnce({
      success: true,
      card: { ...card, revision: 5 },
    })
    await user.click(screen.getByRole("button", { name: "载入最新名片" }))
    expect(await screen.findByText("已载入最新名片版本。")).toBeVisible()

    await user.click(screen.getByRole("button", { name: "保存并提交" }))

    await waitFor(() =>
      expect(apiMocks.replaceFudabaCardMedia).toHaveBeenLastCalledWith(
        card.id,
        {
          images: [expect.objectContaining({ name: "back-next.png" })],
          order: ["#0", "@0"],
        },
        4
      )
    )
    // The retry resends the same local file instead of re-reading the input.
    expect(apiMocks.replaceFudabaCardMedia.mock.calls[1][1].images[0]).toBe(
      apiMocks.replaceFudabaCardMedia.mock.calls[0][1].images[0]
    )
    await waitFor(() =>
      expect(apiMocks.updateFudabaCard).toHaveBeenCalledWith(
        card.id,
        expect.objectContaining({ expectedRevision: 5 })
      )
    )
    expect(await screen.findByText("名片资料已保存。")).toBeVisible()
  })

  it("reports a withdrawn resubmission instead of a plain save", async () => {
    stubArtworkSizes()
    const user = userEvent.setup()
    const awaiting = {
      ...card,
      publicationStatus: "published" as const,
      reviewStatus: "pending" as const,
    }
    apiMocks.sendCards.mockResolvedValue({ items: [awaiting] })
    apiMocks.sendCard.mockResolvedValue({ card: awaiting })
    renderPage()
    await user.click(await screen.findByRole("link", { name: "名片管理" }))
    await user.click(
      await screen.findByRole("button", { name: /周末交换名片/ })
    )

    // The card waits for a reviewer; saving it unchanged withdraws that
    // revision, so the owner must not read "saved" and expect a review.
    apiMocks.sendCard.mockResolvedValueOnce({
      card: {
        ...awaiting,
        reviewStatus: null,
        revision: awaiting.revision + 1,
      },
    })
    await user.click(await screen.findByRole("button", { name: "保存并提交" }))

    expect(
      await screen.findByText(
        "本次提交与原版本一致，已撤回，已通过的版本继续展示。"
      )
    ).toBeVisible()
  })

  it("creates a card from the empty state and deletes it through confirmation", async () => {
    stubArtworkSizes()
    apiMocks.sendCards.mockResolvedValue({ items: [] })
    const createdCard = { ...card, id: "card-new", revision: 0 }
    apiMocks.sendCreate.mockResolvedValue({ success: true, card: createdCard })
    const user = userEvent.setup()
    renderPage()

    await user.click(await screen.findByRole("link", { name: "名片管理" }))
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    await user.click(screen.getAllByRole("button", { name: "新建名片" })[0])
    const cardName = await screen.findByRole("textbox", { name: "制作人名称" })
    await user.clear(cardName)
    await user.type(cardName, "新交换名片")
    await user.click(await screen.findByRole("checkbox", { name: /天海春香/ }))

    // The first page is the front, the last is the back, the rest are middles.
    await user.upload(screen.getByLabelText("选择名片图片"), [
      new File(["front"], "front.png", { type: "image/png" }),
      new File(["middle"], "middle.png", { type: "image/png" }),
      new File(["back"], "back.png", { type: "image/png" }),
    ])
    expect(
      screen.getByRole("button", { name: "第 2 张（中间页 1）" })
    ).toBeVisible()
    await user.click(screen.getByRole("button", { name: "保存并提交" }))

    await waitFor(() => {
      expect(apiMocks.createFudabaCard).toHaveBeenCalledWith(
        expect.objectContaining({
          producerName: "新交换名片",
          seriesCodes: ["765"],
          favoriteCharacterIds: [1],
          front: expect.objectContaining({ name: "front.png" }),
          back: expect.objectContaining({ name: "back.png" }),
          images: [expect.objectContaining({ name: "middle.png" })],
        })
      )
    })
    expect(await screen.findByText("周末交换名片")).toBeVisible()

    await user.click(screen.getByRole("button", { name: "删除名片" }))
    expect(
      screen.getByRole("heading", { name: "删除这张名片？" })
    ).toBeVisible()
    await user.click(screen.getByRole("button", { name: "确认删除" }))

    await waitFor(() => {
      expect(apiMocks.deleteFudabaCard).toHaveBeenCalledWith("card-new", 0)
    })
    expect(await screen.findByText("还没有名片")).toBeVisible()
  })

  it("does not let a late creation hijack a later existing-card selection", async () => {
    stubArtworkSizes()
    apiMocks.sendCards.mockResolvedValue({ items: [card] })
    const createdCard = {
      ...card,
      id: "card-new",
      producerName: "Late B",
      revision: 0,
    }
    let resolveCreate!: (value: {
      success: boolean
      card: typeof createdCard
    }) => void
    apiMocks.sendCreate.mockReturnValue(
      new Promise((resolve) => {
        resolveCreate = resolve
      })
    )
    const user = userEvent.setup()
    renderPage()

    await user.click(await screen.findByRole("link", { name: "名片管理" }))
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    await user.click(screen.getAllByRole("button", { name: "新建名片" })[0])
    const cardName = await screen.findByRole("textbox", { name: "制作人名称" })
    await user.clear(cardName)
    await user.type(cardName, "新交换名片")
    await user.click(await screen.findByRole("checkbox", { name: /天海春香/ }))
    await user.upload(screen.getByLabelText("选择名片图片"), [
      new File(["front"], "front.png", { type: "image/png" }),
      new File(["back"], "back.png", { type: "image/png" }),
    ])
    await user.click(screen.getByRole("button", { name: "保存并提交" }))

    await user.keyboard("{Escape}")
    await user.click(screen.getByRole("button", { name: /周末交换名片/ }))
    await screen.findByRole("textbox", { name: "制作人名称" })
    await act(async () => resolveCreate({ success: true, card: createdCard }))
    expect(screen.getByRole("textbox", { name: "制作人名称" })).toHaveValue(
      card.producerName
    )
  })

  it("keeps restricted and rollout-closed workspaces readable but disabled", async () => {
    sessionMocks.usePlatformSession.mockReturnValue(
      authenticatedSession("restricted")
    )
    apiMocks.sendProfile.mockResolvedValue({
      success: true,
      account: { id: "platform-1", status: "restricted" },
      capabilities: { fudabaWrite: false },
      profile,
    })
    const user = userEvent.setup()
    renderPage()

    expect(await screen.findByText("帐号受限")).toBeVisible()
    expect(screen.getByRole("textbox", { name: "显示名称" })).toBeDisabled()
    await user.click(screen.getByRole("link", { name: "名片管理" }))
    await user.click(
      await screen.findByRole("button", { name: /周末交换名片/ })
    )
    expect(screen.getByRole("textbox", { name: "制作人名称" })).toBeDisabled()
    expect(
      screen.getByRole("button", { name: "新建名片", hidden: true })
    ).toBeDisabled()
    expect(screen.getByText("周末交换名片")).toBeVisible()
  })

  it("keeps profile editing open while the exchange rollout switch is closed", async () => {
    apiMocks.sendProfile.mockResolvedValue({
      success: true,
      account: { id: "platform-1", status: "active" },
      capabilities: { fudabaWrite: false },
      profile,
    })
    const user = userEvent.setup()
    renderPage()

    expect(
      await screen.findByRole("textbox", { name: "显示名称" })
    ).toBeEnabled()
    expect(screen.getByRole("button", { name: "保存资料" })).toBeEnabled()
    expect(screen.queryByText("编辑暂未开放")).not.toBeInTheDocument()

    await user.click(screen.getByRole("link", { name: "名片管理" }))
    await user.click(
      await screen.findByRole("button", { name: /周末交换名片/ })
    )
    expect(screen.getByText("编辑暂未开放")).toBeVisible()
    expect(
      screen.getByRole("button", { name: "新建名片", hidden: true })
    ).toBeDisabled()
  })

  it.each(["namecards", "collection", "offices", "inbox"])(
    "renders the %s App section while the other panels stay hidden",
    async (section) => {
      renderAccountSection(section)

      await waitFor(() =>
        expect(
          document.getElementById(`profile-workspace-section-${section}`)
        ).not.toHaveAttribute("hidden")
      )
      for (const other of [
        "profile",
        "namecards",
        "collection",
        "offices",
        "inbox",
      ]) {
        if (other === section) continue
        expect(
          document.getElementById(`profile-workspace-section-${other}`)
        ).toHaveAttribute("hidden")
      }
    }
  )

  it("uses a single App section without the legacy workspace header or tab grid", async () => {
    renderAccountSection()

    expect(
      await screen.findByRole("heading", { name: "个人资料" })
    ).toBeVisible()
    expect(
      screen.queryByRole("navigation", { name: "个人档案菜单" })
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole("link", { name: "名片交换事务所" })
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole("button", { name: "刷新个人档案" })
    ).not.toBeInTheDocument()
  })

  it("does not probe owner APIs for an anonymous visitor", () => {
    sessionMocks.usePlatformSession.mockReturnValue({
      status: "anonymous",
      session: null,
      error: null,
      acceptProfile: sessionMocks.acceptProfile,
      reload: sessionMocks.reload,
      logout: vi.fn(),
    })
    renderPage()

    expect(screen.getByText("请先登录平台帐号")).toBeVisible()
    expect(apiMocks.getPlatformProfile).not.toHaveBeenCalled()
    expect(apiMocks.getFudabaOwnerCards).not.toHaveBeenCalled()
  })

  it("edits an owned card inside a map management dialog and returns to context", async () => {
    const user = userEvent.setup()
    render(
      <MemoryRouter>
        <p>保留的地图上下文</p>
        <ExchangeManagementDialog section="namecards" cardId={card.id} />
      </MemoryRouter>
    )
    expect(apiMocks.getFudabaOwnerCards).not.toHaveBeenCalled()
    await user.click(screen.getByRole("button", { name: "管理我的名片" }))
    const title = await screen.findByRole("textbox", { name: "制作人名称" })
    await user.clear(title)
    await user.type(title, "地图中修改的名片")
    await user.click(screen.getByRole("button", { name: "保存并提交" }))
    await waitFor(() =>
      expect(apiMocks.updateFudabaCard).toHaveBeenCalledWith(
        card.id,
        expect.objectContaining({
          producerName: "地图中修改的名片",
          expectedRevision: card.revision,
        })
      )
    )
    expect(await screen.findByText("名片资料已保存。")).toBeVisible()
    expect(
      screen.getByRole("link", { name: "打开完整管理页面" })
    ).toHaveAttribute("href", `/account/me/namecards?card=${card.id}`)
    expect(screen.queryByRole("main")).not.toBeInTheDocument()
    await user.keyboard("{Escape}")
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    )
    expect(screen.getByText("保留的地图上下文")).toBeVisible()
  })

  it("keeps contextual card editing read-only for restricted accounts", async () => {
    sessionMocks.usePlatformSession.mockReturnValue({
      ...authenticatedSession(),
      status: "restricted",
    })
    const user = userEvent.setup()
    render(
      <MemoryRouter>
        <ExchangeManagementDialog section="namecards" cardId={card.id} />
      </MemoryRouter>
    )
    await user.click(screen.getByRole("button", { name: "管理我的名片" }))
    expect(
      await screen.findByRole("textbox", { name: "制作人名称" })
    ).toBeDisabled()
    expect(screen.getByRole("button", { name: "保存并提交" })).toBeDisabled()
    expect(screen.getByRole("button", { name: "更换" })).toBeDisabled()
    expect(apiMocks.replaceFudabaCardMedia).not.toHaveBeenCalled()
    expect(apiMocks.updateFudabaCard).not.toHaveBeenCalled()
  })

  it("keeps the page scroll position while the card editor is opened, switched and closed", async () => {
    // 打开编辑器只是在同一条路径上改 `?card=`。react-router 的 <ScrollRestoration>
    // 会把它当成一次导航，用 window.scrollTo(0, 0) 把窗口拉回顶部；这条用例把
    // 「选择名片后页面停在原地」钉在真实的滚动复位实现上（root-layout 也挂着它）。
    const secondCard = {
      ...card,
      id: "card-2",
      cardNumber: 2,
      producerName: "夏日交换名片",
    }
    apiMocks.sendCards.mockResolvedValue({ items: [card, secondCard] })
    apiMocks.sendCard.mockImplementation(async (cardId: string) => ({
      card: cardId === "card-2" ? secondCard : card,
    }))

    let position = 0
    vi.spyOn(window, "scrollY", "get").mockImplementation(() => position)
    vi.spyOn(window, "scrollTo").mockImplementation(
      (optionsOrX?: ScrollToOptions | number, y?: number) => {
        position =
          typeof optionsOrX === "number"
            ? (y ?? 0)
            : (optionsOrX?.top ?? position)
      }
    )

    const router = createMemoryRouter(
      [
        {
          path: "/account/me/:section?",
          element: (
            <>
              <ScrollRestoration />
              <WorkspaceRoute />
            </>
          ),
        },
      ],
      { initialEntries: ["/account/me/namecards"] }
    )
    render(<RouterProvider router={router} />)

    const firstCard = await screen.findByRole("button", {
      name: /周末交换名片/,
    })
    // 用户已经滚到清单中部才点开名片。
    position = 640

    const user = userEvent.setup()
    await user.click(firstCard)
    expect(
      await screen.findByRole("dialog", { name: "名片详情与编辑" })
    ).toBeVisible()
    expect(position).toBe(640)

    await user.keyboard("{Escape}")
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    )
    expect(position).toBe(640)

    await user.click(screen.getByRole("button", { name: /夏日交换名片/ }))
    expect(
      await screen.findByRole("dialog", { name: "名片详情与编辑" })
    ).toBeVisible()
    expect(position).toBe(640)

    await user.keyboard("{Escape}")
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    )
    expect(position).toBe(640)
  })
})
