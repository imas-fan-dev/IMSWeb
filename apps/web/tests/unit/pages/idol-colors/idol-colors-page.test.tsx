import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { MemoryRouter } from "react-router"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { IdolColorsPage } from "~/pages/idol-colors/index"

const sendBirthdays = vi.hoisted(() => vi.fn())

vi.mock("~/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("~/lib/api")>()
  return {
    ...actual,
    getCatalogBirthdays: () => ({ send: sendBirthdays }),
  }
})

const sampleItems = [
  {
    characterId: 1,
    profileId: 101,
    projectId: 1,
    name: "天海春香",
    agency: "765PRO",
    color: "#e22b30",
    month: 4,
    day: 3,
    imageUrl: "/image/765PRO/%E5%A4%A9%E6%B5%B7%E6%98%A5%E9%A6%99/icon.webp",
    imageTransform: {
      fit: "cover" as const,
      focalX: 0.5,
      focalY: 0.5,
      zoom: 1,
      rotation: 0 as const,
    },
    story: { agency: "765", idol: "天海春香" },
  },
  {
    characterId: 2,
    profileId: 102,
    projectId: 1,
    name: "如月千早",
    agency: "765PRO",
    color: "#2743d2",
    month: 2,
    day: 25,
    story: { agency: "765", idol: "如月千早" },
  },
  {
    characterId: 3,
    profileId: 103,
    projectId: 3,
    name: "岛村卯月",
    agency: "灰姑娘女孩",
    color: "#f67599",
    month: 4,
    day: 24,
    story: { agency: "cg", idol: "岛村卯月" },
  },
  {
    characterId: 4,
    profileId: 104,
    projectId: 4,
    name: "春日未来",
    agency: "百万现场",
    color: "#ea5b76",
    month: 6,
    day: 28,
    story: null,
  },
]

function renderPage(initialEntry = "/idol-colors") {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <IdolColorsPage />
    </MemoryRouter>
  )
}

describe("IdolColorsPage", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    sendBirthdays.mockResolvedValue({
      success: true,
      items: sampleItems,
    })
  })

  it("supports character -> color lookup and exact HEX color -> character lookup without color picker", async () => {
    const user = userEvent.setup()
    renderPage()

    expect(await screen.findByText("天海春香")).toBeVisible()
    expect(screen.getByRole("img", { name: "天海春香" })).toHaveAttribute(
      "src",
      "/image/765PRO/%E5%A4%A9%E6%B5%B7%E6%98%A5%E9%A6%99/icon.webp"
    )
    expect(screen.queryByText("红色系")).not.toBeInTheDocument()
    expect(screen.queryByDisplayValue("#000000")).not.toBeInTheDocument()
    expect(
      document.querySelector('input[type="color"]')
    ).not.toBeInTheDocument()

    // Forward lookup by character name
    const nameInput = screen.getByPlaceholderText(/输入角色名/)
    await user.type(nameInput, "千早")
    expect(screen.getByText("如月千早")).toBeVisible()
    expect(screen.queryByText("天海春香")).not.toBeInTheDocument()
    await user.clear(nameInput)

    // Reverse lookup: default HEX exact match (without leading #)
    const hexInput = screen.getByPlaceholderText(/输入 6 位 HEX/)
    await user.type(hexInput, "e22b30")
    const grid = screen.getByTestId("idol-color-grid")
    expect(within(grid).getByText("天海春香")).toBeVisible()
    expect(within(grid).queryByText("春日未来")).not.toBeInTheDocument()
    expect(within(grid).queryByText("如月千早")).not.toBeInTheDocument()
  })

  it("supports preset color family fuzzy filtering and HEX/RGB similarity ranking", async () => {
    const user = userEvent.setup()
    renderPage()

    await screen.findByText("天海春香")

    // Switch to Color Family fuzzy mode
    await user.click(screen.getByRole("tab", { name: "色系模糊查询" }))
    await user.click(screen.getByRole("button", { name: /蓝色系/ }))
    const gridAfterFamily = screen.getByTestId("idol-color-grid")
    expect(within(gridAfterFamily).getByText("如月千早")).toBeVisible()
    expect(
      within(gridAfterFamily).queryByText("天海春香")
    ).not.toBeInTheDocument()

    // Switch to HEX/RGB similarity mode and query via RGB inputs
    await user.click(screen.getByRole("tab", { name: "HEX/RGB 相似度" }))
    await user.click(screen.getByRole("button", { name: "按 RGB 输入" }))

    const rInput = screen.getByLabelText("R (0-255)")
    const gInput = screen.getByLabelText("G (0-255)")
    const bInput = screen.getByLabelText("B (0-255)")
    await user.clear(rInput)
    await user.type(rInput, "230")
    await user.clear(gInput)
    await user.type(gInput, "50")
    await user.clear(bInput)
    await user.type(bInput, "55")

    const gridAfterSim = screen.getByTestId("idol-color-grid")
    const headings = within(gridAfterSim)
      .getAllByRole("heading", { level: 3 })
      .map((node) => node.textContent)
    expect(headings[0]).toBe("天海春香")
    expect(headings).toContain("春日未来")
    expect(headings).not.toContain("如月千早")
  })

  it("recovers from a failed request when retry is clicked", async () => {
    sendBirthdays.mockRejectedValueOnce(new Error("network failure"))
    sendBirthdays.mockResolvedValueOnce({
      success: true,
      items: sampleItems,
    })
    const user = userEvent.setup()

    renderPage()

    expect(await screen.findByText("角色应援色数据暂时无法加载")).toBeVisible()
    await user.click(screen.getByRole("button", { name: /重新加载/ }))
    expect(await screen.findByText("天海春香")).toBeVisible()
  })
})
