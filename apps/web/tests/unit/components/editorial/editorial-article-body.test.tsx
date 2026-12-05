import { render, screen } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"

const imagePath = "/uploads/articles/35/poster.webp"
const apiOrigin = "https://idol-master.top"
const html = `<p><img src="${imagePath}" alt="A &amp; B"><img src="https://media.example.com/other.webp" alt="External"><a href="${imagePath}">Download</a></p>`

afterEach(() => {
  vi.unstubAllEnvs()
  vi.resetModules()
})

it.each([
  ["packaged App", "app", apiOrigin, `${apiOrigin}${imagePath}`],
  ["App dev", "app", "", imagePath],
  ["Web", "web", apiOrigin, imagePath],
])("renders body images in %s", async (_, target, origin, expected) => {
  vi.stubEnv("VITE_IMS_APP_TARGET", target)
  vi.stubEnv("VITE_IMS_API_ORIGIN", origin)
  const { EditorialArticleBody } =
    await import("~/components/editorial/editorial-article-body")

  render(<EditorialArticleBody html={html} />)

  expect(screen.getByRole("img", { name: "A & B" })).toHaveAttribute(
    "src",
    expected
  )
  expect(screen.getByRole("img", { name: "External" })).toHaveAttribute(
    "src",
    "https://media.example.com/other.webp"
  )
  expect(screen.getByRole("link", { name: "Download" })).toHaveAttribute(
    "href",
    imagePath
  )
})
