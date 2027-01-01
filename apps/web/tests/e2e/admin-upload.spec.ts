import AxeBuilder from "@axe-core/playwright"
import { expect, test } from "./fixtures/test"

import { installAdminAuthMock } from "./fixtures/admin-auth"

test.beforeEach(async ({ page, api }) => {
  await page.addInitScript(() => {
    window.localStorage.setItem("imsweb.language", "zh-CN")
  })

  await installAdminAuthMock(page, api, {
    user: {
      username: "upload-qa",
      producername: "上传样式检查",
    },
  })
  await api.mockRoute(
    "**/api/admin/site-packages",
    async (route) => {
      if (route.request().method() !== "GET") {
        await route.abort()
        return
      }
      await route.fulfill({
        contentType: "application/json",
        body: JSON.stringify({ packages: [] }),
      })
    },
    "GET"
  )
})

test.describe("admin upload", () => {
  test(
    "keeps the chosen archive on cancel and replaces it on reselect or drop",
    {
      tag: "@mobile",
    },
    async ({ page }) => {
      await page.goto("/admin/site-packages")
      const zone = page.getByLabel("页面包文件选择")
      const input = page.getByLabel("ZIP 页面包", { exact: true })
      const change = zone.getByRole("button", { name: "更换" })
      const archive = {
        name: "site.zip",
        mimeType: "application/zip",
        buffer: Buffer.from("old"),
      }
      const selected = () =>
        input.evaluate((element: HTMLInputElement) =>
          Array.from(element.files ?? [], (file) => [file.name, file.size])
        )
      await input.setInputFiles(archive)
      await expect(change).toBeVisible()
      const cancelPicker = page.waitForEvent("filechooser")
      await change.press("Enter")
      await (await cancelPicker).setFiles([])
      await expect(zone).toContainText("site.zip")
      expect(await selected()).toEqual([["site.zip", 3]])

      const replacePicker = page.waitForEvent("filechooser")
      await change.click()
      await (
        await replacePicker
      ).setFiles({ ...archive, buffer: Buffer.from("updated") })
      await expect(zone).toContainText("7 B")
      expect(await selected()).toEqual([["site.zip", 7]])

      await zone.evaluate((element) => {
        const dataTransfer = new DataTransfer()
        dataTransfer.items.add(new File(["drop"], "other.zip"))
        dataTransfer.items.add(new File(["ignored"], "ignored.zip"))
        element.dispatchEvent(
          new DragEvent("drop", { dataTransfer, bubbles: true })
        )
      })
      await expect(zone).toContainText("other.zip")
      expect(await selected()).toEqual([["other.zip", 4]])
      await zone.getByRole("button", { name: "移除 other.zip" }).click()
      expect(await selected()).toEqual([])
    }
  )

  test("admin file upload uses the shared responsive interaction", async ({
    page,
  }, testInfo) => {
    await page.goto("/admin/site-packages")

    await expect(
      page.getByRole("heading", { name: "页面包管理" })
    ).toBeVisible()
    const uploadZone = page.getByLabel("页面包文件选择")
    await expect(uploadZone).toContainText("选择页面包归档")
    await expect(uploadZone).toContainText("ZIP 归档 · 最大 80 MiB")

    await page.locator('input[type="file"]').setInputFiles({
      name: "global-upload-style.zip",
      mimeType: "application/zip",
      buffer: Buffer.alloc(1024),
    })

    await expect(uploadZone).toContainText("global-upload-style.zip")
    await expect(uploadZone).toContainText("ZIP 归档 · 1.0 KiB")
    await expect(uploadZone.getByText("已选择", { exact: true })).toBeVisible()
    await expect(uploadZone.getByRole("button", { name: "更换" })).toBeVisible()
    await expect(
      uploadZone.getByRole("button", {
        name: "移除 global-upload-style.zip",
      })
    ).toBeVisible()

    await uploadZone.scrollIntoViewIfNeeded()
    if (process.env.CAPTURE_UPLOAD_QA === "1") {
      await page.screenshot({
        path: `/tmp/imsweb-upload-${testInfo.project.name}.png`,
        fullPage: false,
      })
    }

    const hasHorizontalOverflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth >
        document.documentElement.clientWidth
    )
    expect(hasHorizontalOverflow).toBe(false)

    const results = await new AxeBuilder({ page })
      .setLegacyMode()
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze()
    expect(results.violations).toEqual([])

    await uploadZone
      .getByRole("button", { name: "移除 global-upload-style.zip" })
      .click()
    await expect(uploadZone).toContainText("选择页面包归档")
    await expect(uploadZone).not.toContainText("global-upload-style.zip")
  })
})
