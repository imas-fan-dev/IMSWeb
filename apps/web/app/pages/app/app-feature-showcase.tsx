import {
  ArrowUpRightIcon,
  BatteryFullIcon,
  BookOpenIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ContactRoundIcon,
  HeartIcon,
  HouseIcon,
  PlusIcon,
  SignalIcon,
  UserRoundIcon,
  UsersIcon,
  WifiIcon,
} from "lucide-react"
import { useEffect, useRef, useState } from "react"

import { NavigationLink } from "~/components/navigation/navigation-link"
import { cn } from "~/lib/utils"

import "./app-feature-showcase.css"

const SCROLL_LAYOUT_QUERY = "(min-width: 1024px) and (min-height: 700px)"

const features = [
  {
    id: "namecards",
    label: "制作人名片",
    title: (
      <>
        初次见面，
        <br />
        请收下我的名片。
      </>
    ),
    description:
      "在名片墙上展示自己的制作人名片，介绍担当与企划，也能浏览其他制作人的名片。",
    href: "/community/cards",
    linkLabel: "逛逛名片墙",
    scene: "namecards",
  },
  {
    id: "stories",
    label: "剧情站",
    title: (
      <>
        舞台内外，
        <br />
        故事还在继续。
      </>
    ),
    description: "按企划和角色查找剧情，点开熟悉的卡面，重温与偶像同行的片段。",
    href: "/wiki",
    linkLabel: "进入剧情站",
    scene: "stories",
  },
] as const

const namecards = [
  {
    accent: "bg-franchise-765",
    ink: "text-white",
    mark: "765",
    title: "星见制作人",
    meta: "担当 · 765PRO",
    likes: 12,
  },
  {
    accent: "bg-franchise-cg",
    ink: "text-white",
    mark: "CG",
    title: "灰姑娘制作人",
    meta: "担当 · CINDERELLA",
    likes: 8,
  },
  {
    accent: "bg-franchise-ml",
    ink: "text-neutral-950",
    mark: "ML",
    title: "百万制作人",
    meta: "担当 · MILLION LIVE!",
    likes: 15,
  },
  {
    accent: "bg-franchise-sidem",
    ink: "text-white",
    mark: "SM",
    title: "SideM 制作人",
    meta: "担当 · SideM",
    likes: 6,
  },
] as const

const storySections = [
  {
    title: "SP",
    count: "3 张卡片",
    categories: ["主线剧情", "营业剧情"],
  },
  {
    title: "二代",
    count: "2 张卡片",
    categories: ["主线剧情", "营业剧情"],
  },
  {
    title: "白金星光",
    count: "1 张卡片",
    categories: ["主线剧情"],
  },
] as const

export function AppFeatureShowcase() {
  const [active, setActive] = useState(0)
  const chapterRefs = useRef<Array<HTMLElement | null>>([])

  useEffect(() => {
    if (typeof window.matchMedia !== "function") return

    const layout = window.matchMedia(SCROLL_LAYOUT_QUERY)
    let frame = 0

    const sync = () => {
      frame = 0
      if (!layout.matches) return

      const readingLine = window.innerHeight / 2
      let next = 0
      chapterRefs.current.forEach((chapter, index) => {
        if (chapter && chapter.getBoundingClientRect().top <= readingLine) {
          next = index
        }
      })
      setActive(next)
    }

    const schedule = () => {
      if (layout.matches && !frame) {
        frame = window.requestAnimationFrame(sync)
      }
    }

    sync()
    window.addEventListener("scroll", schedule, { passive: true })
    window.addEventListener("resize", schedule)
    layout.addEventListener("change", sync)

    return () => {
      if (frame) window.cancelAnimationFrame(frame)
      window.removeEventListener("scroll", schedule)
      window.removeEventListener("resize", schedule)
      layout.removeEventListener("change", sync)
    }
  }, [])

  return (
    <section
      aria-labelledby="app-features-heading"
      className="mt-12 border-t pt-8"
    >
      <div className="max-w-2xl">
        <p className="text-xs font-medium tracking-widest text-primary uppercase">
          In the app
        </p>
        <h2
          id="app-features-heading"
          className="mt-2 text-xl font-semibold sm:text-2xl"
        >
          装进手机之后
        </h2>
        <p className="mt-2 text-sm/6 text-muted-foreground">
          名片墙与剧情站，为小屏幕重新安排。
        </p>
      </div>

      <div
        className="app-feature-tabs mt-5 gap-2"
        role="group"
        aria-label="功能预览"
      >
        {features.map((feature, index) => (
          <button
            key={feature.id}
            type="button"
            aria-controls={`${feature.id}-panel`}
            aria-pressed={active === index}
            className={cn(
              "rounded-md border px-3 py-1.5 text-sm font-medium transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
              active === index
                ? "border-primary bg-primary text-primary-foreground"
                : "bg-background text-muted-foreground hover:bg-muted hover:text-foreground"
            )}
            onClick={() => setActive(index)}
          >
            {feature.label}
          </button>
        ))}
      </div>

      <div className="app-feature-layout mt-6">
        <div className="app-feature-chapters">
          {features.map((feature, index) => (
            <article
              key={feature.id}
              id={`${feature.id}-panel`}
              ref={(node) => {
                chapterRefs.current[index] = node
              }}
              data-active={active === index}
              className="app-feature-chapter max-w-md"
            >
              <p
                className={cn(
                  "text-xs font-medium tracking-wide",
                  active === index ? "text-primary" : "text-muted-foreground"
                )}
              >
                {feature.label}
              </p>
              <h3 className="mt-3 text-2xl font-semibold text-balance sm:text-3xl">
                {feature.title}
              </h3>
              <p className="mt-3 text-sm/6 text-muted-foreground">
                {feature.description}
              </p>
              <NavigationLink
                href={feature.href}
                className="mt-5 inline-flex w-fit items-center gap-1 text-sm font-medium text-primary hover:underline"
              >
                {feature.linkLabel}
                <ArrowUpRightIcon className="size-3.5" aria-hidden="true" />
              </NavigationLink>
            </article>
          ))}
        </div>

        <div className="app-feature-stage">
          <PhonePreview active={active} />
        </div>
      </div>
    </section>
  )
}

function PhonePreview({ active }: { active: number }) {
  return (
    <div className="app-feature-phone mx-auto">
      <div
        className="relative aspect-[9/19.2] rounded-[2.6rem] border-[7px] border-neutral-900 bg-neutral-950 p-1.5 shadow-2xl ring-1 ring-black/10"
        aria-hidden="true"
      >
        <div className="absolute top-3 left-1/2 z-20 h-5 w-18 -translate-x-1/2 rounded-full bg-neutral-950" />
        <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-center justify-between px-5 pt-3 text-[8px] font-semibold">
          <span>9:41</span>
          <span className="flex items-center gap-1">
            <SignalIcon className="size-2.5" />
            <WifiIcon className="size-2.5" />
            <BatteryFullIcon className="size-3" />
          </span>
        </div>
        <div className="relative h-full overflow-hidden rounded-[2.1rem] bg-background">
          {features.map((feature, index) => (
            <div
              key={feature.id}
              data-active={active === index}
              className="app-feature-screen"
            >
              {feature.scene === "namecards" ? (
                <NamecardScreen />
              ) : (
                <StoryScreen />
              )}
            </div>
          ))}
        </div>
      </div>
      <p className="mt-4 text-center text-[11px] text-muted-foreground">
        界面示意 · 实际内容以 App 为准
      </p>
    </div>
  )
}

function PhoneHeader({ title }: { title: string }) {
  return (
    <div className="flex items-center gap-2 border-b px-3 pt-9 pb-2.5">
      <ChevronLeftIcon className="size-3.5 text-muted-foreground" />
      <span className="flex-1 text-center text-[11px] font-semibold">
        {title}
      </span>
      <span className="size-3.5" />
    </div>
  )
}

function PhoneTabBar({ active }: { active: "社区" | "资料" }) {
  const tabs = [
    { label: "首页", icon: HouseIcon },
    { label: "社区", icon: UsersIcon },
    { label: "资料", icon: BookOpenIcon },
    { label: "我的", icon: UserRoundIcon },
  ] as const

  return (
    <div className="mt-auto border-t bg-background px-2 pt-1.5 pb-2">
      <div className="grid grid-cols-4 gap-1">
        {tabs.map(({ label, icon: Icon }) => (
          <div
            key={label}
            className={cn(
              "flex flex-col items-center gap-0.5 text-[7px]",
              label === active ? "text-primary" : "text-muted-foreground"
            )}
          >
            <Icon className="size-3.5" />
            <span>{label}</span>
          </div>
        ))}
      </div>
      <div className="mx-auto mt-1 h-1 w-16 rounded-full bg-foreground/20" />
    </div>
  )
}

function NamecardScreen() {
  return (
    <div className="flex h-full flex-col">
      <PhoneHeader title="社区" />

      <div className="flex-1 space-y-2 overflow-hidden p-3">
        <div className="flex items-center gap-2 rounded-lg border bg-card px-2.5 py-2">
          <span className="grid size-6 shrink-0 place-items-center rounded-md bg-primary/10 text-primary">
            <ContactRoundIcon className="size-3.5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[9px] font-medium">名片墙维护进度</p>
            <p className="truncate text-[7px] text-muted-foreground">
              展示与审核规则说明
            </p>
          </div>
          <ChevronRightIcon className="size-3 shrink-0 text-muted-foreground" />
        </div>

        <p className="text-[11px] font-semibold">制作人名片墙</p>

        <div className="grid grid-cols-2 gap-2">
          {namecards.map((card) => (
            <div
              key={card.mark}
              className="overflow-hidden rounded-lg border bg-card"
            >
              <div
                className={cn(
                  "flex aspect-4/3 flex-col justify-between p-2",
                  card.accent,
                  card.ink
                )}
              >
                <span className="text-[9px] font-semibold tracking-widest opacity-80">
                  {card.mark}
                </span>
                <span className="text-[9px] leading-tight font-semibold">
                  {card.title}
                </span>
              </div>
              <div className="flex items-center justify-between px-1.5 py-1 text-[7px] text-muted-foreground">
                <span>{card.meta}</span>
                <span className="flex items-center gap-0.5">
                  <HeartIcon className="size-2.5" />
                  {card.likes}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

      <span className="absolute right-3 bottom-16 grid size-8 place-items-center rounded-full bg-primary text-primary-foreground shadow-lg">
        <PlusIcon className="size-4" />
      </span>
      <PhoneTabBar active="社区" />
    </div>
  )
}

function StoryScreen() {
  return (
    <div className="flex h-full flex-col">
      <PhoneHeader title="资料" />

      <div className="flex-1 space-y-3 overflow-hidden p-3">
        <div className="flex items-center gap-2">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-franchise-765 text-[13px] font-semibold text-white">
            春
          </span>
          <div className="min-w-0">
            <p className="text-[7px] text-muted-foreground">765PRO</p>
            <p className="text-[12px] font-semibold">天海春香</p>
            <p className="text-[7px] text-muted-foreground">
              8 个分类 · 18 张卡片 · 5 个内容来源
            </p>
          </div>
        </div>

        <div className="rounded-md border bg-muted/40 px-2 py-1.5 text-[7px] text-muted-foreground">
          搜索卡片、类型、平台或发布者
        </div>

        <div className="space-y-2.5">
          {storySections.map((section) => (
            <div key={section.title}>
              <div className="flex items-baseline justify-between border-l-2 border-franchise-765 pl-1.5">
                <span className="text-[9px] font-semibold">
                  {section.title}
                </span>
                <span className="text-[7px] text-muted-foreground">
                  {section.count}
                </span>
              </div>
              <div className="mt-1 grid grid-cols-2 gap-1.5">
                {section.categories.map((category) => (
                  <span
                    key={category}
                    className="rounded border px-1.5 py-1 text-center text-[7px] text-muted-foreground"
                  >
                    {category}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      <PhoneTabBar active="资料" />
    </div>
  )
}
