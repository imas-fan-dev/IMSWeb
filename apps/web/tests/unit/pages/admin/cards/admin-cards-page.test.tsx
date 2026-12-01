import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"

import {
  installFetchMock,
  requestDetails,
} from "@/tests/unit/support/api-client"
import { clearCsrfCookie } from "@/tests/unit/support/auth-cookies"
import { renderPage } from "@/tests/unit/support/harness"
import AdminCardsPage from "~/pages/admin/cards"

const toasts = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))

vi.mock("sonner", () => ({ toast: toasts }))

function card(overrides: Record<string, unknown> = {}) {
  return {
    id: 793,
    status: "pending",
    revision: 5,
    producerName: "ZheiZhei",
    producerReading: null,
    origin: "exchange",
    ownerAccountId: null,
    ownerUid: null,
    lockReason: null,
    reviewStatus: null,
    reviewReason: null,
    pageCount: 2,
    ...overrides,
  }
}

function cardsBody(data: unknown[]) {
  return Response.json({
    success: true,
    data,
    pageInfo: {
      page: 1,
      pageSize: 10,
      total: data.length,
      totalPages: 1,
      hasNextPage: false,
    },
  })
}

function diffBody(overrides: Record<string, unknown> = {}) {
  return Response.json({
    id: 793,
    status: "locked",
    publicationStatus: "locked",
    reviewStatus: null,
    revision: 5,
    ownerAccountId: null,
    ownerUid: null,
    ownerDisplayName: null,
    lockReason: "违规内容",
    reviewReason: null,
    live: {
      producerName: "ZheiZhei",
      producerReading: null,
      groupName: null,
      isGroupCard: false,
      madeOn: null,
      bio: null,
      tradeNote: null,
      isOriginal: false,
      madeWithAi: false,
      visible: true,
      exchangeMode: "none",
      seriesCodes: [],
      credits: [],
      favoriteCharacters: [],
    },
    pending: null,
    ...overrides,
  })
}

function usersBody() {
  return Response.json({
    success: true,
    users: [
      {
        id: "account-1",
        status: "active",
        displayName: "Producer One",
        uid: 1,
        pageSlug: null,
        email: null,
        hasPassword: false,
        activeSessionCount: 0,
        lastLoginAt: null,
        createdAt: 1,
        updatedAt: 1,
      },
    ],
    pageInfo: {
      page: 1,
      pageSize: 6,
      total: 1,
      totalPages: 1,
      hasNextPage: false,
    },
  })
}

afterEach(() => {
  vi.clearAllMocks()
  clearCsrfCookie("backoffice")
})

describe("AdminCardsPage review reasons", () => {
  it("shows why a locked card was locked when its detail opens", async () => {
    installFetchMock(async (input) => {
      const url = new URL(String(input), "http://x")
      if (url.pathname.endsWith("/cards/793/diff")) return diffBody()
      return cardsBody([
        card({
          status: "locked",
          ownerAccountId: "account-1",
          ownerUid: 7,
          lockReason: "违规内容",
        }),
      ])
    })
    const user = userEvent.setup()

    renderPage(<AdminCardsPage />, { route: "/admin/cards" })
    await screen.findByText("名片队列")
    await user.click(
      screen.getByRole("button", { name: "查看名片 #793 的审核详情" })
    )

    expect(await screen.findByText("锁定理由")).toBeInTheDocument()
    expect(screen.getByText("违规内容")).toBeInTheDocument()
    expect(
      within(screen.getByRole("dialog")).getByRole("link", {
        name: /ZheiZhei/,
      })
    ).toHaveAttribute("href", "/user/7")
  })

  it("puts the wall owner mark after the producer name only for owned cards", async () => {
    installFetchMock(async () =>
      cardsBody([
        card({ ownerAccountId: "account-1", ownerUid: 7 }),
        card({ id: 794, ownerAccountId: null }),
      ])
    )

    renderPage(<AdminCardsPage />, { route: "/admin/cards" })

    await screen.findByText("名片队列")
    const ownedCard = document.querySelector('[data-namecard-id="793"]')
    const guestCard = document.querySelector('[data-namecard-id="794"]')
    expect(ownedCard).not.toBeNull()
    expect(guestCard).not.toBeNull()
    expect(
      within(ownedCard as HTMLElement).getByTitle("已绑定注册账号")
    ).toBeInTheDocument()
    expect(
      within(ownedCard as HTMLElement).getByRole("link", { name: "ZheiZhei" })
    ).toHaveAttribute("href", "/user/7")
    expect(
      within(guestCard as HTMLElement).queryByTitle("已绑定注册账号")
    ).toBeNull()
  })
})

describe("AdminCardsPage owner filter", () => {
  it("narrows the review queue by the owning account picked from the user search", async () => {
    const fetchMock = installFetchMock(async (input) => {
      const url = new URL(String(input), "http://x")
      if (url.pathname.endsWith("/platform/users")) return usersBody()
      return cardsBody([card()])
    })
    const listCalls = () =>
      fetchMock.mock.calls
        .map((call) => new URL(requestDetails(call).url, "http://x"))
        .filter((url) => url.pathname === "/api/admin/cards")
    const user = userEvent.setup()

    renderPage(<AdminCardsPage />, { route: "/admin/cards" })
    await screen.findByText("名片队列")

    // 控件落位：制作人名称 → 所属用户 → 审核状态。
    const [nameField, ownerField, statusField] = [
      "制作人名称",
      "所属用户",
      "审核状态",
    ].map((label) => screen.getByText(label))
    expect(nameField!.compareDocumentPosition(ownerField!)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    )
    expect(ownerField!.compareDocumentPosition(statusField!)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    )

    await user.type(screen.getByPlaceholderText("按昵称检索用户"), "Producer")
    await user.click(
      await screen.findByRole("button", { name: /Producer One/ })
    )

    await waitFor(() => {
      expect(listCalls().at(-1)!.searchParams.get("owner")).toBe("account-1")
    })
    expect(screen.getByText("Producer One")).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "取消所属用户筛选" }))
    await waitFor(() => {
      expect(listCalls().at(-1)!.searchParams.get("owner")).toBeNull()
    })
  })
})
