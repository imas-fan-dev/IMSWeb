import { Skeleton } from "~/components/ui/skeleton"

/**
 * 名片队列加载态，使用与记录行接近的高度。
 */
export function NamecardQueueSkeleton() {
  return (
    <div className="grid gap-2" aria-label="正在加载名片队列">
      {[0, 1, 2, 3].map((index) => (
        <Skeleton key={index} className="h-16 w-full" />
      ))}
    </div>
  )
}
