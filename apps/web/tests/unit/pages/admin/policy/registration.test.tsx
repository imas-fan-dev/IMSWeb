import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"

import { installFetchMock, jsonResponse } from "@/tests/unit/support/api-client"
import { setCsrfCookie } from "@/tests/unit/support/auth-cookies"
import AdminPolicyRegistrationPage from "~/pages/admin/policy/registration"

const snapshot = {
  policies: [
    {
      id: "privacy-policy",
      title: "隐私条款",
      body: { type: "doc", content: [] },
      html: "<p>隐私条款正文</p>",
      updatedAt: null,
    },
    {
      id: "community-rules",
      title: "社区规范",
      body: { type: "doc", content: [] },
      html: "<p>社区规范正文</p>",
      updatedAt: "2026-11-20T04:00:00.000Z",
    },
  ],
  registrationPolicyIds: ["privacy-policy"],
  registrationConsentEnabled: true,
  revision: '"revision-1"',
}

describe("Admin policy registration page", () => {
  it("saves the selected policy ids", async () => {
    const fetchMock = installFetchMock(async (input, init) => {
      const url = new URL(String(input), "http://ims.test")
      if (
        url.pathname === "/api/admin/policy" &&
        (!init?.method || init.method === "GET")
      ) {
        return jsonResponse(snapshot)
      }
      if (
        url.pathname === "/api/admin/policy/registration" &&
        init?.method === "PUT"
      ) {
        return jsonResponse({
          success: true,
          registrationPolicyIds: ["community-rules"],
          registrationConsentEnabled: false,
          revision: '"revision-2"',
        })
      }
      throw new Error(`unexpected ${init?.method ?? "GET"} ${url.pathname}`)
    })
    setCsrfCookie("backoffice", "policy-csrf")
    const user = userEvent.setup()
    render(<AdminPolicyRegistrationPage />)

    expect(
      await screen.findByRole("heading", { name: "隐私条款" })
    ).toBeVisible()
    expect(
      screen.getByRole("checkbox", { name: /在注册页显示并启用确认框/ })
    ).toBeChecked()
    await user.click(screen.getByRole("checkbox", { name: /社区规范/ }))
    await user.click(screen.getByRole("button", { name: "《社区规范》" }))
    expect(screen.getByRole("heading", { name: "社区规范" })).toBeVisible()
    const consentToggle = screen.getByRole("checkbox", {
      name: /在注册页显示并启用确认框/,
    })
    await user.click(consentToggle)
    expect(consentToggle).not.toBeChecked()
    expect(await screen.findByText(/注册页当前已关闭确认框/)).toBeVisible()
    await user.click(screen.getByRole("button", { name: "保存注册条款" }))

    await waitFor(() => {
      const call = fetchMock.mock.calls.find(
        ([input, init]) =>
          String(input).endsWith("/api/admin/policy/registration") &&
          init?.method === "PUT"
      )
      expect(call).toBeTruthy()
      expect(JSON.parse(String(call?.[1]?.body))).toMatchObject({
        policyIds: ["privacy-policy", "community-rules"],
        registrationConsentEnabled: false,
        revision: '"revision-1"',
      })
    })
  })
})
