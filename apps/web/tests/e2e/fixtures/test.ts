import { test as base, type BrowserContext } from "@playwright/test"
import { fudabaSeriesListSchema } from "@imsweb/contracts/fudaba"
import {
  namecardCharacterCandidatesQuerySchema,
  namecardCharacterCandidatesSchema,
  namecardCharacterCatalogSchema,
} from "@imsweb/contracts/fudaba/characters"
import {
  namecardNotificationListResponseSchema,
  type NamecardNotification,
} from "@imsweb/contracts/fudaba/card-claims"
import {
  myPlatformAccountsSchema,
  namecardCardLayoutSchema,
  wallInsightsSchema,
} from "@imsweb/contracts/namecards"
import { NAMECARD_EXCHANGE_CARD_LIMIT } from "@imsweb/contracts/namecards/runtime"
import {
  publicPolicyListSchema,
  registrationPolicyListSchema,
} from "@imsweb/contracts/policy"
import {
  apiPath,
  exchangeMyCardsLayoutPath,
  exchangePath,
  platformApiPath,
} from "@imsweb/contracts/paths"

import { makeNamecardCharacterCandidates } from "../../../mocks/data/characters"
import { ApiDispatcher } from "./api-dispatcher"

async function installInboxStreamProbe(
  context: BrowserContext,
  baseURL: string,
  apiOrigins: string[]
) {
  const pageOrigin = new URL(baseURL).origin
  const origins = new Set([pageOrigin, ...apiOrigins])
  // SSE is not JSON. Keep unrelated specs quiet without invalidating their
  // REST mocks: a heartbeat comment is not an inbox change.
  await context.route(
    (url) =>
      origins.has(url.origin) &&
      url.pathname === exchangePath("/me/notifications/stream"),
    async (route) => {
      const request = route.request()
      const origin = await request.headerValue("origin")
      if (origin && origin !== pageOrigin) return route.fallback()
      const headers = { "Access-Control-Allow-Origin": pageOrigin }
      if (
        request.method() === "OPTIONS" &&
        origin === pageOrigin &&
        (await request.headerValue("access-control-request-method")) === "GET"
      ) {
        return route.fulfill({
          status: 204,
          headers: {
            ...headers,
            "Access-Control-Allow-Methods": "GET",
            "Access-Control-Allow-Headers": "Authorization, X-IMS-Auth-Mode",
          },
        })
      }
      if (request.method() !== "GET") return route.fallback()
      await route.fulfill({
        status: 200,
        contentType: "text/event-stream",
        headers: { ...headers, "Cache-Control": "no-store" },
        body: ": heartbeat\n\n",
      })
    }
  )
}

/**
 * The shell asks for the recipient's unread count on every navigation, so any
 * spec that signs in would otherwise fail on an unregistered request it never
 * cared about. Specs that assert the inbox register their own expectation.
 */
function installInboxProbe(
  dispatcher: ApiDispatcher,
  inbox: NamecardNotification[]
) {
  dispatcher.expect({
    method: "GET",
    path: exchangePath("/me/notifications"),
    responses: { 200: namecardNotificationListResponseSchema },
    times: { min: 0, max: 1_000 },
    handle: () => ({
      status: 200,
      json: {
        items: inbox,
        unread: inbox.filter((item) => item.readAt === null).length,
      },
    }),
  })
}

/**
 * 名片墙顶部的进度面板是独立请求，页面一打开就会发；给它一个中性兜底，
 * 免得每个只关心墙体的 spec 都要自己登记。
 */
function installWallInsightsProbe(dispatcher: ApiDispatcher) {
  dispatcher.expect({
    method: "GET",
    path: apiPath("/cards/wall-insights"),
    responses: { 200: wallInsightsSchema },
    times: { min: 0, max: 1_000 },
    fallback: true,
    handle: () => ({
      status: 200,
      json: {
        guestTotal: 0,
        ownerless: 0,
        ownerlessMissingSeries: 0,
        claimed: 0,
        claimsPending: 0,
        supplemented: 0,
        supplementsPending: 0,
        contributors: [],
        viewer: null,
      },
    }),
  })
}

/**
 * 登录与注册页一进就会读公开条款；未配置时 API 返回内置默认文本。给一个
 * “未启用条款”的中性兜底，免得每个经过登录页的 spec 都要自己登记；需要
 * 验证勾选拦截的 spec 会登记同名端点覆盖它。
 */
function installPolicyProbe(dispatcher: ApiDispatcher) {
  dispatcher.expect({
    method: "GET",
    path: apiPath("/policy"),
    responses: { 200: publicPolicyListSchema },
    times: { min: 0, max: 1_000 },
    fallback: true,
    handle: () => ({ status: 200, json: { policies: [] } }),
  })
  dispatcher.expect({
    method: "GET",
    path: apiPath("/policy/registration"),
    responses: { 200: registrationPolicyListSchema },
    times: { min: 0, max: 1_000 },
    fallback: true,
    handle: () => ({
      status: 200,
      json: { registrationConsentEnabled: false, policies: [] },
    }),
  })
}

/** 个人资料页的平台账号编辑器会单独取目录；默认给空目录。 */
function installPlatformAccountsProbe(dispatcher: ApiDispatcher) {
  dispatcher.expect({
    method: "GET",
    path: platformApiPath("/me/accounts"),
    responses: { 200: myPlatformAccountsSchema },
    times: { min: 0, max: 1_000 },
    fallback: true,
    handle: () => ({ status: 200, json: { catalog: [], entries: [] } }),
  })
}

/**
 * The wall detail dialog resolves series names and colours for the cards it
 * shows, so any spec that opens it would otherwise fail on this request.
 */
function installCharactersProbe(dispatcher: ApiDispatcher) {
  dispatcher.expect({
    method: "GET",
    path: exchangePath("/characters"),
    responses: { 200: namecardCharacterCatalogSchema },
    times: { min: 0, max: 1_000 },
    fallback: true,
    handle: () => ({
      status: 200,
      json: { agencies: [], categories: [], characters: [], units: [] },
    }),
  })
}

function installCharacterCandidatesProbe(dispatcher: ApiDispatcher) {
  dispatcher.expect({
    method: "GET",
    path: exchangePath("/characters/candidates"),
    query: namecardCharacterCandidatesQuerySchema,
    responses: { 200: namecardCharacterCandidatesSchema },
    times: { min: 0, max: 100 },
    fallback: true,
    handle: ({ query }) => ({
      status: 200,
      json: makeNamecardCharacterCandidates(query),
    }),
  })
}

function installSeriesProbe(dispatcher: ApiDispatcher) {
  dispatcher.expect({
    method: "GET",
    path: exchangePath("/series"),
    responses: { 200: fudabaSeriesListSchema },
    times: { min: 0, max: 1_000 },
    fallback: true,
    handle: () => ({ status: 200, json: { items: [] } }),
  })
}

/**
 * 属主名片管理器打开时会并发读布局，只关心卡片本身的 spec 不该为它单独登记，
 * 所以给一个空布局兜底（所有卡片落在默认分组、顺序照旧）。需要分组的 spec
 * 再登记同名端点，会替换掉这个兜底。
 */
function installCardLayoutProbe(dispatcher: ApiDispatcher) {
  dispatcher.expect({
    method: "GET",
    path: exchangeMyCardsLayoutPath(),
    responses: { 200: namecardCardLayoutSchema },
    times: { min: 0, max: 1_000 },
    fallback: true,
    handle: () => ({
      status: 200,
      json: {
        groups: [],
        defaultCardNumbers: [],
        quickCardNumbers: [],
        limit: NAMECARD_EXCHANGE_CARD_LIMIT,
      },
    }),
  })
}

export { expect } from "@playwright/test"
export type { ApiDispatcher } from "./api-dispatcher"

export type ApiTestOptions = {
  apiOrigins: string[]
  mapGuide: "seen" | "new"
  /** The inbox the shell's unread probe answers with; specs that read it set this. */
  inboxNotifications: NamecardNotification[]
}

let activeApi: ApiDispatcher | undefined

export const api = new Proxy({} as ApiDispatcher, {
  get(_target, property) {
    if (!activeApi) {
      throw new Error("Playwright API dispatcher is not active for this test")
    }
    const value = activeApi[property as keyof ApiDispatcher]
    return typeof value === "function" ? value.bind(activeApi) : value
  },
})

export const test = base.extend<
  { api: ApiDispatcher; mapGuideSetup: void } & ApiTestOptions
>({
  apiOrigins: [[], { option: true }],
  mapGuide: ["seen", { option: true }],
  mapGuideSetup: [
    async ({ context, mapGuide }, run) => {
      if (mapGuide === "seen")
        await context.addInitScript(() => {
          localStorage.setItem("ims:exchange-map-guide:v1", "done")
        })
      await run()
    },
    { auto: true },
  ],
  inboxNotifications: [[], { option: true }],
  api: [
    async ({ apiOrigins, baseURL, context, inboxNotifications }, run) => {
      if (!baseURL)
        throw new Error("Playwright API dispatcher requires baseURL")
      const dispatcher = new ApiDispatcher(baseURL, apiOrigins)
      await dispatcher.install(context)
      await installInboxStreamProbe(context, baseURL, apiOrigins)
      installInboxProbe(dispatcher, inboxNotifications)
      installPolicyProbe(dispatcher)
      installSeriesProbe(dispatcher)
      installCharactersProbe(dispatcher)
      installCharacterCandidatesProbe(dispatcher)
      installWallInsightsProbe(dispatcher)
      installPlatformAccountsProbe(dispatcher)
      installCardLayoutProbe(dispatcher)
      if (activeApi) {
        await dispatcher.dispose()
        throw new Error(
          "Playwright API dispatcher fixtures cannot overlap in one worker"
        )
      }
      activeApi = dispatcher

      const failures: unknown[] = []
      try {
        await run(dispatcher)
      } catch (error) {
        failures.push(error)
      } finally {
        activeApi = undefined
        try {
          await dispatcher.dispose()
        } catch (error) {
          failures.push(error)
        }
        try {
          dispatcher.assertSatisfied()
        } catch (error) {
          failures.push(error)
        }
      }

      if (failures.length === 1) throw failures[0]
      if (failures.length > 1) {
        throw new AggregateError(
          failures,
          "Playwright test and API dispatcher teardown both failed"
        )
      }
    },
    { auto: true },
  ],
})
