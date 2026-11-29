import { renderHook } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { useUnsavedChanges } from "~/lib/use-unsaved-changes"

function dispatchBeforeUnload() {
  const event = new Event("beforeunload", { cancelable: true })
  window.dispatchEvent(event)
  return event
}

describe("useUnsavedChanges", () => {
  it("only prevents unload while the editor is dirty", () => {
    const { rerender } = renderHook(({ dirty }) => useUnsavedChanges(dirty), {
      initialProps: { dirty: false },
    })

    expect(dispatchBeforeUnload().defaultPrevented).toBe(false)

    rerender({ dirty: true })
    expect(dispatchBeforeUnload().defaultPrevented).toBe(true)

    rerender({ dirty: false })
    expect(dispatchBeforeUnload().defaultPrevented).toBe(false)
  })
})
