import { CheckIcon, ContactRoundIcon } from "lucide-react"
import type { ReactNode } from "react"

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
import { Button } from "~/components/ui/button"
import { AdminPagination } from "~/components/admin/admin-pagination"
import { NamecardOwnerMark } from "~/components/community/namecard-owner-mark"
import { NamecardStatusBadge } from "~/components/community/namecard-status-badge"
import { Badge } from "~/components/ui/badge"
import type { AdminNamecard } from "~/lib/api"
import { namecardDateLabel } from "~/lib/namecards/dates"
import { NAMECARD_ORIGIN_OPTIONS } from "./namecard-status-options"
import { NamecardMediaPreview } from "./namecard-media-preview"
import { NamecardQueueSkeleton } from "./namecard-queue-skeleton"
import type { NamecardQueue } from "./use-namecard-queue"

/**
 * 后台投稿审核与信息修改共用的队列面板：记录表、加载/错误/空态与分页。
 *
 * 行内的裁决按钮由页面通过 `renderRowActions` 注入，卡片打开后的去向也由页面
 * 决定，因为两处的用途不同（看审核详情 / 直接改资料）。
 */
export function NamecardQueuePanel({
  queue,
  openCardLabel,
  onOpenCard,
  renderRowActions,
}: {
  queue: NamecardQueue
  /** 打开卡片那个按钮的无障碍名称。 */
  openCardLabel: (card: AdminNamecard) => string
  onOpenCard: (card: AdminNamecard) => void
  renderRowActions: (card: AdminNamecard) => ReactNode
}) {
  const { cards, pageInfo, loading, error, listFocusRef, page, changePage } =
    queue

  return (
    <>
      <AdminResultsPanel
        footer={
          <AdminPagination
            total={pageInfo.total}
            className="w-full"
            page={page}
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
            icon={ContactRoundIcon}
            title="无法读取名片队列"
            description="请确认管理会话有效，然后刷新页面重试。"
          />
        ) : cards.length ? (
          <AdminResultsTable label="名片队列内容" scrollRef={listFocusRef}>
            <TableHeader>
              <TableRow>
                <TableHead>名片</TableHead>
                <TableHead>投稿来源</TableHead>
                <TableHead>收录日期</TableHead>
                <TableHead>页数</TableHead>
                <TableHead>状态</TableHead>
                <TableHead className="text-right">操作</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {cards.map((card) => {
                const origin = NAMECARD_ORIGIN_OPTIONS.find(
                  (option) => option.value === card.origin
                )
                const createdDate = namecardDateLabel(card.createdAt)

                return (
                  <TableRow key={card.id} data-namecard-id={card.id}>
                    <TableCell>
                      <div className="flex min-w-48 items-center gap-3">
                        <div className="w-20 shrink-0">
                          <NamecardMediaPreview
                            pages={card.pages}
                            altBase={`名片 #${card.id}`}
                            pageCount={card.pageCount}
                          />
                        </div>
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-1.5">
                            <span
                              className="max-w-56 truncate font-medium"
                              title={card.producerName ?? undefined}
                            >
                              {card.producerName ?? `名片 #${card.id}`}
                            </span>
                            {card.ownerAccountId ? <NamecardOwnerMark /> : null}
                          </div>
                          <div className="flex max-w-64 items-baseline gap-2 text-xs text-muted-foreground">
                            <span className="shrink-0 tabular-nums">
                              #{card.id}
                            </span>
                            {card.producerReading ? (
                              <span
                                className="truncate"
                                title={`制作人读法：${card.producerReading}`}
                              >
                                {card.producerReading}
                              </span>
                            ) : null}
                          </div>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant="secondary">
                        {origin?.label ?? "其他来源"}
                      </Badge>
                    </TableCell>
                    <TableCell className="tabular-nums">
                      {createdDate ? (
                        <time dateTime={createdDate}>{createdDate}</time>
                      ) : (
                        "—"
                      )}
                    </TableCell>
                    <TableCell className="tabular-nums">
                      {card.pageCount} 页
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1.5">
                        <NamecardStatusBadge
                          status={card.status}
                          reviewStatus={card.reviewStatus}
                        />
                        {card.reviewStatus === "pending" ? (
                          <Badge variant="outline">新版本</Badge>
                        ) : null}
                      </div>
                    </TableCell>
                    <TableCell>
                      <AdminRowActions>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          aria-label={openCardLabel(card)}
                          onClick={() => onOpenCard(card)}
                        >
                          详情
                        </Button>
                        {renderRowActions(card)}
                      </AdminRowActions>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </AdminResultsTable>
        ) : (
          <AdminEmptyState
            icon={CheckIcon}
            title="当前页没有名片"
            description="新的名片投稿会显示在这里。"
          />
        )}
      </AdminResultsPanel>
    </>
  )
}
