import { useRequest } from "alova/client"
import {
  LoaderCircleIcon,
  MinusIcon,
  PlusIcon,
  RefreshCwIcon,
} from "lucide-react"
import { useState } from "react"

import { EditorialArticleBody } from "~/components/editorial/editorial-article-body"
import { PageShell } from "~/components/shared/page-shell"
import { Alert, AlertDescription, AlertTitle } from "~/components/ui/alert"
import { Button } from "~/components/ui/button"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "~/components/ui/collapsible"
import { getPublicPolicies, isApiError, type PublicPolicy } from "~/lib/api"

const revisionFormatter = new Intl.DateTimeFormat("zh-CN", {
  year: "numeric",
  month: "long",
  day: "numeric",
})

function revisionLabel(value: string | null): string {
  if (!value) return "修订于 2026年11月28日"
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return "修订时间未知"
  return `修订于 ${revisionFormatter.format(date)}`
}

function PolicyEntry({ policy }: { policy: PublicPolicy }) {
  const [open, setOpen] = useState(false)

  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <CollapsibleTrigger
        render={
          <button
            type="button"
            className="flex w-full items-center gap-4 bg-primary/4 px-4 py-3.5 text-left transition-colors outline-none hover:bg-primary/8 focus-visible:ring-3 focus-visible:ring-ring/50 sm:px-5"
          />
        }
      >
        <span className="flex min-w-0 flex-1 items-baseline gap-3">
          <span className="truncate text-base font-medium text-foreground">
            {policy.title}
          </span>
          <span className="shrink-0 text-xs text-muted-foreground">
            {revisionLabel(policy.updatedAt)}
          </span>
        </span>
        {open ? (
          <MinusIcon
            aria-hidden="true"
            className="size-4 shrink-0 text-muted-foreground"
          />
        ) : (
          <PlusIcon
            aria-hidden="true"
            className="size-4 shrink-0 text-muted-foreground"
          />
        )}
      </CollapsibleTrigger>
      <CollapsibleContent
        keepMounted
        inert={!open}
        className="h-(--collapsible-panel-height) overflow-hidden transition-[height,opacity] duration-700 ease-interactive data-ending-style:h-0 data-ending-style:opacity-0 data-starting-style:h-0 data-starting-style:opacity-0 motion-reduce:transition-none"
      >
        <div className="bg-card px-4 py-5 sm:px-5">
          <EditorialArticleBody html={policy.html} />
        </div>
      </CollapsibleContent>
    </Collapsible>
  )
}

export function meta() {
  return [{ title: "网站政策 | IMSWeb" }]
}

export default function PolicyPage() {
  const { loading, error, data, send } = useRequest(getPublicPolicies())

  if (loading) {
    return (
      <PageShell width="read">
        <p className="inline-flex items-center gap-2 text-sm text-muted-foreground">
          <LoaderCircleIcon
            className="size-4 animate-spin"
            aria-hidden="true"
          />
          正在读取网站政策
        </p>
      </PageShell>
    )
  }

  if (error) {
    return (
      <PageShell width="read">
        <Alert>
          <AlertTitle>网站政策暂时无法载入</AlertTitle>
          <AlertDescription>
            {isApiError(error) ? error.message : "请稍后重试。"}
          </AlertDescription>
        </Alert>
        <Button type="button" variant="outline" onClick={() => void send()}>
          <RefreshCwIcon data-icon="inline-start" aria-hidden="true" />
          重试
        </Button>
      </PageShell>
    )
  }

  const policies = data?.policies ?? []

  return (
    <PageShell width="read">
      <header className="mb-6">
        <p className="text-xs font-medium tracking-[0.18em] text-primary">
          SITE POLICY
        </p>
        <h1 className="mt-1 text-2xl font-semibold">网站政策</h1>
        <p className="mt-2 text-sm/6 text-muted-foreground">
          点击条款展开详情。注册页会要求确认其中被指定为必读的部分。
        </p>
      </header>
      {policies.length === 0 ? (
        <p className="text-sm text-muted-foreground">暂无网站政策。</p>
      ) : (
        <div className="flex flex-col gap-2">
          {policies.map((policy) => (
            <PolicyEntry key={policy.id} policy={policy} />
          ))}
        </div>
      )}
    </PageShell>
  )
}
