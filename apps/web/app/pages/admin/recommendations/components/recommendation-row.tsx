import {
  ArrowUpRightIcon,
  ImageIcon,
  LoaderCircleIcon,
  Trash2Icon,
} from "lucide-react"

import { AdminRowActions } from "~/components/admin/admin-ui"
import { TableCell, TableRow } from "~/components/ui/table"
import { Button, buttonVariants } from "~/components/ui/button"
import type { AdminRecommendation } from "~/lib/api"
import { NavigationLink } from "~/components/navigation/navigation-link"

const dateFormatter = new Intl.DateTimeFormat("zh-CN", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
})

function formatDate(value?: string | null) {
  if (!value) return ""
  const date = new Date(value)
  return Number.isNaN(date.valueOf()) ? value : dateFormatter.format(date)
}

export function RecommendationRow({
  recommendation,
  deleting,
  onDelete,
}: {
  recommendation: AdminRecommendation
  deleting: boolean
  onDelete: () => void
}) {
  return (
    <TableRow>
      <TableCell>
        <div className="flex min-w-48 items-center gap-3">
          <div className="flex aspect-4/3 w-16 shrink-0 items-center justify-center overflow-hidden rounded-md bg-muted text-muted-foreground">
            {recommendation.thumbnail || recommendation.image ? (
              <img
                src={recommendation.thumbnail || recommendation.image || ""}
                alt=""
                loading="lazy"
                className="size-full object-cover"
              />
            ) : (
              <ImageIcon className="size-5" aria-hidden="true" />
            )}
          </div>
          <span
            className="max-w-64 truncate font-medium"
            title={recommendation.title}
          >
            {recommendation.title}
          </span>
        </div>
      </TableCell>
      <TableCell>{recommendation.author || "—"}</TableCell>
      <TableCell>{formatDate(recommendation.date) || "—"}</TableCell>
      <TableCell>
        <AdminRowActions>
          <NavigationLink
            href={recommendation.content}
            target="_blank"
            rel="noreferrer"
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            <ArrowUpRightIcon data-icon="inline-start" aria-hidden="true" />{" "}
            查看原文
          </NavigationLink>
          <Button
            type="button"
            variant="destructive"
            size="sm"
            disabled={deleting}
            onClick={onDelete}
          >
            {deleting ? (
              <LoaderCircleIcon
                data-icon="inline-start"
                className="animate-spin"
              />
            ) : (
              <Trash2Icon data-icon="inline-start" />
            )}
            删除
          </Button>
        </AdminRowActions>
      </TableCell>
    </TableRow>
  )
}
