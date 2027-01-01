import { useRequest } from "alova/client"
import {
  ArrowLeftIcon,
  BookImageIcon,
  BookOpenTextIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  ContactRoundIcon,
  HistoryIcon,
  HomeIcon,
  InfoIcon,
  KeyRoundIcon,
  LayoutDashboardIcon,
  LoaderCircleIcon,
  LogInIcon,
  LogOutIcon,
  MailIcon,
  MapPinCheckIcon,
  MapPinnedIcon,
  MegaphoneIcon,
  NewspaperIcon,
  PackageOpenIcon,
  PanelLeftCloseIcon,
  PanelLeftOpenIcon,
  RefreshCwIcon,
  Settings2Icon,
  ShieldCheckIcon,
  ShieldXIcon,
  UserRoundIcon,
  UsersRoundIcon,
  type LucideIcon,
} from "lucide-react"
import { useLayoutEffect, useRef, useState, type ReactNode } from "react"
import { Navigate, Outlet, useLocation } from "react-router"
import { toast } from "sonner"

import { Badge } from "~/components/ui/badge"
import { BrandWordmark } from "~/components/shared/brand-wordmark"
import { SeriesAccentStrip } from "~/components/shared/series-accent-strip"
import { Button, buttonVariants } from "~/components/ui/button"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "~/components/ui/popover"
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "~/components/ui/tooltip"
import { cn } from "~/lib/utils"
import { getAdminSession, isApiError, logoutAdmin } from "~/lib/api"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "~/components/ui/collapsible"
import {
  NavigationLink,
  NavigationNavLink,
} from "~/components/navigation/navigation-link"
import { useMediaQuery } from "~/lib/use-media-query"
import { useNavigation } from "~/lib/navigation/use-navigation"

type AdminNavChild = {
  /** Absent for a placeholder entry: rendered for layout review, not yet reachable. */
  to?: string
  label: string
  /**
   * Match `to` exactly instead of by prefix. Required whenever one child's path
   * is a prefix of a sibling's, otherwise both light up at once.
   */
  end?: boolean
  opOnly?: boolean
}

const navigation: Array<{
  to: string
  label: string
  description: string
  icon: LucideIcon
  accent: string
  end?: boolean
  superOnly?: boolean
  editorOnly?: boolean
  children?: AdminNavChild[]
}> = [
  {
    to: "/admin",
    label: "工作台",
    description: "业务入口总览",
    icon: HomeIcon,
    accent: "bg-franchise-765",
    end: true,
  },
  {
    to: "/admin/community",
    label: "制作人社区",
    description: "社区首页文字与入口",
    icon: UsersRoundIcon,
    accent: "bg-franchise-sidem",
    editorOnly: true,
    end: true,
  },
  {
    to: "/admin/events",
    label: "社区帖子",
    description: "社区动态与首页精选",
    icon: MegaphoneIcon,
    accent: "bg-franchise-765",
  },
  {
    to: "/admin/homepage",
    label: "首页板块",
    description: "导航、友链与站点支持",
    icon: LayoutDashboardIcon,
    accent: "bg-franchise-sc",
  },
  {
    to: "/admin/about",
    label: "关于本站",
    description: "站点介绍与贡献名单",
    icon: InfoIcon,
    accent: "bg-primary",
  },
  {
    to: "/admin/policy",
    label: "网站政策",
    description: "条款内容与注册必读",
    icon: ShieldCheckIcon,
    accent: "bg-primary",
    children: [
      { to: "/admin/policy", label: "政策内容", end: true },
      { to: "/admin/policy/registration", label: "注册条款" },
    ],
  },
  {
    to: "/admin/producer-map",
    label: "制作人地图",
    description: "地区资料与社群名录",
    icon: MapPinnedIcon,
    accent: "bg-franchise-sidem",
  },
  {
    to: "/admin/community/exchange",
    label: "事务所审核",
    description: "事务所资料与精确位置审核",
    icon: MapPinCheckIcon,
    accent: "bg-franchise-ml",
  },
  {
    to: "/admin/recommendations",
    label: "向您推荐",
    description: "首页推荐与封面",
    icon: NewspaperIcon,
    accent: "bg-franchise-ml",
  },
  {
    to: "/admin/cards",
    label: "名片管理",
    description: "名片审核与反馈处理",
    icon: ContactRoundIcon,
    accent: "bg-franchise-765",
    children: [
      { to: "/admin/cards", label: "名片审核", end: true },
      { to: "/admin/cards/manage", label: "反馈处理" },
      { to: "/admin/tags", label: "标签管理", opOnly: true },
    ],
  },
  {
    to: "/admin/site-packages",
    label: "页面包",
    description: "页面版本与发布",
    icon: PackageOpenIcon,
    accent: "bg-franchise-sidem",
  },
  {
    to: "/admin/idols",
    label: "偶像数据库",
    description: "企划、组合与角色资料维护",
    icon: UserRoundIcon,
    accent: "bg-franchise-sc",
    editorOnly: true,
    children: [
      { to: "/admin/idols/agencies", label: "企划" },
      { to: "/admin/idols/units", label: "组合", opOnly: true },
      { to: "/admin/idols", label: "角色", end: true },
    ],
  },
  {
    to: "/admin/idols/entries",
    label: "Wiki 内容",
    description: "独立实例、资料关联与收录",
    icon: BookOpenTextIcon,
    accent: "bg-franchise-sc",
    editorOnly: true,
    children: [
      { to: "/admin/idols/groups", label: "栏目管理" },
      { to: "/admin/idols/entries", label: "条目管理" },
    ],
  },
  {
    to: "/admin/stories",
    label: "剧情内容",
    description: "剧情卡片、来源与封面",
    icon: BookOpenTextIcon,
    accent: "bg-franchise-sc",
    editorOnly: true,
  },
  {
    to: "/admin/koma",
    label: "四格漫画",
    description: "译文更换与新四格",
    icon: BookImageIcon,
    accent: "bg-franchise-ml",
    editorOnly: true,
  },
  {
    to: "/admin/chronicle",
    label: "活动纪年",
    description: "活动图片审核",
    icon: HistoryIcon,
    accent: "bg-franchise-gk",
  },
  {
    to: "/admin/accounts",
    label: "管理员账号",
    description: "运营账号与访问控制",
    icon: UsersRoundIcon,
    accent: "bg-franchise-cg",
    superOnly: true,
  },
  {
    to: "/admin/platform/oauth",
    label: "OAuth 登录",
    description: "第三方登录凭据配置",
    icon: KeyRoundIcon,
    accent: "bg-franchise-765",
    superOnly: true,
  },
  {
    to: "/admin/platform/messages",
    label: "邮件通知",
    description: "站内通知、历史审计与 SMTP 配置",
    icon: MailIcon,
    accent: "bg-franchise-sc",
    superOnly: true,
    children: [
      { to: "/admin/platform/messages", label: "发送通知", end: true },
      { to: "/admin/platform/messages/history", label: "历史审计" },
      { to: "/admin/platform/email", label: "邮件配置" },
    ],
  },
  {
    to: "/admin/platform/users",
    label: "平台用户",
    description: "C 端帐号检索与处置",
    icon: UsersRoundIcon,
    accent: "bg-franchise-cg",
    superOnly: true,
    children: [
      { to: "/admin/platform/users", label: "用户管理" },
      { to: "/admin/platform/account-kinds", label: "平台账号" },
      { to: "/admin/platform/audit", label: "名片审计" },
    ],
  },
  {
    to: "/admin/system",
    label: "系统配置",
    description: "地图分发与运行时设置",
    icon: Settings2Icon,
    accent: "bg-franchise-gk",
  },
]

type AdminNavItem = (typeof navigation)[number]

/** Below this width the sidebar is a horizontal strip, so groups open as menus. */
const DESKTOP_NAV_QUERY = "(min-width: 1024px)"

function navClass(
  { isActive }: { isActive: boolean },
  sidebarCollapsed: boolean
) {
  return cn(
    "group relative flex min-h-12 shrink-0 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none lg:min-h-14",
    sidebarCollapsed && "lg:justify-center lg:gap-0 lg:px-0",
    isActive
      ? "bg-admin-ink-muted text-admin-ink-foreground"
      : "text-admin-ink-subtle hover:bg-admin-ink-muted hover:text-admin-ink-foreground"
  )
}

/** A group stays expanded while the location sits on one of its children. */
function isRouteWithin(pathname: string, to: string, end?: boolean) {
  if (end) return pathname === to
  return pathname === to || pathname.startsWith(`${to}/`)
}

function navChildClass(
  { isActive }: { isActive: boolean },
  placeholder: boolean
) {
  return cn(
    "relative flex min-h-9 items-center rounded-lg py-1.5 pr-3 pl-10 text-[13px] whitespace-nowrap transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
    placeholder
      ? "cursor-default text-admin-ink-subtle/45"
      : isActive
        ? "bg-admin-ink-muted font-medium text-admin-ink-foreground"
        : "text-admin-ink-subtle hover:bg-admin-ink-muted hover:text-admin-ink-foreground"
  )
}

function AdminNavGroupTrigger({
  item,
  active,
}: {
  item: AdminNavItem
  active: boolean
}) {
  return (
    <>
      <span
        className={cn(
          "absolute inset-y-3 left-0 w-0.5 rounded-full transition-opacity",
          active ? "opacity-100" : "opacity-0",
          item.accent
        )}
        aria-hidden="true"
      />
      <item.icon className="size-4 shrink-0" aria-hidden="true" />
      <span className="min-w-0 whitespace-nowrap lg:flex lg:flex-col">
        <span>{item.label}</span>
        <span className="hidden text-[10.88px]/4 font-normal text-admin-ink-subtle lg:block">
          {item.description}
        </span>
      </span>
    </>
  )
}

function AdminNavChildList({
  accent,
  items,
  onNavigate,
}: {
  accent: string
  items: AdminNavChild[]
  onNavigate?: () => void
}) {
  return (
    <ul className="flex flex-col gap-1 pt-1">
      {items.map((child) => (
        <li key={child.label}>
          {child.to ? (
            <NavigationNavLink
              to={child.to}
              end={child.end}
              className={(state) => navChildClass(state, false)}
              onClick={onNavigate}
            >
              <span
                className={cn(
                  "absolute inset-y-2 left-0 w-0.5 rounded-full opacity-0 transition-opacity group-aria-[current=page]:opacity-100",
                  accent
                )}
                aria-hidden="true"
              />
              {child.label}
            </NavigationNavLink>
          ) : (
            <span
              aria-disabled="true"
              className={navChildClass({ isActive: false }, true)}
            >
              {child.label}
            </span>
          )}
        </li>
      ))}
    </ul>
  )
}

function AdminAccessState({
  icon: Icon,
  label,
  title,
  description,
  children,
}: {
  icon: LucideIcon
  label: string
  title: string
  description: string
  children: ReactNode
}) {
  return (
    <main className="min-h-svh bg-background">
      <SeriesAccentStrip className="h-1" />
      <section className="mx-auto flex min-h-[calc(100svh-0.25rem)] w-full max-w-xl flex-col justify-center px-6 py-12 sm:px-10">
        <span className="flex size-11 items-center justify-center rounded-md bg-destructive/10 text-destructive">
          <Icon className="size-5" aria-hidden="true" />
        </span>
        <p className="mt-6 text-xs font-semibold text-primary">{label}</p>
        <h1 className="mt-2 text-2xl font-semibold">{title}</h1>
        <p className="mt-3 max-w-md text-sm/6 text-muted-foreground">
          {description}
        </p>
        <div className="mt-7 flex flex-wrap gap-3">{children}</div>
      </section>
    </main>
  )
}

function AdminAccessDenied() {
  return (
    <AdminAccessState
      icon={ShieldXIcon}
      label="ACCESS RESTRICTED"
      title="无法访问管理工作台"
      description="当前登录账号没有内容运营权限。"
    >
      <Button
        render={<NavigationLink to="/admin/login" />}
        nativeButton={false}
      >
        <LogInIcon data-icon="inline-start" />
        切换管理账号
      </Button>
      <Button
        variant="outline"
        render={<NavigationLink to="/" />}
        nativeButton={false}
      >
        <ArrowLeftIcon data-icon="inline-start" />
        返回站点
      </Button>
    </AdminAccessState>
  )
}

function AdminSessionFailure({ onRetry }: { onRetry: () => void }) {
  return (
    <AdminAccessState
      icon={RefreshCwIcon}
      label="SESSION CHECK FAILED"
      title="无法验证管理会话"
      description="会话服务暂时不可用，请重试。"
    >
      <Button type="button" onClick={onRetry}>
        <RefreshCwIcon data-icon="inline-start" />
        重新验证
      </Button>
      <Button
        variant="outline"
        render={<NavigationLink to="/" />}
        nativeButton={false}
      >
        <ArrowLeftIcon data-icon="inline-start" />
        返回站点
      </Button>
    </AdminAccessState>
  )
}

function isExpiredSession(error: unknown): boolean {
  return (
    isApiError(error) &&
    (error.status === 401 || error.code === "CSRF_TOKEN_MISSING")
  )
}

function isEditorContentRoute(pathname: string): boolean {
  if (pathname === "/admin/idols/units") return false
  return (
    pathname === "/admin/cards/characters" ||
    pathname === "/admin/community" ||
    pathname === "/admin/koma" ||
    pathname === "/admin/idols" ||
    pathname.startsWith("/admin/idols/") ||
    pathname === "/admin/stories" ||
    pathname.startsWith("/admin/stories/")
  )
}

export default function AdminLayout() {
  const navigate = useNavigation()
  const location = useLocation()
  const mainRef = useRef<HTMLElement>(null)

  useLayoutEffect(() => {
    // Switching sections starts at the top. Filters and dialogs on the same
    // pathname keep their place in the workbench.
    if (mainRef.current) mainRef.current.scrollTop = 0
  }, [location.pathname])
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [hoveredMenu, setHoveredMenu] = useState<string | null>(null)
  const [openNavGroup, setOpenNavGroup] = useState<string | null>(null)
  const isDesktopNav = useMediaQuery(DESKTOP_NAV_QUERY)
  const { data, loading, error, onError, send } = useRequest(getAdminSession())
  onError(() => undefined)

  if (isExpiredSession(error)) {
    return <Navigate to="/admin/login" replace />
  }

  if (isApiError(error) && error.status === 403) {
    return <AdminAccessDenied />
  }

  if (error) {
    return <AdminSessionFailure onRetry={() => void send()} />
  }

  if (loading || !data) {
    return (
      <main className="flex min-h-svh flex-col items-center justify-center gap-5 bg-background">
        <SeriesAccentStrip className="h-1 w-32 overflow-hidden rounded-full" />
        <span className="inline-flex items-center gap-2 text-sm text-muted-foreground">
          <LoaderCircleIcon
            className="size-4 animate-spin"
            aria-hidden="true"
          />
          正在验证管理会话
        </span>
      </main>
    )
  }

  const isEditor = data.user.dept === "editor"
  const canAccessCurrentRoute =
    data.user.dept === "op" ||
    (isEditor && isEditorContentRoute(location.pathname))

  if (!canAccessCurrentRoute) {
    return <AdminAccessDenied />
  }

  async function logout() {
    try {
      await logoutAdmin().send()
    } catch {
      // Clear the local view even if the already-expired server session rejects.
    }
    toast.success("已退出管理工作台")
    void navigate("/admin/login", { replace: true })
  }

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-background">
      <SeriesAccentStrip className="h-1 shrink-0" />
      <header className="z-20 shrink-0 border-b bg-background">
        <div className="mx-auto flex h-16 w-full max-w-400 items-center gap-4 px-4 sm:px-6 lg:px-8">
          <NavigationLink
            to={isEditor ? "/admin/stories" : "/admin"}
            className="flex min-w-0 items-center gap-3"
          >
            <BrandWordmark className="h-8" />
            <span className="hidden border-l pl-3 text-xs font-semibold text-muted-foreground sm:inline">
              内容运营台
            </span>
          </NavigationLink>
          <div className="ml-auto flex min-w-0 items-center gap-3">
            <Badge variant="outline" className="hidden max-w-52 sm:flex">
              <UserRoundIcon data-icon="inline-start" aria-hidden="true" />
              <span className="truncate">
                {data.user.producername || data.user.username}
              </span>
            </Badge>
            <Badge
              variant={
                data.user.adminRole === "super_admin" ? "default" : "secondary"
              }
              className="hidden md:flex"
            >
              {isEditor
                ? "内容编辑"
                : data.user.adminRole === "super_admin"
                  ? "最高管理员"
                  : "一般管理员"}
            </Badge>
            <NavigationLink
              to="/"
              aria-label="返回主站"
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              <HomeIcon data-icon="inline-start" aria-hidden="true" />
              <span className="hidden sm:inline">返回主站</span>
            </NavigationLink>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void logout()}
            >
              <LogOutIcon data-icon="inline-start" />
              退出
            </Button>
          </div>
        </div>
      </header>

      <div
        className={cn(
          "mx-auto grid min-h-0 w-full max-w-400 flex-1 grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)] transition-[grid-template-columns] duration-200 motion-reduce:transition-none lg:grid-rows-[minmax(0,1fr)]",
          sidebarCollapsed
            ? "lg:grid-cols-[4.5rem_minmax(0,1fr)]"
            : "lg:grid-cols-[17rem_minmax(0,1fr)]"
        )}
      >
        <aside
          className="min-h-0 min-w-0 border-b bg-admin-ink text-admin-ink-foreground lg:border-r lg:border-b-0"
          data-collapsed={sidebarCollapsed}
        >
          <TooltipProvider>
            <nav
              id="admin-navigation"
              className={cn(
                "flex max-w-full min-w-0 gap-1 overflow-x-auto p-3 lg:h-full lg:flex-col lg:gap-2 lg:overflow-y-auto lg:overscroll-y-contain",
                sidebarCollapsed ? "lg:p-3" : "lg:p-5"
              )}
              aria-label="管理业务"
            >
              <div
                className={cn(
                  "mb-3 hidden shrink-0 items-start lg:flex",
                  sidebarCollapsed
                    ? "justify-center"
                    : "justify-between gap-3 px-3"
                )}
              >
                {sidebarCollapsed ? null : (
                  <div>
                    <p className="text-[0.68rem] font-semibold text-admin-ink-subtle uppercase">
                      IMSWEB OPERATIONS
                    </p>
                    <p className="mt-2 text-sm font-medium">内容中枢</p>
                  </div>
                )}
                <Tooltip>
                  <TooltipTrigger
                    render={
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        className="text-admin-ink-subtle hover:bg-admin-ink-muted hover:text-admin-ink-foreground"
                        aria-label={sidebarCollapsed ? "展开侧栏" : "收起侧栏"}
                        aria-controls="admin-navigation"
                        aria-expanded={!sidebarCollapsed}
                        onClick={() =>
                          setSidebarCollapsed((collapsed) => !collapsed)
                        }
                      />
                    }
                  >
                    {sidebarCollapsed ? (
                      <PanelLeftOpenIcon aria-hidden="true" />
                    ) : (
                      <PanelLeftCloseIcon aria-hidden="true" />
                    )}
                  </TooltipTrigger>
                  <TooltipContent side="right">
                    {sidebarCollapsed ? "展开侧栏" : "收起侧栏"}
                  </TooltipContent>
                </Tooltip>
              </div>
              {navigation
                .filter((item) =>
                  isEditor
                    ? item.editorOnly
                    : !item.superOnly || data.user.adminRole === "super_admin"
                )
                .map((item) => {
                  const children = (item.children ?? []).filter(
                    (child) => !child.opOnly || !isEditor
                  )
                  const hasChildren = children.length > 0
                  const childActive =
                    hasChildren &&
                    children.some(
                      (child) =>
                        child.to &&
                        isRouteWithin(location.pathname, child.to, child.end)
                    )
                  const expanded =
                    hasChildren && (hoveredMenu === item.to || childActive)

                  if (hasChildren && sidebarCollapsed) {
                    return (
                      <Tooltip key={item.to}>
                        <TooltipTrigger
                          render={
                            <button
                              type="button"
                              className={cn(
                                navClass({ isActive: childActive }, true),
                                "w-full cursor-pointer"
                              )}
                              aria-label={`展开侧栏以查看${item.label}`}
                              onClick={() => setSidebarCollapsed(false)}
                            />
                          }
                        >
                          <item.icon
                            className="size-4 shrink-0"
                            aria-hidden="true"
                          />
                        </TooltipTrigger>
                        <TooltipContent side="right">
                          {item.label}
                        </TooltipContent>
                      </Tooltip>
                    )
                  }

                  if (hasChildren && !isDesktopNav) {
                    return (
                      <Popover
                        key={item.to}
                        open={openNavGroup === item.to}
                        onOpenChange={(open) =>
                          setOpenNavGroup(open ? item.to : null)
                        }
                      >
                        <PopoverTrigger
                          render={
                            <button
                              type="button"
                              aria-haspopup="menu"
                              className={cn(
                                navClass({ isActive: childActive }, false),
                                "cursor-pointer text-left lg:w-full"
                              )}
                            />
                          }
                        >
                          <AdminNavGroupTrigger
                            item={item}
                            active={childActive}
                          />
                          <ChevronDownIcon
                            className="ml-auto size-3 opacity-50"
                            aria-hidden="true"
                          />
                        </PopoverTrigger>
                        <PopoverContent
                          side="bottom"
                          align="start"
                          className="w-56 max-w-[calc(100vw-1.5rem)] rounded-lg border border-admin-ink-muted bg-admin-ink p-2 text-admin-ink-foreground shadow-2xl"
                        >
                          <AdminNavChildList
                            accent={item.accent}
                            items={children}
                            onNavigate={() => setOpenNavGroup(null)}
                          />
                        </PopoverContent>
                      </Popover>
                    )
                  }

                  if (hasChildren) {
                    return (
                      <Collapsible
                        key={item.to}
                        open={expanded}
                        className="flex shrink-0 flex-col gap-1"
                        onMouseEnter={() => setHoveredMenu(item.to)}
                        onMouseLeave={() =>
                          setHoveredMenu((current) =>
                            current === item.to ? null : current
                          )
                        }
                      >
                        <CollapsibleTrigger
                          className={cn(
                            navClass({ isActive: childActive }, false),
                            "cursor-pointer text-left lg:w-full"
                          )}
                        >
                          <AdminNavGroupTrigger
                            item={item}
                            active={childActive}
                          />
                          <ChevronRightIcon
                            className="ml-auto hidden size-3 opacity-50 transition-transform duration-200 group-data-panel-open:rotate-90 motion-reduce:transition-none lg:block"
                            aria-hidden="true"
                          />
                        </CollapsibleTrigger>
                        <CollapsibleContent
                          className={cn(
                            "flex h-(--collapsible-panel-height) flex-col overflow-hidden transition-[height] duration-200 ease-out motion-reduce:transition-none",
                            "data-ending-style:h-0 data-starting-style:h-0",
                            "[&[hidden]:not([hidden='until-found'])]:hidden"
                          )}
                        >
                          <AdminNavChildList
                            accent={item.accent}
                            items={children}
                          />
                        </CollapsibleContent>
                      </Collapsible>
                    )
                  }

                  const link = (
                    <NavigationNavLink
                      key={item.to}
                      to={item.to}
                      end={item.end}
                      className={(state) => navClass(state, sidebarCollapsed)}
                    >
                      <span
                        className={cn(
                          "absolute inset-y-3 left-0 w-0.5 rounded-full opacity-0 transition-opacity group-aria-[current=page]:opacity-100",
                          item.accent
                        )}
                        aria-hidden="true"
                      />
                      <item.icon
                        className="size-4 shrink-0"
                        aria-hidden="true"
                      />
                      <span
                        className={cn(
                          "min-w-0 whitespace-nowrap lg:flex lg:flex-col",
                          sidebarCollapsed && "lg:sr-only"
                        )}
                      >
                        <span>{item.label}</span>
                        <span className="hidden text-[10.88px]/4 font-normal text-admin-ink-subtle lg:block">
                          {item.description}
                        </span>
                      </span>
                      <ChevronRightIcon
                        className={cn(
                          "ml-auto hidden size-3 opacity-50 transition-transform group-hover:translate-x-0.5 lg:block",
                          sidebarCollapsed && "lg:hidden"
                        )}
                        aria-hidden="true"
                      />
                    </NavigationNavLink>
                  )

                  if (!sidebarCollapsed) {
                    return link
                  }

                  return (
                    <Tooltip key={item.to}>
                      <TooltipTrigger render={link} />
                      <TooltipContent side="right">{item.label}</TooltipContent>
                    </Tooltip>
                  )
                })}
            </nav>
          </TooltipProvider>
        </aside>
        <main
          ref={mainRef}
          aria-label="管理内容"
          tabIndex={0}
          className="min-h-0 min-w-0 overflow-auto overscroll-contain bg-muted/20 px-4 py-7 sm:px-6 lg:px-8 lg:py-9 xl:px-10"
        >
          <Outlet context={{ adminSession: data.user }} />
        </main>
      </div>
    </div>
  )
}
