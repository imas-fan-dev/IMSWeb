import { resolveMediaUrl } from "~/lib/api"
import { IS_APP_TARGET } from "~/lib/app-target"

function resolveArticleImages(html: string): string {
  if (!IS_APP_TARGET || typeof document === "undefined") return html

  // Parse without loading resources before the image URLs have been resolved.
  const template = document.createElement("template")
  template.innerHTML = html
  let changed = false

  for (const image of template.content.querySelectorAll("img[src]")) {
    const src = image.getAttribute("src")
    if (!src?.trim()) continue
    const resolved = resolveMediaUrl(src)
    if (resolved !== src) {
      image.setAttribute("src", resolved)
      changed = true
    }
  }

  return changed ? template.innerHTML : html
}

export function EditorialArticleBody({ html }: { html: string }) {
  return (
    // The editorial API sanitizes body_html with an allowlist before it crosses
    // this shared public and admin-preview boundary.
    <div
      data-testid="editorial-article-body"
      className="max-w-full min-w-0 text-base/8 tracking-normal wrap-anywhere text-foreground/90 **:max-w-full *:first:mt-0 *:last:mb-0 sm:text-[17px]/8 [&_a]:font-medium [&_a]:break-all [&_a]:text-primary [&_a]:underline [&_a]:decoration-primary/45 [&_a]:underline-offset-4 [&_a]:transition-colors hover:[&_a]:decoration-primary [&_a:focus-visible]:rounded-sm [&_a:focus-visible]:ring-3 [&_a:focus-visible]:ring-ring/50 [&_a:focus-visible]:outline-none [&_blockquote]:my-6 [&_blockquote]:rounded-r-lg [&_blockquote]:border-l-2 [&_blockquote]:border-primary/45 [&_blockquote]:bg-muted/60 [&_blockquote]:px-4 [&_blockquote]:py-3 [&_blockquote]:text-muted-foreground [&_blockquote_p]:my-2 [&_code]:rounded-sm [&_code]:bg-muted [&_code]:px-1 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-[0.875em] [&_code]:break-all [&_code]:whitespace-pre-wrap [&_h2]:mt-10 [&_h2]:mb-4 [&_h2]:scroll-mt-24 [&_h2]:text-xl/8 [&_h2]:font-semibold [&_h2]:text-foreground sm:[&_h2]:text-2xl/9 [&_h3]:mt-8 [&_h3]:mb-3 [&_h3]:scroll-mt-24 [&_h3]:text-lg/7 [&_h3]:font-semibold [&_h3]:text-foreground [&_hr]:my-8 [&_hr]:border-border [&_img]:mx-auto [&_img]:my-6 [&_img]:block [&_img]:size-auto [&_img]:rounded-lg [&_img]:object-contain sm:[&_img]:my-8 [&_li]:pl-1 [&_li_p]:my-2 [&_li::marker]:text-muted-foreground [&_ol]:my-5 [&_ol]:list-decimal [&_ol]:space-y-2 [&_ol]:pl-6 [&_ol_ol]:my-2 [&_ol_ul]:my-2 [&_p]:my-5 sm:[&_p]:my-6 [&_pre]:my-6 [&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:bg-muted [&_pre]:p-4 [&_pre]:text-sm/6 [&_pre]:whitespace-pre [&_pre_code]:bg-transparent [&_pre_code]:p-0 [&_pre_code]:break-normal [&_pre_code]:whitespace-pre [&_pre_code]:text-inherit [&_strong]:font-semibold [&_strong]:text-foreground [&_table]:my-6 [&_table]:block [&_table]:border-collapse [&_table]:overflow-x-auto [&_table]:text-sm/6 [&_td]:border [&_td]:px-3 [&_td]:py-2 [&_td]:align-top [&_th]:border [&_th]:bg-muted [&_th]:px-3 [&_th]:py-2 [&_th]:text-left [&_th]:font-semibold [&_ul]:my-5 [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-6 [&_ul_ol]:my-2 [&_ul_ul]:my-2"
      dangerouslySetInnerHTML={{ __html: resolveArticleImages(html) }}
    />
  )
}
