import { LoaderCircleIcon, LockIcon } from "lucide-react"
import { useEffect, useState } from "react"

import { NavigationLink } from "~/components/navigation/navigation-link"
import { useRetainedValue } from "~/lib/use-retained-value"
import { Alert, AlertDescription, AlertTitle } from "~/components/ui/alert"
import { Button } from "~/components/ui/button"
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog"
import { formatCredit } from "~/components/community/namecard-credit-format"
import { NamecardOwnerMark } from "~/components/community/namecard-owner-mark"
import { NamecardStatusBadge } from "~/components/community/namecard-status-badge"
import {
  getAdminNamecardDiff,
  type AdminNamecard,
  type AdminNamecardDiff,
} from "~/lib/api"
import { DiffArtwork, diffImageSlots } from "./diff-artwork"
import { ReviewDecisionFooter } from "./review-decision-footer"
import { ReviewFieldRows, useReviewLabels } from "./review-field-rows"

type DiffSide = AdminNamecardDiff["live"]

import { listRow, textRow, type DiffRow } from "./review-row-diff"

function creditsList(side: DiffSide): string[] {
  return side.credits.map(formatCredit).filter((text) => text.length > 0)
}

function charactersList(side: DiffSide): string[] {
  return side.favoriteCharacters.map((character) => character.name)
}

const YES_NO = (value: boolean) => (value ? "是" : "否")
/** 原创与 AI 是「声明」，没勾等于没声明，不等于否认。 */
const DECLARED = (value: boolean) => (value ? "是" : "未声明")
const EXCHANGE_MODES: Record<DiffSide["exchangeMode"], string> = {
  auto: "自动允许",
  manual: "手动允许",
  none: "不可交换",
}

/**
 * 字段顺序与编辑窗口一致；只有提交版本存在的字段才参与比较。
 */
/** 审核员看的是企划名称，不是 `765as` 这类代号；没给解析器时退回代号。 */
export interface DiffLabels {
  seriesList: (codes: readonly string[]) => string
}

const RAW_LABELS: DiffLabels = {
  seriesList: (codes) => codes.join("、"),
}

/**
 * 标签即时生效、不属于待审内容：契约把 `tags` 挂在 diff 根上，两版内容本身
 * 不带它。这里仍旧显式剥离，保证任何来源的 `tags` 都不会变成对比行。
 */
function withoutTags(side: DiffSide): DiffSide {
  const candidate = side as DiffSide & { tags?: unknown }
  if (!("tags" in candidate)) return side
  const next = { ...candidate }
  delete next.tags
  return next
}

export function diffFields(
  live: DiffSide,
  pending: DiffSide | null,
  labels: DiffLabels = RAW_LABELS
): DiffRow[] {
  const current = withoutTags(live)
  const next = withoutTags(pending ?? live)
  const submitted = pending !== null
  const text = (label: string, before: string, after: string) =>
    textRow(label, before, after, submitted)
  const list = (
    label: string,
    before: readonly string[],
    after: readonly string[],
    render: (values: readonly string[]) => string = RAW_LABELS.seriesList
  ) => listRow(label, before, after, render, submitted)
  return [
    text(
      "团体名片",
      YES_NO(current.isGroupCard === true),
      YES_NO(next.isGroupCard === true)
    ),
    text("制作人名称", current.producerName ?? "", next.producerName ?? ""),
    text(
      "制作人读音",
      current.producerReading ?? "",
      next.producerReading ?? ""
    ),
    text("所属团体", current.groupName ?? "", next.groupName ?? ""),
    text("制作日期", current.madeOn ?? "", next.madeOn ?? ""),
    list("企划", current.seriesCodes, next.seriesCodes, labels.seriesList),
    list("担当角色", charactersList(current), charactersList(next)),
    text("简介", current.bio ?? "", next.bio ?? ""),
    list("制作人员", creditsList(current), creditsList(next)),
    text("原创标记", DECLARED(current.isOriginal), DECLARED(next.isOriginal)),
    text("AI 标记", DECLARED(current.madeWithAi), DECLARED(next.madeWithAi)),
    text("交换说明", current.tradeNote ?? "", next.tradeNote ?? ""),
    text(
      "交换模式",
      EXCHANGE_MODES[current.exchangeMode],
      EXCHANGE_MODES[next.exchangeMode]
    ),
    text("公开显示", YES_NO(current.visible), YES_NO(next.visible)),
  ]
}

export interface ReviewOutcomeReason {
  label: "驳回理由" | "锁定理由"
  text: string
}

/**
 * 驳回/锁定是审核结论，不属于待审内容，所以不放进字段对比。
 * 首投驳回写在 `reviewReason`，整卡锁定写在 `lockReason`；已发布卡的
 * 待审版本被驳回/判违规时，线上状态仍是 `published`，结论要看 `reviewStatus`。
 */
export function reviewOutcomeReason(
  source: Pick<
    AdminNamecardDiff,
    "publicationStatus" | "reviewStatus" | "lockReason" | "reviewReason"
  >
): ReviewOutcomeReason | null {
  const locked =
    source.publicationStatus === "locked" || source.reviewStatus === "locked"
  if (locked) {
    const text = source.lockReason ?? source.reviewReason
    return text ? { label: "锁定理由", text } : null
  }
  const rejected =
    source.publicationStatus === "rejected" ||
    source.reviewStatus === "rejected"
  if (rejected) {
    const text = source.reviewReason ?? source.lockReason
    return text ? { label: "驳回理由", text } : null
  }
  return null
}

/**
 * 审核队列里的详情窗：左边对比两版的图片，右边逐字段对比文字，底部只留裁决按钮。
 */
export function NamecardReviewDialog({
  card: incomingCard,
  onOpenChange,
  onApprove,
  onReject,
  onLock,
}: {
  card: AdminNamecard | null
  onOpenChange: (open: boolean) => void
  onApprove: (card: AdminNamecard) => void
  onReject: (card: AdminNamecard) => void
  onLock: (card: AdminNamecard) => void
}) {
  const card = useRetainedValue(incomingCard)
  const labels = useReviewLabels()
  const [diff, setDiff] = useState<AdminNamecardDiff | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (!card) return
    let active = true
    getAdminNamecardDiff(card.id)
      .send()
      .then((next) => {
        if (active) setDiff(next)
      })
      .catch(() => {
        if (active) setFailed(true)
      })
    return () => {
      active = false
    }
  }, [card])

  const slots = diff ? diffImageSlots(diff.live, diff.pending) : []
  const fields = diff ? diffFields(diff.live, diff.pending, labels) : []
  const outcomeReason = diff ? reviewOutcomeReason(diff) : null
  const ownerUid = diff?.ownerUid ?? card?.ownerUid ?? null

  return (
    <Dialog open={incomingCard !== null} onOpenChange={onOpenChange}>
      <DialogContent layout="pinned" className="sm:max-w-5xl">
        <DialogHeader>
          <DialogTitle>名片 #{card?.id ?? ""}</DialogTitle>
          <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <span className="inline-flex min-w-0 items-center gap-1">
              {ownerUid ? (
                <NavigationLink
                  to={`/user/${ownerUid}`}
                  className="truncate underline-offset-2 hover:underline"
                >
                  {card?.producerName ?? `名片 #${card?.id ?? ""}`}
                </NavigationLink>
              ) : (
                <span className="truncate">
                  {card ? (card.producerName ?? `名片 #${card.id}`) : ""}
                </span>
              )}
              {card?.ownerAccountId ? <NamecardOwnerMark /> : null}
            </span>
            {card ? (
              <NamecardStatusBadge
                status={card.status}
                reviewStatus={card.reviewStatus}
              />
            ) : null}
          </div>
        </DialogHeader>
        <DialogBody>
          {failed ? (
            <p className="py-10 text-center text-sm text-muted-foreground">
              无法读取两版内容，请刷新后重试。
            </p>
          ) : !diff ? (
            <p className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
              <LoaderCircleIcon className="animate-spin" aria-hidden="true" />
              正在读取两版内容…
            </p>
          ) : (
            <>
              {outcomeReason ? (
                <Alert variant="destructive" className="mb-4">
                  <AlertTitle>{outcomeReason.label}</AlertTitle>
                  <AlertDescription className="whitespace-pre-wrap">
                    {outcomeReason.text}
                  </AlertDescription>
                </Alert>
              ) : null}
              <div className="grid gap-4 md:grid-cols-2">
                <DiffArtwork slots={slots} />
                <section aria-label="内容对比" className="min-w-0">
                  <ReviewFieldRows rows={fields} />
                </section>
              </div>
            </>
          )}
        </DialogBody>
        <ReviewDecisionFooter
          className="flex-nowrap justify-end gap-2 overflow-x-auto border-t bg-transparent"
          buttonClassName="min-h-11"
          approving={!card || card.status !== "pending"}
          rejecting={!card || card.status !== "pending"}
          onApprove={() => {
            // 两版对比读到的 revision 比列表行新，冲突重试才有意义。
            if (card)
              onApprove({ ...card, revision: diff?.revision ?? card.revision })
          }}
          onReject={() => {
            if (card) onReject(card)
          }}
        >
          <Button
            type="button"
            variant="destructive"
            className="min-h-11"
            disabled={!card || card.status === "locked"}
            onClick={() => {
              if (card) onLock(card)
            }}
          >
            <LockIcon data-icon="inline-start" aria-hidden="true" />
            锁定
          </Button>
        </ReviewDecisionFooter>
      </DialogContent>
    </Dialog>
  )
}
