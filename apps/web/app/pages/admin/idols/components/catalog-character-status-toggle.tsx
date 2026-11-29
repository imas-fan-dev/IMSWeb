import { useState } from "react"
import { toast } from "sonner"

import { Checkbox } from "~/components/ui/checkbox"
import { adminErrorMessage } from "~/lib/admin-error"
import {
  invalidateNamecardCharacterCatalog,
  setAdminCatalogCharacterStatus,
  type AdminCatalog,
} from "~/lib/api"
import { resetNamecardCharacterCatalogCache } from "~/lib/use-namecard-character-catalog"

export function CatalogCharacterStatusToggle({
  owner,
  disabled,
  onBusyChange,
  onChanged,
}: {
  owner: AdminCatalog["characters"][number]
  disabled: boolean
  onBusyChange: (busy: boolean) => void
  onChanged: () => Promise<void>
}) {
  const [saving, setSaving] = useState(false)

  async function setRetired(retired: boolean) {
    if (saving || disabled) return
    setSaving(true)
    onBusyChange(true)
    try {
      await setAdminCatalogCharacterStatus({
        ownerId: owner.id,
        revision: owner.revision,
        retired,
      }).send()
      resetNamecardCharacterCatalogCache()
      await invalidateNamecardCharacterCatalog()
      toast.success(
        retired
          ? "人物已停用，仍保留在偶像数据库"
          : "人物已恢复，可继续维护档案"
      )
      await onChanged()
    } catch (error) {
      toast.error(
        adminErrorMessage(error) ??
          (retired
            ? "无法停用人物，请刷新后重试"
            : "无法恢复人物，请刷新后重试")
      )
    } finally {
      setSaving(false)
      onBusyChange(false)
    }
  }

  return (
    <div className="mb-5 flex items-start gap-3 rounded-lg border bg-muted/30 p-3">
      <Checkbox
        id="catalog-character-retired"
        className="mt-0.5"
        checked={owner.retired}
        disabled={disabled || saving || owner.isFallback}
        onCheckedChange={(value) => void setRetired(Boolean(value))}
      />
      <div className="space-y-1">
        <label
          htmlFor="catalog-character-retired"
          className="text-sm font-medium"
        >
          停用人物
        </label>
        <p className="text-xs text-muted-foreground">
          {owner.isFallback
            ? "通用兜底人物不可停用。"
            : "停用后不再作为新增担当候选，仍会保留在偶像数据库；已有名片、组合和 Wiki 关联继续保留。取消勾选即可恢复。"}
        </p>
      </div>
    </div>
  )
}
