import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import type { WikiPublicCatalog } from "~/lib/api"
import { APP_STICKY_HEADER_OFFSET } from "~/lib/app-target"
import { WikiGroupFilter } from "~/pages/wiki/modern/components/wiki-group-filter"

vi.mock("~/lib/app-target", async (importOriginal) => {
  const actual = await importOriginal<typeof import("~/lib/app-target")>()
  return { ...actual, IS_APP_TARGET: true }
})

type WikiGroup = NonNullable<WikiPublicCatalog["selection"]>["groups"][number]

const groups: WikiGroup[] = [
  {
    id: 1,
    code: "765",
    name: "765PRO",
    color: "#f34e6c",
    iconUrl: null,
    imageTransform: {
      fit: "contain",
      focalX: 0.5,
      focalY: 0.5,
      zoom: 1,
      rotation: 0,
    },
    idols: [],
  },
]

describe("WikiGroupFilter", () => {
  it("sticks below the App title bar and iOS safe area", () => {
    render(<WikiGroupFilter groups={groups} ungroupedCount={0} />)

    const navigation = screen.getByRole("region", {
      name: "组合与分类导航",
    })

    expect(navigation).toHaveClass("sticky", APP_STICKY_HEADER_OFFSET)
    expect(navigation).not.toHaveClass("top-16")
  })

  it("updates the group hash without losing the router entry or pushing history", ({
    onTestFinished,
  }) => {
    const scrollIntoView = vi.fn()
    const originalUrl = window.location.href
    const originalState = window.history.state
    const state = { idx: 2, key: "wiki", usr: { from: "home" } }
    const pushState = vi.spyOn(window.history, "pushState")
    onTestFinished(() => {
      pushState.mockRestore()
      window.history.replaceState(originalState, "", originalUrl)
    })
    window.history.replaceState(state, "", "/wiki?agency=765")
    render(
      <>
        <WikiGroupFilter groups={groups} ungroupedCount={0} />
        <section id="wiki-group-1" />
      </>
    )

    const target = document.getElementById("wiki-group-1")
    expect(target).not.toBeNull()
    target!.scrollIntoView = scrollIntoView

    const link = screen.getByRole("link", { name: "765PRO" })
    const cancelled = !fireEvent.click(link)

    expect(cancelled).toBe(true)
    expect(scrollIntoView).toHaveBeenCalledTimes(1)
    expect(pushState).not.toHaveBeenCalled()
    expect(window.history.state).toEqual(state)
    expect(window.location.search).toBe("?agency=765")
    expect(window.location.hash).toBe("#wiki-group-1")
  })
})
