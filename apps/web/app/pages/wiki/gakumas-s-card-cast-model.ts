import type { WikiPublicStories, WikiPublicStoryCard } from "~/lib/api"

export const GAKUMAS_S_CARD_ALL_CAST = "all" as const

// TODO(wiki-structured-cast): Temporary frontend compatibility for legacy
// Gakumas S-card data. Cast members are still encoded in subtitle text as
// "出场：...". Delete this mapping and parser after card/cast relations are
// represented by structured API data.
export const GAKUMAS_S_CARD_CAST_OPTIONS = [
  { label: "花海咲季", value: "咲季" },
  { label: "月村手毬", value: "手毬" },
  { label: "藤田言音", value: "言音" },
  { label: "有村麻央", value: "麻央" },
  { label: "葛城莉莉娅", value: "莉莉娅" },
  { label: "仓本千奈", value: "千奈" },
  { label: "紫云清夏", value: "清夏" },
  { label: "篠泽广", value: "广" },
  { label: "姬崎莉波", value: "莉波" },
  { label: "花海佑芽", value: "佑芽" },
  { label: "秦谷美铃", value: "美铃" },
  { label: "十王星南", value: "星南" },
  { label: "雨夜燕", value: "燕" },
  { label: "冰渡香名江", value: "香名江" },
  { label: "根绪亚纱里", value: "亚纱里" },
  { label: "舞蹈教练", value: "舞蹈教练" },
  { label: "声乐教练", value: "声乐教练" },
  { label: "视觉教练", value: "视觉教练" },
  { label: "真城优", value: "真城优" },
] as const

// Older subtitles still spell some names differently from the official
// Chinese translation the site follows (藤田言音). Accept both spellings.
const GAKUMAS_S_CARD_CAST_ALIASES: Readonly<Record<string, readonly string[]>> =
  {
    言音: ["琴音"],
  }

export type GakumasSCardCastFilter =
  | typeof GAKUMAS_S_CARD_ALL_CAST
  | (typeof GAKUMAS_S_CARD_CAST_OPTIONS)[number]["value"]

export function isGakumasSCardStories(stories: WikiPublicStories) {
  return stories.agency.code === "gk" && stories.idol.folderName === "s_card"
}

export function gakumasSCardMatchesCast(
  card: WikiPublicStoryCard,
  selectedCast: GakumasSCardCastFilter
) {
  if (selectedCast === GAKUMAS_S_CARD_ALL_CAST) return true
  const subtitle = card.subtitle.trim()
  if (!subtitle.startsWith("出场：")) return false
  const accepted = new Set([
    selectedCast,
    ...(GAKUMAS_S_CARD_CAST_ALIASES[selectedCast] ?? []),
  ])
  return subtitle
    .slice("出场：".length)
    .split(/[,，]/)
    .some((name) => accepted.has(name.trim()))
}
