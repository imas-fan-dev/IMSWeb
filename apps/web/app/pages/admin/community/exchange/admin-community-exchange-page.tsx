import { CheckIcon, RefreshCwIcon } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { useOutletContext } from "react-router"
import {
  AdminEmptyState,
  AdminPageHeader,
  AdminResultsLayout,
  AdminResultsPanel,
  AdminResultsTable,
  AdminResultCount,
  AdminRowActions,
  AdminStatus,
} from "~/components/admin/admin-ui"
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "~/components/ui/table"
import { NavigationLink } from "~/components/navigation/navigation-link"
import { Alert, AlertDescription, AlertTitle } from "~/components/ui/alert"
import { Badge } from "~/components/ui/badge"
import { Button } from "~/components/ui/button"
import { Skeleton } from "~/components/ui/skeleton"
import { Tabs, TabsList, TabsTrigger } from "~/components/ui/tabs"
import {
  getAdminOfficeReviews,
  isApiError,
  sendWithAbort,
  type AdminOfficeReview,
  type AdminOfficeReviewState,
} from "~/lib/api"
import {
  AdminOfficeDialog,
  type OfficeDialogMode,
} from "./office-review-dialog"
import {
  officeOwnerLabel,
  officeReviewerLabel,
  reviewStateLabels,
  userManagementHref,
} from "./office-review-model"
import { officeStatusLabels } from "~/pages/account/me/offices/office-location-model"

const states: readonly AdminOfficeReviewState[] = [
  "pending",
  "published",
  "rejected",
]
export function meta() {
  return [{ title: "事务所审核 | IMSWeb" }]
}

export default function AdminCommunityExchangePage() {
  const context = useOutletContext<{
    adminSession?: { adminRole?: string | null }
  } | null>()
  const canManageUsers = context?.adminSession?.adminRole === "super_admin"
  const [state, setState] = useState<AdminOfficeReviewState>("pending")
  const [items, setItems] = useState<AdminOfficeReview[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [refresh, setRefresh] = useState(0)
  const [selected, setSelected] = useState<{
    id: string
    mode: OfficeDialogMode
  } | null>(null)
  const generation = useRef(0)
  useEffect(() => {
    const controller = new AbortController(),
      current = ++generation.current
    void (async () => {
      await Promise.resolve()
      if (controller.signal.aborted) return
      setLoading(true)
      setError("")
      try {
        const result = await sendWithAbort(
          getAdminOfficeReviews(state),
          controller.signal
        )
        if (generation.current === current) setItems(result.items)
      } catch (cause) {
        if (!controller.signal.aborted && generation.current === current)
          setError(isApiError(cause) ? cause.message : "审核队列载入失败")
      } finally {
        if (!controller.signal.aborted && generation.current === current)
          setLoading(false)
      }
    })()
    return () => {
      controller.abort()
      generation.current += 1
    }
  }, [state, refresh])
  return (
    <AdminResultsLayout>
      <AdminPageHeader
        eyebrow="EXCHANGE OFFICE REVIEW"
        title="事务所审核"
        description="查看事务所资料与地图位置，按当前状态处理审核、发布或撤回。"
        actions={
          <Button
            variant="outline"
            disabled={loading}
            onClick={() => setRefresh((value) => value + 1)}
          >
            <RefreshCwIcon data-icon="inline-start" />
            刷新
          </Button>
        }
      />
      <div className="sticky top-0 z-10 rounded-lg border bg-background p-3">
        <Tabs
          value={state}
          onValueChange={(value) => {
            if (states.includes(value as AdminOfficeReviewState))
              setState(value as AdminOfficeReviewState)
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <TabsList aria-label="事务所审核状态">
              {states.map((value) => (
                <TabsTrigger key={value} value={value}>
                  {reviewStateLabels[value]}
                </TabsTrigger>
              ))}
            </TabsList>
            <Badge variant="outline" aria-live="polite">
              {loading ? "正在读取" : `${items.length} 条记录`}
            </Badge>
          </div>
        </Tabs>
      </div>
      <AdminResultsPanel
        footer={
          !loading && !error ? <AdminResultCount total={items.length} /> : null
        }
      >
        {loading ? (
          <div className="grid gap-3" aria-label="正在读取审核队列">
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
          </div>
        ) : error ? (
          <Alert variant="destructive">
            <AlertTitle>无法读取审核队列</AlertTitle>
            <AlertDescription>
              {error}
              <Button
                variant="outline"
                onClick={() => setRefresh((value) => value + 1)}
              >
                重试
              </Button>
            </AlertDescription>
          </Alert>
        ) : !items.length ? (
          <AdminEmptyState
            icon={CheckIcon}
            title={`${reviewStateLabels[state]}队列为空`}
            description="该状态下暂时没有事务所记录。"
          />
        ) : (
          <AdminResultsTable label="事务所列表">
            <TableHeader>
              <TableRow>
                <TableHead>事务所</TableHead>
                <TableHead>所在地</TableHead>
                <TableHead>提交账号</TableHead>
                <TableHead>审核人员</TableHead>
                <TableHead>状态</TableHead>
                <TableHead className="text-right">操作</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((item) => (
                <TableRow key={item.office.id}>
                  <TableCell className="font-medium">
                    {item.office.name}
                  </TableCell>
                  <TableCell className="min-w-36 whitespace-normal">
                    {item.office.city} · {item.office.address}
                  </TableCell>
                  <TableCell>
                    {canManageUsers ? (
                      <NavigationLink
                        className="underline underline-offset-2"
                        href={userManagementHref(item.owner.id)}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {officeOwnerLabel(item)}
                      </NavigationLink>
                    ) : (
                      officeOwnerLabel(item)
                    )}
                  </TableCell>
                  <TableCell>{officeReviewerLabel(item)}</TableCell>
                  <TableCell>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <AdminStatus
                        tone={
                          item.office.reviewState === "rejected"
                            ? "danger"
                            : item.office.reviewState === "published"
                              ? "success"
                              : "warning"
                        }
                      >
                        {reviewStateLabels[item.office.reviewState]}
                      </AdminStatus>
                      {item.office.status !== "active" ? (
                        <Badge variant="outline">
                          {officeStatusLabels[item.office.status]}
                        </Badge>
                      ) : null}
                    </div>
                    {item.office.reviewState === "rejected" &&
                    item.office.reviewNote ? (
                      <p className="mt-1 max-w-56 text-xs wrap-break-word whitespace-normal text-destructive">
                        拒绝理由：<span>{item.office.reviewNote}</span>
                      </p>
                    ) : null}
                  </TableCell>
                  <TableCell>
                    <AdminRowActions>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          setSelected({ id: item.office.id, mode: "details" })
                        }
                      >
                        查看详情
                      </Button>
                      <Button
                        size="sm"
                        variant={
                          item.office.reviewState === "rejected"
                            ? "default"
                            : "outline"
                        }
                        disabled={
                          item.office.status === "archived" ||
                          item.office.reviewInProgress
                        }
                        onClick={() =>
                          setSelected({ id: item.office.id, mode: "edit" })
                        }
                      >
                        {item.office.reviewState === "rejected"
                          ? "修改并重新提交"
                          : "编辑"}
                      </Button>
                      {item.office.reviewState !== "rejected" ? (
                        <Button
                          size="sm"
                          variant={
                            item.office.reviewState === "published"
                              ? "outline"
                              : "default"
                          }
                          disabled={
                            item.office.status !== "active" ||
                            item.office.reviewInProgress
                          }
                          onClick={() =>
                            setSelected({
                              id: item.office.id,
                              mode:
                                item.office.reviewState === "published"
                                  ? "withdraw"
                                  : "review",
                            })
                          }
                        >
                          {item.office.reviewState === "published"
                            ? "撤回发布"
                            : "发布"}
                        </Button>
                      ) : null}
                    </AdminRowActions>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </AdminResultsTable>
        )}
      </AdminResultsPanel>
      {selected ? (
        <AdminOfficeDialog
          key={selected.id}
          officeId={selected.id}
          initialMode={selected.mode}
          canManageUsers={canManageUsers}
          onClose={() => setSelected(null)}
          onChanged={() => setRefresh((value) => value + 1)}
        />
      ) : null}
    </AdminResultsLayout>
  )
}
