import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { installFetchMock, jsonResponse } from "@/tests/unit/support/api-client"
import { setCsrfCookie } from "@/tests/unit/support/auth-cookies"
import AdminPolicyPage from "~/pages/admin/policy/index"

const toastError = vi.hoisted(() => vi.fn())

vi.mock("sonner", () => ({ toast: { error: toastError, success: vi.fn() } }))

const document = {
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text: "正文" }] }],
}

const snapshot = {
  policies: [
    {
      id: "privacy-policy",
      title: "隐私条款",
      body: document,
      html: "<p>正文</p>",
      updatedAt: null,
    },
  ],
  registrationPolicyIds: ["privacy-policy"],
  registrationConsentEnabled: true,
  revision: '"revision-1"',
}

describe("Admin policy editor page", () => {
  it("loads the first policy and saves its title", async () => {
    const fetchMock = installFetchMock(async (input, init) => {
      const url = new URL(String(input), "http://ims.test")
      if (
        url.pathname === "/api/admin/policy" &&
        (!init?.method || init.method === "GET")
      ) {
        return jsonResponse(snapshot)
      }
      if (
        url.pathname === "/api/admin/policy/privacy-policy" &&
        init?.method === "PUT"
      ) {
        return jsonResponse({
          success: true,
          policy: {
            id: "privacy-policy",
            title: "更新后的隐私条款",
            body: document,
            html: "<p>正文</p>",
            updatedAt: "2026-11-29T04:00:00.000Z",
          },
          revision: '"revision-2"',
        })
      }
      throw new Error(`unexpected ${init?.method ?? "GET"} ${url.pathname}`)
    })
    setCsrfCookie("backoffice", "policy-csrf")
    const user = userEvent.setup()
    render(<AdminPolicyPage />)

    const title = await screen.findByLabelText("条款标题")
    expect(title).toHaveValue("隐私条款")
    expect(await screen.findByRole("button", { name: "粗体" })).toHaveAttribute(
      "aria-pressed",
      "false"
    )
    expect(
      await screen.findByRole("button", { name: "二级标题" })
    ).toHaveAttribute("aria-pressed", "false")
    await user.clear(title)
    await user.type(title, "更新后的隐私条款")
    await user.click(screen.getByRole("button", { name: "保存条款" }))

    await waitFor(() => {
      const call = fetchMock.mock.calls.find(
        ([input, init]) =>
          String(input).endsWith("/api/admin/policy/privacy-policy") &&
          init?.method === "PUT"
      )
      expect(call).toBeTruthy()
      expect(JSON.parse(String(call?.[1]?.body))).toMatchObject({
        title: "更新后的隐私条款",
        revision: '"revision-1"',
      })
    })
    expect(await screen.findByText("更新后的隐私条款")).toBeVisible()
  })

  it("strips images pasted into a policy that does not allow them", async () => {
    installFetchMock(async (input) => {
      const url = new URL(String(input), "http://ims.test")
      if (url.pathname === "/api/admin/policy") return jsonResponse(snapshot)
      throw new Error(`unexpected ${url.pathname}`)
    })
    setCsrfCookie("backoffice", "policy-csrf")
    render(<AdminPolicyPage />)

    await screen.findByLabelText("条款标题")
    const editor = await waitFor(() => {
      const element = globalThis.document.querySelector(".ProseMirror")
      expect(element).not.toBeNull()
      return element as HTMLElement
    })
    fireEvent.paste(editor, {
      clipboardData: {
        files: [],
        getData: () =>
          '<p>正文<img src="https://example.com/remote.png" alt="remote"></p>',
      },
    })

    expect(toastError).toHaveBeenCalledWith("当前正文不支持图片")
    expect(editor.querySelector("img")).toBeNull()
  })

  it("switches policies without a discard prompt when content is unchanged", async () => {
    const secondDocument = {
      type: "doc",
      content: [
        { type: "paragraph", content: [{ type: "text", text: "社区正文" }] },
      ],
    }
    installFetchMock(async (input) => {
      const url = new URL(String(input), "http://ims.test")
      if (url.pathname === "/api/admin/policy") {
        return jsonResponse({
          policies: [
            snapshot.policies[0],
            {
              id: "community-rules",
              title: "社区规范",
              body: secondDocument,
              html: "<p>社区正文</p>",
              updatedAt: null,
            },
          ],
          registrationPolicyIds: ["privacy-policy"],
          registrationConsentEnabled: true,
          revision: '"revision-1"',
        })
      }
      throw new Error(`unexpected ${url.pathname}`)
    })
    setCsrfCookie("backoffice", "policy-csrf")
    const user = userEvent.setup()
    render(<AdminPolicyPage />)

    expect(await screen.findByLabelText("条款标题")).toHaveValue("隐私条款")
    await user.click(screen.getByRole("button", { name: /^社区规范/ }))

    expect(await screen.findByLabelText("条款标题")).toHaveValue("社区规范")
    expect(screen.queryByText("放弃未保存的修改？")).not.toBeInTheDocument()
  })

  it("adds a local draft and creates it only on save", async () => {
    const fetchMock = installFetchMock(async (input, init) => {
      const url = new URL(String(input), "http://ims.test")
      if (
        url.pathname === "/api/admin/policy" &&
        (!init?.method || init.method === "GET")
      ) {
        return jsonResponse(snapshot)
      }
      if (url.pathname === "/api/admin/policy" && init?.method === "POST") {
        return jsonResponse({
          success: true,
          policy: {
            id: "new-policy",
            title: "新条款",
            body: document,
            html: "<p>正文</p>",
            updatedAt: "2026-11-29T04:00:00.000Z",
          },
          revision: '"revision-2"',
        })
      }
      throw new Error(`unexpected ${init?.method ?? "GET"} ${url.pathname}`)
    })
    setCsrfCookie("backoffice", "policy-csrf")
    const user = userEvent.setup()
    render(<AdminPolicyPage />)

    await screen.findByLabelText("条款标题")
    expect(
      fetchMock.mock.calls.filter(([, init]) => init?.method === "POST")
    ).toHaveLength(0)
    await user.click(screen.getByRole("button", { name: "添加" }))
    expect(screen.getByText("草稿")).toBeVisible()
    await user.type(screen.getByLabelText("条款标题"), "新条款")
    await user.click(screen.getByRole("button", { name: "保存条款" }))

    await waitFor(() => {
      const call = fetchMock.mock.calls.find(
        ([input, init]) =>
          String(input).endsWith("/api/admin/policy") && init?.method === "POST"
      )
      expect(call).toBeTruthy()
      expect(JSON.parse(String(call?.[1]?.body))).toMatchObject({
        title: "新条款",
        revision: '"revision-1"',
      })
    })
  })
})
