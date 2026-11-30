import AxeBuilder from "@axe-core/playwright"
import type { FudabaOwnerOffice } from "@imsweb/contracts/fudaba"
import type { PlatformProfile } from "@imsweb/contracts/platform"
import { api, expect, test } from "./fixtures/test"
import {
  namecardCharacterCandidatesQuerySchema,
  namecardCharacterCandidatesSchema,
} from "@imsweb/contracts/fudaba/characters"

import { makeNamecardCharacterCandidates } from "../../mocks/data/characters"
import { makeCharacterCatalog } from "./fixtures/fudaba-characters"
import { settleToasts } from "./fixtures/toast"

const avatarFixture = Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="240" viewBox="0 0 320 240">
    <rect width="320" height="240" fill="#2463a8" />
    <circle cx="160" cy="120" r="72" fill="#f4c95d" />
    <path d="M92 208c19-42 48-63 68-63s49 21 68 63" fill="#ef8354" />
  </svg>`
)

const profile = {
  displayName: "浏览器制作人",
  avatarUrl: null,
  homeCity: "上海",
  bio: "周末参加线下交换",
  uid: 1,
  pageSlug: null,
  updatedAt: 10,
}
const directAvatarUrl =
  "https://public-media.example.test/platform/accounts/platform-browser/avatars/current.webp"

const card = {
  id: "card-1",
  cardNumber: 7,
  producerName: "浏览器制作人",
  seriesCodes: ["765"],
  favoriteCharacters: [{ id: 1, name: "天海春香", seriesCode: "765" }],
  frontImageUrl: "/brand/series/wall/765pro.webp",
  backImageUrl: "/brand/series/wall/cinderella-girls.webp",
  // P4 起编辑器按页面行播种图片槽位；缺 pages 会让保存被本地校验拦下。
  pages: [
    {
      pageId: "front",
      role: "front" as const,
      order: 1,
      url: "/brand/series/wall/765pro.webp",
      previewUrl: "/brand/series/wall/765pro.webp",
      thumbUrl: "/brand/series/wall/765pro.webp",
      width: 900,
      height: 500,
    },
    {
      pageId: "back",
      role: "back" as const,
      order: 2,
      url: "/brand/series/wall/cinderella-girls.webp",
      previewUrl: "/brand/series/wall/cinderella-girls.webp",
      thumbUrl: "/brand/series/wall/cinderella-girls.webp",
      width: 900,
      height: 500,
    },
  ],
  accent: "#f34e6c",
  bio: "上海地区制作人",
  tradeNote: "周末现场交换",
  exchangeMode: "manual",
  madeOn: null,
  groupName: null,

  isGroupCard: false,

  producerReading: null,
  isOriginal: false,
  madeWithAi: false,
  visible: true,
  credits: [],
  publicationStatus: "draft",
  reviewStatus: null,
  reviewReason: null,
  reviewSubmittedAt: null,
  pendingContent: null,
  revision: 3,
  createdAt: "2026-08-02T08:00:00.000Z",
  updatedAt: "2026-08-02T09:00:00.000Z",
}

const office: FudabaOwnerOffice = {
  id: "office-1",
  slug: "browser-office-1",
  name: "浏览器交换事务所",
  intro: "周末线下交换",
  city: "上海",
  address: "西岸艺术中心入口",
  location: { latitude: 31.18452, longitude: 121.45678, precision: "exact" },
  accent: "#2581c7",
  coverUrl: null,
  pendingCoverUrl: null,
  pendingCoverSubmittedAt: null,
  isOpen: true,
  visitorCount: 12,
  status: "active",
  reviewState: "published",
  submittedAt: "2026-08-02T09:00:00.000Z",
  reviewedAt: "2026-08-02T10:00:00.000Z",
  reviewedBy: 17,
  reviewNote: "",
  reviewInProgress: false,
  revision: 3,
  seriesCodes: ["765"],
  createdAt: "2026-08-02T08:00:00.000Z",
  updatedAt: "2026-08-02T09:00:00.000Z",
  archivedAt: null,
}

test.beforeEach(async ({ context, page, baseURL, isMobile }) => {
  // Both layouts load the office deep link as a new document. Mobile also
  // mounts a standalone workspace when switching from profile to namecards.
  const workspaceReads = isMobile ? 3 : 2
  let currentProfile: PlatformProfile = { ...profile }
  let currentOffice = { ...office }
  let resolvedOfficePoint: { latitude: number; longitude: number } | null = null
  await context.addCookies([
    {
      name: "ims_platform_access",
      value: "exchange-me-session",
      url: baseURL!,
    },
    {
      name: "ims_platform_csrf",
      value: "exchange-me-csrf",
      url: baseURL!,
    },
  ])
  await page.addInitScript(() => {
    window.localStorage.setItem("imsweb.language", "zh-CN")
  })
  await api.mockRoute(
    "**/api/platform/auth/session",
    async (route) => {
      await route.fulfill({
        json: {
          success: true,
          account: { id: "platform-browser", status: "active" },
          profile: {
            uid: 1,
            displayName: currentProfile.displayName,
            avatarUrl: currentProfile.avatarUrl,
            homeCity: currentProfile.homeCity,
            bio: currentProfile.bio,
          },
        },
      })
    },
    "GET",
    2
  )
  await api.mockRoute(
    "**/api/platform/me",
    async (route) => {
      await route.fulfill({
        json: {
          success: true,
          account: { id: "platform-browser", status: "active" },
          capabilities: { fudabaWrite: true },
          profile: currentProfile,
        },
      })
    },
    "GET",
    workspaceReads
  )
  await api.mockRoute(
    "**/api/platform/me",
    async (route) => {
      const submission = route.request().postDataJSON()
      currentProfile = {
        ...currentProfile,
        displayName: submission.displayName,
        homeCity: submission.homeCity,
        bio: submission.bio,
        updatedAt: currentProfile.updatedAt + 1,
      }
      await route.fulfill({
        json: { success: true, profile: currentProfile },
      })
    },
    "PUT"
  )
  await api.mockRoute(
    "**/api/platform/me/avatar",
    async (route) => {
      currentProfile = {
        ...currentProfile,
        avatarUrl: directAvatarUrl,
        updatedAt: currentProfile.updatedAt + 1,
      }
      await route.fulfill({
        json: { success: true, profile: currentProfile },
      })
    },
    "PUT"
  )
  await api.mock(
    { method: "DELETE", path: "/api/platform/me/avatar", times: 1 },
    async (route) => {
      const request = route.request()
      expect(await request.headerValue("authorization")).toBeNull()
      expect(await request.headerValue("cookie")).toContain(
        "ims_platform_access=exchange-me-session"
      )
      currentProfile = {
        ...currentProfile,
        avatarUrl: null,
        updatedAt: currentProfile.updatedAt + 1,
      }
      await route.fulfill({ json: { success: true, profile: currentProfile } })
    }
  )
  await page.route("https://public-media.example.test/**", async (route) => {
    const request = route.request()
    expect(request.method()).toBe("GET")
    expect(await request.headerValue("authorization")).toBeNull()
    expect(await request.headerValue("cookie")).toBeNull()
    await route.fulfill({ body: avatarFixture, contentType: "image/svg+xml" })
  })
  for (const path of ["series", "office-series"]) {
    await api.mockRoute(
      `**/api/community/exchange/me/${path}`,
      async (route) => {
        await route.fulfill({
          json: {
            items: [
              {
                id: 1,
                code: "765",
                displayName: "765PRO",
                color: "#f34f6d",
                iconUrl: "/brand/series/wall/765pro.webp",
                imageTransform: {
                  fit: "contain",
                  focalX: 0.5,
                  focalY: 0.5,
                  zoom: 1,
                  rotation: 0,
                },
                displayOrder: 0,
                activeOfficeCount: 1,
              },
              {
                id: 2,
                code: "cg",
                displayName: "灰姑娘女孩",
                color: "#2581c7",
                iconUrl: null,
                imageTransform: {
                  fit: "cover",
                  focalX: 0.5,
                  focalY: 0.5,
                  zoom: 1,
                  rotation: 0,
                },
                displayOrder: 1,
                activeOfficeCount: 1,
              },
            ],
          },
        })
      },
      "GET",
      workspaceReads
    )
  }
  await api.mockRoute(
    "**/api/wiki/catalog",
    async (route) => {
      await route.fulfill({
        json: {
          status: "success",
          agencies: [
            {
              id: 1,
              code: "765",
              name: "765PRO",
              color: "#f34f6d",
              bannerTitle: "765PRO",
              iconUrl: null,
              idolCount: 1,
              entryCount: 1,
              imageTransform: {
                fit: "cover",
                focalX: 0.5,
                focalY: 0.5,
                zoom: 1,
                rotation: 0,
              },
            },
            {
              id: 2,
              code: "cg",
              name: "灰姑娘女孩",
              color: "#2581c7",
              bannerTitle: "CINDERELLA GIRLS",
              iconUrl: null,
              idolCount: 1,
              entryCount: 1,
              imageTransform: {
                fit: "cover",
                focalX: 0.5,
                focalY: 0.5,
                zoom: 1,
                rotation: 0,
              },
            },
          ],
          searchEntries: [
            {
              id: 1,
              name: "天海春香",
              agencyId: 1,
              agencyCode: "765",
              agencyName: "765PRO",
              agencyColor: "#f34f6d",
              entryKind: "idol",
              entrySubtype: null,
            },
            {
              id: 2,
              name: "涩谷凛",
              agencyId: 2,
              agencyCode: "cg",
              agencyName: "灰姑娘女孩",
              agencyColor: "#2581c7",
              entryKind: "idol",
              entrySubtype: null,
            },
          ],
          selection: null,
        },
      })
    },
    "GET"
  )
  api.expect({
    method: "GET",
    path: "/api/community/exchange/characters/candidates",
    query: namecardCharacterCandidatesQuerySchema,
    responses: { 200: namecardCharacterCandidatesSchema },
    times: 2,
    handle: ({ query }) => ({
      json: makeNamecardCharacterCandidates(query, makeCharacterCatalog()),
    }),
  })
  await api.mockRoute(
    "**/api/community/exchange/me/cards",
    async (route) => {
      await route.fulfill({ json: { items: [card] } })
    },
    "GET",
    workspaceReads
  )
  await api.mockRoute(
    "**/api/community/exchange/me/cards/card-1",
    async (route) => {
      await route.fulfill({ json: { card } })
    },
    "GET",
    1
  )
  await api.mockRoute(
    "**/api/community/exchange/me/cards/card-1",
    async (route) => {
      const submission = route.request().postDataJSON()
      await route.fulfill({
        json: {
          success: true,
          card: {
            ...card,
            producerName: submission.producerName,
            favoriteCharacters: submission.favoriteCharacterIds.map(
              (idolId: number) =>
                idolId === 1
                  ? { id: 1, name: "天海春香", seriesCode: "765" }
                  : { id: 2, name: "涩谷凛", seriesCode: "cg" }
            ),
            revision: 4,
            updatedAt: "2026-08-02T10:00:00.000Z",
          },
        },
      })
    },
    "PUT"
  )
  await api.mockRoute(
    "/api/community/exchange/map/config",
    (route) =>
      route.fulfill({
        json: {
          provider: "maplibre",
          search: { provider: "nominatim" },
          styleUrl: "/maps/exchange-test-style.json",
        },
      }),
    "GET",
    1
  )
  await api.mockRoute(
    "**/api/community/exchange/places/search**",
    async (route) => {
      await route.fulfill({
        json: {
          success: true,
          items: [
            {
              id: "way:300",
              label: "首钢园",
              address: "首钢园，石景山区，北京市，中国",
              city: "北京市",
              location: {
                latitude: 39.9042,
                longitude: 116.4074,
                precision: "exact",
              },
            },
          ],
          attribution: "© OpenStreetMap contributors",
        },
      })
    },
    "GET"
  )
  await api.mockRoute(
    "**/api/community/exchange/me/offices",
    async (route) => {
      await route.fulfill({ json: { items: [currentOffice] } })
    },
    "GET",
    { min: 1, max: workspaceReads }
  )
  await api.mockRoute(
    "**/api/community/exchange/me/offices/office-1",
    async (route) => {
      await route.fulfill({ json: { office: currentOffice } })
    },
    "GET",
    1
  )
  await api.mockRoute(
    "**/api/community/exchange/me/offices/office-1",
    async (route) => {
      const submission = route.request().postDataJSON()
      expect(resolvedOfficePoint).not.toBeNull()
      expect({
        latitude: submission.latitude,
        longitude: submission.longitude,
      }).toEqual(resolvedOfficePoint)
      currentOffice = {
        ...office,
        name: submission.name,
        city: submission.city,
        address: submission.address,
        location: {
          latitude: submission.latitude,
          longitude: submission.longitude,
          precision: "exact",
        },
        revision: 4,
        reviewState: "pending",
        submittedAt: "2026-08-02T11:00:00.000Z",
        reviewedAt: null,
        reviewedBy: null,
        reviewNote: "",
        updatedAt: "2026-08-02T11:00:00.000Z",
      }
      await route.fulfill({
        json: {
          success: true,
          office: currentOffice,
        },
      })
    },
    "PUT"
  )
  await api.mockRoute(
    "**/api/community/exchange/places/reverse?*",
    (route) => {
      const query = new URL(route.request().url()).searchParams
      resolvedOfficePoint = {
        latitude: Number(query.get("latitude")),
        longitude: Number(query.get("longitude")),
      }
      expect(resolvedOfficePoint.latitude).toBeCloseTo(39.9042, 3)
      expect(resolvedOfficePoint.longitude).toBeGreaterThan(116.4074)
      expect(resolvedOfficePoint.longitude).toBeLessThan(116.5)
      return route.fulfill({
        json: {
          place: {
            id: "confirmed-office-position",
            label: "首钢园",
            city: "北京市",
            address: "首钢园，石景山区，北京市，中国",
            location: { ...resolvedOfficePoint, precision: "exact" },
          },
          attribution: {
            text: "© OpenStreetMap contributors",
            url: "https://www.openstreetmap.org/copyright",
          },
        },
      })
    },
    "GET",
    1
  )
})

test.describe("account personal workspace", () => {
  test("edits the authenticated profile and card without viewport overflow @mobile", async ({
    page,
    isMobile,
    api: dispatcher,
  }, testInfo) => {
    await page.emulateMedia({ reducedMotion: "reduce" })
    const consoleErrors: string[] = []
    page.on("console", (message) => {
      if (message.type() === "error") consoleErrors.push(message.text())
    })
    await dispatcher.mockRoute(
      `**/api/community/exchange/offices/${office.id}/messages?*`,
      (route) => {
        const query = new URL(route.request().url()).searchParams
        expect(query.get("status")).toBe("all")
        expect(query.get("limit")).toBe("50")
        return route.fulfill({
          json: {
            messages: [],
            pageInfo: { hasNextPage: false, nextCursor: null },
          },
        })
      },
      "GET",
      { min: 1, max: 2 }
    )
    await page.goto("/account/me/profile")

    await expect(
      page.getByRole("heading", { name: "个人资料", exact: true })
    ).toBeVisible()
    await expect(page.getByRole("dialog")).toHaveCount(0)
    await expect(page.locator("canvas.maplibregl-canvas")).toHaveCount(0)
    await expect(page.getByRole("textbox", { name: "显示名称" })).toBeVisible()
    await expect(
      page.getByLabel("我的名片清单").getByText("浏览器制作人", { exact: true })
    ).toBeHidden()
    await page.screenshot({
      path: `/tmp/imsweb-profile-workspace-profile-${testInfo.project.name}.png`,
      fullPage: true,
    })

    const accountTrigger = page.getByRole("button", {
      name: "帐号：浏览器制作人",
    })
    await accountTrigger.click()
    await expect(page.getByRole("link", { name: "个人档案" })).toHaveAttribute(
      "href",
      "/account/me"
    )
    await page.keyboard.press("Escape")

    let avatarPutRequests = 0
    let avatarDeleteRequests = 0
    page.on("request", (request) => {
      if (!request.url().endsWith("/api/platform/me/avatar")) return
      if (request.method() === "PUT") avatarPutRequests += 1
      if (request.method() === "DELETE") avatarDeleteRequests += 1
    })

    await page.locator("#exchange-profile-avatar").setInputFiles({
      name: "avatar.svg",
      mimeType: "image/svg+xml",
      buffer: avatarFixture,
    })
    const cropDialog = page
      .getByRole("dialog")
      .filter({ has: page.getByRole("button", { name: "使用此头像" }) })
    await expect(cropDialog).toContainText("使用此头像")
    const cropCanvas = cropDialog.getByTestId("avatar-crop-canvas")
    await expect(cropCanvas).toBeVisible()
    const cropArea = cropDialog.locator(".reactEasyCrop_CropArea")
    await expect(cropArea).toBeVisible()
    const [canvasBox, dialogBox, cropBox] = await Promise.all([
      cropCanvas.boundingBox(),
      cropDialog.boundingBox(),
      cropArea.boundingBox(),
    ])
    expect(canvasBox).not.toBeNull()
    expect(dialogBox).not.toBeNull()
    expect(cropBox).not.toBeNull()
    expect(dialogBox!.x).toBeGreaterThanOrEqual(0)
    expect(dialogBox!.y).toBeGreaterThanOrEqual(0)
    expect(dialogBox!.x + dialogBox!.width).toBeLessThanOrEqual(
      (await page.viewportSize())!.width
    )
    expect(Math.abs(canvasBox!.width - canvasBox!.height)).toBeLessThanOrEqual(
      2
    )
    expect(Math.abs(cropBox!.width - cropBox!.height)).toBeLessThanOrEqual(2)
    await expect(cropArea).toHaveCSS("border-radius", "50%")

    const zoom = cropDialog.getByRole("slider", { name: "缩放" })
    const zoomBox = await zoom.boundingBox()
    expect(zoomBox).not.toBeNull()
    expect(zoomBox!.y - (canvasBox!.y + canvasBox!.height)).toBeLessThanOrEqual(
      64
    )
    await expect(zoom).toHaveAttribute("min", "0.5")
    const zoomBefore = await zoom.inputValue()
    await zoom.press("ArrowRight")
    await expect(zoom).not.toHaveValue(zoomBefore)
    if (isMobile) {
      for (const control of [
        cropDialog.getByRole("button", { name: "取消" }),
        cropDialog.getByRole("button", { name: "使用此头像" }),
      ]) {
        await expect(control).toBeVisible()
        expect((await control.boundingBox())!.height).toBeGreaterThanOrEqual(44)
      }
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth
        ),
        "mobile crop dialog overflow"
      ).toBe(true)
    }

    await cropDialog.getByRole("button", { name: "使用此头像" }).click()
    await expect(page.getByRole("button", { name: "保存头像" })).toBeVisible()
    expect(avatarPutRequests).toBe(0)
    await page.screenshot({
      path: `/tmp/imsweb-profile-workspace-avatar-staged-${testInfo.project.name}.png`,
      fullPage: true,
    })

    await Promise.all([
      page.waitForRequest(
        (request) =>
          request.method() === "PUT" &&
          request.url().endsWith("/api/platform/me/avatar")
      ),
      page.getByRole("button", { name: "保存头像" }).click(),
    ])
    expect(avatarPutRequests).toBe(1)
    await expect(page.getByRole("button", { name: "移除头像" })).toBeVisible()
    await expect(
      accountTrigger.locator('[data-slot="avatar-image"]')
    ).toHaveAttribute("src", directAvatarUrl)
    await settleToasts(page)
    await accountTrigger.click()
    const accountPopover = page.locator('[data-slot="popover-content"]')
    await expect(accountPopover).toBeVisible()
    await expect(
      accountPopover.locator('[data-slot="avatar-image"]')
    ).toHaveAttribute("src", directAvatarUrl)
    if (isMobile) {
      await expect(
        page.getByRole("navigation", { name: "个人档案菜单" })
      ).toHaveCount(0)
    } else {
      await expect(
        page.locator('aside [data-slot="avatar-image"]')
      ).toHaveAttribute("src", directAvatarUrl)
    }
    await page.keyboard.press("Escape")
    await page.screenshot({
      path: `/tmp/imsweb-profile-workspace-avatar-saved-${testInfo.project.name}.png`,
      fullPage: true,
    })

    await page.getByRole("button", { name: "移除头像" }).click()
    const removeDialog = page.getByRole("alertdialog")
    await expect(removeDialog).toBeVisible()
    await removeDialog.getByRole("button", { name: "取消" }).click()
    expect(avatarDeleteRequests).toBe(0)
    await expect(page.getByRole("button", { name: "移除头像" })).toBeVisible()

    await page.getByRole("button", { name: "移除头像" }).click()
    await Promise.all([
      page.waitForRequest(
        (request) =>
          request.method() === "DELETE" &&
          request.url().endsWith("/api/platform/me/avatar")
      ),
      page
        .getByRole("alertdialog")
        .getByRole("button", { name: "确认移除" })
        .click(),
    ])
    expect(avatarDeleteRequests).toBe(1)
    await expect(
      accountTrigger.locator('[data-slot="avatar-fallback"]')
    ).toBeVisible()

    const profileName = page.getByRole("textbox", { name: "显示名称" })
    await profileName.fill("更新后的浏览器制作人")
    await page.getByRole("button", { name: "保存资料" }).click()
    await expect(page.getByText("制作人资料已保存。")).toBeVisible()
    const profileSavedToast = page.getByText("制作人资料已保存", {
      exact: true,
    })
    await expect(profileSavedToast).toBeVisible()
    await settleToasts(page)
    await expect(profileSavedToast).toHaveCount(0)

    if (isMobile)
      await page.getByRole("link", { name: "返回我的", exact: true }).click()
    await page.getByRole("link", { name: /^名片管理/ }).click()
    await expect(page).toHaveURL(/\/account\/me\/namecards(?:[?#]|$)/)
    await expect(
      page.getByLabel("我的名片清单").getByText("浏览器制作人", { exact: true })
    ).toBeVisible()
    await page.getByRole("button", { name: /^浏览器制作人/ }).click()
    // 标题区在 dialog-header 里，副标题不在编辑器 section 内。
    await expect(
      page
        .getByRole("dialog", { name: "名片详情与编辑" })
        .getByText(/名片 #\d+/)
    ).toBeVisible()
    await expect(page.getByRole("textbox", { name: "显示名称" })).toBeHidden()
    await page.screenshot({
      path: testInfo.outputPath("cards-dialog.png"),
      fullPage: true,
    })

    const cardName = page.getByRole("textbox", { name: "制作人名称" })
    await cardName.fill("更新后的浏览器名片")
    await page.getByRole("searchbox", { name: "" }).fill("凛")
    await page.getByRole("checkbox", { name: /涩谷凛/ }).click()
    await expect(
      page.getByLabel("已选担当角色").getByText("天海春香")
    ).toBeVisible()
    await expect(
      page.getByLabel("已选担当角色").getByText("涩谷凛")
    ).toBeVisible()
    await page.getByRole("button", { name: "保存并提交" }).click()
    await expect(page.getByText("名片资料已保存。")).toBeVisible()

    await page
      .getByLabel("名片图片顺序")
      .getByRole("button", {
        name: "第 2 张（背面）",
      })
      .click()
    await expect(
      page.getByLabel("名片图片").getByAltText("名片背面")
    ).toBeVisible()

    await page.keyboard.press("Escape")
    // Office editing still works through a direct URL while its menu entry is hidden.
    await page.goto("/account/me/offices")
    await expect(page).toHaveURL(/\/account\/me\/offices(?:[?#]|$)/)
    await expect(
      page.getByRole("heading", { name: "事务所与地图位置" })
    ).toBeVisible()
    await page.getByRole("button", { name: "详情与编辑" }).click()
    await expect(page.getByRole("textbox", { name: "事务所名称" })).toHaveValue(
      "浏览器交换事务所"
    )
    await expect(page.getByText("西岸艺术中心入口").first()).toBeVisible()
    await expect(page.getByRole("spinbutton")).toHaveCount(0)

    const officeName = page.getByRole("textbox", { name: "事务所名称" })
    const officeIntro = page.getByRole("textbox", { name: "事务所介绍" })
    await officeName.fill("尚未保存的浏览器事务所")
    await officeIntro.fill("尚未保存的线下说明")
    await page.getByRole("button", { name: "搜索地点与地图选点" }).click()
    const placeQuery = page.getByRole("textbox", { name: "搜索地点" })
    await placeQuery.fill("首钢园")
    await placeQuery.press("Enter")
    await page.getByRole("button", { name: /首钢园.*石景山区/ }).click()
    await expect(
      page.getByRole("button", { name: "确认位置并填写地址" })
    ).toBeEnabled()
    await expect(page.locator("[data-map-state=ready]")).toBeVisible()
    await page.locator("canvas.maplibregl-canvas").press("ArrowRight")
    await page.getByRole("button", { name: "使用地图中心" }).click()
    await expect(
      page.getByRole("button", { name: "确认位置并填写地址" })
    ).toBeEnabled()
    await page.screenshot({
      path: testInfo.outputPath("office-configured-map-picker.png"),
      fullPage: true,
    })
    await page.getByRole("button", { name: "确认位置并填写地址" }).click()
    await expect(officeName).toHaveValue("尚未保存的浏览器事务所")
    await expect(officeIntro).toHaveValue("尚未保存的线下说明")
    await expect(page.getByRole("textbox", { name: "城市" })).toHaveValue(
      "北京市"
    )
    expect(
      dispatcher.requests({
        method: "PUT",
        path: "/api/community/exchange/me/offices/office-1",
      })
    ).toHaveLength(0)
    expect(
      dispatcher.requests({
        method: "PUT",
        path: "/api/community/exchange/me/offices/office-1/location",
      })
    ).toHaveLength(0)
    await page.screenshot({
      path: testInfo.outputPath("office-place-search-preserved-draft.png"),
      fullPage: true,
    })
    await expect(page.getByRole("textbox", { name: "详细地址" })).toHaveValue(
      "首钢园，石景山区，北京市，中国"
    )
    await officeName.fill("更新后的浏览器事务所")
    const savedOfficeRequest = page.waitForRequest(
      (request) =>
        request.method() === "PUT" &&
        request.url().endsWith("/api/community/exchange/me/offices/office-1")
    )
    await page.getByRole("button", { name: "保存事务所" }).click()
    const savedOfficeInput = (await savedOfficeRequest).postDataJSON()
    await expect(
      page
        .getByRole("dialog")
        .getByText("事务所资料已保存并提交整体审核，审核通过前不公开。")
    ).toBeVisible()
    await settleToasts(page)

    await expect(
      page.getByText("首钢园，石景山区，北京市，中国").first()
    ).toBeVisible()
    await expect(
      page.getByText("待审核", { exact: true }).first()
    ).toBeVisible()
    await expect(
      page.getByRole("button", { name: "公开位置配置" })
    ).toHaveCount(0)
    await expect(
      page.getByRole("radio", { name: "区域位置", exact: true })
    ).toHaveCount(0)
    expect(savedOfficeInput.expectedRevision).toBe(3)
    expect(
      dispatcher.requests({
        method: "PUT",
        path: "/api/community/exchange/me/offices/office-1",
      })
    ).toHaveLength(1)
    expect(
      dispatcher.requests({
        method: "PUT",
        path: "/api/community/exchange/me/offices/office-1/location",
      })
    ).toHaveLength(0)
    await page.getByRole("dialog").screenshot({
      path: testInfo.outputPath("office-whole-review-pending.png"),
    })
    await page.keyboard.press("Escape")

    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth
      ),
      `${isMobile ? "mobile" : "desktop"} exchange-me overflow`
    ).toBe(true)

    await settleToasts(page)
    const accessibility = await new AxeBuilder({ page })
      .setLegacyMode()
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze()
    expect(accessibility.violations).toEqual([])
    expect(consoleErrors).toEqual([])
  })
})
