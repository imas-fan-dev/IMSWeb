import { useRequest } from "alova/client"
import {
  FileTextIcon,
  GripVerticalIcon,
  ListOrderedIcon,
  LoaderCircleIcon,
  PlusIcon,
  SaveIcon,
  Trash2Icon,
} from "lucide-react"
import { useMemo, useState } from "react"
import { toast } from "sonner"

import {
  AdminEditorActions,
  AdminEmptyState,
  AdminPageHeader,
  AdminPanel,
  adminControlClass,
} from "~/components/admin/admin-ui"
import { SortableList } from "~/components/admin/sortable-list"
import { RichTextEditor } from "~/components/editorial/rich-text-editor"
import { ConfirmActionDialog } from "~/components/shared/confirm-action-dialog"
import { Button } from "~/components/ui/button"
import { Input } from "~/components/ui/input"
import { adminErrorMessage } from "~/lib/admin-error"
import {
  createAdminPolicy,
  deleteAdminPolicy,
  getAdminPolicies,
  isApiError,
  reorderAdminPolicies,
  updateAdminPolicy,
  type AdminPolicy,
  type AdminPolicySnapshot,
} from "~/lib/api"
import { cn } from "~/lib/utils"

export function meta() {
  return [{ title: "网站政策 | IMSWeb" }]
}

const emptyDocument = { type: "doc", content: [] } as Record<string, unknown>

interface PolicyRow {
  key: string
  id: string | null
  title: string
  body: Record<string, unknown>
  updatedAt: string | null
}

type SavedPolicyRow = PolicyRow & { id: string }

function rowFromPolicy(policy: AdminPolicy): PolicyRow {
  return {
    key: policy.id,
    id: policy.id,
    title: policy.title,
    body: policy.body as Record<string, unknown>,
    updatedAt: policy.updatedAt,
  }
}

function updatedAtLabel(value: string | null): string {
  if (!value) return "内置条款"
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return "更新时间未知"
  return `更新于 ${date.toLocaleString("zh-CN")}`
}

function rowTitle(row: PolicyRow): string {
  return row.title || (row.id === null ? "未保存条款" : "未命名条款")
}

export default function AdminPolicyPage() {
  const { data, loading, error, send, onSuccess } =
    useRequest(getAdminPolicies())
  const snapshot = data as AdminPolicySnapshot | undefined
  const [rows, setRows] = useState<PolicyRow[]>([])
  const [revision, setRevision] = useState<string | null>(null)
  const [selectedKey, setSelectedKey] = useState<string | null>(null)
  const [title, setTitle] = useState("")
  const [body, setBody] = useState<Record<string, unknown>>(emptyDocument)
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [pendingSwitch, setPendingSwitch] = useState<string | null>(null)
  const [pendingDelete, setPendingDelete] = useState<PolicyRow | null>(null)

  onSuccess((event) => {
    const nextSnapshot = event.data as AdminPolicySnapshot
    const next = nextSnapshot.policies.map(rowFromPolicy)
    setRows(next)
    setRevision(nextSnapshot.revision)
    const first = next[0]
    if (first) {
      setSelectedKey(first.key)
      setTitle(first.title)
      setBody(first.body)
      setDirty(false)
    } else {
      setSelectedKey(null)
      setTitle("")
      setBody(emptyDocument)
      setDirty(false)
    }
  })

  const selected = useMemo(
    () => rows.find((row) => row.key === selectedKey) ?? null,
    [rows, selectedKey]
  )
  const savedRows = useMemo(
    () => rows.filter((row): row is SavedPolicyRow => row.id !== null),
    [rows]
  )
  const draftRows = useMemo(() => rows.filter((row) => row.id === null), [rows])

  function loadRow(row: PolicyRow) {
    setSelectedKey(row.key)
    setTitle(row.title)
    setBody(row.body)
    setDirty(false)
  }

  function selectRow(row: PolicyRow) {
    if (row.key === selectedKey) return
    if (dirty) {
      setPendingSwitch(row.key)
      return
    }
    loadRow(row)
  }

  function addPolicy() {
    if (dirty) {
      toast.error("请先保存或放弃当前修改")
      return
    }
    const key = `draft-${crypto.randomUUID()}`
    const row: PolicyRow = {
      key,
      id: null,
      title: "",
      body: emptyDocument,
      updatedAt: null,
    }
    setRows((current) => [...current, row])
    loadRow(row)
    setDirty(true)
  }

  async function savePolicy() {
    if (!selected || saving) return
    if (!title.trim()) {
      toast.error("条款标题不能为空")
      return
    }
    setSaving(true)
    try {
      if (selected.id === null) {
        const result = await createAdminPolicy(title, body, revision).send()
        setRevision(result.revision)
        const created = rowFromPolicy(result.policy)
        setRows((current) =>
          current.map((row) => (row.key === selected.key ? created : row))
        )
        loadRow(created)
        toast.success("条款已创建并公开")
      } else {
        const result = await updateAdminPolicy(
          selected.id,
          title,
          body,
          revision
        ).send()
        setRevision(result.revision)
        const updated = rowFromPolicy(result.policy)
        setRows((current) =>
          current.map((row) => (row.key === selected.key ? updated : row))
        )
        loadRow(updated)
        toast.success("条款已保存")
      }
    } catch (saveError) {
      toast.error(adminErrorMessage(saveError))
    } finally {
      setSaving(false)
    }
  }

  async function deletePolicy() {
    if (!pendingDelete || deleting) return
    const target = pendingDelete
    setDeleting(true)
    try {
      if (target.id !== null) {
        const result = await deleteAdminPolicy(target.id, revision).send()
        setRevision(result.revision)
      }
      const remaining = rows.filter((row) => row.key !== target.key)
      setRows(remaining)
      setPendingDelete(null)
      const next = remaining[0]
      if (next) loadRow(next)
      else {
        setSelectedKey(null)
        setTitle("")
        setBody(emptyDocument)
      }
      toast.success(target.id === null ? "草稿已丢弃" : "条款已删除")
    } catch (saveError) {
      toast.error(adminErrorMessage(saveError))
    } finally {
      setDeleting(false)
    }
  }

  async function persistOrder(next: SavedPolicyRow[]) {
    const drafts = rows.filter((row) => row.id === null)
    setRows([...next, ...drafts])
    try {
      const result = await reorderAdminPolicies(
        next.map((row) => row.id),
        revision
      ).send()
      setRevision(result.revision)
    } catch (orderError) {
      toast.error(adminErrorMessage(orderError))
      void send()
    }
  }

  if (loading && !snapshot) {
    return (
      <div className="space-y-6">
        <AdminPageHeader
          eyebrow="Site Policy"
          title="网站政策"
          description="维护公开的网站政策条款，并在注册页指定必读项。"
        />
        <p className="inline-flex items-center gap-2 text-sm text-muted-foreground">
          <LoaderCircleIcon
            className="size-4 animate-spin"
            aria-hidden="true"
          />
          正在读取条款…
        </p>
      </div>
    )
  }

  if (error || !snapshot) {
    return (
      <div className="space-y-6">
        <AdminPageHeader
          eyebrow="Site Policy"
          title="网站政策"
          description="维护公开的网站政策条款，并在注册页指定必读项。"
        />
        <AdminPanel title="网站政策">
          <AdminEmptyState
            icon={FileTextIcon}
            title="条款暂时无法载入"
            description={isApiError(error) ? error.message : "请稍后重试。"}
          />
          <Button type="button" variant="outline" onClick={() => void send()}>
            重试
          </Button>
        </AdminPanel>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <AdminPageHeader
        eyebrow="Site Policy"
        title="网站政策"
        description="拖拽左侧条款调整顺序，右侧编辑内容；保存后立即公开。注册必读在「注册条款」页指定。"
      />
      <div className="grid gap-5 @min-[52rem]/admin:grid-cols-[20rem_minmax(0,1fr)]">
        <AdminPanel
          title="条款列表"
          description={`共 ${rows.length} 条`}
          icon={ListOrderedIcon}
          contentClassName="p-0"
          action={
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={addPolicy}
            >
              <PlusIcon data-icon="inline-start" aria-hidden="true" />
              添加
            </Button>
          }
        >
          {rows.length === 0 ? (
            <div className="p-6">
              <AdminEmptyState
                icon={FileTextIcon}
                title="还没有条款"
                description="添加第一条网站政策。"
              />
            </div>
          ) : (
            <div>
              {savedRows.length > 0 ? (
                <SortableList
                  items={savedRows}
                  disabled={saving || deleting}
                  getLabel={rowTitle}
                  onReorder={(next) => void persistOrder(next)}
                  renderItem={(row) => (
                    <button
                      type="button"
                      onClick={() => selectRow(row)}
                      aria-current={
                        row.key === selectedKey ? "true" : undefined
                      }
                      className={cn(
                        "flex size-full flex-col items-start justify-center py-3 text-left transition-colors",
                        row.key === selectedKey ? "text-primary" : undefined
                      )}
                    >
                      <span className="max-w-full truncate text-sm font-medium">
                        {rowTitle(row)}
                      </span>
                      <span className="mt-0.5 max-w-full truncate text-xs text-muted-foreground">
                        {updatedAtLabel(row.updatedAt)}
                      </span>
                    </button>
                  )}
                />
              ) : null}
              {draftRows.length > 0 ? (
                <ul className="border-t">
                  {draftRows.map((row) => (
                    <li
                      key={row.key}
                      className="grid grid-cols-[2.5rem_minmax(0,1fr)] items-stretch border-b last:border-b-0"
                    >
                      <div className="flex items-center justify-center border-r bg-muted/25">
                        <GripVerticalIcon
                          className="size-4 text-muted-foreground/40"
                          aria-hidden="true"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => selectRow(row)}
                        aria-current={
                          row.key === selectedKey ? "true" : undefined
                        }
                        className={cn(
                          "flex min-w-0 flex-col items-start justify-center px-4 py-3 text-left transition-colors",
                          row.key === selectedKey ? "text-primary" : undefined
                        )}
                      >
                        <span className="flex max-w-full items-center gap-2">
                          <span className="truncate text-sm font-medium">
                            {rowTitle(row)}
                          </span>
                          <span className="shrink-0 text-xs text-muted-foreground">
                            草稿
                          </span>
                        </span>
                        <span className="mt-0.5 text-xs text-muted-foreground">
                          尚未保存
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          )}
        </AdminPanel>
        <AdminPanel
          title="条款内容"
          description="保存后立即公开；正文不支持插入图片。"
          icon={FileTextIcon}
          className="flex min-w-0 flex-col overflow-visible"
        >
          {selected ? (
            <>
              <label className="flex flex-col gap-1.5">
                <span className="text-sm font-medium">条款标题</span>
                <Input
                  className={adminControlClass}
                  value={title}
                  maxLength={120}
                  onChange={(event) => {
                    setTitle(event.currentTarget.value)
                    setDirty(true)
                  }}
                />
              </label>
              <div className="mt-4 min-w-0">
                <p className="mb-2 text-sm font-medium">条款正文</p>
                <RichTextEditor
                  value={body}
                  allowImages={false}
                  variant="article"
                  onChange={(value) => {
                    setBody(value)
                    setDirty(true)
                  }}
                />
              </div>
              <AdminEditorActions
                placement="bottom"
                status={dirty ? "有未保存修改" : undefined}
                className="mt-4"
              >
                <Button
                  type="button"
                  variant="destructive"
                  disabled={saving || deleting}
                  onClick={() => setPendingDelete(selected)}
                >
                  <Trash2Icon data-icon="inline-start" aria-hidden="true" />
                  删除条款
                </Button>
                <Button
                  type="button"
                  disabled={saving || deleting}
                  onClick={() => void savePolicy()}
                >
                  <SaveIcon data-icon="inline-start" aria-hidden="true" />
                  {saving ? "正在保存" : "保存条款"}
                </Button>
              </AdminEditorActions>
            </>
          ) : (
            <AdminEmptyState
              icon={FileTextIcon}
              title="选择或添加条款"
              description="从左侧选择一条条款开始编辑。"
            />
          )}
        </AdminPanel>
      </div>

      <ConfirmActionDialog
        open={pendingSwitch !== null}
        onOpenChange={(open) => {
          if (!open) setPendingSwitch(null)
        }}
        title="放弃未保存的修改？"
        description="当前条款有未保存内容，切换后这些修改会丢失。"
        submitting={false}
        confirmLabel="放弃并切换"
        variant="default"
        onConfirm={() => {
          const key = pendingSwitch
          setPendingSwitch(null)
          const row = rows.find((item) => item.key === key)
          if (row) loadRow(row)
        }}
      />
      <ConfirmActionDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => {
          if (!open) setPendingDelete(null)
        }}
        title="删除这条条款？"
        description={
          pendingDelete?.id === null
            ? "这会丢弃未保存的草稿。"
            : "删除后条款会立即从网站政策页移除；若它是注册必读条款，也会从注册页移除。"
        }
        submitting={deleting}
        onConfirm={() => void deletePolicy()}
      />
    </div>
  )
}
