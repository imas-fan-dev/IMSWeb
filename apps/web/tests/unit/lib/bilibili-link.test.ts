import { afterEach, describe, expect, it } from "vitest"

import {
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

  it("reports upstream error codes", async () => {
    const pending = parseBilibiliLink(
      "https://www.bilibili.com/video/BV1xx411c7mD"
    )
    respond(pendingScript(), { code: -404, message: "啥都木有" })

    await expect(pending).rejects.toThrow("啥都木有")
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
