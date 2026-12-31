import { ArrowUpRightIcon } from "lucide-react"

import { NavigationLink } from "~/components/navigation/navigation-link"
import { WikiTransformedImage } from "~/components/shared/wiki-transformed-image"
import type {
  WikiImageTransform,
  WikiPublicCatalog,
  WikiPublicIdol,
} from "~/lib/api"
import { safeWikiColor, wikiStoryPath } from "~/pages/wiki/wiki-model"

type PublicGroup = NonNullable<WikiPublicCatalog["selection"]>["groups"][number]

export function WikiIdolGrid({
  agency,
  groups,
  ungroupedIdols,
}: {
  agency: string
  groups: PublicGroup[]
  ungroupedIdols: WikiPublicIdol[]
}) {
  return (
    <div className="space-y-10">
      {groups.map((group) => (
        <IdolSection
          key={group.id}
          agency={agency}
          headingId={`wiki-group-${group.id}`}
          title={group.name}
          color={group.color}
          iconUrl={group.iconUrl}
          imageTransform={group.imageTransform}
          idols={group.idols}
        />
      ))}
      {ungroupedIdols.length ? (
        <IdolSection
          agency={agency}
          headingId="wiki-group-ungrouped"
          title="未归档"
          color="#6b7280"
          iconUrl={null}
          idols={ungroupedIdols}
        />
      ) : null}
    </div>
  )
}

function IdolSection({
  agency,
  headingId,
  title,
  color,
  iconUrl,
  imageTransform,
  idols,
}: {
  agency: string
  headingId: string
  title: string
  color: string
  iconUrl: string | null
  imageTransform?: WikiImageTransform
  idols: WikiPublicIdol[]
}) {
  return (
    <section
      id={headingId}
      aria-labelledby={`${headingId}-title`}
      className="scroll-mt-36"
      style={{ contentVisibility: "auto", containIntrinsicSize: "auto 640px" }}
    >
      <div className="mb-4 flex items-center gap-3 border-b pb-3">
        <span
          className="h-7 w-1 shrink-0 rounded-full"
          style={{ backgroundColor: safeWikiColor(color) }}
          aria-hidden="true"
        />
        {iconUrl && imageTransform ? (
          <WikiTransformedImage
            src={iconUrl}
            alt=""
            transform={imageTransform}
            className="size-7 shrink-0 rounded-md dark:bg-white/90 dark:p-0.5"
            loading="lazy"
            onError={(event) => {
              event.currentTarget.hidden = true
            }}
          />
        ) : null}
        <h3
          id={`${headingId}-title`}
          className="min-w-0 text-lg font-semibold wrap-break-word"
        >
          {title}
        </h3>
      </div>

      <div className="grid grid-cols-3 gap-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
        {idols.map((idol) => {
          const accent = safeWikiColor(idol.color)
          return (
            <NavigationLink
              key={idol.id}
              to={wikiStoryPath("modern", agency, idol.name)}
              aria-label={idol.name}
              className="media-hover group flex flex-col overflow-hidden rounded-lg border bg-card focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
            >
              <div
                className="h-1 w-full shrink-0"
                style={{ backgroundColor: accent }}
                aria-hidden="true"
              />
              <div
                data-testid="wiki-idol-avatar"
                className="aspect-square overflow-hidden bg-muted"
              >
                {idol.imageUrl ? (
                  <div data-media-zoom className="size-full">
                    <WikiTransformedImage
                      src={idol.imageUrl}
                      alt={idol.name}
                      transform={idol.imageTransform}
                      loading="lazy"
                      decoding="async"
                    />
                  </div>
                ) : null}
              </div>
              <div className="flex min-h-13 flex-1 items-center justify-between gap-2 border-t px-3 py-2.5">
                <span className="min-w-0 flex-1 text-sm font-medium wrap-break-word">
                  {idol.name}
                </span>
                <ArrowUpRightIcon className="size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-foreground" />
              </div>
            </NavigationLink>
          )
        })}
      </div>
    </section>
  )
}
