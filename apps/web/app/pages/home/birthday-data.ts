import type { CatalogBirthdays } from "~/lib/api"
import { idolProfileUrl } from "~/pages/wiki/wiki-model"

export type BirthdayRecord = CatalogBirthdays["items"][number]

export function birthdayStoryHref(birthday: BirthdayRecord) {
  if (!birthday.story) return null
  return `/story?agency=${encodeURIComponent(birthday.story.agency)}&idol=${encodeURIComponent(birthday.story.idol)}`
}

export function birthdayProfileHref(birthday: BirthdayRecord) {
  const agency = birthday.story?.agency || birthday.agency
  const idol = birthday.story?.idol || birthday.name
  return idolProfileUrl(
    import.meta.env.VITE_IMS_IDOL_PROFILE_ORIGIN,
    agency,
    "idol",
    idol,
    birthday.characterId
  )
}

export function indexBirthdays(items: BirthdayRecord[]) {
  const byDate = new Map<string, BirthdayRecord[]>()
  for (const item of items) {
    const key = `${item.month}-${item.day}`
    const records = byDate.get(key)
    if (records) records.push(item)
    else byDate.set(key, [item])
  }
  return (month: number, day: number) => byDate.get(`${month}-${day}`) ?? []
}
