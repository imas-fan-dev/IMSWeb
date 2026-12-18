import { HouseIcon } from "lucide-react"
import { type CSSProperties } from "react"

import { NavigationLink } from "~/components/navigation/navigation-link"
import { WikiTransformedImage } from "~/components/shared/wiki-transformed-image"
import { WikiViewSwitchIcon } from "~/components/wiki/wiki-view-switch-icon"
import type { WikiPublicCatalog } from "~/lib/api"
import { contrastingWikiText, safeWikiColor } from "~/pages/wiki/wiki-model"

interface ClassicAgencyNavigationProps {
  catalog: WikiPublicCatalog | null
  requestedAgency: string
  requestIsCurrent: boolean
  modernWikiHref: string
  onSelectAgency: (agency: string) => void
}

/**
 * Desktop sidebar of projects. Phones switch projects with the agency dial
 * instead, and the stylesheet does not render this sidebar there.
 */
export function ClassicAgencyNavigation({
  catalog,
  requestedAgency,
  requestIsCurrent,
  modernWikiHref,
  onSelectAgency,
}: ClassicAgencyNavigationProps) {
  const selection = catalog?.selection ?? null

  return (
    <aside
      id="classic-agency-navigation"
      className="wiki-classic-sidebar"
      aria-label="企划导航"
    >
      <div
        className="wiki-classic-agency-list"
        role="tablist"
        aria-label="偶像大师企划"
        aria-busy={!requestIsCurrent}
      >
        {(catalog?.agencies ?? []).map((agency) => {
          const active = requestIsCurrent
            ? selection?.agency.name === agency.name
            : requestedAgency === agency.name
          const pending = active && !requestIsCurrent
          return (
            <button
              key={agency.id}
              type="button"
              role="tab"
              className={
                pending
                  ? "wiki-classic-agency-button is-active is-pending"
                  : active
                    ? "wiki-classic-agency-button is-active"
                    : "wiki-classic-agency-button"
              }
              style={
                {
                  "--agency-color": safeWikiColor(agency.color),
                  "--agency-on-color": contrastingWikiText(agency.color),
                } as CSSProperties
              }
              aria-selected={active}
              aria-current={active ? "page" : undefined}
              onClick={() => onSelectAgency(agency.name)}
            >
              <span className="wiki-classic-agency-icon">
                {agency.iconUrl ? (
                  <WikiTransformedImage
                    src={agency.iconUrl}
                    alt=""
                    transform={agency.imageTransform}
                    onError={(event) => {
                      event.currentTarget.hidden = true
                    }}
                  />
                ) : null}
              </span>
              <span>{agency.name}</span>
            </button>
          )
        })}
      </div>
      <NavigationLink
        to={modernWikiHref}
        className="wiki-classic-agency-button is-secondary"
      >
        <WikiViewSwitchIcon tone="dark" className="size-4.5" />
        <span>新版视图</span>
      </NavigationLink>
      <NavigationLink
        to="/"
        className="wiki-classic-agency-button is-secondary"
      >
        <HouseIcon />
        <span>返回首页</span>
      </NavigationLink>
    </aside>
  )
}
