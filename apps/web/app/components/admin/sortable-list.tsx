import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core"
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import { GripVerticalIcon } from "lucide-react"
import {
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react"

import { Button } from "~/components/ui/button"
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "~/components/ui/tooltip"
import { cn } from "~/lib/utils"

type SortableEntity = { id: string }

const ARROW_KEYS = new Set(["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"])

function SortableRow<Item extends SortableEntity>({
  item,
  label,
  disabled,
  tooltipOpen,
  onTooltipOpenChange,
  children,
}: {
  item: Item
  label: string
  disabled: boolean
  tooltipOpen: boolean
  onTooltipOpenChange: (open: boolean) => void
  children: ReactNode
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: item.id, disabled })

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        "grid grid-cols-[2.5rem_minmax(0,1fr)] items-stretch border-b bg-card last:border-b-0",
        isDragging && "relative z-10 shadow-md ring-1 ring-ring/40"
      )}
    >
      <div className="flex items-center justify-center border-r bg-muted/25">
        <Tooltip
          open={!isDragging && tooltipOpen}
          onOpenChange={(nextOpen) => {
            if (!isDragging) onTooltipOpenChange(nextOpen)
          }}
        >
          <TooltipTrigger
            render={
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="touch-none"
                disabled={disabled}
                aria-label={`拖动排序：${label}`}
                {...attributes}
                {...listeners}
              >
                <GripVerticalIcon />
              </Button>
            }
          />
          <TooltipContent>拖动排序</TooltipContent>
        </Tooltip>
      </div>
      <div className="min-w-0 px-4">{children}</div>
    </div>
  )
}

export function SortableList<Item extends SortableEntity>({
  items,
  disabled = false,
  getLabel,
  renderItem,
  onReorder,
  onDraggingChange,
  className,
}: {
  items: Item[]
  disabled?: boolean
  getLabel: (item: Item) => string
  renderItem: (item: Item, index: number) => ReactNode
  onReorder: (items: Item[]) => void
  /** 开始和结束拖动时各通知一次；弹窗用它判断 Esc 是取消拖动还是关闭弹窗。 */
  onDraggingChange?: (dragging: boolean) => void
  className?: string
}) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )

  const dragging = useRef(false)
  const [openTooltipId, setOpenTooltipId] = useState<string | null>(null)

  function setDragging(value: boolean) {
    dragging.current = value
    if (value) setOpenTooltipId(null)
    onDraggingChange?.(value)
  }

  // 弹窗会拦下方向键，不让它传到 document，而键盘拖动正是在 document 上听方向键。
  // 只在弹窗里拖动时转交一份；弹窗外本来就收得到，不能重复。
  function forwardArrowKey(event: KeyboardEvent<HTMLDivElement>) {
    if (!dragging.current || !ARROW_KEYS.has(event.code)) return
    if (!event.currentTarget.closest('[role="dialog"]')) return
    event.preventDefault()
    event.stopPropagation()
    event.currentTarget.ownerDocument.dispatchEvent(
      new window.KeyboardEvent("keydown", {
        key: event.key,
        code: event.code,
        cancelable: true,
      })
    )
  }

  function dragEnded(event: DragEndEvent) {
    setDragging(false)
    if (!event.over || event.active.id === event.over.id) return
    const from = items.findIndex((item) => item.id === event.active.id)
    const to = items.findIndex((item) => item.id === event.over?.id)
    if (from < 0 || to < 0) return
    onReorder(arrayMove(items, from, to))
  }

  return (
    <TooltipProvider>
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragStart={() => setDragging(true)}
        onDragCancel={() => setDragging(false)}
        onDragEnd={dragEnded}
      >
        <SortableContext
          items={items.map((item) => item.id)}
          strategy={verticalListSortingStrategy}
        >
          <div
            className={cn("border-y", className)}
            onKeyDown={forwardArrowKey}
          >
            {items.map((item, index) => (
              <SortableRow
                key={item.id}
                item={item}
                label={getLabel(item)}
                disabled={disabled}
                tooltipOpen={openTooltipId === item.id}
                onTooltipOpenChange={(nextOpen) =>
                  setOpenTooltipId((current) =>
                    nextOpen
                      ? item.id
                      : current === item.id
                        ? null
                        : current
                  )
                }
              >
                {renderItem(item, index)}
              </SortableRow>
            ))}
          </div>
        </SortableContext>
      </DndContext>
    </TooltipProvider>
  )
}
