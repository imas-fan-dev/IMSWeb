import { afterEach, beforeEach, describe, expect, it } from "vitest"

import {
  installFetchMock,
  requestDetails,
} from "@/tests/unit/support/api-client"
import { setCsrfCookie } from "@/tests/unit/support/auth-cookies"
import {
  BilibiliLinkError,
  normalizeBilibiliCoverUrl,
  parseBilibiliLink,
} from "~/lib/bilibili-link"

function pendingScript(): HTMLScriptElement {
  const script = document.head.querySelector("script")
  if (!script) throw new Error("JSONP script was not appended")
  return script
}

function callbackOf(script: HTMLScriptElement): string {
  return new URL(script.src).searchParams.get("callback") ?? ""
}

function respond(script: HTMLScriptElement, payload: unknown) {
  const callbacks = window as unknown as Record<string, unknown>
  const callback = callbacks[callbackOf(script)]
  if (typeof callback !== "function") throw new Error("JSONP callback missing")
  ;(callback as (value: unknown) => void)(payload)
}

const videoPayload = {
  code: 0,
  message: "OK",
  data: {
    bvid: "BV1xx411c7mD",
    title: "整段标题",
    pic: "http://i1.hdslb.com/bfs/archive/cover.jpg",
    owner: { name: "测试UP" },
    pages: [
      { page: 1, part: "第一集" },
      { page: 2, part: "第二集" },
    ],
  },
}

async function failureOf(pending: Promise<unknown>) {
  const error = await pending.then(
    () => null,
    (reason: unknown) => reason
  )
  if (!(error instanceof BilibiliLinkError))
    throw new Error("expected a BilibiliLinkError")
  return error
}

/** 短链接要先等后端应答，JSONP 脚本才会出现。 */
async function eventualScript(): Promise<HTMLScriptElement> {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    if (document.head.querySelector("script")) break
    await new Promise((resolve) => setTimeout(resolve, 5))
  }
  return pendingScript()
}

afterEach(() => {
  document.head.innerHTML = ""
})

describe("parseBilibiliLink", () => {
  it("loads the view endpoint through JSONP and maps the page title", async () => {
    const pending = parseBilibiliLink(
      "https://www.bilibili.com/video/BV1xx411c7mD?p=2"
    )
    const script = pendingScript()
    const url = new URL(script.src)
    expect(`${url.origin}${url.pathname}`).toBe(
      "https://api.bilibili.com/x/web-interface/view"
    )
    expect(url.searchParams.get("bvid")).toBe("BV1xx411c7mD")
    // JSONP 的开关参数：缺了 `jsonp=jsonp` 时接口只回裸 JSON，脚本会语法报错。
    expect(url.searchParams.get("jsonp")).toBe("jsonp")
    respond(script, videoPayload)

    await expect(pending).resolves.toEqual({
      status: "success",
      title: "第二集",
      up: "测试UP",
      std_url: "https://www.bilibili.com/video/BV1xx411c7mD?p=2",
      cover_url: "https://i1.hdslb.com/bfs/archive/cover.jpg",
    })
    expect(document.head.querySelector("script")).toBeNull()
  })

  it("accepts a bare av number and single-page videos", async () => {
    const pending = parseBilibiliLink("av80433022")
    const script = pendingScript()
    expect(new URL(script.src).searchParams.get("aid")).toBe("80433022")
    respond(script, {
      code: 0,
      data: {
        bvid: "BV1xx411c7mD",
        title: "标题",
        pic: "https://i0.hdslb.com/bfs/archive/cover.jpg",
        owner: { name: "UP" },
        pages: [{ page: 1, part: "第一集" }],
      },
    })

    await expect((await pending).std_url).toBe(
      "https://www.bilibili.com/video/BV1xx411c7mD"
    )
  })

  it("falls back to the av std_url when the view response omits bvid", async () => {
    const pending = parseBilibiliLink(
      "https://www.bilibili.com/video/av80433022?p=2"
    )
    const script = pendingScript()
    expect(new URL(script.src).searchParams.get("aid")).toBe("80433022")
    respond(script, {
      code: 0,
      data: {
        title: "无BV合集",
        pic: "",
        owner: { name: "老UP" },
        pages: [
          { page: 1, part: "P1" },
          { page: 2, part: "P2" },
        ],
      },
    })

    await expect(pending).resolves.toEqual({
      status: "success",
      title: "P2",
      up: "老UP",
      std_url: "https://www.bilibili.com/video/av80433022?p=2",
      cover_url: "",
    })
  })

  it("reports upstream error codes", async () => {
    const pending = parseBilibiliLink(
      "https://www.bilibili.com/video/BV1xx411c7mD"
    )
    respond(pendingScript(), { code: -404, message: "啥都木有" })

    await expect(pending).rejects.toThrow("啥都木有")
  })

  it("rejects when the requested page number does not exist", async () => {
    const failure = failureOf(
      parseBilibiliLink("https://www.bilibili.com/video/BV1xx411c7mD?p=9")
    )
    respond(pendingScript(), videoPayload)

    const error = await failure
    expect(error.message).toBe("该视频没有第 9 P（共 2 P），请核对链接")
    expect(error.draft).toBeUndefined()
  })

  it("rejects input without a recognisable id", async () => {
    await expect(
      parseBilibiliLink("https://example.com/video")
    ).rejects.toThrow("未检测到有效的 BV号/av号/收藏夹链接")
    expect(document.head.querySelector("script")).toBeNull()
  })

  it("does not fake folder parsing the browser cannot complete", async () => {
    await expect(
      parseBilibiliLink("https://www.bilibili.com/list/ml1176792")
    ).rejects.toThrow("收藏夹链接暂不支持自动解析")
    expect(document.head.querySelector("script")).toBeNull()
  })

  it("reports a blocked or unreachable endpoint", async () => {
    const pending = parseBilibiliLink("BV1xx411c7mD")
    pendingScript().dispatchEvent(new Event("error"))

    await expect(pending).rejects.toThrow("B站接口拒绝了本次解析")
    expect(document.head.querySelector("script")).toBeNull()
  })
})

describe("parseBilibiliLink with shared text", () => {
  it("reads the link out of the text the B站 site copies", async () => {
    const pending = parseBilibiliLink(
      "【【ML10周年】整段标题】 https://www.bilibili.com/video/BV1xx411c7mD/?p=2&share_source=copy_web&vd_source=abc"
    )
    const script = pendingScript()
    expect(new URL(script.src).searchParams.get("bvid")).toBe("BV1xx411c7mD")
    respond(script, videoPayload)

    await expect(pending).resolves.toMatchObject({
      title: "第二集",
      std_url: "https://www.bilibili.com/video/BV1xx411c7mD?p=2",
    })
  })

  it("keeps the shared title and a clean link when B站 blocks the lookup", async () => {
    const failure = failureOf(
      parseBilibiliLink(
        "【【MLTD】(中字)活动剧情-哔哩哔哩】 https://www.bilibili.com/video/BV1xx411c7mD?spm_id_from=333.999"
      )
    )
    pendingScript().dispatchEvent(new Event("error"))

    const error = await failure
    expect(error.message).toBe("B站接口拒绝了本次解析")
    expect(error.draft).toEqual({
      url: "https://www.bilibili.com/video/BV1xx411c7mD",
      title: "【MLTD】(中字)活动剧情",
    })
  })

  it("does not mistake a shared time stamp for the title and preserves ?t=", async () => {
    const failure = failureOf(
      parseBilibiliLink(
        "【精准空降到 01:23】 https://www.bilibili.com/video/BV1xx411c7mD/?t=83"
      )
    )
    pendingScript().dispatchEvent(new Event("error"))

    expect((await failure).draft).toEqual({
      url: "https://www.bilibili.com/video/BV1xx411c7mD?t=83",
      title: "",
    })

    const pending = parseBilibiliLink(
      "https://www.bilibili.com/video/BV1xx411c7mD/?p=2&t=83&share_source=copy_web"
    )
    respond(pendingScript(), videoPayload)
    await expect(pending).resolves.toMatchObject({
      title: "第二集",
      std_url: "https://www.bilibili.com/video/BV1xx411c7mD?p=2&t=83",
    })
  })

  it("offers a draft for risk control codes but not for missing videos", async () => {
    const blocked = failureOf(parseBilibiliLink("BV1xx411c7mD"))
    respond(pendingScript(), { code: -352, message: "风控校验失败" })
    expect((await blocked).draft?.url).toBe(
      "https://www.bilibili.com/video/BV1xx411c7mD"
    )

    const missing = failureOf(parseBilibiliLink("BV1xx411c7mD"))
    respond(pendingScript(), { code: -404, message: "啥都木有" })
    expect((await missing).draft).toBeUndefined()
  })

  it("turns both favorites addresses into a draft link", async () => {
    for (const input of [
      "https://www.bilibili.com/list/ml1176792",
      "https://space.bilibili.com/9/favlist?fid=1176792&ftype=create",
    ]) {
      expect((await failureOf(parseBilibiliLink(input))).draft?.url).toBe(
        "https://www.bilibili.com/list/ml1176792"
      )
    }
  })
})

describe("parseBilibiliLink with short links", () => {
  beforeEach(() => {
    setCsrfCookie("backoffice", "bilibili-link-test")
  })

  it("expands the short link on the server and looks it up in the browser", async () => {
    const fetchMock = installFetchMock().mockResolvedValue(
      Response.json({
        status: "success",
        title: "",
        up: "",
        std_url: "https://www.bilibili.com/video/BV1xx411c7mD?p=2",
        cover_url: "",
      })
    )
    const pending = parseBilibiliLink(
      "【整段标题-哔哩哔哩】 https://b23.tv/AbC123x"
    )
    const script = await eventualScript()
    expect(new URL(script.src).searchParams.get("bvid")).toBe("BV1xx411c7mD")
    respond(script, videoPayload)

    await expect(pending).resolves.toMatchObject({
      title: "第二集",
      up: "测试UP",
      std_url: "https://www.bilibili.com/video/BV1xx411c7mD?p=2",
    })
    const request = requestDetails(fetchMock.mock.calls[0] ?? [])
    expect(new URL(request.url, window.location.origin).pathname).toBe(
      "/api/wiki/parse_bilibili"
    )
    expect(JSON.parse(String(request.body))).toEqual({
      url: "https://b23.tv/AbC123x",
    })
  })

  it("does not read ids out of the random short code", async () => {
    const fetchMock = installFetchMock().mockResolvedValue(
      Response.json({ status: "error", msg: "短链接无效或已失效" })
    )

    const error = await failureOf(parseBilibiliLink("https://b23.tv/aXml12b"))
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(error.draft?.url).toBe("https://b23.tv/aXml12b")
  })

  it("skips the server when the short address already carries the id", async () => {
    const fetchMock = installFetchMock()
    const pending = parseBilibiliLink("https://b23.tv/BV1xx411c7mD")
    respond(pendingScript(), videoPayload)

    await expect(pending).resolves.toMatchObject({ up: "测试UP" })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("keeps the short link and shared title when it cannot be expanded", async () => {
    installFetchMock().mockResolvedValue(
      Response.json({ status: "error", msg: "短链接无效或已失效" })
    )

    const error = await failureOf(
      parseBilibiliLink("【整段标题-哔哩哔哩】 https://b23.tv/AbC123x")
    )
    expect(error.message).toBe("短链接没能换成视频地址：短链接无效或已失效")
    expect(error.draft).toEqual({
      url: "https://b23.tv/AbC123x",
      title: "整段标题",
    })
    expect(document.head.querySelector("script")).toBeNull()
  })
})

describe("normalizeBilibiliCoverUrl", () => {
  it("upgrades B站 CDN covers to https", () => {
    expect(
      normalizeBilibiliCoverUrl("http://i1.hdslb.com/bfs/archive/a.jpg#frag")
    ).toBe("https://i1.hdslb.com/bfs/archive/a.jpg")
  })

  it("drops hosts and paths outside the image CDN allowlist", () => {
    expect(normalizeBilibiliCoverUrl("https://evil.example/bfs/a.jpg")).toBe("")
    expect(normalizeBilibiliCoverUrl("https://i1.hdslb.com/other/a.jpg")).toBe(
      ""
    )
    expect(
      normalizeBilibiliCoverUrl("https://i1.hdslb.com:8443/bfs/a.jpg")
    ).toBe("")
    expect(normalizeBilibiliCoverUrl(undefined)).toBe("")
  })
})
