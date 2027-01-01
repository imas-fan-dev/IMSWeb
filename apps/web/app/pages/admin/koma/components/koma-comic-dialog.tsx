import { LoaderCircleIcon, SaveIcon, Trash2Icon, XIcon } from "lucide-react"
import { useEffect, useMemo, useState, type FormEvent } from "react"
import { toast } from "sonner"

import { AdminImageUploadField } from "~/components/admin/admin-image-upload-field"
import { AdminField } from "~/components/admin/admin-ui"
import { Button } from "~/components/ui/button"
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog"
import { Input } from "~/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select"
import {
  deleteAdminKomaComic,
  isApiError,
  resolveMediaUrl,
  saveAdminKomaComic,
  type AdminKomaComic,
  type KomaSeries,
} from "~/lib/api"
import {
  isValidKomaDate,
  KOMA_IMAGE_FORMAT_HINT,
  normKomaSearch,
  validateKomaImageFile,
  type KomaIdol,
} from "../koma-model"
import { KomaConfirmDialog } from "./koma-confirm-dialog"
import { KomaPreview } from "./koma-translation-dialog"

/** 目录里还没有的新四格：填话数、标题、出场，传日语原版。译文之后在列表里换。 */
export function KomaComicDialog({
  series,
  kinds,
  idols,
  initial,
  superseded = false,
  migratesTo = null,
  hasTranslation = false,
  isTaken,
  onSaved,
  onDeleted,
  onClose,
}: {
  series: KomaSeries
  kinds: Record<string, string>
  idols: KomaIdol[]
  /** `null` 是新增。 */
  initial: AdminKomaComic | null
  /** 静态目录后来也收录了这一话。 */
  superseded?: boolean
  /** 目录里那一话正在借用这条的译文时，删除后要把译文迁给它。 */
  migratesTo?: string | null
  /** 这条新增记录是否挂有中文译文。 */
  hasTranslation?: boolean
  isTaken: (kind: string, number: number) => boolean
  onSaved: (comic: AdminKomaComic) => void
  onDeleted: (migratedTo?: string) => void
  onClose: () => void
}) {
  const [kind, setKind] = useState(initial?.kind ?? Object.keys(kinds)[0] ?? "")
  const [number, setNumber] = useState(initial ? String(initial.number) : "")
  const [title, setTitle] = useState(initial?.title ?? "")
  const [date, setDate] = useState(initial?.date ?? "")
  const [cast, setCast] = useState<string[]>(initial?.cast ?? [])
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [confirming, setConfirming] = useState(false)
  const preview = useMemo(
    () => (file ? URL.createObjectURL(file) : null),
    [file]
  )
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview)
    },
    [preview]
  )

  const unchanged =
    initial !== null &&
    !file &&
    title.trim() === initial.title &&
    date === initial.date &&
    cast.length === initial.cast.length &&
    cast.every((item, index) => item === initial.cast[index])

  function selectFile(next: File | null) {
    if (next) {
      const fileError = validateKomaImageFile(next)
      if (fileError) {
        setFile(null)
        setError(fileError)
        return
      }
    }
    setFile(next)
    setError("")
  }

  function problem(): string {
    if (!/^\d{1,6}$/.test(number)) return "话数请填 0 到 999999 的数字。"
    if (!initial && isTaken(kind, Number(number)))
      return "这一话已经有了，请在列表里找到它再改。"
    if (date && !isValidKomaDate(date))
      return "日期请写成合法的 2026-12-23 或 2026-12。"
    if (cast.length > 80) return "出场角色最多选择 80 位。"
    if (file) {
      const fileError = validateKomaImageFile(file)
      if (fileError) return fileError
    }
    if (!initial && !file) return "请选一张图片。"
    return ""
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || unchanged) return
    const message = problem()
    setError(message)
    if (message) return
    setBusy(true)
    try {
      const { comic } = await saveAdminKomaComic(
        series,
        kind,
        Number(number),
        { title: title.trim(), date, cast },
        file,
        initial ? "update" : "create"
      ).send()
      toast.success(initial ? "修改已保存" : "新四格已添加")
      onSaved(comic)
    } catch (cause) {
      setError(isApiError(cause) ? cause.message : "保存失败，请重试。")
      setBusy(false)
    }
  }

  async function remove() {
    if (!initial) return
    setConfirming(false)
    setBusy(true)
    setError("")
    try {
      await deleteAdminKomaComic(
        series,
        initial.kind,
        initial.number,
        migratesTo ? { migrateTranslationTo: migratesTo } : undefined
      ).send()
      toast.success(
        migratesTo ? "冗余记录已删除，译文已迁移到目录条目" : "四格已删除"
      )
      onDeleted(migratesTo ?? undefined)
    } catch (cause) {
      setError(isApiError(cause) ? cause.message : "删除失败，请重试。")
      setBusy(false)
    }
  }

  const deleteDescription = migratesTo
    ? "目录里已经收录了这一话。删除这条冗余记录后，中文译文会自动迁移保留到目录条目（不会丢失）。"
    : superseded && hasTranslation
      ? "目录里的这一话没有在用这条的译文（它有自己的译文，或译文已撤下）。删除后这条的旧译文会一起删掉，目录里的这一话不变。"
      : superseded
        ? "目录里已经收录了这一话，删除这条冗余记录不会影响目录里的漫画。"
        : "原图和译文会一起删掉，不能恢复。"

  return (
    <Dialog
      open
      disablePointerDismissal
      onOpenChange={(open) => {
        if (!open && !busy) onClose()
      }}
    >
      <DialogContent layout="pinned" className="sm:max-w-3xl">
        <form className="flex min-h-0 flex-1 flex-col gap-4" onSubmit={submit}>
          <DialogHeader className="pr-10">
            <DialogTitle>{initial ? "编辑四格" : "新增四格"}</DialogTitle>
            <DialogDescription>
              只用来添加目录里还没有的话。以后目录更新到这一话，会自动改用目录里的，译文保留。
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <div className="grid gap-5 md:grid-cols-2">
              <div className="flex min-w-0 flex-col gap-5">
                {error ? (
                  <p role="alert" className="text-sm text-destructive">
                    {error}
                  </p>
                ) : null}
                <div className="grid grid-cols-2 gap-4">
                  <AdminField label="类型" htmlFor="koma-comic-kind">
                    <Select
                      value={kind}
                      disabled={busy || initial !== null}
                      onValueChange={(value) => value && setKind(value)}
                    >
                      <SelectTrigger
                        id="koma-comic-kind"
                        className="w-full data-[size=default]:h-10"
                      >
                        <SelectValue>{kinds[kind] ?? kind}</SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {Object.entries(kinds).map(([value, label]) => (
                          <SelectItem key={value} value={value}>
                            {label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </AdminField>
                  <AdminField
                    label={kind === "one" ? "编号" : "话数"}
                    htmlFor="koma-comic-number"
                    description={
                      kind === "one"
                        ? "只用来区分，页面上不显示。例如 202612。"
                        : undefined
                    }
                  >
                    <Input
                      id="koma-comic-number"
                      className="h-10"
                      inputMode="numeric"
                      maxLength={6}
                      value={number}
                      disabled={busy || initial !== null}
                      onChange={(event) => setNumber(event.target.value.trim())}
                    />
                  </AdminField>
                </div>
                <AdminField label="日文标题" htmlFor="koma-comic-title">
                  <Input
                    id="koma-comic-title"
                    className="h-10"
                    maxLength={120}
                    value={title}
                    disabled={busy}
                    onChange={(event) => setTitle(event.target.value)}
                  />
                </AdminField>
                <AdminField
                  label="公开日期"
                  htmlFor="koma-comic-date"
                  description="2026-12-23 或 2026-12，不清楚可以不写。"
                >
                  <Input
                    id="koma-comic-date"
                    className="h-10"
                    maxLength={10}
                    value={date}
                    disabled={busy}
                    onChange={(event) => setDate(event.target.value.trim())}
                  />
                </AdminField>
                <CastField
                  idols={idols}
                  cast={cast}
                  disabled={busy}
                  onChange={setCast}
                />
              </div>
              <div className="flex min-w-0 flex-col gap-5">
                <AdminImageUploadField
                  id="koma-comic-image"
                  label={initial ? "换一张图" : "漫画图片"}
                  description={`日语原版整条，${KOMA_IMAGE_FORMAT_HINT}，10MB 以内。`}
                  file={file}
                  disabled={busy}
                  onSelect={selectFile}
                />
                <KomaPreview
                  label="预览"
                  src={
                    preview ?? (initial ? resolveMediaUrl(initial.image) : null)
                  }
                />
              </div>
            </div>
          </DialogBody>
          <DialogFooter>
            {initial ? (
              <Button
                type="button"
                variant="destructive"
                className="sm:mr-auto"
                disabled={busy}
                onClick={() => setConfirming(true)}
              >
                <Trash2Icon data-icon="inline-start" />
                删除这一话
              </Button>
            ) : null}
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={onClose}
            >
              取消
            </Button>
            <Button type="submit" disabled={busy || unchanged}>
              {busy ? (
                <LoaderCircleIcon
                  data-icon="inline-start"
                  className="animate-spin"
                />
              ) : (
                <SaveIcon data-icon="inline-start" />
              )}
              {busy ? "正在保存" : "保存"}
            </Button>
          </DialogFooter>
        </form>
        <KomaConfirmDialog
          open={confirming}
          title="删除这一话？"
          description={deleteDescription}
          action="删除"
          onCancel={() => setConfirming(false)}
          onConfirm={() => void remove()}
        />
      </DialogContent>
    </Dialog>
  )
}

const MAX_KOMA_CAST = 80

function CastField({
  idols,
  cast,
  disabled,
  onChange,
}: {
  idols: KomaIdol[]
  cast: string[]
  disabled: boolean
  onChange: (cast: string[]) => void
}) {
  const [query, setQuery] = useState("")
  const word = normKomaSearch(query.trim())
  const nameMap = useMemo(
    () => new Map(idols.map((idol) => [idol.key, idol.name])),
    [idols]
  )
  const castSet = useMemo(() => new Set(cast), [cast])
  const allMatches = useMemo(
    () =>
      word
        ? idols.filter(
            (idol) =>
              !castSet.has(idol.key) &&
              [idol.name, idol.nameJp, idol.key].some((text) =>
                normKomaSearch(text).includes(word)
              )
          )
        : [],
    [idols, castSet, word]
  )
  const found = allMatches.slice(0, 8)
  const hiddenCount = Math.max(0, allMatches.length - found.length)
  const atLimit = cast.length >= MAX_KOMA_CAST
  const nameOf = (key: string) => nameMap.get(key) ?? key

  function add(key: string) {
    if (cast.length >= MAX_KOMA_CAST || castSet.has(key)) return
    onChange([...cast, key])
    setQuery("")
  }

  return (
    <AdminField
      label="出场角色"
      htmlFor="koma-comic-cast"
      description={
        atLimit
          ? `已达上限 ${MAX_KOMA_CAST} 位角色，移除后再添加。`
          : "输入中文名或日文名，点一下加入；按回车加入第一位。"
      }
    >
      {cast.length ? (
        <ul className="flex flex-wrap gap-1.5" aria-label="已选的出场角色">
          {cast.map((key) => (
            <li key={key}>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={disabled}
                aria-label={`移除${nameOf(key)}`}
                onClick={() => onChange(cast.filter((item) => item !== key))}
              >
                {nameOf(key)}
                <XIcon data-icon="inline-end" />
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
      <Input
        id="koma-comic-cast"
        className="h-10"
        autoComplete="off"
        placeholder={atLimit ? `已满 ${MAX_KOMA_CAST} 位` : "搜索角色"}
        value={query}
        disabled={disabled || atLimit}
        onChange={(event) => setQuery(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== "Enter" || event.nativeEvent.isComposing) return
          event.preventDefault()
          if (found[0]) add(found[0].key)
        }}
      />
      {found.length ? (
        <div className="flex flex-col gap-1.5">
          <ul className="flex flex-wrap gap-1.5" aria-label="搜索到的角色">
            {found.map((idol) => (
              <li key={idol.key}>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={disabled || atLimit}
                  onClick={() => add(idol.key)}
                >
                  {idol.name}
                </Button>
              </li>
            ))}
          </ul>
          {hiddenCount > 0 ? (
            <p className="text-xs text-muted-foreground">
              还有 {hiddenCount} 位匹配角色，请继续输入缩小范围。
            </p>
          ) : null}
        </div>
      ) : null}
    </AdminField>
  )
}
