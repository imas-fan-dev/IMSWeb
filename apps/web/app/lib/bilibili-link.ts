import type { BilibiliParseResult } from "@imsweb/contracts/wiki"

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
      () => finish(new Error("解析 B站链接超时，请检查网络后重试")),
      JSONP_TIMEOUT_MS
    )
    callbacks[callbackName] = (payload: T) => finish(undefined, payload)
    script.async = true
    // 4xx/5xx 响应（包括 WAF 的 403 错误页）走这里，而不是 JSONP 回调。
    script.onerror = () =>
      finish(new Error("B站接口拒绝了本次解析，请稍后重试或手动填写"))
    script.src = `${BILIBILI_API_ORIGIN}${path}?${query.toString()}`
    document.head.append(script)
  })
}

/**
 * 把 B站链接或裸 ID 解析成后台表单需要的标题、UP 主和规范 URL。
 * 解析失败时抛出带中文说明的错误，调用方直接展示即可。
 */
export async function parseBilibiliLink(
  input: string
): Promise<BilibiliParseResult> {
  const text = input.trim()
  const bvid = /(BV[0-9A-Za-z]{10})/.exec(text)?.[1]
  const aid = /av(\d+)/i.exec(text)?.[1]
  const mediaId = /ml(\d+)/i.exec(text)?.[1]
  if (!bvid && !aid && !mediaId)
    throw new Error("未检测到有效的 BV号/av号/收藏夹链接")
  // 收藏夹信息接口只在 Referer 为 bilibili.com 时才允许 JSONP，浏览器无法伪造
  // 该请求头，所以这里只回填规范 URL，标题和 UP 主交给人工填写。
  if (!bvid && !aid) {
    throw new Error(
      `收藏夹链接暂不支持自动解析，请手动填写标题和 UP 主（收藏夹地址：${BILIBILI_FOLDER_HOST}${mediaId}）`
    )
  }
  const pageNumber = Number(/[?&]p=(\d+)/.exec(text)?.[1] ?? "1")
  const envelope = await requestBilibiliJsonp<
    BilibiliEnvelope<BilibiliVideoData>
  >("/x/web-interface/view", bvid ? { bvid } : { aid: aid ?? "" })
  if (envelope.code !== 0)
    throw new Error(envelope.message || "B站返回了未知错误")
  const data = envelope.data
  const pages = Array.isArray(data?.pages) ? data.pages : []
  const page =
    pages.find((candidate) => candidate.page === pageNumber) ?? pages[0]
  const title = pages.length > 1 && page?.part ? page.part : data?.title
  return {
    status: "success",
    title: String(title ?? ""),
    up: String(data?.owner?.name ?? ""),
    std_url: `${BILIBILI_VIDEO_HOST}${String(data?.bvid ?? bvid ?? "")}${
      pageNumber > 1 ? `?p=${pageNumber}` : ""
    }`,
    cover_url: normalizeBilibiliCoverUrl(data?.pic),
  }
}
