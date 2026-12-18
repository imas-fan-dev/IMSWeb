import { NavigationLink } from "~/components/navigation/navigation-link"
import { buttonVariants } from "~/components/ui/button"
import type { WikiPublicStories } from "~/lib/api"
import { useNamecardCharacterCatalog } from "~/lib/use-namecard-character-catalog"
import { cn } from "~/lib/utils"
import {
  idolProfileUrl,
  isSideMStoryUnit,
  sideMStoryUnitMembers,
  storyPageGuestProfiles,
} from "~/pages/wiki/wiki-model"

type ProfileLink = { id: string | number; nameCn: string; href: string }

/**
 * Profile links for the people on a story page that has no profile of its
 * own: SideM unit pages list their members from the shared character
 * catalog, and guest pages such as MLTD's 346 list their guest characters.
 */
export function StoryUnitProfileLinks({
  stories,
}: {
  stories: WikiPublicStories
}) {
  const origin = import.meta.env.VITE_IMS_IDOL_PROFILE_ORIGIN
  const configured = Boolean(origin?.trim())
  const guests = configured
    ? storyPageGuestProfiles(stories.agency.code, stories.idol.name)
    : []
  const enabled =
    configured && isSideMStoryUnit(stories.agency.code, stories.idol.entryKind)
  const { catalog, failed, loading } = useNamecardCharacterCatalog(enabled)

  if (guests.length) {
    const links = guests.flatMap(({ agencyCode, name }) => {
      const href = idolProfileUrl(origin, agencyCode, "idol", name)
      return href ? [{ id: `${agencyCode}:${name}`, nameCn: name, href }] : []
    })
    return <ProfileLinkList label="角色介绍" links={links} />
  }
  if (!enabled) return null

  const members = catalog
    ? sideMStoryUnitMembers(catalog, stories.idol.name)
    : []
  const links = members.flatMap(({ id, agencyCode, nameCn }) => {
    const href = idolProfileUrl(origin, agencyCode, "idol", nameCn)
    return href ? [{ id, nameCn, href }] : []
  })
  if (loading || failed) {
    return (
      <p
        role="status"
        className="col-span-full mt-3 text-sm text-muted-foreground"
      >
        {loading ? "正在读取组合成员…" : "暂时无法读取组合成员。"}
      </p>
    )
  }
  return <ProfileLinkList label="组合成员" links={links} />
}

function ProfileLinkList({
  label,
  links,
}: {
  label: string
  links: ProfileLink[]
}) {
  if (!links.length) return null
  return (
    <nav className="col-span-full mt-3 min-w-0" aria-label={label}>
      <p className="mb-2 text-sm font-medium">{label}</p>
      <ul className="flex flex-wrap gap-2">
        {links.map(({ id, nameCn, href }) => (
          <li className="max-w-full" key={id}>
            <NavigationLink
              href={href}
              target="_blank"
              rel="noreferrer"
              className={cn(
                buttonVariants({ variant: "outline", size: "sm" }),
                "h-auto min-h-8 max-w-full wrap-break-word whitespace-normal"
              )}
            >
              {nameCn}
            </NavigationLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}
