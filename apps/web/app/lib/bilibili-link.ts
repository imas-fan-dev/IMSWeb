import type { BilibiliParseResult } from "@imsweb/contracts/wiki"
import { expandBilibiliShortLink, isApiError } from "~/lib/api"

// Bilibili 的公开接口不再由服务端代取：
// - `api.bilibili.com` 不给外站发 CORS 头，并且对带外站 `Origin` 的请求直接返回
//   403，所以浏览器里的 `fetch` 一定失败；
// - 服务端出网 IP 又会被同一道 WAF 挡成 403 错误页（解析接口因此不可用）。
// 因此解析放到浏览器里走接口的 JSONP 模式：`<script>` 加载不受 CORS 约束，
// 出网用的是访客自己的 IP。这条链路只依赖 `code/message/data` 三个字段。
const JSONP_TIMEOUT_MS = 10_000
const BILIBILI_API_ORIGIN = "https://api.bilibili.com"
const BILIBILI_VIDEO_HOST = "https://www.bilibili.com/video/"
const BILIBILI_FOLDER_HOST = "https://www.bilibili.com/list/ml"
// 短码是随机字母数字，可能碰巧含有 av12、ml12，所以要先于编号识别；
// b23.tv/BV… 这类直接带编号的地址不用还原。
const BILIBILI_SHORT_LINK =
  /\bb23\.tv\/(?!(?:BV[0-9A-Za-z]{10}|(?:av|ml)\d+)\b)([0-9A-Za-z]+)/i
// 接口用 JSON 返回的风控和限流：视频本身没问题，只是这次没让查。
const BILIBILI_BLOCKED_CODES = new Set([-352, -412, -509, -799])
const BILIBILI_IMAGE_HOST = /^i\d+\.hdslb\.com$/i

interface BilibiliPage {
  page?: number
  part?: unknown
}

interface BilibiliVideoData {
  title?: unknown
  bvid?: unknown
  pic?: unknown
  owner?: { name?: unknown }
  pages?: BilibiliPage[]
}

interface BilibiliEnvelope<T> {
  code?: number
  message?: string
  data?: T
}

/** 没查到标题时仍然确定的内容：整理好的链接，以及分享文字里带的标题。 */
export interface BilibiliLinkDraft {
  url: string
  title: string
}

/** 说明可以直接展示给用户；带 `draft` 时，表单应保留其中的内容再请人补全。 */
export class BilibiliLinkError extends Error {
  readonly draft?: BilibiliLinkDraft

  constructor(message: string, draft?: BilibiliLinkDraft) {
    super(message)
    this.name = "BilibiliLinkError"
    this.draft = draft
  }
}

let jsonpSequence = 0

/**
 * 只接受 B站图片 CDN 的 `bfs` 路径，并把 `http` 升级成 `https`；其余一律丢弃。
 * 服务端写入前会用同样的规则再校验一次，这里提前过滤是为了不让后台表单里出现
 * 会触发混合内容拦截的封面地址。
 */
export function normalizeBilibiliCoverUrl(value: unknown): string {
  if (typeof value !== "string" || !value.trim()) return ""
  try {
    const url = new URL(value.trim())
    if (url.protocol === "http:") url.protocol = "https:"
    if (
      url.protocol !== "https:" ||
      url.port ||
      url.username ||
      url.password ||
      !BILIBILI_IMAGE_HOST.test(url.hostname) ||
      !url.pathname.startsWith("/bfs/")
    )
      return ""
    url.hash = ""
    return url.href
  } catch {
    return ""
  }
}

function requestBilibiliJsonp<T>(
  path: string,
  params: Record<string, string>
): Promise<T> {
  if (typeof document === "undefined")
    return Promise.reject(new Error("当前环境无法解析 B站链接"))
  const callbackName = `__imswebBilibili${Date.now().toString(36)}${++jsonpSequence}`
  const query = new URLSearchParams({
    ...params,
    jsonp: "jsonp",
    callback: callbackName,
  })
  const script = document.createElement("script")
  const callbacks = window as unknown as Record<string, unknown>
  return new Promise<T>((resolve, reject) => {
    let settled = false
    const finish = (error?: Error, payload?: T) => {
      if (settled) return
      settled = true
      window.clearTimeout(timer)
      delete callbacks[callbackName]
      script.onload = null
      script.onerror = null
      script.remove()
      if (error) reject(error)
      else resolve(payload as T)
    }
    const timer = window.setTimeout(
      () => finish(new Error("解析 B站链接超时")),
      JSONP_TIMEOUT_MS
    )
    callbacks[callbackName] = (payload: T) => finish(undefined, payload)
    script.async = true
    script.onload = () => {
      if (!settled) finish(new Error("B站接口返回格式异常"))
    }
    // 4xx/5xx 响应（包括 WAF 的 403 错误页）走这里，而不是 JSONP 回调。
    script.onerror = () => finish(new Error("B站接口拒绝了本次解析"))
    script.src = `${BILIBILI_API_ORIGIN}${path}?${query.toString()}`
    document.head.append(script)
  })
}

/**
 * 从粘贴的内容里取出链接和标题。B站的分享文字有两种：
 * - 手机 App：`【标题-哔哩哔哩】 https://b23.tv/xxxxxxx`
 * - 网页：`【标题】 https://www.bilibili.com/video/BV…/?share_source=…`
 */
function readInput(input: string): { target: string; title: string } {
  const text = input.trim()
  const link = /https?:\/\/[^\s【】]+/i.exec(text)?.[0]
  if (!link) return { target: text, title: "" }
  const shared = /^【(.+)】\s*https?:/i.exec(text)?.[1] ?? ""
  // 网页的「精准空降」分享只写时间点，不是标题。
  const title = shared.startsWith("精准空降到")
    ? ""
    : shared.replace(/-哔哩哔哩$/, "").trim()
  return { target: link, title }
}

function parseUrl(value: string): URL | null {
  try {
    return new URL(value)
  } catch {
    return null
  }
}

function parseStartTime(value: string | null | undefined): string | null {
  const trimmed = value?.trim() ?? ""
  if (!/^\d+(?:\.\d+)?$/.test(trimmed)) return null
  const seconds = Number(trimmed)
  return Number.isFinite(seconds) && seconds > 0 ? trimmed : null
}

function identify(target: string) {
  const url = parseUrl(target)
  // av/ml 只在路径里找，避免把跟踪参数里的字母数字误认成编号。
  const path = url?.pathname ?? target
  const favorites =
    url?.hostname === "space.bilibili.com" ? url.searchParams.get("fid") : null
  const startTime = parseStartTime(
    url?.searchParams.get("t") ?? /[?&]t=(\d+(?:\.\d+)?)/.exec(target)?.[1]
  )
  return {
    bvid: /(BV[0-9A-Za-z]{10})/.exec(target)?.[1],
    aid: /av(\d+)/i.exec(path)?.[1],
    mediaId: /ml(\d+)/i.exec(path)?.[1] ?? /^\d+$/.exec(favorites ?? "")?.[0],
    pageNumber: Number(/[?&]p=(\d+)/.exec(target)?.[1] ?? "1"),
    startTime,
  }
}

function videoUrl(
  id: string,
  pageNumber: number,
  startTime: string | null = null
): string {
  const params = new URLSearchParams()
  if (pageNumber > 1) params.set("p", String(pageNumber))
  if (startTime) params.set("t", startTime)
  const query = params.toString()
  return `${BILIBILI_VIDEO_HOST}${id}${query ? `?${query}` : ""}`
}

async function expandShortLink(url: string, title: string): Promise<string> {
  try {
    return (await expandBilibiliShortLink(url).send()).std_url
  } catch (error) {
    const reason = isApiError(error) ? `：${error.message}` : ""
    throw new BilibiliLinkError(`短链接没能换成视频地址${reason}`, {
      url,
      title,
    })
  }
}

/**
 * 把 B站链接、分享文字或裸 ID 解析成后台表单需要的标题、UP 主和规范 URL。
 * 解析失败时抛出 `BilibiliLinkError`。
 */
export async function parseBilibiliLink(
  input: string
): Promise<BilibiliParseResult> {
  const { target, title: sharedTitle } = readInput(input)
  const shortCode = BILIBILI_SHORT_LINK.exec(target)?.[1]
  const { bvid, aid, mediaId, pageNumber, startTime } = identify(
    shortCode
      ? await expandShortLink(`https://b23.tv/${shortCode}`, sharedTitle)
      : target
  )
  if (!bvid && !aid && !mediaId)
    throw new BilibiliLinkError("未检测到有效的 BV号/av号/收藏夹链接")
  // 收藏夹信息接口只在 Referer 为 bilibili.com 时才允许 JSONP，浏览器无法伪造
  // 该请求头，所以这里只回填规范 URL，标题和 UP 主交给人工填写。
  if (!bvid && !aid) {
    throw new BilibiliLinkError("收藏夹链接暂不支持自动解析", {
      url: `${BILIBILI_FOLDER_HOST}${mediaId}`,
      title: sharedTitle,
    })
  }
  const draft = {
    url: videoUrl(bvid ?? `av${aid}`, pageNumber, startTime),
    title: sharedTitle,
  }
  let envelope: BilibiliEnvelope<BilibiliVideoData>
  try {
    envelope = await requestBilibiliJsonp(
      "/x/web-interface/view",
      bvid ? { bvid } : { aid: aid ?? "" }
    )
  } catch (error) {
    throw new BilibiliLinkError((error as Error).message, draft)
  }
  if (envelope.code !== 0) {
    throw new BilibiliLinkError(
      `B站返回：${envelope.message || "未知错误"}`,
      BILIBILI_BLOCKED_CODES.has(envelope.code ?? 0) ? draft : undefined
    )
  }
  const data = envelope.data
  const pages = Array.isArray(data?.pages) ? data.pages : []
  const matchedPage = pages.find((candidate) => candidate.page === pageNumber)
  if (pageNumber > 1 && !matchedPage) {
    throw new BilibiliLinkError(
      pages.length > 0
        ? `该视频没有第 ${pageNumber} P（共 ${pages.length} P），请核对链接`
        : `该视频没有第 ${pageNumber} P，请核对链接`
    )
  }
  const page = matchedPage ?? pages[0]
  const title = pages.length > 1 && page?.part ? page.part : data?.title
  const resolvedId =
    (typeof data?.bvid === "string" && data.bvid.trim()) ||
    bvid ||
    (aid ? `av${aid}` : "")
  return {
    status: "success",
    title: String(title ?? ""),
    up: String(data?.owner?.name ?? ""),
    std_url: videoUrl(resolvedId, pageNumber, startTime),
    cover_url: normalizeBilibiliCoverUrl(data?.pic),
  }
}
