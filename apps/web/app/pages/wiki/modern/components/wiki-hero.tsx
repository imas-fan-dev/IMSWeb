import { ArrowUpRightIcon, RefreshCwIcon } from "lucide-react"
import { useState } from "react"

import { NavigationLink } from "~/components/navigation/navigation-link"
import { Button, buttonVariants } from "~/components/ui/button"
import { WikiViewSwitchIcon } from "~/components/wiki/wiki-view-switch-icon"
import type { WikiRandomBackground } from "~/lib/api"
import { webOnly } from "~/lib/navigation/navigation-target"
import { cn } from "~/lib/utils"
import { wikiStoryPath } from "~/pages/wiki/wiki-model"

export function WikiHero({
  background,
  loading,
  classicHref,
  onRefresh,
}: {
  background: WikiRandomBackground | null
  loading: boolean
  classicHref?: string
  onRefresh: () => void
}) {
  const source = [background?.agency_name, background?.idol_name]
    .filter(Boolean)
    .join(" · ")
  const cardHref =
    background?.card_id && background.agency_name && background.idol_name
      ? wikiStoryPath(
          "modern",
          background.agency_name,
          background.idol_name,
          background.card_id
        )
      : null

  const [failedBackgroundUrl, setFailedBackgroundUrl] = useState<string | null>(
    null
  )
  const backgroundUrl =
    background?.url && background.url !== failedBackgroundUrl
      ? background.url
      : null

  return (
    <section
      className="relative isolate min-h-112 overflow-hidden border-b bg-neutral-950 text-white sm:min-h-[clamp(30rem,62svh,42rem)]"
      aria-label="剧情档案视觉"
    >
      {backgroundUrl ? (
        <img
          src={backgroundUrl}
          alt={background?.card_name || "剧情档案视觉"}
          className="absolute inset-0 size-full object-cover object-[center_25%]"
          onError={() => setFailedBackgroundUrl(backgroundUrl)}
        />
      ) : null}
      <div
        className="absolute inset-0 bg-linear-to-t from-black/75 via-black/30 to-black/15"
        aria-hidden="true"
      />
      <div className="relative mx-auto flex min-h-112 w-full max-w-7xl flex-col justify-end px-4 py-8 drop-shadow-[0_2px_8px_rgb(0_0_0/0.85)] sm:min-h-[clamp(30rem,62svh,42rem)] sm:px-6 sm:py-10 lg:px-8 lg:py-12">
        <p className="text-xs font-semibold tracking-[0.08em] text-white/75 uppercase">
          STORY ARCHIVE
        </p>
        <div className="mt-2 flex flex-col items-start justify-between gap-5 sm:flex-row sm:items-end">
          <div>
            <h1 className="text-3xl font-semibold sm:text-4xl">剧情档案</h1>
            <p className="mt-3 max-w-2xl text-sm/6 text-white/85 sm:text-base">
              按企划与内容页查找主线、卡片、活动和特别剧情。
            </p>
            {source ? (
              <p className="mt-2 text-xs text-white/70">
                当前视觉：{source}
                {background?.card_name ? ` · ${background.card_name}` : ""}
              </p>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-2">
            {cardHref ? (
              <NavigationLink
                to={cardHref}
                className={cn(
                  buttonVariants({ size: "sm" }),
                  "border border-white bg-white text-neutral-950 hover:bg-white/90 focus-visible:ring-white/40"
                )}
              >
                <ArrowUpRightIcon data-icon="inline-start" />
                查看对应卡片
              </NavigationLink>
            ) : null}
            {classicHref ? (
              <NavigationLink
                to={webOnly(classicHref)}
                className={cn(
                  buttonVariants({ variant: "outline", size: "sm" }),
                  "border-white/35 bg-black/35 text-white backdrop-blur-sm hover:bg-white/15 hover:text-white focus-visible:ring-white/40"
                )}
              >
                <WikiViewSwitchIcon tone="light" data-icon="inline-start" />
                经典视图
              </NavigationLink>
            ) : null}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onRefresh}
              disabled={loading}
              className="border-white/35 bg-black/35 text-white backdrop-blur-sm hover:bg-white/15 hover:text-white focus-visible:ring-white/40"
            >
              <RefreshCwIcon
                data-icon="inline-start"
                className={loading ? "animate-spin" : undefined}
              />
              换一张剧情视觉
            </Button>
          </div>
        </div>
      </div>
    </section>
  )
}
