import { CakeSliceIcon } from "lucide-react"

import { cn } from "~/lib/utils"
import { useHomeBirthdays } from "../hooks/use-home-birthdays"
import { seriesItems } from "../home-content"
import { NavigationLink } from "~/components/navigation/navigation-link"
import { birthdayProfileHref } from "../birthday-data"

export function SeriesWall() {
  return (
    <section
      className="relative isolate overflow-hidden bg-neutral-950 text-white"
      aria-labelledby="home-heading"
    >
      <div className="grid h-76 grid-cols-2 sm:h-80 sm:grid-cols-3 lg:h-112 lg:grid-cols-6">
        {seriesItems.map((series) => (
          <NavigationLink
            key={series.name}
            data-testid="series-band"
            href={series.href}
            className={cn(
              "group relative min-w-0 overflow-hidden focus-visible:ring-3 focus-visible:ring-white/70 focus-visible:outline-none focus-visible:ring-inset",
              series.background
            )}
            aria-label={series.name}
          >
            <img
              src={series.image}
              alt=""
              width={585}
              height={500}
              className="absolute inset-0 size-full object-cover opacity-45 transition-[opacity,transform] duration-500 group-hover:scale-[1.02] group-hover:opacity-100 motion-reduce:transition-none"
              decoding="async"
              draggable={false}
            />
          </NavigationLink>
        ))}
      </div>

      <div
        className="pointer-events-none absolute inset-x-0 top-1/2 z-10 hidden h-44 -translate-y-1/2 bg-neutral-950/70 lg:block"
        aria-hidden="true"
      />
      <div className="relative z-10 flex min-h-44 items-center justify-center bg-neutral-950 px-5 text-center lg:pointer-events-none lg:absolute lg:inset-0 lg:min-h-0 lg:bg-transparent">
        <div className="max-w-3xl text-white">
          <h1 id="home-heading" className="text-3xl font-semibold sm:text-5xl">
            THE iDOLM@STER
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-lg/7 sm:text-xl/8">
            欢迎您！Producer！
          </p>
        </div>
      </div>
    </section>
  )
}

export function TodayBirthdayNotice({ today = new Date() }: { today?: Date }) {
  const { getBirthdaysOn, loading, error } = useHomeBirthdays()
  const birthdays = getBirthdaysOn(today.getMonth() + 1, today.getDate())
  if (loading || error || !birthdays.length) return null

  return (
    <aside className="border-b bg-card" aria-label="今日生日">
      <div className="mx-auto flex w-full max-w-7xl items-start gap-3 p-4 sm:items-center sm:px-6 lg:px-8">
        <CakeSliceIcon
          className="mt-0.5 size-5 shrink-0 text-primary sm:mt-0"
          aria-hidden="true"
        />
        <p className="text-sm/6">
          <span className="font-medium">今天生日：</span>
          {birthdays.map((idol, index) => {
            const profileHref = birthdayProfileHref(idol)
            return (
              <span
                key={idol.characterId}
                className="inline-flex items-center gap-1.5 font-semibold"
              >
                {index ? "、" : ""}
                <span
                  className="size-2 shrink-0 rounded-full"
                  style={{ backgroundColor: idol.color }}
                  aria-hidden="true"
                />
                {profileHref ? (
                  <NavigationLink
                    href={profileHref}
                    className="text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                    aria-label={`${idol.name}的个人介绍`}
                  >
                    {idol.name}
                  </NavigationLink>
                ) : (
                  idol.name
                )}
              </span>
            )
          })}
        </p>
      </div>
    </aside>
  )
}
