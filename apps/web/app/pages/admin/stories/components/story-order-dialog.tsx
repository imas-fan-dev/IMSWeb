import {
  ArrowDownIcon,
  ArrowDownToLineIcon,
  ArrowUpDownIcon,
  ArrowUpIcon,
  ArrowUpToLineIcon,
  LoaderCircleIcon,
} from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { toast } from "sonner"

import { SortableList } from "~/components/admin/sortable-list"
import { Button } from "~/components/ui/button"
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "~/components/ui/empty"
import {
  isApiError,
  saveWikiStoryOrder,
  type WikiAdminStories,
} from "~/lib/api"
import { errorMessage, type WikiAdminCategory } from "./wiki-workbench-model"

/** 列表项的 `id` 用字符串，是拖动排序组件的要求。 */
type OrderItem = { id: string; name: string; detail: string }

function orderItems(
  stories: WikiAdminStories,
  category: WikiAdminCategory | null
): OrderItem[] {
  if (category) {
    return stories.cards
      .filter((card) => card.category === category.name)
      .map((card) => ({
        id: String(card.cardId),
        name: card.cardName,
        detail: card.subtitle,
      }))
  }
  const cardCounts = new Map<string, number>()
  for (const card of stories.cards) {
    cardCounts.set(card.category, (cardCounts.get(card.category) ?? 0) + 1)
  }
  return stories.categories.map(({ id, name }) => ({
    id: String(id),
    name,
    detail: `${cardCounts.get(name) ?? 0} 张卡片`,
  }))
}

/** 调整一个内容页的分类顺序；传入 `category` 时改为调整该分类下的卡片顺序。 */
export function StoryOrderDialog({
  stories,
  category,
  onOpenChange,
  onSaved,
}: {
  stories: WikiAdminStories
  category: WikiAdminCategory | null
  onOpenChange: (open: boolean) => void
  onSaved: () => void
}) {
  const [initialItems] = useState(() => orderItems(stories, category))
  const [items, setItems] = useState(initialItems)
  const [saving, setSaving] = useState(false)
  const dragging = useRef(false)
  const actionButtonRefs = useRef(new Map<string, HTMLButtonElement>())
  const pendingFocus = useRef<{ id: string; target: "up" | "down" } | null>(
    null
  )
  const changed = items.some((item, index) => item !== initialItems[index])

  function setActionButtonRef(key: string, element: HTMLButtonElement | null) {
    if (element) actionButtonRefs.current.set(key, element)
    else actionButtonRefs.current.delete(key)
  }

  useEffect(() => {
    const focusRequest = pendingFocus.current
    if (!focusRequest) return
    pendingFocus.current = null
    const targetButton = actionButtonRefs.current.get(
      `${focusRequest.id}:${focusRequest.target}`
    )
    if (targetButton && !targetButton.disabled) {
      targetButton.focus()
    }
  }, [items])

  function move(
    from: number,
    to: number,
    sourceAction: "top" | "up" | "down" | "bottom"
  ) {
    const movedItem = items[from]
    if (!movedItem || from === to) return
    if ((sourceAction === "top" || sourceAction === "up") && to === 0) {
      pendingFocus.current = { id: movedItem.id, target: "down" }
    } else if (
      (sourceAction === "bottom" || sourceAction === "down") &&
      to === items.length - 1
    ) {
      pendingFocus.current = { id: movedItem.id, target: "up" }
    }
    setItems((current) => {
      const next = [...current]
      next.splice(to, 0, ...next.splice(from, 1))
      return next
    })
  }

  async function save() {
    setSaving(true)
    try {
      await saveWikiStoryOrder({
        agencyId: stories.agency.id,
        idolId: stories.idol.id,
        categoryId: category?.id ?? null,
        ids: items.map(({ id }) => Number(id)),
        expectedIds: initialItems.map(({ id }) => Number(id)),
      }).send()
      toast.success(category ? "卡片顺序已保存" : "分类顺序已保存")
      onOpenChange(false)
      onSaved()
    } catch (error) {
      toast.error(errorMessage(error))
      // 期间有人改过分类或卡片：关掉弹窗并重新读取，再打开就是最新顺序。
      if (isApiError(error) && error.status === 409) {
        onOpenChange(false)
        onSaved()
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open, details) => {
        // 拖到一半按 Esc 只取消这次拖动，弹窗和已经排好的顺序都留着；
        // 按键要继续往外传，拖动组件收到后才会取消。
        if (dragging.current && details.reason === "escape-key") {
          details.cancel()
          details.allowPropagation()
          return
        }
        if (!saving) onOpenChange(open)
      }}
    >
      <DialogContent layout="pinned" className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>
            {category ? `调整“${category.name}”的卡片顺序` : "调整分类顺序"}
          </DialogTitle>
          <DialogDescription>
            {stories.agency.name} · {stories.idol.name}
            。拖动左侧手柄或用右侧按钮移动，保存后公开页按此顺序显示，只影响当前内容页。
          </DialogDescription>
        </DialogHeader>

        <DialogBody>
          {items.length <= 1 ? (
            <Empty className="min-h-40 border">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <ArrowUpDownIcon aria-hidden="true" />
                </EmptyMedia>
                <EmptyTitle>
                  {items.length === 0
                    ? `暂无可排序的${category ? "卡片" : "分类"}`
                    : `无需调整${category ? "卡片" : "分类"}顺序`}
                </EmptyTitle>
                <EmptyDescription>
                  {items.length === 0
                    ? `当前没有可排序的${category ? "卡片" : "分类"}。`
                    : `当前只有 1 ${category ? "张卡片" : "个分类"}（${items[0]?.name}），至少需要 2 项才可排序。`}
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <SortableList
              items={items}
              disabled={saving}
              getLabel={(item) => item.name}
              onReorder={setItems}
              onDraggingChange={(value) => {
                dragging.current = value
              }}
              renderItem={(item, index) => (
                <div className="flex min-w-0 items-center gap-2 py-2">
                  <span className="w-6 shrink-0 text-right text-xs text-muted-foreground tabular-nums">
                    {index + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">
                      {item.name}
                    </span>
                    {item.detail ? (
                      <span className="block truncate text-xs text-muted-foreground">
                        {item.detail}
                      </span>
                    ) : null}
                  </span>
                  <span className="flex shrink-0">
                    <Button
                      type="button"
                      size="icon-sm"
                      variant="ghost"
                      aria-label={`移到最前 ${item.name}`}
                      title="移到最前"
                      disabled={saving || index === 0}
                      onClick={() => move(index, 0, "top")}
                    >
                      <ArrowUpToLineIcon />
                    </Button>
                    <Button
                      ref={(element) =>
                        setActionButtonRef(`${item.id}:up`, element)
                      }
                      type="button"
                      size="icon-sm"
                      variant="ghost"
                      aria-label={`上移 ${item.name}`}
                      title="上移"
                      disabled={saving || index === 0}
                      onClick={() => move(index, index - 1, "up")}
                    >
                      <ArrowUpIcon />
                    </Button>
                    <Button
                      ref={(element) =>
                        setActionButtonRef(`${item.id}:down`, element)
                      }
                      type="button"
                      size="icon-sm"
                      variant="ghost"
                      aria-label={`下移 ${item.name}`}
                      title="下移"
                      disabled={saving || index === items.length - 1}
                      onClick={() => move(index, index + 1, "down")}
                    >
                      <ArrowDownIcon />
                    </Button>
                    <Button
                      type="button"
                      size="icon-sm"
                      variant="ghost"
                      aria-label={`移到最后 ${item.name}`}
                      title="移到最后"
                      disabled={saving || index === items.length - 1}
                      onClick={() => move(index, items.length - 1, "bottom")}
                    >
                      <ArrowDownToLineIcon />
                    </Button>
                  </span>
                </div>
              )}
            />
          )}
        </DialogBody>

        <DialogFooter>
          <DialogClose
            render={
              <Button type="button" variant="outline" disabled={saving} />
            }
          >
            取消
          </DialogClose>
          <Button
            type="button"
            disabled={saving || !changed}
            onClick={() => void save()}
          >
            {saving ? (
              <LoaderCircleIcon
                data-icon="inline-start"
                className="animate-spin"
              />
            ) : null}
            保存顺序
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
