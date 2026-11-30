import { cn } from "~/lib/utils"

/**
 * 纯文本按换行分段：每个换行都产生一个段落，连续换行只算一个段边界。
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
    .split(/\n+/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean)

  return (
    <div className={cn("space-y-1", className)}>
      {paragraphs.map((paragraph, index) => (
        <p key={index} className="whitespace-pre-line">
          {paragraph}
        </p>
      ))}
    </div>
  )
}
