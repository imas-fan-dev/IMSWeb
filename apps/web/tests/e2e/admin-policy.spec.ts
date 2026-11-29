import { expect, test } from "./fixtures/test"
import { installAdminAuthMock } from "./fixtures/admin-auth"

const doc = { type: "doc" as const, content: [] }
const policies = [
  {
    id: "privacy-policy",
    title: "隐私条款与行为准则",
    body: doc,
    html: "<p>隐私正文</p>",
    updatedAt: null,
  },
  {
    id: "community-rules",
    title: "社区守则",
    body: doc,
    html: "<p>社区正文</p>",
    updatedAt: null,
  },
]
const snapshot = {
  policies,
  registrationPolicyIds: ["privacy-policy"],
  registrationConsentEnabled: true,
  revision: "rev-1",
}

test("admin registration policy page saves the selected required policies", async ({
  page,
  api,
}) => {
  await installAdminAuthMock(page, api)
  await api.mockRoute(
    "**/api/admin/policy",
    async (route) => {
      await route.fulfill({ json: snapshot })
    },
    "GET",
    { min: 1, max: 2 }
  )
  let savedBody: unknown
  await api.mockRoute(
    "**/api/admin/policy/registration",
    async (route) => {
      savedBody = route.request().postDataJSON()
      await route.fulfill({
        json: {
          success: true,
          registrationPolicyIds: ["privacy-policy", "community-rules"],
          registrationConsentEnabled: false,
          revision: "rev-2",
        },
      })
    },
    "PUT",
    { min: 1, max: 1 }
  )

  await page.goto("/admin/policy/registration")
  await expect(page.getByRole("heading", { name: "注册条款" })).toBeVisible()
  await expect(
    page.getByRole("checkbox", { name: /在注册页显示并启用确认框/ })
  ).toBeChecked()
  await expect(
    page.getByRole("checkbox", { name: "隐私条款与行为准则" })
  ).toBeChecked()
  await expect(
    page.getByRole("heading", { name: "隐私条款与行为准则" })
  ).toBeVisible()
  await page.getByRole("checkbox", { name: "社区守则" }).check()
  await page.getByRole("button", { name: "《社区守则》" }).click()
  await expect(page.getByRole("heading", { name: "社区守则" })).toBeVisible()
  await page
    .getByRole("checkbox", { name: /在注册页显示并启用确认框/ })
    .uncheck()
  await expect(
    page.getByText("注册页当前已关闭确认框，不会展示同意文案。")
  ).toBeVisible()
  await page.getByRole("button", { name: "保存注册条款" }).click()
  await expect
    .poll(() => savedBody)
    .toEqual({
      policyIds: ["privacy-policy", "community-rules"],
      registrationConsentEnabled: false,
      revision: "rev-1",
    })
})

test("admin policy page drags policies into a new order", async ({
  page,
  api,
}) => {
  await installAdminAuthMock(page, api)
  await api.mockRoute(
    "**/api/admin/policy",
    async (route) => {
      await route.fulfill({ json: snapshot })
    },
    "GET",
    { min: 1, max: 2 }
  )
  let savedOrder: unknown
  await api.mockRoute(
    "**/api/admin/policy/order",
    async (route) => {
      savedOrder = route.request().postDataJSON()
      await route.fulfill({
        json: {
          success: true,
          policyIds: ["community-rules", "privacy-policy"],
          revision: "rev-2",
        },
      })
    },
    "PUT",
    { min: 1, max: 1 }
  )

  await page.goto("/admin/policy")
  const handle = page.getByRole("button", {
    name: "拖动排序：隐私条款与行为准则",
  })
  await handle.focus()
  await page.keyboard.press("Space")
  await expect(handle).toHaveAttribute("aria-pressed", "true")
  await page.keyboard.press("ArrowDown")
  await expect
    .poll(() =>
      handle.evaluate((element) => {
        const row = element.closest<HTMLElement>("div.grid")
        if (!row) return 0
        const transform = getComputedStyle(row).transform
        return transform === "none" ? 0 : Math.abs(new DOMMatrix(transform).m42)
      })
    )
    .toBeGreaterThan(0)
  await expect
    .poll(() =>
      handle.evaluate((element) => {
        const row = element.closest<HTMLElement>("div.grid")
        return (
          row
            ?.getAnimations({ subtree: false })
            .every((animation) =>
              ["finished", "idle"].includes(animation.playState)
            ) ?? false
        )
      })
    )
    .toBe(true)
  await page.keyboard.press("Space")
  await expect
    .poll(() => savedOrder)
    .toEqual({
      policyIds: ["community-rules", "privacy-policy"],
      revision: "rev-1",
    })
})
