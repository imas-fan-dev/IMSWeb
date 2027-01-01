import {
  komaSiteUrl,
  resolveMediaUrl,
  type AdminKomaComic,
  type AdminKomaOverlay,
  type AdminKomaTranslation,
  type KomaCatalog,
  type KomaSeries,
} from "~/lib/api"

export const komaSeriesOptions: readonly {
  value: KomaSeries
  label: string
}[] = [
  { value: "cg", label: "灰姑娘女孩" },
  { value: "ml", label: "百万现场" },
  { value: "sc", label: "闪耀色彩" },
  { value: "gk", label: "学园偶像大师" },
]

export type KomaStateFilter = "all" | "todo" | "done" | "added"

export interface KomaIdol {
  key: string
  name: string
  nameJp: string
}

export interface KomaRow {
  id: string
  kind: string
  /** 起始话数（合并连号时为起始话，无编号一格为空）。 */
  from?: number
  /** 结束话数（合并连号时为结束话）。 */
  till?: number
  /** 「四格 第 841 话」这样的话数文字。 */
  label: string
  title: string
  cast: string[]
  image: string
  thumb: string
  /**
   * 正在使用的译文。
   * - admin：后台直接挂在这一话的译文
   * - site：静态页面自带的译文，还没经过后台
   * - inherited：静态目录收录后，前台临时继承自被覆盖的新增条目
   */
  translation: {
    source: "admin" | "site" | "inherited"
    inheritedFrom?: string
    title: string
    image: string
    thumb: string
  } | null
  /** 后台新增的话才有；目录自带的为 null。 */
  added: AdminKomaComic | null
  /** 静态目录后来也收录了这一话，页面已改用目录里的。 */
  superseded: boolean
  /** 若已被静态目录收录，指向对应的静态目录条目编号。 */
  supersededBy: string | null
  /**
   * 目录里那一话正在借用这条的译文时，指向那一话：删掉这条要把译文迁过去。
   * 那一话有自己的译文、或译文已撤下时为 null，删掉这条不能改变它现在的样子。
   */
  migratesTo: string | null
  search: string
}

export function komaIdols(catalog: KomaCatalog): KomaIdol[] {
  return catalog.idols.map(({ k, n, j }) => ({ key: k, name: n, nameJp: j }))
}

export function normKomaSearch(value: string): string {
  return value.normalize("NFKC").toLowerCase()
}

function comicLabel(
  kinds: Record<string, string>,
  kind: string,
  number: number | "",
  to?: number
): string {
  const name = kinds[kind] ?? kind
  if (number === "" || kind === "one") return name
  return `${name} 第 ${number}${to ? `–${to}` : ""} 话`
}

/** 静态目录加上后台的改动，排成后台列表；新增的话放最前面，刚改过的在最上。 */
export function komaRows(
  series: KomaSeries,
  catalog: KomaCatalog,
  overlay: AdminKomaOverlay
): KomaRow[] {
  const saved = new Map(overlay.translations.map((entry) => [entry.id, entry]))
  const withdrawn = new Set(overlay.withdrawn)
  const idols = komaIdols(catalog)
  const nameOf = new Map(idols.map((idol) => [idol.key, idol.name]))
  const listedByKey = new Map<string, string>()
  for (const comic of catalog.comics) {
    const [id, number, , , , kind] = comic
    const to = Number(comic[6]) || undefined
    if (number !== "") {
      for (let n = number; n <= (to ?? number); n += 1) {
        const key = `${kind}:${n}`
        if (!listedByKey.has(key)) listedByKey.set(key, id)
      }
    } else {
      const oneMatch = /^([a-z0-9]+)_(\d+)$/.exec(id)
      if (oneMatch && oneMatch[1] === kind) {
        const key = `${kind}:${Number(oneMatch[2])}`
        if (!listedByKey.has(key)) listedByKey.set(key, id)
      }
    }
  }
  const inheritedByTarget = new Map<string, AdminKomaTranslation>()
  for (const comic of [...overlay.comics].sort((a, b) => a.number - b.number)) {
    const targetId = listedByKey.get(`${comic.kind}:${comic.number}`)
    if (!targetId) continue
    const entry = saved.get(comic.id)
    if (
      entry &&
      !withdrawn.has(targetId) &&
      !saved.has(targetId) &&
      !catalog.zh?.[targetId] &&
      !inheritedByTarget.has(targetId)
    ) {
      inheritedByTarget.set(targetId, entry)
    }
  }
  const translationOf = (id: string): KomaRow["translation"] => {
    const entry = saved.get(id)
    if (entry) {
      const { title, image, thumb } = entry
      return {
        source: "admin",
        title,
        image: resolveMediaUrl(image),
        thumb: resolveMediaUrl(thumb),
      }
    }
    const site = withdrawn.has(id) ? undefined : catalog.zh?.[id]
    if (site) {
      return {
        source: "site",
        title: site[2],
        image: komaSiteUrl(`img/${series}/zh/${id}.webp?v=${site[3]}`),
        thumb: komaSiteUrl(`thumb/${series}/zh/${id}.webp?v=${site[3]}`),
      }
    }
    const inherited = inheritedByTarget.get(id)
    return inherited
      ? {
          source: "inherited",
          inheritedFrom: inherited.id,
          title: inherited.title,
          image: resolveMediaUrl(inherited.image),
          thumb: resolveMediaUrl(inherited.thumb),
        }
      : null
  }
  const finish = (row: Omit<KomaRow, "search" | "translation">): KomaRow => {
    const translation = translationOf(row.id)
    return {
      ...row,
      translation,
      search: normKomaSearch(
        [row.id, row.label, row.title, translation?.title, ...row.cast].join(
          " "
        )
      ),
    }
  }
  const own = catalog.comics.map((comic) => {
    const [id, number, title, cast, , kind] = comic
    const to = Number(comic[6]) || undefined
    return finish({
      id,
      kind,
      from: number === "" ? undefined : number,
      till: number === "" ? undefined : (to ?? number),
      label: comicLabel(catalog.kinds, kind, number, to),
      title,
      cast: cast.map((index) => idols[index]?.name ?? ""),
      image: komaSiteUrl(`img/${series}/${id}.webp`),
      thumb: komaSiteUrl(`thumb/${series}/${id}.webp`),
      added: null,
      superseded: false,
      supersededBy: null,
      migratesTo: null,
    })
  })
  const latest = [...overlay.comics].sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt)
  )
  const added = latest.map((comic) => {
    const supersededBy =
      listedByKey.get(`${comic.kind}:${comic.number}`) ?? null
    return finish({
      id: comic.id,
      kind: comic.kind,
      from: comic.kind === "one" ? undefined : comic.number,
      till: comic.kind === "one" ? undefined : comic.number,
      label: comicLabel(catalog.kinds, comic.kind, comic.number),
      title: comic.title,
      cast: comic.cast.map((key) => nameOf.get(key) ?? key),
      image: resolveMediaUrl(comic.image),
      thumb: resolveMediaUrl(comic.thumb),
      added: comic,
      superseded: supersededBy !== null,
      supersededBy,
      migratesTo:
        supersededBy && inheritedByTarget.get(supersededBy)?.id === comic.id
          ? supersededBy
          : null,
    })
  })
  return [...added, ...own]
}

export function filterKomaRows(
  rows: KomaRow[],
  filter: { query: string; kind: string; state: KomaStateFilter }
): KomaRow[] {
  const words = normKomaSearch(filter.query).split(/\s+/).filter(Boolean)
  return rows.filter(
    (row) =>
      (!filter.kind || row.kind === filter.kind) &&
      (filter.state === "all" ||
        (filter.state === "added"
          ? row.added !== null
          : (row.translation !== null) === (filter.state === "done"))) &&
      words.every((word) => {
        if (!/^\d+$/.test(word)) return row.search.includes(word)
        // 只打数字时按话数（含连号范围）、编号和标题里的独立数字找，「84」不会把 841 带出来
        const canonical = word.replace(/^0+(?=\d)/, "")
        if (
          canonical.length <= 15 &&
          row.from !== undefined &&
          row.till !== undefined
        ) {
          const num = Number(canonical)
          if (row.from <= num && num <= row.till) return true
        }
        const idTail = row.id.split("_").at(-1)
        if (
          row.label.split(/\D+/).includes(canonical) ||
          idTail === word ||
          idTail === canonical
        ) {
          return true
        }
        const titles = normKomaSearch(
          `${row.title} ${row.translation?.title ?? ""}`
        )
        return new RegExp(`(?:^|\\D)0*${canonical}(?:\\D|$)`).test(titles)
      })
  )
}

export function withTranslation(
  overlay: AdminKomaOverlay,
  translation: AdminKomaTranslation
): AdminKomaOverlay {
  return {
    ...overlay,
    translations: [
      ...overlay.translations.filter((entry) => entry.id !== translation.id),
      translation,
    ],
    withdrawn: overlay.withdrawn.filter((id) => id !== translation.id),
  }
}

export function withoutTranslation(
  overlay: AdminKomaOverlay,
  id: string
): AdminKomaOverlay {
  return {
    ...overlay,
    translations: overlay.translations.filter((entry) => entry.id !== id),
    withdrawn: id.startsWith("new_")
      ? overlay.withdrawn
      : [...new Set([...overlay.withdrawn, id])],
  }
}

export function withComic(
  overlay: AdminKomaOverlay,
  comic: AdminKomaComic
): AdminKomaOverlay {
  return {
    ...overlay,
    comics: [...overlay.comics.filter((entry) => entry.id !== comic.id), comic],
  }
}

export function withoutComic(
  overlay: AdminKomaOverlay,
  id: string,
  migrateTranslationTo?: string | null
): AdminKomaOverlay {
  const oldTranslation = overlay.translations.find((entry) => entry.id === id)
  // 和后端同一条规则：目标已有后台译文、或译文已撤下时不迁移
  const shouldMigrate = Boolean(
    migrateTranslationTo &&
    oldTranslation &&
    !overlay.withdrawn.includes(migrateTranslationTo) &&
    !overlay.translations.some((entry) => entry.id === migrateTranslationTo)
  )
  const restTranslations = overlay.translations.filter(
    (entry) => entry.id !== id
  )
  return {
    ...overlay,
    comics: overlay.comics.filter((entry) => entry.id !== id),
    translations: shouldMigrate
      ? [...restTranslations, { ...oldTranslation!, id: migrateTranslationTo! }]
      : restTranslations,
  }
}

const KOMA_ID_TITLE_RE =
  /^(?:(?:one|wide|orin|4koma|comic4|special|limited|web|single|radio|new_[a-z0-9]+)_[A-Za-z0-9_-]+)[\s\u3000]+(.+)$/i
const KOMA_NUMBER_TITLE_RE =
  /^(?:(?:(?:moba|cgss|原版|一格)?[剧劇][场場]|(?:[剧劇][场場])?wide|特[别別]篇|[广廣]播四格|游[戏戲]限定|四格|一格|[单單]格|常[规規]|moba|cgss|orin|4koma|special|limited|single|radio)[\s\u3000]*)?(?:第[\s\u3000]*)?(\d{1,6})(?:([dD])|[–-](\d{1,6}))?[话話]?[\s\u3000]+(.+)$/i

/** 「841 因为亚里沙也…….png」「moba剧场 12 标题.png」或「one_AbCd 标题.png」→「标题」；不匹配返回空。 */
export function titleFromFilename(filename: string): string {
  const stem = filename.replace(/\.[^.]*$/, "").trim()
  const byId = KOMA_ID_TITLE_RE.exec(stem)
  if (byId) return byId[1].trim().slice(0, 120)
  const byNumber = KOMA_NUMBER_TITLE_RE.exec(stem)
  if (!byNumber) return ""
  const [, start, , end, title] = byNumber
  if (end !== undefined && Number(start) >= Number(end)) return ""
  return title.trim().slice(0, 120)
}

export const MAX_KOMA_IMAGE_BYTES = 10 * 1024 * 1024
export const KOMA_IMAGE_FORMAT_HINT = "PNG、JPG、WebP、AVIF 或 HEIC/HEIF"

const KOMA_IMAGE_TYPES: Record<string, readonly string[]> = {
  ".png": ["image/png", "image/x-png"],
  ".jpg": ["image/jpeg", "image/jpg", "image/pjpeg"],
  ".jpeg": ["image/jpeg", "image/jpg", "image/pjpeg"],
  ".jfif": ["image/jpeg", "image/jpg", "image/pjpeg"],
  ".webp": ["image/webp"],
  ".avif": ["image/avif"],
  ".heic": ["image/heic"],
  ".heif": ["image/heif"],
}

export function validateKomaImageFile(file: File): string {
  const ext = /(?:\.[^.]+)$/.exec(file.name)?.[0].toLowerCase() ?? ""
  const allowedMimes = KOMA_IMAGE_TYPES[ext]
  if (!allowedMimes) {
    return `不支持的图片格式，请上传 ${KOMA_IMAGE_FORMAT_HINT} 图片。`
  }
  const declared = file.type.split(";", 1)[0].trim().toLowerCase()
  if (declared && !allowedMimes.includes(declared)) {
    return `图片格式与扩展名不匹配，请上传 ${KOMA_IMAGE_FORMAT_HINT} 图片。`
  }
  if (file.size === 0) {
    return "图片文件为空，请重新选择。"
  }
  if (file.size > MAX_KOMA_IMAGE_BYTES) {
    return "图片不能超过 10MB，请压缩后再上传。"
  }
  return ""
}

export const komaDatePattern =
  /^\d{4}-(?:0[1-9]|1[0-2])(?:-(?:0[1-9]|[12]\d|3[01]))?$/

export function isValidKomaDate(value: string): boolean {
  if (!value) return true
  if (!komaDatePattern.test(value)) return false
  const parts = value.split("-").map(Number)
  if (parts.length !== 3) return true
  const [year, month, day] = parts
  const parsed = new Date(Date.UTC(year, month - 1, day))
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  )
}
