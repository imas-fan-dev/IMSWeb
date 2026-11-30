import { NAMECARD_CHARACTER_CATEGORIES, type AdminCatalog } from "~/lib/api"

export function characterWorkspaceAddress(search: string, hash = "") {
  const params = new URLSearchParams(search)
  const agency = params.get("agencyId")
  if (!params.has("projectId") && agency) params.set("projectId", agency)
  params.delete("agencyId")
  params.set("kind", "character")
  return `/admin/idols?${params}${hash}`
}

type CatalogOwner = (
  | AdminCatalog["characters"]
  | AdminCatalog["groups"]
)[number]
type ProjectScope = number | "all" | undefined

export function workspaceProfile(
  owner: CatalogOwner,
  projectId: ProjectScope,
  category = "all"
) {
  if (projectId !== "all")
    return owner.profiles.find((profile) => profile.projectId === projectId)

  const profiles =
    category === "all"
      ? owner.profiles
      : owner.profiles.filter((profile) => profile.category === category)
  return (
    profiles.find(
      (profile) =>
        "defaultProfileId" in owner && profile.id === owner.defaultProfileId
    ) ?? profiles[0]
  )
}

export function catalogWorkspaceList(
  catalog: AdminCatalog | null,
  options: {
    kind: "character" | "group"
    projectId: ProjectScope
    query: string
    category: string
    status: "all" | "active" | "retired"
    includeMissing: boolean
    ownerId: string | null
    page: string | null
  }
) {
  const { kind, projectId, category, status, includeMissing, ownerId } = options
  const owners =
    (kind === "character" ? catalog?.characters : catalog?.groups) ?? []
  const query = options.query.trim().toLocaleLowerCase()
  const profileFor = (owner: CatalogOwner) =>
    workspaceProfile(owner, projectId, kind === "character" ? category : "all")
  const categoryRank = (profileCategory?: string | null) => {
    const rank = NAMECARD_CHARACTER_CATEGORIES.findIndex(
      (value) => value === profileCategory
    )
    return rank < 0 ? NAMECARD_CHARACTER_CATEGORIES.length : rank
  }
  const candidates = owners
    .map((owner) => ({ owner, profile: profileFor(owner) }))
    .filter(
      ({ owner, profile }) =>
        (status === "all" || owner.retired === (status === "retired")) &&
        (profile || (typeof projectId === "number" && includeMissing)) &&
        (!query ||
          [
            owner.name,
            ...owner.profiles.flatMap((p) => [
              p.nameCn,
              p.nameJa,
              p.nameEn,
              p.aliases,
            ]),
          ].some((name) => name?.toLocaleLowerCase().includes(query))) &&
        (kind !== "character" ||
          category === "all" ||
          profile?.category === category)
    )
    .sort((a, b) =>
      kind === "character"
        ? categoryRank(a.profile?.category) -
            categoryRank(b.profile?.category) ||
          (a.profile?.displayOrder ?? 0) - (b.profile?.displayOrder ?? 0) ||
          a.owner.id - b.owner.id
        : 0
    )
    .map(({ owner }) => owner)
  const totalPages = Math.max(1, Math.ceil(candidates.length / 20))
  const requestedPage = Number(options.page ?? 1)
  const page =
    Number.isSafeInteger(requestedPage) && requestedPage > 0
      ? Math.min(requestedPage, totalPages)
      : 1
  const visible = candidates.slice((page - 1) * 20, page * 20)
  const selected = ownerId
    ? owners.find((owner) => String(owner.id) === ownerId)
    : visible[0]
  const pinned =
    selected && !visible.some((owner) => owner.id === selected.id)
      ? selected
      : null
  return {
    candidates,
    page,
    totalPages,
    pinned,
    visible: pinned ? [pinned, ...visible] : visible,
    selected,
    selectedProfile:
      selected &&
      (profileFor(selected) ?? workspaceProfile(selected, projectId)),
  }
}
