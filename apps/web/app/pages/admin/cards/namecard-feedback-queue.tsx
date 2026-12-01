import { FlagIcon } from "lucide-react"
import { useCallback, useEffect, useState } from "react"
import { useSearchParams } from "react-router"

import {
  AdminEmptyState,
  AdminResultsPanel,
  AdminResultsTable,
  AdminRowActions,
} from "~/components/admin/admin-ui"
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "~/components/ui/table"
import { AdminPagination } from "~/components/admin/admin-pagination"
import { Button } from "~/components/ui/button"
import { feedbackReasonLabel } from "~/pages/community/exchange/components/namecard-feedback-model"
import { NamecardQueueSkeleton } from "./namecard-queue-skeleton"
import {
  getAdminNamecardFeedback,
  type AdminNamecardFeedback,
  type AdminNamecardFeedbackList,
} from "~/lib/api"
import { NamecardManageDialog } from "./namecard-manage-dialog"
import { NamecardMediaPreview } from "./namecard-media-preview"

/**
 * `reloadToken` lets the page header's refresh button re-read the queue:
 * the button lives outside this component but must refresh whatever tab
 * is showing.
 */
export function NamecardFeedbackQueue({
  reloadToken = 0,
}: {
  reloadToken?: number
}) {
  const [searchParams, setSearchParams] = useSearchParams()
  const requestedPage = Number(searchParams.get("page") ?? "1")
  const page =
    Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1
  const [items, setItems] = useState<AdminNamecardFeedback[]>([])
  const [pageInfo, setPageInfo] = useState<
    AdminNamecardFeedbackList["pageInfo"]
  >({ page: 1, pageSize: 12, total: 0, totalPages: 0, hasNextPage: false })
  const [loadedKey, setLoadedKey] = useState<string | null>(null)
  const [localToken, setLocalToken] = useState(0)
  const [error, setError] = useState(false)
  const [openItem, setOpenItem] = useState<AdminNamecardFeedback | null>(null)

  const applyPage = useCallback((next: AdminNamecardFeedbackList) => {
    setItems(next.data)
    setPageInfo(next.pageInfo)
  }, [])

  // Loading is derived from the request key: a new page or a refresh makes the
  // rows stale immediately without writing state from inside the effect.
  const loadKey = `${page}:${reloadToken}:${localToken}`
  const loading = loadedKey !== loadKey

  useEffect(() => {
    let active = true
    void getAdminNamecardFeedback(page)
      .send()
      .then((next) => {
        if (active) {
          applyPage(next)
          setError(false)
        }
      })
      .catch(() => {
        if (active) setError(true)
      })
      .finally(() => {
        if (active) setLoadedKey(loadKey)
      })
    return () => {
      active = false
    }
  }, [applyPage, loadKey, page])

  function refresh() {
    setLocalToken((token) => token + 1)
  }

  function changePage(nextPage: number) {
    const next = new URLSearchParams(searchParams)
    next.set("page", String(Math.max(1, nextPage)))
    setSearchParams(next)
  }

  return (
    <>
      <AdminResultsPanel
        footer={
          <AdminPagination
            total={pageInfo.total}
            className="w-full"
            page={pageInfo.page}
            totalPages={pageInfo.totalPages}
            disabled={loading}
            onChange={changePage}
          />
        }
      >
        {loading ? (
          <NamecardQueueSkeleton />
        ) : error ? (
          <AdminEmptyState
            icon={FlagIcon}
            title="无法读取反馈队列"
            description="请确认管理会话有效，然后刷新页面重试。"
          />
        ) : items.length ? (
          <AdminResultsTable label="反馈队列内容">
            <TableHeader>
              <TableRow>
                <TableHead>名片</TableHead>
                <TableHead>反馈人</TableHead>
                <TableHead>反馈原因</TableHead>
                <TableHead className="text-right">操作</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((item) => (
                <TableRow key={item.id} data-feedback-id={item.id}>
                  <TableCell>
                    <div className="flex min-w-48 items-center gap-3">
                      <div className="w-20 shrink-0">
                        <NamecardMediaPreview
                          pages={item.pages}
                          altBase={`名片 #${item.cardNumber}`}
                          pageCount={item.pageCount}
                        />
                      </div>
                      <div>
                        <p className="max-w-56 truncate font-medium">
                          {item.producerName ?? `名片 #${item.cardNumber}`}
                        </p>
                        <span className="text-xs text-muted-foreground">
                          #{item.cardNumber}
                        </span>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>{item.reporterName}</TableCell>
                  <TableCell>
                    <p>{feedbackReasonLabel(item.reason)}</p>
                    {item.detail ? (
                      <p
                        className="max-w-56 truncate text-xs text-muted-foreground"
                        title={item.detail}
                      >
                        {item.detail}
                      </p>
                    ) : null}
                  </TableCell>
                  <TableCell>
                    <AdminRowActions>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        aria-label={`处理反馈 #${item.id}`}
                        onClick={() => setOpenItem(item)}
                      >
                        处理反馈
                      </Button>
                    </AdminRowActions>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </AdminResultsTable>
        ) : (
          <AdminEmptyState
            icon={FlagIcon}
            title="没有待处理的反馈"
            description="名片墙上提交的反馈会显示在这里。"
          />
        )}
      </AdminResultsPanel>

      {openItem ? (
        <NamecardManageDialog
          cardNumber={openItem.cardNumber}
          feedback={{
            id: openItem.id,
            reason: openItem.reason,
            detail: openItem.detail,
            reporterName: openItem.reporterName,
          }}
          onClose={() => setOpenItem(null)}
          onSaved={() => {
            setOpenItem(null)
            refresh()
          }}
        />
      ) : null}
    </>
  )
}
