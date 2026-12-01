import { useRequest } from "alova/client"
import { FileTextIcon, LoaderCircleIcon, SaveIcon } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"

import {
  AdminEditorActions,
  AdminEmptyState,
  AdminPageHeader,
  AdminPanel,
} from "~/components/admin/admin-ui"
import { EditorialArticleBody } from "~/components/editorial/editorial-article-body"
import { Button } from "~/components/ui/button"
import { Checkbox } from "~/components/ui/checkbox"
import { adminErrorMessage } from "~/lib/admin-error"
import {
  getAdminPolicies,
  isApiError,
  setRegistrationPolicies,
  type AdminPolicySnapshot,
} from "~/lib/api"

export function meta() {
  return [{ title: "注册条款 | IMSWeb" }]
}

function orderedPolicyIds(
  ids: readonly string[],
  policies: readonly { id: string }[]
): string[] {
  const included = new Set(ids)
  return policies
    .filter((policy) => included.has(policy.id))
    .map((policy) => policy.id)
}

function updatedAtLabel(value: string | null): string {
  if (!value) return "内置条款"
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return "更新时间未知"
  return `更新于 ${date.toLocaleString("zh-CN")}`
}

export default function AdminPolicyRegistrationPage() {
  const { data, loading, error, send, onSuccess } =
    useRequest(getAdminPolicies())
  const [selected, setSelected] = useState<readonly string[]>([])
  const [registrationConsentEnabled, setRegistrationConsentEnabled] =
    useState(false)
  const [activePolicyId, setActivePolicyId] = useState<string | null>(null)
  const [revision, setRevision] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const snapshot = data as AdminPolicySnapshot | undefined
  onSuccess((event) => {
    const next = event.data as AdminPolicySnapshot
    const orderedIds = orderedPolicyIds(
      next.registrationPolicyIds,
      next.policies
    )
    setSelected(orderedIds)
    setRegistrationConsentEnabled(next.registrationConsentEnabled)
    setRevision(next.revision)
    setActivePolicyId((current) =>
      current && next.policies.some((policy) => policy.id === current)
        ? current
        : (orderedIds[0] ?? next.policies[0]?.id ?? null)
    )
  })

  const policies = snapshot?.policies ?? []
  const selectedPolicies = policies.filter((policy) =>
    selected.includes(policy.id)
  )
  const activePolicy =
    policies.find((policy) => policy.id === activePolicyId) ??
    selectedPolicies[0] ??
    policies[0] ??
    null

  function togglePolicy(id: string, checked: boolean) {
    setSelected((current) => {
      const next = new Set(current)
      if (checked) next.add(id)
      else next.delete(id)
      return policies.filter((policy) => next.has(policy.id)).map((p) => p.id)
    })
  }

  async function save() {
    if (saving) return
    setSaving(true)
    try {
      const result = await setRegistrationPolicies(
        [...selected],
        registrationConsentEnabled,
        revision
      ).send()
      setRevision(result.revision)
      setSelected(orderedPolicyIds(result.registrationPolicyIds, policies))
      setRegistrationConsentEnabled(result.registrationConsentEnabled)
      toast.success("注册必读条款已保存")
    } catch (saveError) {
      toast.error(adminErrorMessage(saveError))
    } finally {
      setSaving(false)
    }
  }

  if (loading && !snapshot) {
    return (
      <div className="space-y-6">
        <AdminPageHeader
          eyebrow="Site Policy"
          title="注册条款"
          description="指定注册页需要展示并确认的网站政策。"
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
          title="注册条款"
          description="指定注册页需要展示并确认的网站政策。"
        />
        <AdminPanel title="注册条款">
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
        title="注册条款"
        description="勾选注册页需要展示并确认的条款，并可全局关闭确认框；勾选顺序按条款列表顺序排列。"
      />
      <AdminEditorActions>
        <Button type="button" onClick={() => void save()} disabled={saving}>
          <SaveIcon data-icon="inline-start" aria-hidden="true" />
          {saving ? "正在保存" : "保存注册条款"}
        </Button>
      </AdminEditorActions>
      <div className="grid gap-5 @min-[52rem]/admin:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
        <AdminPanel
          title="候选条款"
          description="勾选后会出现在下方的注册同意文案中。"
          icon={FileTextIcon}
        >
          <div className="mb-4 flex items-start gap-3 border-b pb-4">
            <Checkbox
              id="registration-consent-enabled"
              className="mt-0.5"
              checked={registrationConsentEnabled}
              onCheckedChange={(checked) =>
                setRegistrationConsentEnabled(checked === true)
              }
            />
            <label
              htmlFor="registration-consent-enabled"
              className="min-w-0 cursor-pointer select-none"
            >
              <span className="block text-sm font-medium">
                在注册页显示并启用确认框
              </span>
              <span className="mt-1 block text-xs/5 text-muted-foreground">
                关闭后，注册页不再展示条款勾选，也不会阻止未勾选的提交。
              </span>
            </label>
          </div>
          {policies.length === 0 ? (
            <AdminEmptyState
              icon={FileTextIcon}
              title="还没有条款"
              description="先在「政策内容」中创建条款。"
            />
          ) : (
            <ul className="divide-y">
              {policies.map((policy) => {
                const checked = selected.includes(policy.id)
                return (
                  <li
                    key={policy.id}
                    className="flex items-start gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <Checkbox
                      id={`registration-policy-${policy.id}`}
                      className="mt-0.5"
                      checked={checked}
                      onCheckedChange={(next) =>
                        togglePolicy(policy.id, next === true)
                      }
                    />
                    <label
                      htmlFor={`registration-policy-${policy.id}`}
                      className="min-w-0 cursor-pointer select-none"
                    >
                      <span className="block font-medium">{policy.title}</span>
                      <span className="mt-0.5 block text-xs text-muted-foreground">
                        {updatedAtLabel(policy.updatedAt)}
                      </span>
                    </label>
                  </li>
                )
              })}
            </ul>
          )}
        </AdminPanel>

        <AdminPanel
          title="注册页预览"
          description="点击同意文案中的条款名称切换预览。"
          icon={FileTextIcon}
        >
          <div className="space-y-4">
            {registrationConsentEnabled ? (
              <div className="flex items-start gap-3 bg-muted/30 p-3">
                <span
                  aria-hidden="true"
                  className="mt-0.5 size-4 shrink-0 rounded-[4px] border border-input"
                />
                <p className="text-sm/6 text-muted-foreground">
                  我已阅读并同意{" "}
                  {selectedPolicies.length === 0 ? (
                    <span className="text-muted-foreground">
                      （尚未选择条款）
                    </span>
                  ) : (
                    selectedPolicies.map((policy, index) => (
                      <span key={policy.id}>
                        {index > 0
                          ? index === selectedPolicies.length - 1
                            ? "和"
                            : "、"
                          : null}
                        <button
                          type="button"
                          className="font-medium text-foreground underline underline-offset-4 transition-colors hover:text-primary"
                          onClick={() => setActivePolicyId(policy.id)}
                        >
                          《{policy.title}》
                        </button>
                      </span>
                    ))
                  )}
                </p>
              </div>
            ) : (
              <p className="bg-muted/30 p-3 text-sm text-muted-foreground">
                注册页当前已关闭确认框，不会展示同意文案。
              </p>
            )}

            {activePolicy ? (
              <div className="rounded-lg border bg-card">
                <div className="flex items-start justify-between gap-3 border-b px-4 py-3">
                  <div className="min-w-0">
                    <h3 className="truncate font-medium">
                      {activePolicy.title}
                    </h3>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {updatedAtLabel(activePolicy.updatedAt)}
                    </p>
                  </div>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {selectedPolicies.some(
                      (policy) => policy.id === activePolicy.id
                    )
                      ? "注册必读"
                      : "未指定"}
                  </span>
                </div>
                <div className="max-h-112 overflow-y-auto p-4">
                  <EditorialArticleBody html={activePolicy.html} />
                </div>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                添加条款后可在此预览注册同意内容。
              </p>
            )}
          </div>
        </AdminPanel>
      </div>
    </div>
  )
}
