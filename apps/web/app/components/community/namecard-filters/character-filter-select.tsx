import { XIcon } from "lucide-react"
import { useMemo, useState } from "react"

import {
  NAMECARD_FAVORITE_CHARACTER_LIMIT,
  type NamecardCharacterCatalog,
  type NamecardCharacterCatalogEntry,
} from "@imsweb/contracts/fudaba/characters"

import { CharacterCandidateWindow } from "~/components/community/character-candidate-window"
import {
  CharacterCandidateRow,
  CharacterUnitRow,
  type CandidateCharacter,
  type CandidateUnit,
} from "~/components/community/character-candidate-list"
import { Badge } from "~/components/ui/badge"
import { Button } from "~/components/ui/button"
import { Field, FieldLabel } from "~/components/ui/field"
import { Input } from "~/components/ui/input"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select"
import { useNamecardCharacterCandidates } from "~/lib/use-namecard-character-candidates"
import { NAMECARD_CHARACTER_CATEGORY_LABELS } from "~/lib/namecard-character-categories"
import { CHARACTER_FILTER_ALL as ALL_VALUE } from "~/lib/namecard-character-match"

import { useFilterPopover } from "./use-filter-popover"

/**
 * 名片册 / 名片墙筛选栏的紧凑版担当角色选择器。
 *
 * 输入框里直接排已选 badge，候选列表收在输入框下面，默认不占版面；组合是
 * 快捷方式，勾选后展开成它列出的全部成员 badge（取消组合也只退掉这些成员）。
 * 候选列表与编辑窗共用分页接口、行样式和分组边界，只是外壳收成浮层。
 */
export function CharacterFilterSelect({
  id,
  catalog,
  loading,
  selectedIds,
  disabled,
  onChange,
}: {
  id: string
  catalog: NamecardCharacterCatalog | null
  loading: boolean
  selectedIds: number[]
  disabled: boolean
  onChange: (characterIds: number[]) => void
}) {
  const [agencyCode, setAgencyCode] = useState(ALL_VALUE)
  const [category, setCategory] = useState(ALL_VALUE)
  const [query, setQuery] = useState("")
  const { open, setOpen, rootRef, rootProps } = useFilterPopover()

  const controlDisabled = disabled || loading
  const reachedLimit = selectedIds.length >= NAMECARD_FAVORITE_CHARACTER_LIMIT
  const remote = useNamecardCharacterCandidates(
    open,
    {
      agencyCode: agencyCode === ALL_VALUE ? undefined : agencyCode,
      category:
        category === ALL_VALUE
          ? undefined
          : (category as NamecardCharacterCatalogEntry["category"]),
    },
    query.trim()
  )

  const characterById = useMemo(
    () =>
      new Map(
        (catalog?.characters ?? []).map((entry) => [entry.id, entry])
      ),
    [catalog]
  )
  const selectedEntries = selectedIds
    .map((characterId) => characterById.get(characterId))
    .filter(
      (entry): entry is NamecardCharacterCatalogEntry => entry !== undefined
    )

  const agencyItems = [
    { value: ALL_VALUE, label: "全部企划" },
    ...(remote.metadata?.agencies ?? []).map((agency) => ({
      value: agency.code,
      label: agency.name,
    })),
  ]
  const categoryItems = [
    { value: ALL_VALUE, label: "全部分类" },
    ...(remote.metadata?.categories ?? []).map((item) => ({
      value: item,
      label: NAMECARD_CHARACTER_CATEGORY_LABELS[item],
    })),
  ]

  function removeCharacter(characterId: number) {
    onChange(selectedIds.filter((current) => current !== characterId))
  }

  function changeCharacter(entry: CandidateCharacter, checked: boolean) {
    const characterId = entry.id
    if (checked) {
      if (selectedIds.includes(characterId) || reachedLimit) return
      const next = [...selectedIds, characterId]
      onChange(next)
      // 关键词只为找这一项：选中后清空，候选回到完整列表。
      setQuery("")
      // 收满上限之后没有可选项了，顺手收起面板。
      if (next.length >= NAMECARD_FAVORITE_CHARACTER_LIMIT) setOpen(false)
      return
    }
    removeCharacter(characterId)
  }

  function changeUnit(unit: CandidateUnit, checked: boolean) {
    if (!checked) {
      const members = new Set(unit.members.map((member) => member.id))
      onChange(selectedIds.filter((id) => !members.has(id)))
      return
    }
    const next = new Set(selectedIds)
    for (const member of unit.members) {
      if (next.size >= NAMECARD_FAVORITE_CHARACTER_LIMIT) break
      next.add(member.id)
    }
    onChange([...next])
    // 组合是一次加满的批量选择，选完清空关键词并收起。
    setQuery("")
    setOpen(false)
  }

  function renderCharacter(entry: CandidateCharacter) {
    const checked = selectedIds.includes(entry.id)
    return (
      <CharacterCandidateRow
        key={`character-${entry.id}`}
        entry={entry}
        checked={checked}
        disabled={controlDisabled || (!checked && reachedLimit)}
        onCheckedChange={(next) => changeCharacter(entry, next)}
      />
    )
  }

  function renderUnit(unit: CandidateUnit) {
    const checked = unit.members.every((member) =>
      selectedIds.includes(member.id)
    )
    return (
      <CharacterUnitRow
        key={`unit-${unit.id}`}
        unit={unit}
        checked={checked}
        disabled={controlDisabled || (!checked && reachedLimit)}
        onCheckedChange={(next) => changeUnit(unit, next)}
      />
    )
  }

  return (
    <Field id={id} data-disabled={controlDisabled || undefined}>
      <FieldLabel id={`${id}-label`}>
        担当角色
        <span className="ml-1 text-xs font-normal text-muted-foreground">
          ({selectedIds.length}/{NAMECARD_FAVORITE_CHARACTER_LIMIT})
        </span>
      </FieldLabel>
      <div ref={rootRef} className="relative" {...rootProps}>
        <div
          className="flex flex-wrap items-center gap-1.5 rounded-lg border bg-background p-0.5 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50"
          aria-labelledby={`${id}-label`}
        >
          {selectedEntries.map((entry) => (
            <Badge
              key={entry.id}
              variant="secondary"
              className="max-w-full gap-0.5 pr-0.5"
            >
              <span className="truncate">{entry.nameCn}</span>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                className="size-4"
                disabled={disabled}
                aria-label={`移除担当 ${entry.nameCn}`}
                title="移除"
                onClick={() => removeCharacter(entry.id)}
              >
                <XIcon aria-hidden="true" />
              </Button>
            </Badge>
          ))}

          <div className="relative min-w-24 flex-1">
            <Input
              id={`${id}-search`}
              type="text"
              value={query}
              placeholder="搜索角色名、别名或组合名"
              disabled={controlDisabled}
              aria-label="搜索担当角色"
              aria-expanded={open}
              aria-controls={open ? `${id}-candidates` : undefined}
              className="h-7 border-0 bg-transparent focus-visible:border-0 focus-visible:ring-0 dark:bg-transparent"
              onFocus={() => setOpen(true)}
              onChange={(event) => {
                setQuery(event.currentTarget.value)
                setOpen(true)
              }}
            />
          </div>

          {selectedIds.length > 0 || query ? (
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              className="shrink-0 text-muted-foreground"
              disabled={disabled}
              aria-label="清空担当角色"
              title="清空"
              onClick={() => {
                setQuery("")
                onChange([])
              }}
            >
              <XIcon aria-hidden="true" />
            </Button>
          ) : null}
        </div>

        {open ? (
          <div
            id={`${id}-candidates`}
            className="absolute inset-x-0 top-full z-20 mt-1 overflow-hidden rounded-lg border bg-background shadow-lg"
          >
            <div className="grid grid-cols-2 gap-2 border-b p-2">
              <Select
                items={agencyItems}
                value={agencyCode}
                disabled={controlDisabled}
                onValueChange={(value) =>
                  setAgencyCode(String(value ?? ALL_VALUE))
                }
              >
                <SelectTrigger
                  id={`${id}-agency`}
                  size="sm"
                  className="w-full min-w-0"
                  aria-label="企划"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent align="start">
                  <SelectGroup>
                    {agencyItems.map((item) => (
                      <SelectItem key={item.value} value={item.value}>
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>

              <Select
                items={categoryItems}
                value={category}
                disabled={controlDisabled}
                onValueChange={(value) =>
                  setCategory(String(value ?? ALL_VALUE))
                }
              >
                <SelectTrigger
                  id={`${id}-category`}
                  size="sm"
                  className="w-full min-w-0"
                  aria-label="分类"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent align="start">
                  <SelectGroup>
                    {categoryItems.map((item) => (
                      <SelectItem key={item.value} value={item.value}>
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>

            <CharacterCandidateWindow
              items={remote.data?.items ?? []}
              loading={remote.loading}
              loadingMore={remote.loadingMore}
              failed={remote.failed}
              hasMore={remote.hasMore}
              fallbackHint={
                Boolean(query.trim()) &&
                !(remote.data?.items ?? []).some(
                  (item) =>
                    item.kind === "character" && !item.character.isFallback
                )
              }
              loadMore={remote.loadMore}
              retry={remote.retry}
              renderUnit={renderUnit}
              renderCharacter={renderCharacter}
            />
          </div>
        ) : null}
      </div>
    </Field>
  )
}
