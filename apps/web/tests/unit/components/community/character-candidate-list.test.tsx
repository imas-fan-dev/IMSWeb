import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import {
  CharacterCandidateGroups,
  CharacterCandidateRow,
  type CandidateCharacter,
  type CandidateUnit,
} from "~/components/community/character-candidate-list"

const unit: CandidateUnit = {
  id: 1,
  name: "765PRO ALLSTARS",
  members: [{ id: 1, name: "天海春香", seriesCode: "765" }],
}

const character: CandidateCharacter = {
  id: 2,
  nameCn: "如月千早",
  agencyName: "765PRO",
  seriesCode: "765",
  isFallback: false,
}

const fallback: CandidateCharacter = {
  id: 3,
  nameCn: "其他偶像",
  agencyName: "其他",
  seriesCode: null,
  isFallback: true,
}

function groups({
  units = [],
  characters = [],
  fallbacks = [],
  fallbackHint = false,
}: {
  units?: CandidateUnit[]
  characters?: CandidateCharacter[]
  fallbacks?: CandidateCharacter[]
  fallbackHint?: boolean
}) {
  return (
    <CharacterCandidateGroups
      units={units}
      characters={characters}
      fallbacks={fallbacks}
      fallbackHint={fallbackHint}
      renderUnit={(entry) => <span key={entry.id}>{entry.name}</span>}
      renderCharacter={(entry) => <span key={entry.id}>{entry.nameCn}</span>}
    />
  )
}

describe("CharacterCandidateGroups", () => {
  it("omits the separator when the character group is empty", () => {
    const { container } = render(groups({ units: [unit] }))

    expect(container.querySelector('[data-slot="separator"]')).toBeNull()
  })

  it("keeps the separator when both units and characters exist", () => {
    const { container } = render(
      groups({ units: [unit], characters: [character] })
    )

    expect(container.querySelector('[data-slot="separator"]')).not.toBeNull()
  })

  it("separates characters from fallbacks", () => {
    const { container } = render(
      groups({ characters: [character], fallbacks: [fallback] })
    )

    expect(container.querySelectorAll('[data-slot="separator"]')).toHaveLength(
      1
    )
  })

  it("separates units from fallbacks when the character group is empty", () => {
    const { container } = render(
      groups({ units: [unit], fallbacks: [fallback] })
    )

    expect(container.querySelectorAll('[data-slot="separator"]')).toHaveLength(
      1
    )
  })

  it("shows the fallback group and hint without repeating agency text", () => {
    render(groups({ fallbacks: [fallback], fallbackHint: true }))
    render(
      <CharacterCandidateRow
        entry={fallback}
        checked={false}
        disabled={false}
        onCheckedChange={() => {}}
      />
    )

    expect(
      screen.getByRole("group", { name: "兜底条目" })
    ).toBeInTheDocument()
    expect(screen.queryByText("兜底条目")).not.toBeInTheDocument()
    expect(
      screen.getByText("没有匹配的角色，可选择以下兜底条目。")
    ).toBeVisible()
    expect(screen.queryByText("其他")).not.toBeInTheDocument()
  })
})
