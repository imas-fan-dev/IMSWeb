import { cn } from "~/lib/utils"

/**
 * 纯文本里的空行分段：连续空行只产生一个段间距，段内换行保留，
 * 连续空格由 `pre-line` 折叠。审核对比仍用 `pre-wrap`，那里要看原始差异。
 */
export function MultilineText({
  text,
  className,
}: {
  text: string
  className?: string
}) {
  const paragraphs = text
    .replace(/\r\n?/g, "\n")
    .split(/\n[^\S\n]*\n+/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean)

  return (
    <div className={cn("space-y-2", className)}>
      {paragraphs.map((paragraph, index) => (
        <p key={index} className="whitespace-pre-line">
          {paragraph}
        </p>
      ))}
    </div>
  )
}
