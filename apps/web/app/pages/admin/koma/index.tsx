import { BookImageIcon, PlusIcon, RefreshCwIcon } from "lucide-react"
import { useEffect, useMemo, useRef, useState } from "react"
import { toast } from "sonner"

import { AdminPagination } from "~/components/admin/admin-pagination"
import {
  AdminFilterToolbar,
  AdminPageHeader,
  AdminPanel,
} from "~/components/admin/admin-ui"
import { SearchField } from "~/components/admin/filter-bar"
import { Badge } from "~/components/ui/badge"
import { Button } from "~/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select"
import { Tabs, TabsList, TabsTrigger } from "~/components/ui/tabs"
import {
  getAdminKoma,
  getKomaCatalog,
  isApiError,
  type AdminKomaOverlay,
  type KomaCatalog,
  type KomaSeries,
} from "~/lib/api"
import { KomaComicDialog } from "./components/koma-comic-dialog"
import { KomaTranslationDialog } from "./components/koma-translation-dialog"
import {
  filterKomaRows,
  komaIdols,
  komaRows,
  komaSeriesOptions,
  withComic,
  withoutComic,
  withoutTranslation,
  withTranslation,
  type KomaRow,
  type KomaStateFilter,
} from "./koma-model"

const PAGE_SIZE = 20
const stateLabels: Record<KomaStateFilter, string> = {
  all: "全部",
  todo: "还没有译文",
  done: "已有译文",
  added: "后台新增",
}

export function meta() {
  return [{ title: "四格漫画管理 | IMSWeb" }]
}

export default function AdminKoma() {
  const [series, setSeries] = useState<KomaSeries>("cg")
  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader
        eyebrow="FOUR-PANEL COMICS"
        title="四格漫画"
        description="给每一话更换或撤下译文，添加目录里还没有的新四格。保存后，漫画页面刷新就能看到。"
      />
      <Tabs
        value={series}
        onValueChange={(value) => setSeries(value as KomaSeries)}
      >
        <TabsList aria-label="企划" className="max-w-full overflow-x-auto">
          {komaSeriesOptions.map((option) => (
            <TabsTrigger
              key={option.value}
              value={option.value}
              className="px-3"
            >
              {option.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      <KomaWorkspace key={series} series={series} />
    </div>
  )
}

function loadFailure(cause: unknown, subject: string): string {
  const status = isApiError(cause) && cause.status ? `（${cause.status}）` : ""
  return `${subject}没有读出来${status}，请重试。`
}

function KomaWorkspace({ series }: { series: KomaSeries }) {
  const [catalog, setCatalog] = useState<KomaCatalog | null>(null)
  const [overlay, setOverlay] = useState<AdminKomaOverlay | null>(null)
  const [error, setError] = useState("")
  const [attempt, setAttempt] = useState(0)
  const [refreshing, setRefreshing] = useState(false)
  const [query, setQuery] = useState("")
  const [kind, setKind] = useState("")
  const [state, setState] = useState<KomaStateFilter>("all")
  const [page, setPage] = useState(1)
  const [translating, setTranslating] = useState<KomaRow | null>(null)
  const [editing, setEditing] = useState<KomaRow | "new" | null>(null)
  const loadedRef = useRef(false)

  useEffect(() => {
    let active = true
    if (loadedRef.current) setRefreshing(true)
    void Promise.allSettled([
      getKomaCatalog(series).send(),
      getAdminKoma(series).send(),
    ]).then(([site, saved]) => {
      if (!active) return
      setRefreshing(false)
      if (site.status === "rejected") {
        const message = loadFailure(site.reason, "漫画页面的目录")
        if (loadedRef.current) toast.error(message)
        else setError(message)
      } else if (saved.status === "rejected") {
        const message = loadFailure(saved.reason, "后台保存的译文")
        if (loadedRef.current) toast.error(message)
        else setError(message)
      } else {
        loadedRef.current = true
        setError("")
        setCatalog(site.value)
        setOverlay(saved.value)
      }
    })
    return () => {
      active = false
    }
  }, [series, attempt])

  const rows = useMemo(
    () => (catalog && overlay ? komaRows(series, catalog, overlay) : []),
    [series, catalog, overlay]
  )
  const list = useMemo(
    () => filterKomaRows(rows, { query, kind, state }),
    [rows, query, kind, state]
  )
  const totalPages = Math.max(1, Math.ceil(list.length / PAGE_SIZE))

  if (!catalog || !overlay) {
    return error ? (
      <div className="flex flex-col items-start gap-3">
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
        <Button
          variant="outline"
          onClick={() => {
            setError("")
            setAttempt((value) => value + 1)
          }}
        >
          <RefreshCwIcon data-icon="inline-start" />
          重新读取
        </Button>
      </div>
    ) : (
      <p role="status" className="text-sm text-muted-foreground">
        正在读取漫画目录…
      </p>
    )
  }

  const at = Math.min(page, totalPages)
  const translated = rows.filter((row) => row.translation).length
  const narrow = (change: () => void) => {
    change()
    setPage(1)
  }
  const applyOverlay = (nextOverlay: AdminKomaOverlay) => {
    setOverlay(nextOverlay)
    const nextList = filterKomaRows(komaRows(series, catalog, nextOverlay), {
      query,
      kind,
      state,
    })
    const nextTotalPages = Math.max(1, Math.ceil(nextList.length / PAGE_SIZE))
    setPage((current) => Math.min(current, nextTotalPages))
  }

  return (
    <>
      <AdminFilterToolbar>
        <div className="flex flex-wrap items-end gap-3">
          <SearchField
            label="找一话"
            placeholder="话数、标题或角色"
            value={query}
            onChange={(value) => narrow(() => setQuery(value))}
          />
          <FilterSelect
            label="类型"
            value={kind || "all"}
            options={[["all", "全部"], ...Object.entries(catalog.kinds)]}
            onChange={(value) =>
              narrow(() => setKind(value === "all" ? "" : value))
            }
          />
          <FilterSelect
            label="译文"
            value={state}
            options={Object.entries(stateLabels)}
            onChange={(value) =>
              narrow(() => setState(value as KomaStateFilter))
            }
          />
          <div className="ml-auto flex items-center gap-2">
            <Button
              variant="outline"
              disabled={refreshing}
              onClick={() => setAttempt((value) => value + 1)}
            >
              <RefreshCwIcon
                data-icon="inline-start"
                className={refreshing ? "animate-spin" : undefined}
              />
              {refreshing ? "正在刷新" : "刷新"}
            </Button>
            <Button variant="outline" onClick={() => setEditing("new")}>
              <PlusIcon data-icon="inline-start" />
              新增四格
            </Button>
          </div>
        </div>
      </AdminFilterToolbar>
      <AdminPanel
        title={`共 ${list.length} 话`}
        description={`这个企划有 ${rows.length} 话，其中 ${translated} 话有译文。`}
        icon={BookImageIcon}
      >
        {list.length ? (
          <ul className="divide-y">
            {list.slice((at - 1) * PAGE_SIZE, at * PAGE_SIZE).map((row) => (
              <KomaListItem
                key={row.id}
                row={row}
                onTranslate={() => setTranslating(row)}
                onEdit={() => setEditing(row)}
              />
            ))}
          </ul>
        ) : (
          <p className="py-8 text-center text-sm text-muted-foreground">
            没有符合条件的漫画。
          </p>
        )}
        <AdminPagination
          page={at}
          totalPages={totalPages}
          disabled={false}
          onChange={setPage}
        />
      </AdminPanel>
      {translating ? (
        <KomaTranslationDialog
          key={translating.id}
          series={series}
          row={translating}
          onSaved={(translation) => {
            applyOverlay(withTranslation(overlay, translation))
            setTranslating(null)
          }}
          onWithdrawn={() => {
            applyOverlay(withoutTranslation(overlay, translating.id))
            setTranslating(null)
          }}
          onClose={() => setTranslating(null)}
        />
      ) : null}
      {editing ? (
        <KomaComicDialog
          key={editing === "new" ? "new" : editing.id}
          series={series}
          kinds={catalog.kinds}
          idols={komaIdols(catalog)}
          initial={editing === "new" ? null : editing.added}
          superseded={editing !== "new" && editing.superseded}
          migratesTo={editing === "new" ? null : editing.migratesTo}
          hasTranslation={Boolean(
            editing !== "new" && editing.translation?.source === "admin"
          )}
          isTaken={(nextKind, number) =>
            overlay.comics.some(
              (comic) => comic.kind === nextKind && comic.number === number
            ) ||
            catalog.comics.some(
              ([id, no, , , , ownKind, to]) =>
                ownKind === nextKind &&
                (no === ""
                  ? id === `${nextKind}_${number}`
                  : no <= number && number <= (Number(to) || no))
            )
          }
          onSaved={(comic) => {
            applyOverlay(withComic(overlay, comic))
            setEditing(null)
          }}
          onDeleted={(migratedTo) => {
            if (editing !== "new") {
              applyOverlay(withoutComic(overlay, editing.id, migratedTo))
            }
            setEditing(null)
          }}
          onClose={() => setEditing(null)}
        />
      ) : null}
    </>
  )
}

function FilterSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: string
  options: [string, string][]
  onChange: (value: string) => void
}) {
  const text = options.find(([key]) => key === value)?.[1] ?? ""
  return (
    <div className="flex flex-col gap-1.5 text-xs text-muted-foreground">
      <span aria-hidden="true">{label}</span>
      <Select value={value} onValueChange={(next) => next && onChange(next)}>
        <SelectTrigger aria-label={label} className="w-32 text-foreground">
          <SelectValue>{text}</SelectValue>
        </SelectTrigger>
        <SelectContent>
          {options.map(([key, name]) => (
            <SelectItem key={key} value={key}>
              {name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

function KomaListItem({
  row,
  onTranslate,
  onEdit,
}: {
  row: KomaRow
  onTranslate: () => void
  onEdit: () => void
}) {
  const { translation } = row
  const thumbSrc = translation?.thumb ?? row.thumb
  const [failedThumb, setFailedThumb] = useState<string | null>(null)
  const thumbBroken = failedThumb === thumbSrc
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-3 py-3">
      {thumbBroken ? (
        <div
          aria-hidden="true"
          className="flex aspect-4/3 w-24 shrink-0 items-center justify-center rounded-md border border-dashed bg-muted text-xs text-muted-foreground"
        >
          无预览
        </div>
      ) : (
        <img
          src={thumbSrc}
          alt=""
          loading="lazy"
          onError={() => setFailedThumb(thumbSrc)}
          className="aspect-4/3 w-24 shrink-0 rounded-md border bg-muted object-cover object-top"
        />
      )}
      <div className="min-w-0 flex-1 basis-48">
        <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
          {row.label}
          {translation ? (
            <Badge variant="secondary">
              {translation.source === "inherited" ? "已继承译文" : "有译文"}
            </Badge>
          ) : null}
          {row.added ? <Badge variant="outline">后台新增</Badge> : null}
        </p>
        <p className="mt-1 text-sm wrap-anywhere">
          {translation?.title || row.title || "没有标题"}
          {translation?.title && row.title ? (
            <span className="text-muted-foreground">（{row.title}）</span>
          ) : null}
        </p>
        <p className="mt-1 text-xs wrap-anywhere text-muted-foreground">
          {row.superseded
            ? row.migratesTo
              ? "目录里已经有这一话，页面用的是目录里的；删除这条冗余记录后，中文译文会自动迁移保留到目录条目。"
              : "目录里已经有这一话，页面用的是目录里的，这条可以删掉。"
            : row.cast.join("、")}
        </p>
      </div>
      <div className="flex shrink-0 gap-2">
        {row.added ? (
          <Button
            variant="outline"
            size="sm"
            aria-label={`编辑资料 ${row.label}`}
            onClick={onEdit}
          >
            编辑资料
          </Button>
        ) : null}
        <Button
          variant={translation ? "outline" : "default"}
          size="sm"
          aria-label={`${translation ? "更换译文" : "上传译文"} ${row.label}${row.title ? ` ${row.title}` : ""}`}
          onClick={onTranslate}
        >
          {translation ? "更换译文" : "上传译文"}
        </Button>
      </div>
    </li>
  )
}
