import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { RichTextEditor } from "~/components/editorial/rich-text-editor"

const emptyDoc = { type: "doc", content: [] }

describe("RichTextEditor", () => {
  it("uploads an image file pasted into the body", async () => {
    const onChange = vi.fn()
    const onUpload = vi.fn().mockResolvedValue({
      id: 7,
      public_path: "/uploads/articles/1/pasted.webp",
      alt_text: "正文图片",
    })
    const { container } = render(
      <RichTextEditor
        value={emptyDoc}
        onChange={onChange}
        onUpload={onUpload}
      />
    )
    const editor = await waitFor(() => {
      const element = container.querySelector(".ProseMirror")
      expect(element).not.toBeNull()
      return element as HTMLElement
    })
    const file = new File(["image"], "pasted.png", { type: "image/png" })

    fireEvent.paste(editor, {
      clipboardData: {
        files: [file],
        getData: () => "",
      },
    })

    await waitFor(() => expect(onUpload).toHaveBeenCalledWith(file))
    await waitFor(() => {
      expect(JSON.stringify(onChange.mock.calls.at(-1)?.[0])).toContain(
        '"type":"image"'
      )
    })
    expect(screen.getByAltText("正文图片")).toBeInTheDocument()
  })
})
