import { LoaderCircleIcon, SaveIcon, Trash2Icon } from "lucide-react"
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
  deleteAdminKomaTranslation,
  isApiError,
  saveAdminKomaTranslation,
  type AdminKomaTranslation,
  type KomaSeries,
} from "~/lib/api"
import {
  KOMA_IMAGE_FORMAT_HINT,
  titleFromFilename,
  validateKomaImageFile,
  type KomaRow,
} from "../koma-model"
import { KomaConfirmDialog } from "./koma-confirm-dialog"

/** 一次换一话的译文：左边原版，右边译文，都是整条。 */
export function KomaTranslationDialog({
  series,
  row,
  onSaved,
  onWithdrawn,
  onClose,
}: {
  series: KomaSeries
  row: KomaRow
  onSaved: (translation: AdminKomaTranslation) => void
  onWithdrawn: () => void
  onClose: () => void
}) {
  const current = row.translation
  const [title, setTitle] = useState(current?.title ?? "")
  const [autoTitle, setAutoTitle] = useState<string | null>(null)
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
  // 页面自带或继承自冗余条的译文没有直接挂在当前编号下，要改就得连图一起传
  const needsFile = !file && current?.source !== "admin"
  const unchanged = !file && title.trim() === (current?.title ?? "")

  function select(next: File | null) {
    const revertAutoTitle = () => {
      if (autoTitle !== null && title === autoTitle) {
        setTitle(current?.title ?? "")
        setAutoTitle(null)
      }
    }
    if (next) {
      const fileError = validateKomaImageFile(next)
      if (fileError) {
        setFile(null)
        revertAutoTitle()
        setError(fileError)
        return
      }
    }
    setFile(next)
    setError("")
    if (!next) {
      revertAutoTitle()
      return
    }
    const named = titleFromFilename(next.name)
    if (
      named &&
      (!title.trim() || (autoTitle !== null && title === autoTitle))
    ) {
      setTitle(named)
      setAutoTitle(named)
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || needsFile || unchanged) return
    setBusy(true)
    setError("")
    try {
      const { translation } = await saveAdminKomaTranslation(
        series,
        row.id,
        { kind: row.kind, title: title.trim() },
        file
      ).send()
      toast.success(`${row.label}的译文已保存`)
      onSaved(translation)
    } catch (cause) {
      setError(isApiError(cause) ? cause.message : "保存失败，请重试。")
      setBusy(false)
    }
  }

  async function withdraw() {
    setConfirming(false)
    setBusy(true)
    setError("")
    try {
      await deleteAdminKomaTranslation(series, row.id).send()
      toast.success(`${row.label}的译文已撤下`)
      onWithdrawn()
    } catch (cause) {
      setError(isApiError(cause) ? cause.message : "撤下失败，请重试。")
      setBusy(false)
    }
  }

  return (
    <Dialog
      open
      disablePointerDismissal
      onOpenChange={(open) => {
        if (!open && !busy) onClose()
      }}
    >
      <DialogContent layout="pinned" className="sm:max-w-4xl">
        <form className="flex min-h-0 flex-1 flex-col gap-4" onSubmit={submit}>
          <DialogHeader className="pr-10">
            <DialogTitle>
              {row.label}
              {row.title ? `「${row.title}」` : ""}
            </DialogTitle>
            <DialogDescription>
              {row.cast.length ? `出场：${row.cast.join("、")}。` : ""}
              上传整条翻译成品，不会裁切。
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.1fr)]">
              <KomaPreview label="日语原版" src={row.image} />
              <KomaPreview
                label={file ? "译文（还没保存）" : "现在的译文"}
                src={preview ?? current?.image ?? null}
              />
              <div className="order-first flex min-w-0 flex-col gap-5 md:order-0">
                {error ? (
                  <p role="alert" className="text-sm text-destructive">
                    {error}
                  </p>
                ) : null}
                <AdminImageUploadField
                  id="koma-translation-image"
                  label={current ? "换一张图" : "译文图片"}
                  description={`${KOMA_IMAGE_FORMAT_HINT}，10MB 以内。文件名写成「话数 中文标题」会自动填标题。`}
                  file={file}
                  disabled={busy}
                  onSelect={select}
                />
                <AdminField
                  label="中文标题"
                  htmlFor="koma-translation-title"
                  description="可以不写，不写时显示原标题。"
                >
                  <Input
                    id="koma-translation-title"
                    className="h-10"
                    maxLength={120}
                    value={title}
                    disabled={busy}
                    onChange={(event) => setTitle(event.target.value)}
                  />
                </AdminField>
                {current?.source === "site" ? (
                  <p className="text-xs/5 text-muted-foreground">
                    这张译文是漫画页面自带的。要改标题，请连图片一起重新上传。
                  </p>
                ) : current?.source === "inherited" ? (
                  <p className="text-xs/5 text-muted-foreground">
                    这张译文目前继承自后台新增条目。删除那条冗余记录会自动迁移保留到本话；要直接更换，请连图片一起上传。
                  </p>
                ) : null}
              </div>
            </div>
          </DialogBody>
          <DialogFooter>
            {current ? (
              <Button
                type="button"
                variant="destructive"
                className="sm:mr-auto"
                disabled={busy}
                onClick={() => setConfirming(true)}
              >
                <Trash2Icon data-icon="inline-start" />
                撤下译文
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
            <Button type="submit" disabled={busy || needsFile || unchanged}>
              {busy ? (
                <LoaderCircleIcon
                  data-icon="inline-start"
                  className="animate-spin"
                />
              ) : (
                <SaveIcon data-icon="inline-start" />
              )}
              {busy ? "正在保存" : "保存译文"}
            </Button>
          </DialogFooter>
        </form>
        <KomaConfirmDialog
          open={confirming}
          title="撤下这张译文？"
          description={`${row.label}会只剩日语原版。以后重新上传就能恢复显示。`}
          action="撤下"
          onCancel={() => setConfirming(false)}
          onConfirm={() => void withdraw()}
        />
      </DialogContent>
    </Dialog>
  )
}

export function KomaPreview({
  label,
  src,
}: {
  label: string
  src: string | null
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  const broken = Boolean(src && failedSrc === src)
  return (
    <figure className="flex min-w-0 flex-col gap-2">
      <figcaption className="text-sm leading-none font-medium">
        {label}
      </figcaption>
      {src && !broken ? (
        <div className="max-h-[58dvh] overflow-y-auto rounded-lg border bg-muted/40">
          <img
            src={src}
            alt={label}
            onError={() => setFailedSrc(src)}
            className="mx-auto w-full max-w-90"
          />
        </div>
      ) : (
        <div className="flex min-h-40 items-center justify-center rounded-lg border border-dashed text-sm text-muted-foreground">
          {broken ? "图片加载失败" : "还没有"}
        </div>
      )}
    </figure>
  )
}
