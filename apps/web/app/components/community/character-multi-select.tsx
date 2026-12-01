import { SearchIcon, XIcon } from "lucide-react"
import { useMemo, useState } from "react"

import {
  NAMECARD_CHARACTER_MAX_QUERY_LENGTH,
  NAMECARD_FAVORITE_CHARACTER_LIMIT,
  type NamecardCharacterCatalog,
  type NamecardCharacterCatalogEntry,
} from "@imsweb/contracts/fudaba/characters"

import { CharacterCandidateWindow } from "~/components/community/character-candidate-window"
import {
  CharacterCandidateGroups,
  CharacterCandidateRow,
  CharacterUnitRow,
  candidateCharacter,
  type CandidateCharacter,
  type CandidateUnit,
} from "~/components/community/character-candidate-list"
import { useNamecardCharacterCandidates } from "~/lib/use-namecard-character-candidates"
import { Badge } from "~/components/ui/badge"
import { Button } from "~/components/ui/button"
import { Checkbox } from "~/components/ui/checkbox"
import { Field, FieldDescription, FieldLabel } from "~/components/ui/field"
import { Input } from "~/components/ui/input"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select"
import {
  CHARACTER_FILTER_ALL as ALL_VALUE,
  matchCharacterCandidates,
  unitLabel,
} from "~/lib/namecard-character-match"
import { NAMECARD_CHARACTER_CATEGORY_LABELS } from "~/lib/namecard-character-categories"

type SelectedUnit = {
  id: number
  name: string
  memberIds: number[]
}

/** Carries selection across filters and pages, including members selected through units. */
export type SelectedCharacter = { id: number; name: string; seriesCode: string }

export function CharacterMultiSelect({
  id,
  catalog = null,
  loading = false,
  paged = false,
  selectedCharacters,
  selectedIds,
  disabled,
  onChange,
  description,
  matchControls,
}: {
  id: string
  catalog?: NamecardCharacterCatalog | null
  loading?: boolean
  paged?: boolean
  selectedCharacters?: readonly SelectedCharacter[]
  selectedIds: number[]
  disabled: boolean
  onChange: (characterIds: number[], added: SelectedCharacter[]) => void
  /** 换个说法解释这块控件；名片册的筛选与编辑器要求不同。 */
  description?: React.ReactNode
  /**
   * 名片册的匹配口径【同时包含】/【不含其他】；编辑器不传，界面不变。
   * 勾选状态由调用方持有，这里只负责画与上报。
   */
  matchControls?: {
    all: boolean
    excludeOther: boolean
    disabled?: boolean
    onChange: (next: { all: boolean; excludeOther: boolean }) => void
  }
}) {
  const [agencyCode, setAgencyCode] = useState(ALL_VALUE)
  const [category, setCategory] = useState(ALL_VALUE)
  const [query, setQuery] = useState("")
  const [selectedUnits, setSelectedUnits] = useState<SelectedUnit[]>([])

  const controlDisabled = disabled || loading
  const normalizedQuery = query.trim().toLocaleLowerCase("zh-CN")
  const remote = useNamecardCharacterCandidates(
    paged,
    {
      agencyCode: agencyCode === ALL_VALUE ? undefined : agencyCode,
      category:
        category === ALL_VALUE
          ? undefined
          : (category as NamecardCharacterCatalogEntry["category"]),
    },
    query.trim()
  )
  const reachedLimit = selectedIds.length >= NAMECARD_FAVORITE_CHARACTER_LIMIT

  const {
    characters: characterById,
    filteredCharacters: filtered,
    matchedCharacters,
    matchedUnits,
    fallbackCharacters,
    nothingMatched,
  } = useMemo(
    () =>
      matchCharacterCandidates({
        catalog,
        agencyCode,
        category,
        query: normalizedQuery,
      }),
    [catalog, agencyCode, category, normalizedQuery]
  )

  // A unit chip stays while at least one of its members is still chosen, so a
  // cleared selection cannot leave a ghost chip behind.
  const visibleUnits = selectedUnits.filter((unit) =>
    unit.memberIds.some((memberId) => selectedIds.includes(memberId))
  )
  const coveredByUnits = new Set(visibleUnits.flatMap((unit) => unit.memberIds))
  const individualSelected = selectedIds
    .filter((id) => !coveredByUnits.has(id))
    .flatMap((id) => {
      const name = paged
        ? selectedCharacters?.find((entry) => entry.id === id)?.name
        : characterById.get(id)?.nameCn
      return name ? [{ id, name }] : []
    })

  const agencyItems = [
    { value: ALL_VALUE, label: "全部企划" },
    ...((paged ? remote.metadata : catalog)?.agencies ?? []).map((agency) => ({
      value: agency.code,
      label: agency.name,
    })),
  ]
  const categoryItems = [
    { value: ALL_VALUE, label: "全部分类" },
    ...((paged ? remote.metadata : catalog)?.categories ?? []).map((item) => ({
      value: item,
      label: NAMECARD_CHARACTER_CATEGORY_LABELS[item],
    })),
  ]

  const empty =
    !loading &&
    filtered.length === 0 &&
    matchedUnits.length === 0 &&
    fallbackCharacters.length === 0

  function chooseCharacter(entry: CandidateCharacter, checked: boolean) {
    if (!checked) {
      removeCharacter(entry.id)
      return
    }
    if (selectedIds.includes(entry.id) || reachedLimit) return
    onChange([...selectedIds, entry.id], [toSelection(entry)])
  }

  function removeCharacter(characterId: number) {
    // Unchecking a member withdraws the combination it came from: the chip
    // expands into the remaining members, which stay chosen on their own.
    const owning = selectedUnits.filter((unit) =>
      unit.memberIds.includes(characterId)
    )
    if (owning.length > 0) {
      const owningIds = new Set(owning.map((unit) => unit.id))
      setSelectedUnits((previous) =>
        previous.filter((unit) => !owningIds.has(unit.id))
      )
    }
    onChange(
      selectedIds.filter((current) => current !== characterId),
      []
    )
  }

  function toSelection(entry: CandidateCharacter): SelectedCharacter {
    return {
      id: entry.id,
      name: entry.nameCn,
      seriesCode: entry.seriesCode ?? "",
    }
  }

  function addUnit(unit: CandidateUnit) {
    const members = unit.members.map((member) => ({
      id: member.id,
      name: member.name,
      seriesCode: member.seriesCode ?? "",
    }))
    const next = new Set(selectedIds)
    const added: SelectedCharacter[] = []
    const memberIds: number[] = []
    for (const member of members) {
      if (!next.has(member.id)) {
        if (next.size >= NAMECARD_FAVORITE_CHARACTER_LIMIT) continue
        next.add(member.id)
        added.push(member)
      }
      memberIds.push(member.id)
    }
    if (!memberIds.length) return
    setSelectedUnits((previous) =>
      previous.some((selected) => selected.id === unit.id)
        ? previous
        : [
            ...previous,
            {
              id: unit.id,
              name: unit.name,
              memberIds,
            },
          ]
    )
    onChange([...next], added)
  }

  function removeUnit(unitId: number) {
    const removed = selectedUnits.find((unit) => unit.id === unitId)
    if (!removed) return
    const remaining = selectedUnits.filter((unit) => unit.id !== unitId)
    const stillCovered = new Set(remaining.flatMap((unit) => unit.memberIds))
    const removedIds = new Set(removed.memberIds)
    setSelectedUnits(remaining)
    onChange(
      selectedIds.filter((id) => !removedIds.has(id) || stillCovered.has(id)),
      []
    )
  }

  function renderUnit(unit: CandidateUnit) {
    const checked = selectedUnits.some((selected) => selected.id === unit.id)
    return (
      <CharacterUnitRow
        key={`unit-${unit.id}`}
        unit={unit}
        checked={checked}
        disabled={
          controlDisabled || !unit.members.length || (!checked && reachedLimit)
        }
        onCheckedChange={(next) =>
          next ? addUnit(unit) : removeUnit(unit.id)
        }
      />
    )
  }

  function renderCharacter(entry: CandidateCharacter) {
    const checked = selectedIds.includes(entry.id)
    return (
      <CharacterCandidateRow
        key={`character-${entry.id}`}
        entry={entry}
        checked={checked}
        disabled={controlDisabled || (!checked && reachedLimit)}
        onCheckedChange={(next) => chooseCharacter(entry, next)}
      />
    )
  }

  const localUnits: CandidateUnit[] = matchedUnits.map((unit) => ({
    id: unit.id,
    name: unitLabel(unit),
    members: unit.memberIds.flatMap((memberId) => {
      const member = characterById.get(memberId)
      return member
        ? [
            {
              id: member.id,
              name: member.nameCn,
              seriesCode: member.agencyCode,
            },
          ]
        : []
    }),
  }))
  const localCharacters = matchedCharacters.map((entry) =>
    candidateCharacter({
      id: entry.id,
      nameCn: entry.nameCn,
      agencyName: entry.agencyName,
      seriesCode: entry.agencyCode,
    })
  )
  const localFallbacks = fallbackCharacters.map((entry) =>
    candidateCharacter(
      {
        id: entry.id,
        nameCn: entry.nameCn,
        agencyName: entry.agencyName,
        seriesCode: entry.agencyCode,
      },
      true
    )
  )

  return (
    <Field id={id} data-disabled={controlDisabled || undefined}>
      <FieldLabel id={`${id}-label`}>
        担当角色
        <span className="ml-1 text-xs font-normal text-muted-foreground">
          ({selectedIds.length}/{NAMECARD_FAVORITE_CHARACTER_LIMIT})
        </span>
      </FieldLabel>
      <FieldDescription>
        <span className="text-destructive">
          请填入名片上实际登记的担当角色。
        </span>{" "}
        {description ?? (
          <>
            可跨企划选择，最多 {NAMECARD_FAVORITE_CHARACTER_LIMIT}{" "}
            人；搜索支持角色名、别名与组合名。
          </>
        )}
      </FieldDescription>

      <div
        className="mt-2 overflow-hidden rounded-lg border bg-background"
        aria-labelledby={`${id}-label`}
      >
        <div className="grid grid-cols-2 gap-2 border-b p-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,2fr)]">
          <Select
            items={agencyItems}
            value={agencyCode}
            disabled={controlDisabled}
            onValueChange={(value) => setAgencyCode(String(value ?? ALL_VALUE))}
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
            onValueChange={(value) => setCategory(String(value ?? ALL_VALUE))}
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
          <div className="relative col-span-2 sm:col-span-1">
            <SearchIcon
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              id={`${id}-search`}
              type="search"
              value={query}
              placeholder="搜索担当角色"
              maxLength={
                paged ? NAMECARD_CHARACTER_MAX_QUERY_LENGTH : undefined
              }
              disabled={controlDisabled}
              className="pl-9"
              onChange={(event) => setQuery(event.currentTarget.value)}
            />
          </div>
        </div>

        {paged ? (
          <CharacterCandidateWindow
            key={remote.key}
            items={remote.data?.items ?? []}
            loading={remote.loading}
            loadingMore={remote.loadingMore}
            failed={remote.failed}
            hasMore={remote.hasMore}
            fallbackHint={
              Boolean(normalizedQuery) &&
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
        ) : (
          <div
            className="h-44 overflow-y-auto overscroll-contain p-2 sm:h-56"
            role="group"
            aria-label="担当角色候选"
          >
            {loading && !catalog ? (
              <p className="flex h-full items-center justify-center px-4 text-center text-sm text-muted-foreground">
                正在载入角色目录。
              </p>
            ) : empty ? (
              <p className="flex h-full items-center justify-center px-4 text-center text-sm text-muted-foreground">
                当前企划没有匹配的角色。
              </p>
            ) : (
              <>
                <CharacterCandidateGroups
                  units={localUnits}
                  characters={localCharacters}
                  fallbacks={localFallbacks}
                  fallbackHint={nothingMatched && Boolean(normalizedQuery)}
                  renderUnit={renderUnit}
                  renderCharacter={renderCharacter}
                />
              </>
            )}
          </div>
        )}
      </div>

      <div className="mt-3 min-h-8">
        {visibleUnits.length || individualSelected.length ? (
          <div className="flex flex-wrap gap-2" aria-label="已选担当角色">
            {visibleUnits.map((unit) => (
              <Badge
                key={`unit-${unit.id}`}
                variant="secondary"
                className="gap-1 pr-1"
              >
                {unit.name}
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-6 sm:size-5"
                  disabled={disabled}
                  aria-label={`移除组合 ${unit.name}`}
                  title="移除"
                  onClick={() => removeUnit(unit.id)}
                >
                  <XIcon className="size-3" aria-hidden="true" />
                </Button>
              </Badge>
            ))}
            {individualSelected.map((entry) => (
              <Badge key={entry.id} variant="secondary" className="gap-1 pr-1">
                {entry.name}
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-6 sm:size-5"
                  disabled={disabled}
                  aria-label={`移除担当 ${entry.name}`}
                  title="移除"
                  onClick={() => removeCharacter(entry.id)}
                >
                  <XIcon className="size-3" aria-hidden="true" />
                </Button>
              </Badge>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">尚未选择担当角色。</p>
        )}
      </div>

      {matchControls ? (
        <div className="mt-2 flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <label className="flex min-h-9 items-center gap-2 text-sm">
              <Checkbox
                checked={matchControls.all}
                disabled={matchControls.disabled ?? disabled}
                aria-label="同时包含"
                onCheckedChange={(value) =>
                  matchControls.onChange({
                    all: value === true,
                    excludeOther: matchControls.excludeOther,
                  })
                }
              />
              同时包含
            </label>
            <span className="text-xs text-muted-foreground">
              名片必须包含全部已选角色
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <label className="flex min-h-9 items-center gap-2 text-sm">
              <Checkbox
                checked={matchControls.excludeOther}
                disabled={matchControls.disabled ?? disabled}
                aria-label="不含其他"
                onCheckedChange={(value) =>
                  matchControls.onChange({
                    all: matchControls.all,
                    excludeOther: value === true,
                  })
                }
              />
              不含其他
            </label>
            <span className="text-xs text-muted-foreground">
              名片最多只包含已选角色
            </span>
          </div>
        </div>
      ) : null}
    </Field>
  )
}
