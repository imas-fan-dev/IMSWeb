import type { MouseEvent } from "react"

const USER_SCROLL_EVENTS = ["wheel", "touchstart", "pointerdown", "keydown"]
let cancelRealign = () => {}

/**
 * 分组是懒渲染的，滚动经过时才知道真实高度，所以平滑滚动停下时常常还没到目标。
 * 停稳后再对齐，直到位置不再变化；用户中途自己滚动就不干预。
 */
function realignAfterScroll(target: HTMLElement) {
  cancelRealign()
  const controller = new AbortController()
  const { signal } = controller
  const timeout = window.setTimeout(() => controller.abort(), 3000)
  cancelRealign = () => {
    window.clearTimeout(timeout)
    controller.abort()
  }
  for (const type of USER_SCROLL_EVENTS) {
    window.addEventListener(type, cancelRealign, { passive: true, signal })
  }
  document.addEventListener(
    "scrollend",
    () => {
      const before = target.getBoundingClientRect().top
      target.scrollIntoView({ behavior: "instant", block: "start" })
      if (target.getBoundingClientRect().top === before) cancelRealign()
    },
    { signal }
  )
}

export function scrollToWikiSection(sectionId: string): boolean {
  if (typeof document === "undefined" || !sectionId) return false
  const target = document.getElementById(sectionId)
  if (!target) return false
  const reducedMotion =
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  realignAfterScroll(target)
  target.scrollIntoView({
    behavior: reducedMotion ? "auto" : "smooth",
    block: "start",
  })
  return true
}

export function handleWikiAnchorClick(
  event: MouseEvent<HTMLAnchorElement>,
  href: string
): void {
  if (
    event.defaultPrevented ||
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey ||
    !href.startsWith("#")
  ) {
    return
  }
  event.preventDefault()
  if (scrollToWikiSection(href.slice(1)) && typeof window !== "undefined") {
    window.history.replaceState(window.history.state, "", href)
  }
}
