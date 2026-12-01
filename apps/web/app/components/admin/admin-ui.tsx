import { SlidersHorizontalIcon, type LucideIcon } from "lucide-react"
import { useId, useState, type ComponentProps, type ReactNode } from "react"

import { Badge } from "~/components/ui/badge"
import { Button } from "~/components/ui/button"
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "~/components/ui/card"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "~/components/ui/empty"
import { Table } from "~/components/ui/table"
import { cn } from "~/lib/utils"

export const adminControlClass =
  "h-10 w-full rounded-lg border bg-background px-3 text-sm shadow-xs outline-none transition-[color,box-shadow] placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 focus-visible:ring-inset disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 file:mr-3 file:border-0 file:bg-transparent file:text-xs file:font-medium"

export const adminTextareaClass = cn(
  adminControlClass,
  "min-h-36 resize-y py-2 font-mono leading-6"
)

export function AdminField({
  label,
  htmlFor,
  description,
  children,
  className,
}: {
  label: string
  htmlFor?: string
  description?: string
  children: ReactNode
  className?: string
}) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-2", className)}>
      <label htmlFor={htmlFor} className="text-sm leading-none font-medium">
        {label}
      </label>
      {children}
      {description ? (
        <p className="text-xs/5 text-muted-foreground">{description}</p>
      ) : null}
    </div>
  )
}

export function AdminPageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow: string
  title: string
  description: string
  actions?: ReactNode
}) {
  return (
    <header className="relative flex flex-col gap-5 border-b pb-6 @min-[40rem]/admin:flex-row @min-[40rem]/admin:items-end @min-[40rem]/admin:justify-between">
      <div className="min-w-0 border-l-2 border-primary pl-4">
        <p className="text-[0.68rem] font-semibold text-primary uppercase">
          {eyebrow}
        </p>
        <h1 className="mt-2 text-2xl/tight font-semibold text-balance @min-[40rem]/admin:text-[1.75rem]">
          {title}
        </h1>
        <p className="mt-2 max-w-2xl text-sm/6 text-muted-foreground">
          {description}
        </p>
      </div>
      {actions ? (
        <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>
      ) : null}
    </header>
  )
}

const adminStickySurface =
  "sticky z-10 shrink-0 rounded-lg border bg-background p-3"

export function AdminEditorActions({
  children,
  status,
  placement = "top",
  className,
}: {
  children: ReactNode
  status?: ReactNode
  placement?: "top" | "bottom"
  className?: string
}) {
  return (
    <div
      role="group"
      aria-label="编辑操作"
      className={cn(
        adminStickySurface,
        placement === "bottom" ? "bottom-0" : "top-0",
        "flex flex-wrap items-center justify-between gap-x-4 gap-y-2",
        className
      )}
    >
      {status ? (
        <p role="status" className="min-w-0 text-xs text-muted-foreground">
          {status}
        </p>
      ) : null}
      <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
        {children}
      </div>
    </div>
  )
}

/** Keep list controls outside the result card so the main viewport owns sticky positioning. */
export function AdminFilterToolbar({
  children,
  leading,
  collapsible = false,
  className,
}: {
  children?: ReactNode
  leading?: ReactNode
  collapsible?: boolean
  className?: string
}) {
  const filtersId = useId()
  const [expanded, setExpanded] = useState(false)

  return (
    <div className={cn(adminStickySurface, "top-0 grid gap-3", className)}>
      {leading}
      {collapsible ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="w-fit @min-[48rem]/admin:hidden"
          aria-expanded={expanded}
          aria-controls={filtersId}
          onClick={() => setExpanded((value) => !value)}
        >
          <SlidersHorizontalIcon data-icon="inline-start" aria-hidden="true" />
          {expanded ? "收起筛选" : "展开筛选"}
        </Button>
      ) : null}
      <div
        id={filtersId}
        className={cn(
          "min-w-0",
          collapsible && !expanded && "hidden @min-[48rem]/admin:block",
          collapsible &&
            expanded &&
            "@max-[48rem]/admin:max-h-[35dvh] @max-[48rem]/admin:overflow-y-auto @max-[48rem]/admin:overscroll-contain"
        )}
      >
        {children}
      </div>
    </div>
  )
}

export function AdminStatus({
  children,
  tone = "neutral",
}: {
  children: ReactNode
  tone?: "neutral" | "success" | "warning" | "danger"
}) {
  return (
    <Badge
      variant={tone === "danger" ? "destructive" : "secondary"}
      className={cn(
        tone === "success" && "bg-success-soft text-success-soft-foreground",
        tone === "warning" && "bg-warning/12 text-warning-foreground"
      )}
    >
      {children}
    </Badge>
  )
}

export function AdminPanel({
  title,
  description,
  icon: Icon,
  action,
  children,
  footer,
  className,
  contentClassName,
  results = false,
  size = "default",
}: {
  title?: string
  description?: string
  icon?: LucideIcon
  action?: ReactNode
  children: ReactNode
  footer?: ReactNode
  className?: string
  contentClassName?: string
  results?: boolean
  size?: "default" | "sm"
}) {
  const titleId = useId()

  return (
    <Card
      role={title ? "region" : undefined}
      aria-labelledby={title ? titleId : undefined}
      size={size}
      data-admin-results={results || undefined}
      className={className}
    >
      {title ? (
        <CardHeader className="shrink-0 border-b">
          <div className="flex min-w-0 items-center gap-3">
            {Icon ? (
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground">
                <Icon className="size-4" aria-hidden="true" />
              </span>
            ) : null}
            <div className="min-w-0">
              <CardTitle>
                <h2 id={titleId}>{title}</h2>
              </CardTitle>
              {description ? (
                <CardDescription className="mt-1 leading-5">
                  {description}
                </CardDescription>
              ) : null}
            </div>
          </div>
          {action ? <CardAction>{action}</CardAction> : null}
        </CardHeader>
      ) : null}
      <CardContent className={contentClassName}>{children}</CardContent>
      {footer ? <CardFooter className="shrink-0">{footer}</CardFooter> : null}
    </Card>
  )
}

/** Bounds one results panel, or one selected results tab, beneath page controls. */
export function AdminResultsLayout({
  children,
  nested = false,
}: {
  children: ReactNode
  nested?: boolean
}) {
  return (
    <div
      className={cn(
        "flex min-w-0 flex-col gap-6 admin-results:[&>:not([data-admin-results])]:shrink-0",
        nested
          ? "admin-results:min-h-0 admin-results:flex-1"
          : "admin-results:h-full"
      )}
    >
      {children}
    </div>
  )
}

export function AdminResultsPanel({
  className,
  contentClassName,
  ...props
}: Omit<ComponentProps<typeof AdminPanel>, "results">) {
  return (
    <AdminPanel
      results
      className={cn(
        "min-w-0 admin-results:min-h-56 admin-results:flex-1",
        className
      )}
      contentClassName={cn(
        "flex min-w-0 flex-col gap-4 admin-results:min-h-0 admin-results:flex-1",
        contentClassName
      )}
      {...props}
    />
  )
}

export function AdminRowActions({
  className,
  ...props
}: ComponentProps<"div">) {
  return (
    <div
      className={cn("flex items-center justify-end gap-2", className)}
      {...props}
    />
  )
}

export function AdminResultCount({ total }: { total: number }) {
  return (
    <span className="text-sm text-muted-foreground">共 {total} 条记录</span>
  )
}

const adminResultsScrollClass =
  "min-w-0 rounded-sm focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring admin-results:min-h-0 admin-results:overflow-auto admin-results:overscroll-contain"

export function AdminResultsScroll({
  className,
  ...props
}: ComponentProps<"div">) {
  return (
    <div
      role="region"
      tabIndex={0}
      className={cn(adminResultsScrollClass, className)}
      {...props}
    />
  )
}

export function AdminResultsTable({
  label,
  scrollRef,
  ...props
}: Omit<ComponentProps<typeof Table>, "containerProps"> & {
  label: string
  scrollRef?: ComponentProps<"div">["ref"]
}) {
  return (
    <Table
      aria-label={label}
      {...props}
      containerProps={{
        role: "region",
        "aria-label": label,
        ref: scrollRef,
        tabIndex: 0,
        className: cn(
          adminResultsScrollClass,
          "admin-results:scroll-pt-10 admin-results:**:data-[slot=table-header]:sticky admin-results:**:data-[slot=table-header]:top-0 admin-results:**:data-[slot=table-header]:z-10 admin-results:**:data-[slot=table-header]:bg-card admin-results:**:data-[slot=table-header]:shadow-[inset_0_-1px_var(--border)]"
        ),
      }}
    />
  )
}

export function AdminEmptyState({
  icon: Icon,
  title,
  description,
}: {
  icon: LucideIcon
  title: string
  description: string
}) {
  return (
    <Empty className="min-h-40 border">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Icon aria-hidden="true" />
        </EmptyMedia>
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription>{description}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  )
}
