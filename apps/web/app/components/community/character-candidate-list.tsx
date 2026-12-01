import type { NamecardCharacterCandidate } from "@imsweb/contracts/fudaba/characters"

import type { ReactNode } from "react"

import { Checkbox } from "~/components/ui/checkbox"
import { Separator } from "~/components/ui/separator"
import { UnitMemberSummary } from "~/components/shared/unit-member-summary"

export type CandidateCharacter = {
  id: number
  nameCn: string
  agencyName: string | null
  seriesCode: string | null
  isFallback: boolean
}

export type CandidateUnit = {
  id: number
  name: string
  members: readonly {
    id: number
    name: string
    seriesCode: string | null
  }[]
}

export function candidateCharacter(
  entry: Pick<CandidateCharacter, "id" | "nameCn" | "agencyName" | "seriesCode">,
  isFallback = false
): CandidateCharacter {
  return { ...entry, isFallback }
}

export function candidateUnit(
  unit: Pick<CandidateUnit, "id" | "name"> & {
    members: readonly {
      id: number
      name: string
      seriesCode: string | null
    }[]
  }
): CandidateUnit {
  return unit
}

/** 分页候选是一条有序流：组合在前，普通角色居中，兜底最后。 */
export function candidateSections(items: readonly NamecardCharacterCandidate[]) {
  const units: CandidateUnit[] = []
  const characters: CandidateCharacter[] = []
  const fallbacks: CandidateCharacter[] = []
  for (const item of items) {
    if (item.kind === "unit") {
      units.push(
        candidateUnit({
          id: item.unit.id,
          name: item.unit.nameJa ?? item.unit.nameCn,
          members: item.unit.members.map((member) => ({
            id: member.id,
            name: member.nameCn,
            seriesCode: member.agencyCode,
          })),
        })
      )
    } else {
      const character = candidateCharacter(
        {
          id: item.character.id,
          nameCn: item.character.nameCn,
          agencyName: item.character.agencyName,
          seriesCode: item.character.agencyCode,
        },
        item.character.isFallback
      )
      ;(character.isFallback ? fallbacks : characters).push(character)
    }
  }
  return { units, characters, fallbacks }
}

export function CharacterCandidateRow({
  entry,
  checked,
  disabled,
  onCheckedChange,
}: {
  entry: CandidateCharacter
  checked: boolean
  disabled: boolean
  onCheckedChange: (checked: boolean) => void
}) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-2 py-1.5 hover:bg-muted/60 has-disabled:cursor-not-allowed has-disabled:opacity-60">
      <Checkbox
        checked={checked}
        disabled={disabled}
        onCheckedChange={(value) => onCheckedChange(value === true)}
      />
      <span className="min-w-0 flex-1 truncate text-sm">{entry.nameCn}</span>
      {!entry.isFallback && entry.agencyName ? (
        <span className="truncate text-xs text-muted-foreground">
          {entry.agencyName}
        </span>
      ) : null}
    </label>
  )
}

export function CharacterUnitRow({
  unit,
  checked,
  disabled,
  onCheckedChange,
}: {
  unit: CandidateUnit
  checked: boolean
  disabled: boolean
  onCheckedChange: (checked: boolean) => void
}) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-2 py-1.5 hover:bg-muted/60 has-disabled:cursor-not-allowed has-disabled:opacity-60">
      <Checkbox
        checked={checked}
        disabled={disabled}
        onCheckedChange={(value) => onCheckedChange(value === true)}
      />
      <span className="min-w-0 flex-1 truncate text-sm">{unit.name}</span>
      <UnitMemberSummary
        className="max-w-[45%] text-xs text-muted-foreground"
        names={unit.members.map((member) => member.name)}
      />
    </label>
  )
}

/**
 * 本地目录与分页窗口共用的分组外壳。两处必须保持同一套边界和提示。
 */
export function CharacterCandidateGroups({
  units,
  characters,
  fallbacks,
  fallbackHint,
  renderUnit,
  renderCharacter,
}: {
  units: readonly CandidateUnit[]
  characters: readonly CandidateCharacter[]
  fallbacks: readonly CandidateCharacter[]
  fallbackHint: boolean
  renderUnit: (unit: CandidateUnit) => ReactNode
  renderCharacter: (entry: CandidateCharacter) => ReactNode
}) {
  return (
    <>
      {units.length ? (
        <div className="mb-1" role="group" aria-label="组合">
          <p className="px-2 py-1 text-xs font-medium text-muted-foreground">
            组合
          </p>
          {units.map(renderUnit)}
        </div>
      ) : null}
      {units.length && characters.length ? (
        <Separator className="my-1" />
      ) : null}
      {characters.map(renderCharacter)}
      {fallbacks.length ? (
        <div
          className="mt-1 border-t pt-1"
          role="group"
          aria-label="兜底条目"
        >
          <p className="px-2 py-1 text-xs font-medium text-muted-foreground">
            兜底条目
          </p>
          {fallbackHint ? (
            <p className="px-2 pb-1 text-xs text-muted-foreground">
              没有匹配的角色，可选择以下兜底条目。
            </p>
          ) : null}
          {fallbacks.map(renderCharacter)}
        </div>
      ) : null}
    </>
  )
}
