import { ShieldCheckIcon } from "lucide-react"

/**
 * 名片墙的无文字认领标记：有主名片在制作人名后只留一个盾牌，
 * 审核队列沿用同一个视觉信号，不额外占一行文案。
 */
export function NamecardOwnerMark() {
  return (
    <span
      className="inline-flex shrink-0 items-center text-success"
      title="已绑定注册账号"
    >
      <ShieldCheckIcon aria-hidden="true" className="size-4" />
      <span className="sr-only">已绑定注册账号</span>
    </span>
  )
}
