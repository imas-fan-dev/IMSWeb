import { NavigationLink } from "~/components/navigation/navigation-link"

import gameDocument from "./game-document.html?raw"

// 游戏文档来自独立的纯静态版本；srcdoc 没有路径目录，需要显式声明资源根目录。
const embeddedGameDocument = gameDocument.replace(
  "<head>",
  [
    "<head>",
    '    <base href="/games/idolmatch/" />',
    "    <script>window.__idolMatchEmbedded = true</script>",
  ].join("\n")
)

export function meta() {
  return [
    { title: "星尘消消乐 · IDOL MATCH | IMSWeb" },
    {
      name: "description",
      content:
        "星尘消消乐是 IMSWeb 的 36 关像素三消小游戏：16 位舞台伙伴、6 大主题章节、聚光魔杖与安可星连锁；支持 IMSWeb 账号登录与本地制作人排行榜。电脑与手机浏览器均可游玩。",
    },
  ]
}

export default function IdolMatchPage() {
  return (
    <main className="flex h-dvh min-h-0 flex-col overflow-hidden bg-background text-foreground">
      <h1 className="sr-only">星尘消消乐 · IDOL MATCH</h1>
      <div className="flex shrink-0 items-center justify-between gap-3 border-b bg-background px-3 py-1.5 text-sm">
        <NavigationLink
          to="/"
          className="rounded-md px-1.5 py-1 font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          ← 返回 IMSWeb
        </NavigationLink>
        <p className="min-w-0 truncate text-xs text-muted-foreground">
          星光游戏厅 · 36 关三消 · 本地自动存档
        </p>
      </div>
      <iframe
        title="星尘消消乐 · IDOL MATCH — 36 关星光三消舞台"
        srcDoc={embeddedGameDocument}
        className="min-h-0 w-full flex-1 border-0 bg-[#0c0d11]"
        allow="autoplay; fullscreen"
      />
    </main>
  )
}
