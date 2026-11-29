import { publicUploadsPath } from "@imsweb/contracts/paths"
import { useEditor, EditorContent } from "@tiptap/react"
import StarterKit from "@tiptap/starter-kit"
import Image from "@tiptap/extension-image"
import Placeholder from "@tiptap/extension-placeholder"
import {
  BoldIcon,
  Heading2Icon,
  Heading3Icon,
  ImageIcon,
  ImagePlusIcon,
  ItalicIcon,
  LinkIcon,
  ListIcon,
  ListOrderedIcon,
  MinusIcon,
  QuoteIcon,
  Redo2Icon,
  SparklesIcon,
  StrikethroughIcon,
  UnderlineIcon,
  Undo2Icon,
} from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { toast } from "sonner"

import { Button } from "~/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog"
import { Input } from "~/components/ui/input"
import { adminErrorMessage } from "~/lib/admin-error"

type Asset = { id: number; public_path: string; alt_text: string }

const ARTICLE_ASSET_PREFIX = `${publicUploadsPath("/articles")}/`

function imageFiles(data: DataTransfer | null | undefined): File[] {
  return Array.from(data?.files ?? []).filter((file) =>
    file.type.startsWith("image/")
  )
}

function stripImages(
  html: string,
  keepArticleAssets: boolean
): { html: string; removed: number } {
  if (!html.trim()) return { html: "", removed: 0 }
  const parsed = new DOMParser().parseFromString(html, "text/html")
  const images = Array.from(parsed.querySelectorAll("img"))
  const removed = images.filter(
    (image) =>
      !keepArticleAssets ||
      !(image.getAttribute("src") ?? "").startsWith(ARTICLE_ASSET_PREFIX)
  )
  removed.forEach((image) => image.remove())
  return { html: parsed.body.innerHTML, removed: removed.length }
}

export function RichTextEditor({
  value,
  onChange,
  onUpload,
  allowImages = true,
  uploadDisabled = false,
  uploadDisabledHint = "请先保存草稿，再上传图片",
  variant = "default",
}: {
  value: Record<string, unknown>
  onChange: (value: Record<string, unknown>) => void
  onUpload?: (file: File) => Promise<Asset>
  allowImages?: boolean
  uploadDisabled?: boolean
  uploadDisabledHint?: string
  variant?: "default" | "article"
}) {
  const fileRef = useRef<HTMLInputElement>(null)
  const valueRef = useRef(value)
  const syncingRef = useRef(false)
  const [uploading, setUploading] = useState(false)
  const [altOpen, setAltOpen] = useState(false)
  const [altValue, setAltValue] = useState("")
  const [linkOpen, setLinkOpen] = useState(false)
  const [linkValue, setLinkValue] = useState("")
  const [linkError, setLinkError] = useState<string | null>(null)
  const [linkHasExisting, setLinkHasExisting] = useState(false)
  const editor = useEditor({
    immediatelyRender: false,
    shouldRerenderOnTransaction: true,
    extensions: [
      StarterKit.configure({
        code: false,
        codeBlock: false,
        heading: { levels: [2, 3] },
        link: { openOnClick: false },
      }),
      Placeholder.configure({
        placeholder: variant === "article" ? "从这里开始写作…" : "输入正文…",
      }),
      ...(allowImages
        ? [
            Image.extend({
              addAttributes() {
                return {
                  ...this.parent?.(),
                  assetId: {
                    default: null,
                    parseHTML: (element) =>
                      element.getAttribute("data-asset-id"),
                    renderHTML: (attributes) =>
                      attributes.assetId
                        ? { "data-asset-id": attributes.assetId }
                        : {},
                  },
                }
              },
            }).configure({ allowBase64: false }),
          ]
        : []),
    ],
    editorProps: {
      attributes: {
        role: "textbox",
        "aria-label": "正文",
        "aria-multiline": "true",
      },
      handlePaste: (_view, event) => {
        const files = imageFiles(event.clipboardData)
        const html = event.clipboardData?.getData("text/html") ?? ""
        if (!allowImages) {
          if (files.length === 0 && !/<img\b/i.test(html)) return false
          event.preventDefault()
          const cleaned = stripImages(html, false)
          if (cleaned.html) editor?.commands.insertContent(cleaned.html)
          toast.error("当前正文不支持图片")
          return true
        }
        if (files.length > 0) {
          event.preventDefault()
          void insertImages(files)
          return true
        }
        if (!/<img\b/i.test(html)) return false
        event.preventDefault()
        const cleaned = stripImages(html, true)
        if (cleaned.html) {
          editor?.commands.insertContent(cleaned.html)
        }
        if (cleaned.removed > 0) {
          toast.error("外部图片无法直接粘贴，请使用“插入图片”上传")
        }
        return true
      },
      handleDrop: (_view, event) => {
        const files = imageFiles(event.dataTransfer)
        const html = event.dataTransfer?.getData("text/html") ?? ""
        if (!allowImages) {
          if (files.length === 0 && !/<img\b/i.test(html)) return false
          event.preventDefault()
          toast.error("当前正文不支持图片")
          return true
        }
        if (files.length > 0) {
          event.preventDefault()
          void insertImages(files)
          return true
        }
        if (!/<img\b/i.test(html)) return false
        event.preventDefault()
        toast.error("外部图片无法直接拖入，请使用“插入图片”上传")
        return true
      },
    },
    content: value,
    onUpdate: ({ editor: current }) => {
      if (syncingRef.current) return
      const next = current.getJSON() as Record<string, unknown>
      if (JSON.stringify(next) !== JSON.stringify(valueRef.current)) {
        onChange(next)
      }
    },
  })

  useEffect(() => {
    valueRef.current = value
  }, [value])

  useEffect(() => {
    if (!editor) return
    const current = JSON.stringify(editor.getJSON())
    if (current !== JSON.stringify(value)) {
      syncingRef.current = true
      editor.commands.setContent(value)
      syncingRef.current = false
    }
  }, [editor, value])

  async function insertImages(files: File[]) {
    if (!editor || !onUpload || files.length === 0) return
    if (uploadDisabled) {
      toast.error(uploadDisabledHint)
      return
    }
    setUploading(true)
    try {
      for (const file of files) {
        const asset = await onUpload(file)
        editor
          .chain()
          .focus()
          .insertContent({
            type: "image",
            attrs: {
              src: asset.public_path,
              alt: asset.alt_text,
              assetId: asset.id,
            },
          } as never)
          .run()
      }
    } catch (error) {
      toast.error(adminErrorMessage(error))
    } finally {
      setUploading(false)
      if (fileRef.current) fileRef.current.value = ""
    }
  }

  async function insertImage(file: File | undefined) {
    if (!file) return
    await insertImages([file])
  }

  function openImageAlt() {
    if (!editor) return
    const alt = editor.getAttributes("image").alt
    setAltValue(typeof alt === "string" ? alt : "")
    setAltOpen(true)
  }

  function saveImageAlt() {
    if (!editor) return
    editor
      .chain()
      .focus()
      .updateAttributes("image", { alt: altValue.trim() })
      .run()
    setAltOpen(false)
  }

  function openLinkDialog() {
    if (!editor) return
    const href = editor.getAttributes("link").href
    const existing = typeof href === "string" ? href : ""
    setLinkValue(existing)
    setLinkHasExisting(Boolean(existing))
    setLinkError(null)
    setLinkOpen(true)
  }

  function applyLink() {
    if (!editor) return
    const value = linkValue.trim()
    if (!value) {
      editor.chain().focus().extendMarkRange("link").unsetLink().run()
      setLinkOpen(false)
      return
    }
    if (!/^(?:https?:\/\/|\/(?!\/))/i.test(value)) {
      setLinkError("链接需以 http://、https:// 或站内 / 路径开头")
      return
    }
    editor
      .chain()
      .focus()
      .extendMarkRange("link")
      .setLink({ href: value })
      .run()
    setLinkOpen(false)
  }

  function removeLink() {
    if (!editor) return
    editor.chain().focus().extendMarkRange("link").unsetLink().run()
    setLinkOpen(false)
  }

  const articleEditor = variant === "article"

  if (!editor)
    return (
      <div
        className={
          articleEditor
            ? "rich-text-editor min-h-96 rounded-2xl border border-primary/15 bg-card shadow-[0_18px_45px_rgb(37_129_199/0.08)]"
            : "min-h-48 rounded-lg border bg-muted/20"
        }
      />
    )
  return (
    <div
      className={
        articleEditor
          ? "overflow-visible rounded-2xl border border-primary/15 bg-card shadow-[0_18px_45px_rgb(37_129_199/0.08)] transition-shadow focus-within:border-primary/35 focus-within:shadow-[0_22px_55px_rgb(37_129_199/0.14)]"
          : "overflow-visible rounded-lg border"
      }
    >
      <div
        className="sticky z-20 bg-card"
        style={{ top: "var(--rich-text-editor-sticky-top, 4rem)" }}
      >
        {articleEditor ? (
          <div className="flex h-1.5 overflow-hidden rounded-t-2xl">
            <span className="flex-1 bg-franchise-765" />
            <span className="flex-1 bg-franchise-ml" />
            <span className="flex-1 bg-franchise-sidem" />
            <span className="flex-1 bg-franchise-sc" />
          </div>
        ) : null}
        {articleEditor ? (
          <div className="flex items-center justify-between gap-3 border-b border-primary/10 bg-primary/4 px-4 py-3">
            <div className="flex items-center gap-2">
              <span className="grid size-7 place-items-center rounded-full bg-primary/10 text-primary">
                <SparklesIcon className="size-3.5" />
              </span>
              <div>
                <p className="text-xs font-semibold tracking-[0.12em] text-primary">
                  ARTICLE CANVAS
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  正文编辑器
                </p>
              </div>
            </div>
            <p className="hidden text-xs text-muted-foreground sm:block">
              {allowImages
                ? "使用工具栏排版，图片会保存到站内素材库"
                : "使用工具栏排版正文内容"}
            </p>
          </div>
        ) : null}
        <div
          className={
            articleEditor
              ? "flex flex-wrap items-center gap-1 border-b bg-muted/35 px-3 py-2.5"
              : "flex flex-wrap gap-1 border-b bg-muted/20 p-2"
          }
        >
          <div className="flex items-center gap-1">
            <Button
              type="button"
              size="icon-sm"
              variant={editor.isActive("bold") ? "secondary" : "ghost"}
              onClick={() => editor.chain().focus().toggleBold().run()}
              aria-pressed={editor.isActive("bold")}
              aria-label="粗体"
              title="粗体"
            >
              <BoldIcon />
            </Button>
            <Button
              type="button"
              size="icon-sm"
              variant={editor.isActive("italic") ? "secondary" : "ghost"}
              onClick={() => editor.chain().focus().toggleItalic().run()}
              aria-pressed={editor.isActive("italic")}
              aria-label="斜体"
              title="斜体"
            >
              <ItalicIcon />
            </Button>
            <Button
              type="button"
              size="icon-sm"
              variant={editor.isActive("underline") ? "secondary" : "ghost"}
              onClick={() => editor.chain().focus().toggleUnderline().run()}
              aria-pressed={editor.isActive("underline")}
              aria-label="下划线"
              title="下划线"
            >
              <UnderlineIcon />
            </Button>
            <Button
              type="button"
              size="icon-sm"
              variant={editor.isActive("strike") ? "secondary" : "ghost"}
              onClick={() => editor.chain().focus().toggleStrike().run()}
              aria-pressed={editor.isActive("strike")}
              aria-label="删除线"
              title="删除线"
            >
              <StrikethroughIcon />
            </Button>
          </div>
          <span className="mx-1 h-5 w-px bg-border" aria-hidden="true" />
          <div className="flex items-center gap-1">
            <Button
              type="button"
              size="icon-sm"
              variant={
                editor.isActive("heading", { level: 2 }) ? "secondary" : "ghost"
              }
              onClick={() =>
                editor.chain().focus().toggleHeading({ level: 2 }).run()
              }
              aria-pressed={editor.isActive("heading", { level: 2 })}
              aria-label="二级标题"
              title="二级标题"
            >
              <Heading2Icon />
            </Button>
            <Button
              type="button"
              size="icon-sm"
              variant={
                editor.isActive("heading", { level: 3 }) ? "secondary" : "ghost"
              }
              onClick={() =>
                editor.chain().focus().toggleHeading({ level: 3 }).run()
              }
              aria-pressed={editor.isActive("heading", { level: 3 })}
              aria-label="三级标题"
              title="三级标题"
            >
              <Heading3Icon />
            </Button>
            <Button
              type="button"
              size="icon-sm"
              variant={editor.isActive("bulletList") ? "secondary" : "ghost"}
              onClick={() => editor.chain().focus().toggleBulletList().run()}
              aria-pressed={editor.isActive("bulletList")}
              aria-label="无序列表"
              title="无序列表"
            >
              <ListIcon />
            </Button>
            <Button
              type="button"
              size="icon-sm"
              variant={editor.isActive("orderedList") ? "secondary" : "ghost"}
              onClick={() => editor.chain().focus().toggleOrderedList().run()}
              aria-pressed={editor.isActive("orderedList")}
              aria-label="有序列表"
              title="有序列表"
            >
              <ListOrderedIcon />
            </Button>
            <Button
              type="button"
              size="icon-sm"
              variant={editor.isActive("blockquote") ? "secondary" : "ghost"}
              onClick={() => editor.chain().focus().toggleBlockquote().run()}
              aria-pressed={editor.isActive("blockquote")}
              aria-label="引用"
              title="引用"
            >
              <QuoteIcon />
            </Button>
          </div>
          <span className="mx-1 h-5 w-px bg-border" aria-hidden="true" />
          <div className="flex items-center gap-1">
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              onClick={() => editor.chain().focus().setHorizontalRule().run()}
              aria-label="分隔线"
              title="分隔线"
            >
              <MinusIcon />
            </Button>
            <Button
              type="button"
              size="icon-sm"
              variant={editor.isActive("link") ? "secondary" : "ghost"}
              onClick={openLinkDialog}
              aria-pressed={editor.isActive("link")}
              aria-label="链接"
              title="链接"
            >
              <LinkIcon />
            </Button>
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              onClick={() => editor.chain().focus().undo().run()}
              aria-label="撤销"
              title="撤销"
              disabled={!editor.can().undo()}
            >
              <Undo2Icon />
            </Button>
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              onClick={() => editor.chain().focus().redo().run()}
              aria-label="重做"
              title="重做"
              disabled={!editor.can().redo()}
            >
              <Redo2Icon />
            </Button>
          </div>
          {allowImages && onUpload ? (
            <>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={!editor.isActive("image")}
                title={
                  editor.isActive("image")
                    ? "编辑选中图片的说明"
                    : "先选中正文中的图片"
                }
                onClick={openImageAlt}
              >
                <ImageIcon data-icon="inline-start" />
                图片说明
              </Button>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(event) => void insertImage(event.target.files?.[0])}
              />
              <Button
                type="button"
                size="sm"
                variant="outline"
                className={
                  articleEditor
                    ? "ml-auto border-primary/20 bg-background/80 hover:bg-primary/8"
                    : undefined
                }
                disabled={uploading || uploadDisabled}
                title={uploadDisabled ? uploadDisabledHint : undefined}
                onClick={() => fileRef.current?.click()}
              >
                <ImagePlusIcon data-icon="inline-start" />
                {uploading ? "上传中" : "插入图片"}
              </Button>
            </>
          ) : null}
        </div>
      </div>
      <EditorContent
        editor={editor}
        className={
          articleEditor
            ? "rich-text-editor min-h-96 max-w-none bg-[radial-gradient(circle_at_top_right,color-mix(in_oklch,var(--franchise-sc)_10%,transparent),transparent_32%),linear-gradient(180deg,color-mix(in_oklch,var(--primary)_3%,transparent),transparent_15rem)] p-6 text-[1rem]/8 focus-within:outline-none sm:p-8 [&_.ProseMirror]:min-h-80 [&_.ProseMirror]:outline-none [&_.ProseMirror_a]:font-medium [&_.ProseMirror_a]:break-all [&_.ProseMirror_a]:text-primary [&_.ProseMirror_a]:underline [&_.ProseMirror_a]:decoration-primary/50 [&_.ProseMirror_a]:underline-offset-4 [&_.ProseMirror_a:hover]:decoration-primary [&_.ProseMirror_blockquote]:border-primary/50 [&_.ProseMirror_blockquote]:bg-primary/5 [&_.ProseMirror_blockquote]:py-1 [&_.ProseMirror_blockquote]:pr-4 [&_.ProseMirror_h2]:mt-10 [&_.ProseMirror_h2]:border-l-3 [&_.ProseMirror_h2]:border-primary [&_.ProseMirror_h2]:pl-3 [&_.ProseMirror_h2]:text-2xl/8 [&_.ProseMirror_h2]:font-semibold [&_.ProseMirror_h3]:mt-8 [&_.ProseMirror_h3]:text-xl/7 [&_.ProseMirror_h3]:font-semibold [&_.ProseMirror_img]:rounded-xl [&_.ProseMirror_img]:border [&_.ProseMirror_img]:shadow-sm [&_.ProseMirror_li]:my-1 [&_.ProseMirror_ol]:my-4 [&_.ProseMirror_ol]:list-decimal [&_.ProseMirror_ol]:pl-6 [&_.ProseMirror_ol_ol]:my-1 [&_.ProseMirror_ol_ul]:my-1 [&_.ProseMirror_p]:my-3 [&_.ProseMirror_ul]:my-4 [&_.ProseMirror_ul]:list-disc [&_.ProseMirror_ul]:pl-6 [&_.ProseMirror_ul_ol]:my-1 [&_.ProseMirror_ul_ul]:my-1"
            : "rich-text-editor min-h-64 max-w-none p-4 focus-within:outline-none [&_.ProseMirror_a]:font-medium [&_.ProseMirror_a]:break-all [&_.ProseMirror_a]:text-primary [&_.ProseMirror_a]:underline [&_.ProseMirror_a]:decoration-primary/50 [&_.ProseMirror_a]:underline-offset-4 [&_.ProseMirror_a:hover]:decoration-primary [&_.ProseMirror_h2]:mt-6 [&_.ProseMirror_h2]:text-xl/7 [&_.ProseMirror_h2]:font-semibold [&_.ProseMirror_h3]:mt-4 [&_.ProseMirror_h3]:text-lg/6 [&_.ProseMirror_h3]:font-semibold [&_.ProseMirror_li]:my-0.5 [&_.ProseMirror_ol]:my-3 [&_.ProseMirror_ol]:list-decimal [&_.ProseMirror_ol]:pl-5 [&_.ProseMirror_ol_ol]:my-1 [&_.ProseMirror_ol_ul]:my-1 [&_.ProseMirror_ul]:my-3 [&_.ProseMirror_ul]:list-disc [&_.ProseMirror_ul]:pl-5 [&_.ProseMirror_ul_ol]:my-1 [&_.ProseMirror_ul_ul]:my-1"
        }
      />
      <div
        className={
          articleEditor
            ? "flex flex-wrap items-center justify-between gap-2 border-t px-6 py-3 text-xs text-muted-foreground sm:px-8"
            : "flex flex-wrap items-center justify-between gap-2 border-t p-3 text-xs text-muted-foreground"
        }
      >
        <span>
          {allowImages ? "正文图片会保留原始比例。" : "正文不支持插入图片。"}
        </span>
        <span aria-live="polite">{editor.getText().length} 字符</span>
      </div>
      <Dialog open={altOpen} onOpenChange={setAltOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>图片说明</DialogTitle>
            <DialogDescription>
              描述图片内容，供屏幕阅读器使用。最多 240 个字符。
            </DialogDescription>
          </DialogHeader>
          <label className="grid gap-2 text-sm font-medium">
            说明文字
            <Input
              value={altValue}
              maxLength={240}
              autoFocus
              aria-label="图片说明"
              onChange={(event) => setAltValue(event.target.value)}
            />
          </label>
          <p className="text-right text-xs text-muted-foreground">
            {altValue.length}/240
          </p>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setAltOpen(false)}
            >
              取消
            </Button>
            <Button type="button" onClick={saveImageAlt}>
              保存说明
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog
        open={linkOpen}
        onOpenChange={(open) => {
          setLinkOpen(open)
          if (!open) setLinkError(null)
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>插入链接</DialogTitle>
            <DialogDescription>
              支持完整的 http(s) 地址，或以 / 开头的站内路径。
            </DialogDescription>
          </DialogHeader>
          <label className="grid gap-2 text-sm font-medium">
            链接地址
            <Input
              value={linkValue}
              maxLength={2000}
              autoFocus
              aria-label="链接地址"
              aria-invalid={Boolean(linkError)}
              placeholder="https://example.com 或 /events/123"
              onChange={(event) => {
                setLinkValue(event.target.value)
                setLinkError(null)
              }}
            />
          </label>
          {linkError ? (
            <p role="alert" className="text-xs text-destructive">
              {linkError}
            </p>
          ) : null}
          <DialogFooter>
            {linkHasExisting ? (
              <Button type="button" variant="ghost" onClick={removeLink}>
                移除链接
              </Button>
            ) : null}
            <Button
              type="button"
              variant="outline"
              onClick={() => setLinkOpen(false)}
            >
              取消
            </Button>
            <Button type="button" onClick={applyLink}>
              应用链接
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
