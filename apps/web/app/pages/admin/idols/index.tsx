import { PlusIcon, RefreshCwIcon } from "lucide-react"
import {
  startTransition,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react"
import {
  Navigate,
  useLocation,
  useOutletContext,
  useSearchParams,
} from "react-router"

import {
  CatalogProfileEditor,
  catalogCategoryLabels,
} from "~/components/admin/catalog-profiles-dialog"
import { AdminPagination } from "~/components/admin/admin-pagination"
import {
  AdminEmptyState,
  AdminFilterToolbar,
  AdminPageHeader,
  AdminPanel,
} from "~/components/admin/admin-ui"
import { Button } from "~/components/ui/button"
import { Checkbox } from "~/components/ui/checkbox"
import { Field, FieldLabel } from "~/components/ui/field"
import { Input } from "~/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select"
import { adminErrorMessage } from "~/lib/admin-error"
import {
  getAdminCatalog,
  NAMECARD_CHARACTER_CATEGORIES,
  type AdminCatalog,
  type AdminSession,
} from "~/lib/api"
import {
  catalogWorkspaceList,
  characterWorkspaceAddress,
  workspaceProfile,
} from "./catalog-workspace-model"
import { CatalogCharacterStatusToggle } from "./components/catalog-character-status-toggle"

export function meta() {
  return [{ title: "角色档案 | IMSWeb" }]
}

export default function AdminIdolsPage() {
  const location = useLocation()
  const params = new URLSearchParams(location.search)
  if (["idolId", "returnTo", "type"].some((key) => params.has(key))) {
    return (
      <Navigate
        to={`/admin/idols/entries${location.search}${location.hash}`}
        replace
      />
    )
  }
  if (params.has("agencyId"))
    return (
      <Navigate
        to={characterWorkspaceAddress(location.search, location.hash)}
        replace
      />
    )
  return <CatalogWorkspace />
}

function CatalogWorkspace() {
  const context = useOutletContext<{ adminSession: AdminSession } | null>()
  const canWrite = context?.adminSession.dept === "op"
  const [params, setParams] = useSearchParams()
  const [catalog, setCatalog] = useState<AdminCatalog | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [creating, setCreating] = useState(false)
  const kind = params.get("kind") === "group" ? "group" : "character"
  const query = params.get("query") ?? ""
  const category = params.get("category") ?? "all"
  const status = params.get("status")
  const statusFilter =
    status === "active" || status === "retired" ? status : "all"
  const allProjects = params.get("projectId") === "all"
  const includeMissing = !allProjects && params.get("includeMissing") === "1"
  // 搜索框保留本地输入值，组字时不会触发路由重渲染；URL 查询从外部变化时在这里同步。
  const [searchInput, setSearchInput] = useState(query)
  const [syncedQuery, setSyncedQuery] = useState(query)
  if (syncedQuery !== query) {
    setSyncedQuery(query)
    setSearchInput(query)
  }
  const composingSearch = useRef(false)
  const project = params.has("projectId")
    ? catalog?.projects.find((p) => String(p.id) === params.get("projectId"))
    : catalog?.projects[0]
  const projectScope = allProjects ? "all" : project?.id
  const projectLabel = allProjects ? "全部企划" : project?.name
  const projectItems =
    catalog?.projects.map((p) => ({
      value: String(p.id),
      label: p.name,
    })) ?? []
  const workspace = useRef<HTMLDivElement>(null)
  const listScroll = useRef<HTMLDivElement>(null)
  const details = useRef<HTMLDivElement>(null)
  const revealDetails = useRef(false)
  const {
    candidates,
    visible,
    page,
    totalPages,
    pinned,
    selected,
    selectedProfile,
  } = catalogWorkspaceList(catalog, {
    kind,
    projectId: projectScope,
    query,
    category,
    status: statusFilter,
    includeMissing,
    ownerId: params.get("ownerId"),
    page: params.get("page"),
  })
  const requestedProfileProjectId = params.get("profileProjectId")
  const detailProject = allProjects
    ? (catalog?.projects.find(
        (p) => String(p.id) === requestedProfileProjectId
      ) ??
      catalog?.projects.find((p) => p.id === selectedProfile?.projectId) ??
      catalog?.projects[0])
    : project
  const activeProfile = selected?.profiles.find(
    (p) => p.projectId === detailProject?.id
  )
  const selectedCharacter =
    kind === "character"
      ? catalog?.characters.find((owner) => owner.id === selected?.id)
      : null

  useEffect(() => {
    if (listScroll.current) listScroll.current.scrollTop = 0
  }, [
    projectScope,
    kind,
    query,
    category,
    statusFilter,
    includeMissing,
    page,
    pinned?.id,
  ])

  useEffect(() => {
    const list = listScroll.current
    const row = list?.querySelector('[aria-pressed="true"]')
    if (!list || !row) return
    // Keep explicit selections visible without scrolling the page or the detail pane.
    const { top, bottom } = row.getBoundingClientRect()
    const viewport = list.getBoundingClientRect()
    if (top < viewport.top) list.scrollTop += top - viewport.top
    else if (bottom > viewport.bottom)
      list.scrollTop += bottom - viewport.bottom
  }, [projectScope, page, pinned?.id, selected?.id, loading, creating])

  useEffect(() => {
    if (!revealDetails.current || !details.current) return
    revealDetails.current = false
    if (
      !workspace.current ||
      getComputedStyle(workspace.current)
        .getPropertyValue("--catalog-split")
        .trim() !== "1"
    ) {
      const target = details.current
      target.focus({ preventScroll: true })
      const scroller = target.closest<HTMLElement>("[data-admin-scroller]")
      if (scroller) {
        const margin =
          Number.parseFloat(getComputedStyle(target).scrollMarginTop) || 0
        scroller.scrollTop +=
          target.getBoundingClientRect().top -
          scroller.getBoundingClientRect().top -
          scroller.clientTop -
          margin
      }
    }
  })

  // 组字期间只更新本地输入值；路由重渲染会打断中文输入法，因此只在组字结束后提交 URL。
  function handleSearchChange(event: React.ChangeEvent<HTMLInputElement>) {
    const value = event.target.value
    setSearchInput(value)
    const native = event.nativeEvent
    if (
      composingSearch.current ||
      ("isComposing" in native && native.isComposing)
    )
      return
    filter("query", value)
  }

  function filter(key: string, value: string) {
    setCreating(false)
    setParams(
      (current) => {
        const next = new URLSearchParams(current)
        if (value) next.set(key, value)
        else next.delete(key)
        if (key === "projectId" && selected)
          next.set("ownerId", String(selected.id))
        else if (key !== "ownerId") next.delete("ownerId")
        if (key !== "ownerId" && key !== "page") next.delete("page")
        if (key !== "ownerId" || value !== String(selected?.id))
          next.delete("profileProjectId")
        if (key === "projectId" && value === "all")
          next.delete("includeMissing")
        return next
      },
      { replace: key === "query", preventScrollReset: true }
    )
  }

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      setCatalog(await getAdminCatalog().send())
    } catch (cause) {
      setError(adminErrorMessage(cause) ?? "无法读取角色档案")
    } finally {
      setLoading(false)
    }
  }, [])
  useEffect(() => {
    let active = true
    void getAdminCatalog()
      .send()
      .then((data) => {
        if (active) setCatalog(data)
      })
      .catch((cause) => {
        if (active) setError(adminErrorMessage(cause) ?? "无法读取角色档案")
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  return (
    <div className="flex min-w-0 flex-col gap-5 admin-split:h-full">
      <AdminPageHeader
        eyebrow="IDOL CATALOG"
        title="角色档案"
        description="角色列表与企划档案在此统一维护。选择企划和角色，直接编辑完整资料及名片默认档案。"
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              disabled={loading || busy}
              onClick={() => void load()}
            >
              <RefreshCwIcon data-icon="inline-start" />
              刷新资料库
            </Button>
            {canWrite && kind === "character" ? (
              <Button
                disabled={
                  busy || loading || !catalog?.projects.length || !projectScope
                }
                onClick={() => {
                  revealDetails.current = true
                  setCreating(true)
                }}
              >
                <PlusIcon data-icon="inline-start" />
                新建人物档案
              </Button>
            ) : null}
          </div>
        }
      />
      <AdminFilterToolbar collapsible>
        <div className="grid gap-3 @min-[40rem]/admin:grid-cols-2 @min-[56rem]/admin:grid-cols-4">
          <Field>
            <FieldLabel htmlFor="catalog-workspace-project">
              当前企划
            </FieldLabel>
            <Select
              items={[{ value: "all", label: "全部企划" }, ...projectItems]}
              value={projectScope ? String(projectScope) : null}
              disabled={loading || busy || !catalog?.projects.length}
              onValueChange={(value) => filter("projectId", value ?? "")}
            >
              <SelectTrigger id="catalog-workspace-project" className="w-full">
                <SelectValue placeholder="选择企划" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">全部企划</SelectItem>
                {catalog?.projects.map((p) => (
                  <SelectItem key={p.id} value={String(p.id)}>
                    {p.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field>
            <FieldLabel htmlFor="catalog-workspace-status">使用状态</FieldLabel>
            <Select
              items={[
                { value: "all", label: "全部状态" },
                { value: "active", label: "使用中" },
                { value: "retired", label: "已停用" },
              ]}
              value={statusFilter}
              disabled={busy}
              onValueChange={(value) =>
                filter("status", value === "all" ? "" : (value ?? ""))
              }
            >
              <SelectTrigger id="catalog-workspace-status">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">全部状态</SelectItem>
                <SelectItem value="active">使用中</SelectItem>
                <SelectItem value="retired">已停用</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          {kind === "character" ? (
            <Field>
              <FieldLabel htmlFor="catalog-workspace-category">
                角色分类筛选
              </FieldLabel>
              <Select
                items={[
                  { value: "all", label: "全部分类" },
                  ...NAMECARD_CHARACTER_CATEGORIES.map((value) => ({
                    value,
                    label: catalogCategoryLabels[value],
                  })),
                ]}
                value={category}
                disabled={busy}
                onValueChange={(value) => filter("category", value ?? "all")}
              >
                <SelectTrigger id="catalog-workspace-category">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">全部分类</SelectItem>
                  {NAMECARD_CHARACTER_CATEGORIES.map((value) => (
                    <SelectItem key={value} value={value}>
                      {catalogCategoryLabels[value]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          ) : null}
          <Field>
            <FieldLabel htmlFor="catalog-workspace-search">搜索资料</FieldLabel>
            <Input
              id="catalog-workspace-search"
              value={searchInput}
              disabled={busy}
              placeholder="中文名、日文名、英文名或别名"
              onChange={handleSearchChange}
              onCompositionStart={() => {
                composingSearch.current = true
              }}
              onCompositionEnd={(event) => {
                composingSearch.current = false
                setSearchInput(event.currentTarget.value)
                filter("query", event.currentTarget.value)
              }}
            />
          </Field>
        </div>
        {canWrite && !allProjects && project && !loading ? (
          <label className="mt-3 flex items-center gap-2 text-sm">
            <Checkbox
              checked={includeMissing}
              disabled={busy}
              onCheckedChange={(checked) =>
                filter("includeMissing", checked ? "1" : "")
              }
            />
            包括尚未建立此企划档案的对象
          </label>
        ) : null}
      </AdminFilterToolbar>
      {loading ? (
        <p role="status">正在加载角色档案…</p>
      ) : error ? (
        <div role="alert" className="space-y-3">
          <p>{error}</p>
          <Button variant="outline" onClick={() => void load()}>
            重试加载资料库
          </Button>
        </div>
      ) : catalog?.projects.length && projectScope && detailProject ? (
        <>
          <div
            ref={workspace}
            className="grid gap-5 admin-split:min-h-0 admin-split:flex-1 admin-split:grid-cols-[18rem_minmax(0,1fr)] admin-split:grid-rows-[minmax(0,1fr)] admin-split:[--catalog-split:1]"
          >
            <AdminPanel
              title={`${projectLabel} · ${kind === "character" ? "人物" : "组合与分组"}（${candidates.length}）`}
              className="min-h-0 min-w-0"
              contentClassName="flex min-h-0 flex-1 flex-col px-0"
            >
              {visible.length ? (
                <div
                  ref={listScroll}
                  role="region"
                  aria-label={kind === "character" ? "人物列表" : "组合列表"}
                  tabIndex={0}
                  className="admin-split:flex-1 admin-split:overflow-y-auto admin-split:overscroll-y-contain"
                >
                  {visible.map((owner) => {
                    const profile =
                      workspaceProfile(
                        owner,
                        projectScope,
                        kind === "character" ? category : "all"
                      ) ?? workspaceProfile(owner, projectScope)
                    return (
                      <button
                        key={owner.id}
                        type="button"
                        disabled={busy}
                        aria-pressed={!creating && owner.id === selected?.id}
                        className="block w-full border-b px-4 py-3 text-left text-sm last:border-b-0 hover:bg-muted disabled:opacity-50 aria-pressed:bg-accent aria-pressed:text-accent-foreground"
                        onClick={() => {
                          revealDetails.current = true
                          filter("ownerId", String(owner.id))
                        }}
                      >
                        <span className="block font-medium">
                          {profile?.nameCn ?? owner.name}
                          {profile?.isFallback ? "（通用兜底）" : ""}
                          {owner.retired ? "（已停用）" : ""}
                        </span>
                        <span className="mt-1 block text-xs text-muted-foreground">
                          ID {owner.id}
                          {profile?.category
                            ? ` · ${catalogCategoryLabels[profile.category]} · 排序 ${profile.displayOrder}`
                            : ""}
                          {pinned?.id === owner.id ? " · 当前选中项" : ""}
                        </span>
                        <span className="mt-1 block text-xs text-muted-foreground">
                          {profile ? owner.name : "尚无当前企划档案"} ·{" "}
                          {owner.profiles
                            .map(
                              (p) =>
                                catalog.projects.find(
                                  (project) => project.id === p.projectId
                                )?.name
                            )
                            .filter(Boolean)
                            .join(" / ")}
                        </span>
                      </button>
                    )
                  })}
                </div>
              ) : (
                <div className="p-4 text-sm text-muted-foreground">
                  没有符合条件的资料。
                </div>
              )}
              <div className="shrink-0 px-4">
                <AdminPagination
                  page={page}
                  totalPages={totalPages}
                  disabled={busy}
                  onChange={(value) => filter("page", String(value))}
                />
              </div>
            </AdminPanel>
            <div
              ref={details}
              tabIndex={-1}
              className="flex min-h-0 min-w-0 scroll-mt-20 flex-col lg:scroll-mt-40"
            >
              {creating || selected ? (
                <AdminPanel
                  title={
                    creating
                      ? allProjects
                        ? "新建人物档案"
                        : `新建人物档案 · ${detailProject.name}`
                      : `${activeProfile?.nameCn ?? selected?.name} · ${detailProject.name}`
                  }
                  description={
                    creating
                      ? "填写完整企划资料，同时建立稳定身份和默认档案。"
                      : `${activeProfile ? "完整企划档案" : "当前企划尚无档案"} · ${kind === "character" ? "人物" : "组合"} ID ${selected?.id}${selected?.retired ? " · 已停用，仅供查看" : ""}`
                  }
                  className="min-h-0 min-w-0 flex-1"
                  contentClassName="flex min-h-0 flex-1 flex-col gap-3 px-4 sm:px-6"
                >
                  {allProjects && !creating && selected ? (
                    <Field className="shrink-0 sm:max-w-xs">
                      <FieldLabel htmlFor="catalog-workspace-profile-project">
                        档案所属企划
                      </FieldLabel>
                      <Select
                        items={projectItems}
                        value={String(detailProject.id)}
                        disabled={busy}
                        onValueChange={(value) => {
                          if (!value) return
                          setParams(
                            (current) => {
                              const next = new URLSearchParams(current)
                              next.set("ownerId", String(selected.id))
                              next.set("profileProjectId", value)
                              return next
                            },
                            { preventScrollReset: true }
                          )
                        }}
                      >
                        <SelectTrigger id="catalog-workspace-profile-project">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {catalog.projects.map((p) => (
                            <SelectItem key={p.id} value={String(p.id)}>
                              {p.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </Field>
                  ) : null}
                  {creating ? (
                    <CatalogProfileEditor
                      key={`create/${projectScope}`}
                      kind="character"
                      ownerId={0}
                      creating
                      initialProjectId={detailProject.id}
                      initialCatalog={catalog}
                      fixedProject={!allProjects}
                      presentation="panel"
                      onCancel={() => setCreating(false)}
                      onBusyChange={setBusy}
                      onCreated={(data, ownerId, projectId) => {
                        startTransition(() => {
                          setCatalog(data)
                          setParams(
                            {
                              kind: "character",
                              projectId: String(projectScope),
                              ownerId: String(ownerId),
                              ...(allProjects
                                ? { profileProjectId: String(projectId) }
                                : {}),
                            },
                            { preventScrollReset: true }
                          )
                          setCreating(false)
                        })
                      }}
                    />
                  ) : selected ? (
                    <CatalogProfileEditor
                      key={`${kind}/${selected.id}/${detailProject.id}`}
                      kind={kind}
                      ownerId={selected.id}
                      initialProjectId={detailProject.id}
                      initialCatalog={catalog}
                      fixedProject
                      presentation="panel"
                      readOnly={!canWrite || selected.retired}
                      beforeFields={
                        canWrite && selectedCharacter ? (
                          <CatalogCharacterStatusToggle
                            key={`${selectedCharacter.id}/${selectedCharacter.revision}`}
                            owner={selectedCharacter}
                            disabled={busy}
                            onBusyChange={setBusy}
                            onChanged={async () => {
                              filter("ownerId", String(selectedCharacter.id))
                              await load()
                            }}
                          />
                        ) : null
                      }
                      onBusyChange={setBusy}
                      onSaved={(data) => {
                        setCatalog(data)
                        filter("ownerId", String(selected.id))
                      }}
                    />
                  ) : null}
                </AdminPanel>
              ) : (
                <AdminEmptyState
                  icon={PlusIcon}
                  title={
                    params.has("ownerId")
                      ? "找不到指定人物或组合"
                      : "尚无可显示的档案"
                  }
                  description={
                    params.has("ownerId")
                      ? "请检查链接中的身份 ID，或从列表重新选择。"
                      : allProjects
                        ? "请调整筛选条件，或选择其他企划。"
                        : canWrite
                          ? "可直接新建人物档案，或包括其他企划的现有人物来建立此企划档案。"
                          : "当前企划暂无符合条件的档案。"
                  }
                />
              )}
            </div>
          </div>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">
          {catalog?.projects.length
            ? "找不到指定企划，请从上方重新选择。"
            : "请先建立企划，再维护人物与组合档案。"}
        </p>
      )}
    </div>
  )
}
