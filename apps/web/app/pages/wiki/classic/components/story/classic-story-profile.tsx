import { ArrowLeftIcon, ExternalLinkIcon, UserRoundIcon } from "lucide-react"

import { NavigationLink } from "~/components/navigation/navigation-link"
import { WikiTransformedImage } from "~/components/shared/wiki-transformed-image"
import { StoryUnitProfileLinks } from "~/components/wiki/story-unit-profile-links"
import { WikiViewSwitchIcon } from "~/components/wiki/wiki-view-switch-icon"
import type { WikiPublicStories } from "~/lib/api"
import {
  idolProfileUrl,
  nonEmptyStoryCategories,
  safeExternalStoryUrl,
  wikiCatalogPath,
  wikiStoryPath,
} from "~/pages/wiki/wiki-model"

interface ClassicStoryProfileProps {
  stories: WikiPublicStories
  cardCount: number
}

export function ClassicStoryProfile({
  stories,
  cardCount,
}: ClassicStoryProfileProps) {
  const profileUrl = stories.hasIdolProfile
    ? idolProfileUrl(
        import.meta.env.VITE_IMS_IDOL_PROFILE_ORIGIN,
        stories.agency.code,
        stories.idol.entryKind,
        stories.idol.name
      )
    : null

  const safeWikiUrl = stories.idol.wikiUrl
    ? safeExternalStoryUrl(stories.idol.wikiUrl)
    : null

  return (
    <aside className="wiki-classic-story-profile">
      <p className="wiki-classic-story-project">
        {stories.agency.code.toUpperCase()} ARCHIVE
      </p>
      <h1>{stories.idol.name}</h1>
      <div className="wiki-classic-story-avatar">
        <WikiTransformedImage
          src={stories.idol.imageUrl}
          alt={stories.idol.name}
          transform={stories.idol.imageTransform}
        />
      </div>
      <dl className="wiki-classic-story-counts">
        <div>
          <dt>分类</dt>
          <dd>{nonEmptyStoryCategories(stories).length}</dd>
        </div>
        <div>
          <dt>卡片</dt>
          <dd>{cardCount}</dd>
        </div>
      </dl>
      <nav className="wiki-classic-story-actions" aria-label="页面操作">
        <NavigationLink to={wikiCatalogPath("classic", stories.agency.name)}>
          <ArrowLeftIcon />
          返回上一页
        </NavigationLink>
        <NavigationLink
          to={wikiStoryPath("modern", stories.agency.name, stories.idol.name)}
        >
          <WikiViewSwitchIcon tone="dark" />
          新版视图
        </NavigationLink>
        {profileUrl ? (
          <NavigationLink href={profileUrl} target="_blank" rel="noreferrer">
            <UserRoundIcon />
            个人介绍
          </NavigationLink>
        ) : null}
        {safeWikiUrl ? (
          <NavigationLink href={safeWikiUrl} target="_blank" rel="noreferrer">
            <ExternalLinkIcon />
            查看 Wiki
          </NavigationLink>
        ) : null}
      </nav>
      <StoryUnitProfileLinks stories={stories} />
    </aside>
  )
}
