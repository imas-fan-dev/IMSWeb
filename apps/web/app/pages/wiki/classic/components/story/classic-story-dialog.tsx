import { ChevronDownIcon, ExternalLinkIcon } from "lucide-react"
import { type CSSProperties } from "react"

import { NavigationLink } from "~/components/navigation/navigation-link"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog"
import { WikiStorySourceIcon } from "~/components/wiki/wiki-story-source-icon"
import type { WikiPublicStoryCard, WikiPublicStoryCategory } from "~/lib/api"
import { useRetainedValue } from "~/lib/use-retained-value"
import {
  externalPlayerSite,
  partitionStoryLinks,
  safeExternalStoryUrl,
} from "~/pages/wiki/wiki-model"

interface ClassicStoryDialogProps {
  selected: {
    category: WikiPublicStoryCategory
    card: WikiPublicStoryCard
  } | null
  style: CSSProperties
  onClose: () => void
}

function renderStoryLink(
  link: WikiPublicStoryCard["links"][number],
  external = false
) {
  const href = safeExternalStoryUrl(link.url)
  // Outside links (Wiki, players) are not story sources.
  const origin = external
    ? `外链：${link.up || link.sourcePlatform || "外部网站"}`
    : `来源：${link.up || "未知投稿者"}`
  return href ? (
    <NavigationLink key={link.id} href={href} target="_blank" rel="noreferrer">
      <WikiStorySourceIcon
        contentType={link.contentType}
        iconName={link.contentTypeIcon}
      />
      <span>
        <span className="wiki-classic-story-link-meta">
          <span>{link.contentType}</span>
          <span>{link.sourcePlatform}</span>
        </span>
        <strong>{link.title || "查看剧情"}</strong>
        <small>{origin}</small>
      </span>
      <ExternalLinkIcon />
    </NavigationLink>
  ) : (
    <div key={link.id} className="is-unavailable">
      {origin} · 链接不可用
    </div>
  )
}

export function ClassicStoryDialog({
  selected: incomingSelected,
  style,
  onClose,
}: ClassicStoryDialogProps) {
  const selected = useRetainedValue(incomingSelected)
  const { primary, externalReference, externalPlayer } = partitionStoryLinks(
    selected?.card.links ?? []
  )
  const hasAnyLinks =
    primary.length > 0 ||
    externalReference.length > 0 ||
    externalPlayer.length > 0

  return (
    <Dialog
      open={incomingSelected !== null}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent className="wiki-classic-story-dialog" style={style}>
        <DialogHeader>
          <p>{selected?.category.name}</p>
          <DialogTitle>{selected?.card.name}</DialogTitle>
          {selected?.card.subtitle ? (
            <DialogDescription>{selected.card.subtitle}</DialogDescription>
          ) : null}
        </DialogHeader>
        <div className="wiki-classic-story-dialog-links">
          {!hasAnyLinks ? (
            <p className="wiki-classic-story-empty">暂无可用剧情来源</p>
          ) : (
            <>
              {primary.length > 0 ? (
                primary.map((link) => renderStoryLink(link))
              ) : (
                <p className="wiki-classic-story-external-notice">
                  暂无收录的剧情视频，以下为外链
                </p>
              )}

              {externalReference.length > 0 ? (
                <div className="wiki-classic-story-external-section">
                  <span className="wiki-classic-story-section-label">
                    外链 Wiki
                  </span>
                  {externalReference.map((link) => renderStoryLink(link, true))}
                </div>
              ) : null}

              {externalPlayer.length === 1 ? (
                <div className="wiki-classic-story-external-section">
                  {primary.length > 0 || externalReference.length > 0 ? (
                    <span className="wiki-classic-story-section-label">
                      外链播放站
                    </span>
                  ) : null}
                  {renderStoryLink(externalPlayer[0], true)}
                </div>
              ) : externalPlayer.length > 1 ? (
                <details
                  key={`ext-${selected?.card.id ?? "none"}`}
                  className="wiki-classic-story-external-group"
                >
                  <summary className="wiki-classic-story-external-summary">
                    <WikiStorySourceIcon
                      contentType="播放站"
                      iconName="link-2"
                    />
                    <span>
                      <span className="wiki-classic-story-link-meta">
                        <span>外链播放站</span>
                        <span>{externalPlayerSite(externalPlayer).badge}</span>
                      </span>
                      <strong>
                        {externalPlayerSite(externalPlayer).title}合集（共{" "}
                        {externalPlayer.length} 话）
                      </strong>
                      <small>点击展开选择单话在线播放</small>
                    </span>
                    <ChevronDownIcon className="wiki-classic-story-chevron" />
                  </summary>
                  <div className="wiki-classic-story-external-list">
                    {externalPlayer.map((link) => {
                      const href = safeExternalStoryUrl(link.url)
                      return href ? (
                        <NavigationLink
                          key={link.id}
                          href={href}
                          target="_blank"
                          rel="noreferrer"
                          className="wiki-classic-story-external-item"
                        >
                          <span className="wiki-classic-story-external-item-title">
                            {link.title || "查看剧情"}
                          </span>
                          <ExternalLinkIcon />
                        </NavigationLink>
                      ) : null
                    })}
                  </div>
                </details>
              ) : null}
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
