import {
  AppleIcon,
  ArrowUpRightIcon,
  DownloadIcon,
  InfoIcon,
  ShieldCheckIcon,
  SmartphoneIcon,
} from "lucide-react"
import { useEffect, useState } from "react"

import { NavigationLink } from "~/components/navigation/navigation-link"
import { PageShell } from "~/components/shared/page-shell"
import { SeriesAccentStrip } from "~/components/shared/series-accent-strip"
import { Alert, AlertDescription, AlertTitle } from "~/components/ui/alert"
import { Badge } from "~/components/ui/badge"
import { buttonVariants } from "~/components/ui/button"
import { Card, CardContent } from "~/components/ui/card"
import { appReleasesUrl, getLatestAppRelease, type AppRelease } from "~/lib/api"
import { cn } from "~/lib/utils"
import { siteSeoOrigin } from "~/lib/site-seo"

import { appDownloads } from "./app-release"

type ReleaseState = AppRelease | "loading" | "unavailable" | null

const installSteps = {
  ios: [
    "在电脑上安装 iLoader，并用数据线连接设备、信任这台电脑。Windows 需先安装 iTunes。",
    "打开 iLoader，登录 Apple ID，选择已连接的设备，再选择 Install IPA 并选中下载的 .ipa 文件。",
    "在设备的“设置 → 通用 → VPN 与设备管理”中信任开发者证书；iOS 16 及以上还需开启“开发者模式”。",
    "免费 Apple ID 的签名有效期为 7 天，到期前用 iLoader 重新安装。",
  ],
  android: [
    "下载 .apk 后，在浏览器或文件管理器中允许安装未知来源应用。",
    "打开安装包完成安装，首次启动时授予通知与相机等所需权限。",
    "后续正式版本直接覆盖安装即可；预览包需先卸载一次。",
  ],
} as const

export function meta() {
  const origin = siteSeoOrigin(import.meta.env.VITE_IMS_PUBLIC_SITE_ORIGIN)
  return [
    { title: "移动 App | IMSWeb" },
    {
      name: "description",
      content: "下载 IMSWeb 官方移动端最新正式版，支持 iOS 与 Android。",
    },
    { tagName: "link", rel: "canonical", href: new URL("/app", origin).href },
  ]
}

export default function AppDownloadPage() {
  const [state, setState] = useState<ReleaseState>("loading")
  useEffect(() => {
    let active = true
    void getLatestAppRelease().then(
      (release) => {
        if (active) setState(release)
      },
      () => {
        if (active) setState("unavailable")
      }
    )
    return () => {
      active = false
    }
  }, [])
  const release = typeof state === "object" ? state : null

  return (
    <PageShell width="default">
      <header className="grid gap-7 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-center">
        <img
          src="/brand/imsweb-app-icon.png"
          alt=""
          width={1024}
          height={1024}
          className="size-24 rounded-[24%] shadow-sm ring-1 ring-foreground/10 sm:size-28"
        />
        <div>
          <p className="text-xs font-medium tracking-widest text-primary uppercase">
            Mobile App
          </p>
          <h1 className="mt-2 text-3xl font-semibold text-balance sm:text-4xl">
            把 IMSWeb 装进口袋
          </h1>
          <p className="mt-3 max-w-2xl text-sm/6 text-muted-foreground">
            官方 iOS 与 Android 客户端。浏览剧情、参与社区，
            在手机上继续你的制作人工作。
          </p>
          <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-2">
            <div role="status" className="flex flex-wrap items-center gap-3">
              {release ? (
                <>
                  <Badge variant="secondary">v{release.version} · 正式版</Badge>
                  <time
                    dateTime={release.releasedOn}
                    className="text-xs text-muted-foreground"
                  >
                    {release.releasedOn} 发布
                  </time>
                </>
              ) : (
                <span className="text-xs text-muted-foreground">
                  {state === "loading"
                    ? "正在查询最新版本…"
                    : state === "unavailable"
                      ? "暂时无法获取版本，可前往 GitHub 查看发布记录。"
                      : "暂无同时提供 iOS 与 Android 安装包的正式版。"}
                </span>
              )}
            </div>
            <NavigationLink
              href={release?.url ?? appReleasesUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
            >
              查看发布记录
              <ArrowUpRightIcon className="size-3" aria-hidden="true" />
            </NavigationLink>
          </div>
        </div>
      </header>

      <SeriesAccentStrip className="mt-8 h-1.5 overflow-hidden rounded-full" />

      <section aria-labelledby="download-heading" className="mt-10">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h2 id="download-heading" className="text-xl font-semibold">
            选择你的设备
          </h2>
          <p className="text-xs text-muted-foreground">
            同一版本，按平台分别打包
          </p>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {appDownloads.map((download) => {
            const Icon =
              download.platform === "ios" ? AppleIcon : SmartphoneIcon
            const asset = release?.downloads[download.platform]
            return (
              <Card key={download.platform} className="h-full">
                <CardContent className="flex h-full flex-col p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <span className="grid size-9 place-items-center rounded-lg bg-muted">
                        <Icon className="size-5" aria-hidden="true" />
                      </span>
                      <div>
                        <h3 className="text-lg font-semibold">
                          {download.name}
                        </h3>
                        <p className="text-xs text-muted-foreground">
                          {download.installation}
                        </p>
                      </div>
                    </div>
                    <Badge variant="outline">{download.extension}</Badge>
                  </div>

                  <p className="mt-4 text-sm/6 text-muted-foreground">
                    {download.summary}
                  </p>

                  <dl className="mt-4 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1.5 border-t pt-4 text-xs">
                    <dt className="text-muted-foreground">系统要求</dt>
                    <dd>{download.requirement}</dd>
                    {asset && (
                      <>
                        <dt className="text-muted-foreground">文件名</dt>
                        <dd className="truncate font-mono">{asset.fileName}</dd>
                      </>
                    )}
                  </dl>

                  <p className="mt-3 flex items-start gap-1.5 text-xs/5 text-muted-foreground">
                    <ShieldCheckIcon
                      className="mt-0.5 size-3.5 shrink-0"
                      aria-hidden="true"
                    />
                    {download.note}
                  </p>

                  {asset && (
                    <NavigationLink
                      href={asset.url}
                      download={asset.fileName}
                      className={cn(
                        buttonVariants({ size: "lg" }),
                        "mt-5 w-full"
                      )}
                    >
                      <DownloadIcon aria-hidden="true" />
                      下载 {download.name} 版
                    </NavigationLink>
                  )}
                </CardContent>
              </Card>
            )
          })}
        </div>
      </section>

      <section
        aria-labelledby="install-heading"
        className="mt-12 border-t pt-8"
      >
        <h2 id="install-heading" className="text-xl font-semibold">
          安装步骤
        </h2>
        <div className="mt-6 grid gap-8 sm:grid-cols-2">
          {appDownloads.map((download) => {
            const Icon =
              download.platform === "ios" ? AppleIcon : SmartphoneIcon
            return (
              <div key={download.platform}>
                <h3 className="flex items-center gap-2 text-sm font-semibold">
                  <Icon className="size-4" aria-hidden="true" />
                  {download.name}
                </h3>
                <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm/6 text-muted-foreground">
                  {installSteps[download.platform].map((step) => (
                    <li key={step}>{step}</li>
                  ))}
                </ol>
              </div>
            )
          })}
        </div>

        <section
          aria-labelledby="sidestore-heading"
          className="mt-8 rounded-xl border bg-muted/20 p-5"
        >
          <h3 id="sidestore-heading" className="text-sm font-semibold">
            iOS：使用 SideStore 自动续签
          </h3>
          <p className="mt-2 text-sm/6 text-muted-foreground">
            SideStore 可以管理并自动刷新通过它安装的 IPA。若想使用自动续签，
            请先用 iLoader 安装 SideStore，再从 SideStore 安装 IMSWeb。
          </p>
          <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm/6 text-muted-foreground">
            <li>
              打开 iLoader，选择设备并执行 Install
              SideStore，按提示在设备上信任开发者证书并开启开发者模式。
            </li>
            <li>
              打开 SideStore，登录同一个 Apple ID，连接 LocalDevVPN，并先刷新
              SideStore 自身。
            </li>
            <li>
              在 SideStore 的 My Apps 中点击添加，选择已下载的 IMSWeb .ipa
              安装；通过 iLoader 直接安装的 IMSWeb 不会由 SideStore 自动续签。
            </li>
            <li>
              保持 LocalDevVPN 与后台刷新可用。SideStore
              会在签名到期前尝试自动刷新； 若系统限制了后台执行，请在到期前打开
              SideStore 手动刷新。
            </li>
          </ol>
          <p className="mt-3 text-xs text-muted-foreground">
            免费 Apple ID 同时最多保留 3 个自签应用（包括 SideStore 本身），
            并受每周 10 个 App ID 的限制。
          </p>
        </section>

        <Alert className="mt-8">
          <InfoIcon aria-hidden="true" />
          <AlertTitle>已知限制</AlertTitle>
          <AlertDescription>
            部分以站点绝对路径引用的历史图片在 App 内可能无法显示；
            主要浏览、账号与社区功能不受影响。iOS 安装包未签名， iMessage
            与邮件中的下载链接建议在浏览器中打开。Android
            预览包与正式包签名不同，切换时需先卸载。
          </AlertDescription>
        </Alert>
      </section>

      <section aria-labelledby="notes-heading" className="mt-12 border-t pt-8">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="notes-heading" className="text-xl font-semibold">
            {release ? `v${release.version} 更新内容` : "更新内容"}
          </h2>
          <NavigationLink
            href={release?.url ?? appReleasesUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
          >
            在 GitHub 查看发布
            <ArrowUpRightIcon className="size-3.5" aria-hidden="true" />
          </NavigationLink>
        </div>
        <p className="mt-6 text-xs text-muted-foreground">
          本版本为 GitHub 直接分发的正式构建，尚未上架 App Store 或 Google
          Play。安装前请确认下载地址来自本页或项目 GitHub Release。
        </p>
      </section>
    </PageShell>
  )
}
