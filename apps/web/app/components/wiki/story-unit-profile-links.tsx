import { NavigationLink } from "~/components/navigation/navigation-link"
import { buttonVariants } from "~/components/ui/button"
import type { WikiPublicStories } from "~/lib/api"
import { cn } from "~/lib/utils"
import { idolProfileUrl, isSideMStoryUnit } from "~/pages/wiki/wiki-model"

type ProfileLink = { id: string | number; nameCn: string; href: string }

/**
 * Profile links for the people on a story page that has no profile of its
 * own, gated by the backend's `idolProfileMembers` list (e.g. SideM unit
 * members or MLTD 346 guest characters).
 */
export function StoryUnitProfileLinks({
  stories,
}: {
  stories: WikiPublicStories
}) {
  if (!stories.idolProfileMembers.length) return null

  const origin = import.meta.env.VITE_IMS_IDOL_PROFILE_ORIGIN
  const links = stories.idolProfileMembers.flatMap(({ agencyCode, name }) => {
    const href = idolProfileUrl(origin, agencyCode, "idol", name)
    return href ? [{ id: `${agencyCode}:${name}`, nameCn: name, href }] : []
  })
  const label = isSideMStoryUnit(stories.agency.code, stories.idol.entryKind)
    ? "组合成员"
    : "角色介绍"

  return <ProfileLinkList label={label} links={links} />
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
