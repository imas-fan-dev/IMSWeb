import { ChevronDownIcon, ExternalLinkIcon } from "lucide-react"
import type { CSSProperties } from "react"
import { useState } from "react"

import { NavigationLink } from "~/components/navigation/navigation-link"
import { WikiTransformedImage } from "~/components/shared/wiki-transformed-image"
import { Badge } from "~/components/ui/badge"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog"
import { WikiStorySourceIcon } from "~/components/wiki/wiki-story-source-icon"
import type {
  WikiImageTransform,
  WikiPublicStoryCard,
  WikiPublicStoryCategory,
} from "~/lib/api"
import { useRetainedValue } from "~/lib/use-retained-value"
import { cn } from "~/lib/utils"
import {
  externalPlayerSite,
  hasStorySource,
  isPortraitStoryCategory,
  partitionStoryLinks,
  safeExternalStoryUrl,
  safeWikiColor,
  storyCardAccessibleLabel,
  storyCardAspectRatio,
  storyCardColumns,
  storyCardGap,
  storyCardSourceSummary,
} from "~/pages/wiki/wiki-model"

import "./story-category-section.css"

export function StoryCategorySection({
  agencyCode,
  category,
  categoryId,
  fallbackImage,
  fallbackTransform,
  accentColor,
  highlightedCardId,
}: {
  agencyCode?: string
  category: WikiPublicStoryCategory
  categoryId: string
  fallbackImage: string
  fallbackTransform: WikiImageTransform
  accentColor: string
  highlightedCardId: number | null
}) {
  const [selectedCard, setSelectedCard] = useState<WikiPublicStoryCard | null>(
    null
  )
  // 关闭时先置空，退场期间保留最后一张剧情卡。
  const shownCard = useRetainedValue(selectedCard)
  const portraitCards = isPortraitStoryCategory(category.name, agencyCode)
  const resolvedAccentColor = safeWikiColor(accentColor)

  return (
    <section
      id={categoryId}
      aria-labelledby={`${categoryId}-title`}
      className="scroll-mt-20"
      style={{ "--story-card-accent": resolvedAccentColor } as CSSProperties}
    >
      <div className="mb-4 flex items-center justify-between gap-4 border-b pb-3">
        <div className="flex min-w-0 items-center gap-3">
          <span
            className="h-7 w-1 shrink-0 rounded-full"
            style={{ backgroundColor: resolvedAccentColor }}
            aria-hidden="true"
          />
          <h2
            id={`${categoryId}-title`}
            className="text-xl font-semibold wrap-break-word"
          >
            {category.name}
          </h2>
        </div>
        <span className="shrink-0 rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
          {category.cards.length} 张卡片
        </span>
      </div>

      <div
        className={cn(
          "grid grid-cols-2 gap-3 sm:grid-cols-(--story-card-columns) sm:gap-(--story-card-gap)",
          portraitCards && "grid-cols-3 gap-2"
        )}
        data-card-layout={portraitCards ? "portrait" : "landscape"}
        style={
          {
            "--story-card-columns": storyCardColumns(category.name, agencyCode),
            "--story-card-gap": storyCardGap(category.name, agencyCode),
          } as CSSProperties
        }
      >
        {category.cards.map((card) => {
          const textOnly = !card.img
          const hasStory = hasStorySource(card.links)
          const isTargetCard = card.id === highlightedCardId
          return (
            <button
              key={card.id}
              id={`story-card-${card.id}`}
              type="button"
              className={cn(
                textOnly
                  ? "story-text-card media-hover flex min-h-16 flex-col items-center justify-center gap-1 rounded-lg border bg-card px-4 py-3 text-center text-sm font-semibold focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none sm:text-[15px]"
                  : "media-hover flex flex-col overflow-hidden rounded-lg border bg-card text-left focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                !hasStory &&
                  "opacity-60 grayscale hover:opacity-80 focus-visible:opacity-80",
                "scroll-mt-24",
                isTargetCard && "shadow-lg ring-3 ring-primary ring-offset-3"
              )}
              data-story-state={hasStory ? "available" : "unavailable"}
              data-cover-target={isTargetCard ? "true" : undefined}
              aria-label={storyCardAccessibleLabel(card)}
              onClick={() => setSelectedCard(card)}
            >
              {textOnly ? (
                <>
                  <span className="wrap-break-word">{card.name}</span>
                  {card.subtitle ? (
                    <span className="text-xs font-normal wrap-break-word text-muted-foreground">
                      {card.subtitle}
                    </span>
                  ) : null}
                  <span
                    className={
                      hasStory
                        ? "story-text-card-source"
                        : "text-xs font-normal text-muted-foreground"
                    }
                  >
                    {storyCardSourceSummary(card.links)}
                  </span>
                </>
              ) : (
                <>
                  <div
                    className="w-full overflow-hidden bg-muted"
                    style={{
                      aspectRatio: storyCardAspectRatio(
                        category.name,
                        agencyCode
                      ),
                    }}
                  >
                    <div data-media-zoom className="size-full">
                      <WikiTransformedImage
                        src={card.img}
                        alt={card.name}
                        transform={card.imageTransform}
                        fallbackSrc={fallbackImage}
                        fallbackTransform={fallbackTransform}
                        loading="lazy"
                        decoding="async"
                      />
                    </div>
                  </div>
                  <div className="flex flex-1 flex-col justify-between gap-1.5 border-t p-2.5 sm:px-3.5 sm:py-3">
                    <div className="space-y-1">
                      <h3 className="font-heading text-sm/snug font-medium wrap-break-word sm:text-[15px]/snug">
                        {card.name}
                      </h3>
                      {card.subtitle ? (
                        <p className="text-xs wrap-break-word text-muted-foreground">
                          {card.subtitle}
                        </p>
                      ) : null}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {storyCardSourceSummary(card.links)}
                    </p>
                  </div>
                </>
              )}
            </button>
          )
        })}
      </div>

      <Dialog
        open={selectedCard !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedCard(null)
        }}
      >
        <DialogContent>
          <DialogHeader>
            <p className="text-xs font-semibold text-muted-foreground">
              {category.name}
            </p>
            <DialogTitle>{shownCard?.name}</DialogTitle>
            {shownCard?.subtitle ? (
              <DialogDescription>{shownCard.subtitle}</DialogDescription>
            ) : null}
          </DialogHeader>
          <div className="space-y-2">
            {(() => {
              const { primary, externalReference, externalPlayer } =
                partitionStoryLinks(shownCard?.links ?? [])
              if (
                !primary.length &&
                !externalReference.length &&
                !externalPlayer.length
              ) {
                return (
                  <p className="py-4 text-center text-sm text-muted-foreground">
                    暂无可用剧情来源
                  </p>
                )
              }
              const renderLink = (
                link: WikiPublicStoryCard["links"][number],
                external: boolean
              ) => {
                const href = safeExternalStoryUrl(link.url)
                const label = link.title || "查看剧情"
                // Outside links (Wiki, players) are not story sources.
                const origin = external
                  ? `外链：${link.up || link.sourcePlatform || "外部网站"}`
                  : `来源：${link.up || "未知投稿者"}`
                return href ? (
                  <NavigationLink
                    key={link.id}
                    href={href}
                    target="_blank"
                    rel="noreferrer"
                    className="group/link flex min-h-12 items-center gap-3 rounded-lg border px-3 py-2.5 transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                  >
                    <WikiStorySourceIcon
                      contentType={link.contentType}
                      iconName={link.contentTypeIcon}
                      className="size-8 rounded-full bg-muted text-muted-foreground [&_svg]:size-4"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="mb-1 flex flex-wrap gap-1.5">
                        <Badge variant="secondary">{link.contentType}</Badge>
                        <Badge variant="outline">{link.sourcePlatform}</Badge>
                      </span>
                      <span className="block text-sm font-medium wrap-break-word">
                        {label}
                      </span>
                      <span className="block text-xs wrap-break-word text-muted-foreground">
                        {origin}
                      </span>
                    </span>
                    <ExternalLinkIcon className="size-4 shrink-0 text-muted-foreground group-hover/link:text-foreground" />
                  </NavigationLink>
                ) : (
                  <div
                    key={link.id}
                    className="rounded-lg border border-dashed px-3 py-2.5"
                  >
                    <span className="mb-1 flex flex-wrap gap-1.5">
                      <Badge variant="secondary">{link.contentType}</Badge>
                      <Badge variant="outline">{link.sourcePlatform}</Badge>
                    </span>
                    <span className="block text-sm font-medium">{label}</span>
                    <span className="block text-xs text-muted-foreground">
                      {origin} · 链接不可用
                    </span>
                  </div>
                )
              }
              return (
                <>
                  {primary.length ? (
                    primary.map((link) => renderLink(link, false))
                  ) : (
                    <p className="rounded-md border border-dashed bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                      暂无收录的剧情视频，以下为外链
                    </p>
                  )}

                  {externalReference.length ? (
                    <div className="space-y-1.5">
                      <p className="pt-1 text-xs font-medium text-muted-foreground">
                        外链 Wiki
                      </p>
                      {externalReference.map((link) => renderLink(link, true))}
                    </div>
                  ) : null}

                  {externalPlayer.length === 1 ? (
                    <div className="space-y-1.5">
                      {primary.length > 0 || externalReference.length > 0 ? (
                        <p className="pt-1 text-xs font-medium text-muted-foreground">
                          外链播放站
                        </p>
                      ) : null}
                      {renderLink(externalPlayer[0], true)}
                    </div>
                  ) : externalPlayer.length > 1 ? (
                    <details
                      key={`ext-${shownCard?.id ?? "none"}`}
                      className="group/ext overflow-hidden rounded-lg border bg-muted/30"
                    >
                      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 px-3 py-2.5 transition-colors hover:bg-muted [&::-webkit-details-marker]:hidden">
                        <WikiStorySourceIcon
                          contentType="播放站"
                          iconName="link-2"
                          className="size-8 rounded-full bg-muted text-muted-foreground [&_svg]:size-4"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="mb-1 flex flex-wrap gap-1.5">
                            <Badge variant="secondary">外链播放站</Badge>
                            <Badge variant="outline">
                              {externalPlayerSite(externalPlayer).badge}
                            </Badge>
                          </span>
                          <span className="block text-sm font-medium">
                            {externalPlayerSite(externalPlayer).title}合集（共{" "}
                            {externalPlayer.length} 话）
                          </span>
                          <span className="block text-xs text-muted-foreground">
                            点击展开选择单话在线播放
                          </span>
                        </span>
                        <ChevronDownIcon className="size-4 shrink-0 text-muted-foreground transition-transform group-open/ext:rotate-180" />
                      </summary>
                      <div className="max-h-60 space-y-1 overflow-y-auto border-t bg-background p-2">
                        {externalPlayer.map((link) => {
                          const href = safeExternalStoryUrl(link.url)
                          return href ? (
                            <NavigationLink
                              key={link.id}
                              href={href}
                              target="_blank"
                              rel="noreferrer"
                              className="flex items-center justify-between gap-2 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors hover:bg-muted"
                            >
                              <span className="min-w-0 flex-1 wrap-break-word">
                                {link.title || "查看剧情"}
                              </span>
                              <ExternalLinkIcon className="size-3.5 shrink-0 text-muted-foreground" />
                            </NavigationLink>
                          ) : null
                        })}
                      </div>
                    </details>
                  ) : null}
                </>
              )
            })()}
          </div>
        </DialogContent>
      </Dialog>
    </section>
  )
}
