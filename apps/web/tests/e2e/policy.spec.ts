import { expect, test } from "./fixtures/test"
import { installSeededPublicApis } from "./fixtures/public-content"

const policies = [
  {
    id: "privacy-policy",
    title: "隐私条款与行为准则",
    html: "<p>隐私正文</p>",
    updatedAt: null,
  },
  {
    id: "community-rules",
    title: "社区规范",
    html: "<ul><li>尊重他人</li></ul>",
    updatedAt: "2026-11-20T04:00:00.000Z",
  },
]

test("footer links to the folded site policy page @mobile", async ({
  page,
  api,
}) => {
  installSeededPublicApis(api, [
    { path: "/api/about", times: { min: 1, max: 4 } },
    { path: "/api/wiki/catalog", times: { min: 1, max: 4 } },
  ])
  await api.mockRoute(
    "/api/policy",
    (route) => route.fulfill({ json: { policies } }),
    "GET",
    { min: 1, max: 2 }
  )
  await page.goto("/about")

  const footerLink = page
    .getByRole("navigation", { name: "页脚导航" })
    .getByRole("link", { name: "网站政策" })
  await expect(footerLink).toHaveAttribute("href", "/policy")
  await footerLink.click()

  await expect(page).toHaveURL(/\/policy$/)
  await expect(
    page.getByRole("button", { name: /隐私条款与行为准则/ })
  ).toBeVisible()
  await expect(page.getByText("修订于 2026年11月28日")).toBeVisible()
  await expect(page.getByText("修订于 2026年11月20日")).toBeVisible()
  const firstTrigger = page.getByRole("button", {
    name: /隐私条款与行为准则/,
  })
  await expect(firstTrigger).toHaveAttribute("aria-expanded", "false")

  await firstTrigger.click()
  await expect(firstTrigger).toHaveAttribute("aria-expanded", "true")
  await expect(page.getByText("隐私正文")).toBeVisible()
  await page.getByRole("button", { name: /社区规范/ }).click()
  await expect(page.getByText("尊重他人")).toBeVisible()
})
