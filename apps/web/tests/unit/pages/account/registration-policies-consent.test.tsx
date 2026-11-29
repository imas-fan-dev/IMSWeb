import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { RegistrationPoliciesConsent } from "~/pages/account/components/registration-policies-consent"

const policies = [
  { id: "a", title: "条款 A", html: "<p>正文 A</p>", updatedAt: null },
  {
    id: "b",
    title: "条款 B",
    html: "<p>正文 B</p>",
    updatedAt: "2026-11-20T04:00:00.000Z",
  },
  { id: "c", title: "条款 C", html: "<p>正文 C</p>", updatedAt: null },
]

describe("RegistrationPoliciesConsent", () => {
  it("enumerates the selected policies and opens each in a dialog", async () => {
    const user = userEvent.setup()
    const onAcceptedChange = vi.fn()
    render(
      <RegistrationPoliciesConsent
        policies={policies}
        accepted={false}
        onAcceptedChange={onAcceptedChange}
      />
    )

    expect(
      screen.getByRole("checkbox", { name: "我已阅读并同意" })
    ).toBeVisible()
    expect(screen.getByText("、", { selector: "span" })).toBeVisible()
    expect(screen.getByText("和", { selector: "span" })).toBeVisible()

    await user.click(screen.getByRole("button", { name: "《条款 B》" }))
    expect(await screen.findByText("正文 B")).toBeVisible()
    await user.click(screen.getByRole("button", { name: "我已阅读并同意" }))
    expect(onAcceptedChange).toHaveBeenCalledWith(true)
  })
})
