import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { RichTextEditor } from "~/components/editorial/rich-text-editor"

const emptyDoc = { type: "doc", content: [] }

afterEach(async () => {
  cleanup()
  // @tiptap/react 卸载后延迟 1ms 才销毁编辑器；等它执行完再拆除 jsdom，
  // 否则残留定时器会在 window 消失后触发 ReferenceError。
  await new Promise((resolve) => setTimeout(resolve, 5))
})

describe("RichTextEditor", () => {
  it("validates links in a dialog instead of a browser prompt", async () => {
    render(<RichTextEditor value={emptyDoc} onChange={vi.fn()} />)
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "链接" })).toBeVisible()
    )

    expect(screen.getByRole("textbox", { name: "正文" })).toBeInTheDocument()
    expect(screen.getByText("0 字符")).toBeVisible()
    expect(
      document.querySelector('.ProseMirror p[data-placeholder="输入正文…"]')
    ).not.toBeNull()

    fireEvent.click(screen.getByRole("button", { name: "链接" }))
    fireEvent.change(screen.getByRole("textbox", { name: "链接地址" }), {
      target: { value: "javascript:alert(1)" },
    })
    fireEvent.click(screen.getByRole("button", { name: "应用链接" }))

    expect(screen.getByRole("alert")).toHaveTextContent(
      "链接需以 http://、https:// 或站内 / 路径开头"
    )
  })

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
    const image = screen.getByAltText("正文图片")
    fireEvent.click(image)
    const altButton = screen.getByRole("button", { name: "图片说明" })
    await waitFor(() => expect(altButton).toBeEnabled())
    fireEvent.click(altButton)
    fireEvent.change(screen.getByRole("textbox", { name: "图片说明" }), {
      target: { value: "舞台全景" },
    })
    fireEvent.click(screen.getByRole("button", { name: "保存说明" }))

    await waitFor(() =>
      expect(screen.getByAltText("舞台全景")).toBeInTheDocument()
    )
  })
})
