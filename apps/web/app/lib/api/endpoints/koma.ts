import { backofficeProtectedHttpErrorSchema } from "@imsweb/contracts/common"
import {
  adminKomaComicSaveSchema,
  adminKomaDeleteSchema,
  adminKomaOverlaySchema,
  adminKomaTranslationSaveSchema,
  komaCatalogSchema,
  komaErrorResponseSchema,
  type AdminKomaComicMetadata,
  type AdminKomaTranslationMetadata,
  type KomaSeries,
} from "@imsweb/contracts/koma"
import { adminApiPath } from "@imsweb/contracts/paths"
import { adminApiClient } from "../admin-client"
import { apiClient } from "../client"
import { resolvePublicSiteMediaUrl } from "../origin"
import { parsed } from "../parsed"
import { withBackofficeAuth, withBackofficeCsrf } from "../types"

export type * from "@imsweb/contracts/koma"

/** 四格漫画静态页面的地址；没配置时按同一个站点下的 /koma 找。 */
function normalizeKomaSite(raw: string | undefined): string {
  const trimmed = (raw ?? "").trim().replace(/\/+$/, "")
  if (!trimmed) return "/koma"
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith("/")) return trimmed
  return `/${trimmed}`
}

const KOMA_SITE = normalizeKomaSite(import.meta.env.VITE_IMS_KOMA_ORIGIN)

export function komaSiteUrl(path: string): string {
  const cleanPath = path.replace(/^\/+/, "")
  const joined = `${KOMA_SITE}/${cleanPath}`
  return joined.startsWith("/") ? resolvePublicSiteMediaUrl(joined) : joined
}

/** 静态页面自带的目录，后台用它列出有哪些话。 */
export function getKomaCatalog(series: KomaSeries) {
  return apiClient.Get(
    komaSiteUrl(`data/${series}.json`),
    parsed(komaCatalogSchema, {
      errorSchema: komaErrorResponseSchema,
      cacheFor: 0,
    })
  )
}

export function getAdminKoma(series: KomaSeries) {
  return adminApiClient.Get(
    adminApiPath(`/koma/${series}`),
    parsed(adminKomaOverlaySchema, {
      errorSchema: backofficeProtectedHttpErrorSchema,
      meta: withBackofficeAuth(),
      cacheFor: 0,
    })
  )
}

function komaForm(metadata: object, image: File | null): FormData {
  const form = new FormData()
  form.append("metadata", JSON.stringify(metadata))
  if (image) form.append("image", image)
  return form
}

export function saveAdminKomaTranslation(
  series: KomaSeries,
  comicId: string,
  metadata: AdminKomaTranslationMetadata,
  image: File | null
) {
  return adminApiClient.Put(
    adminApiPath(`/koma/${series}/translations/${comicId}`),
    komaForm(metadata, image),
    parsed(adminKomaTranslationSaveSchema, {
      errorSchema: backofficeProtectedHttpErrorSchema,
      meta: withBackofficeCsrf(),
    })
  )
}

export function deleteAdminKomaTranslation(
  series: KomaSeries,
  comicId: string
) {
  return adminApiClient.Delete(
    adminApiPath(`/koma/${series}/translations/${comicId}`),
    undefined,
    parsed(adminKomaDeleteSchema, {
      errorSchema: backofficeProtectedHttpErrorSchema,
      meta: withBackofficeCsrf(),
    })
  )
}

export function saveAdminKomaComic(
  series: KomaSeries,
  kind: string,
  number: number,
  metadata: AdminKomaComicMetadata,
  image: File | null,
  mode?: "create" | "update"
) {
  const form = komaForm(metadata, image)
  if (mode) form.append("mode", mode)
  return adminApiClient.Put(
    adminApiPath(`/koma/${series}/comics/${kind}/${number}`),
    form,
    parsed(adminKomaComicSaveSchema, {
      errorSchema: backofficeProtectedHttpErrorSchema,
      meta: withBackofficeCsrf(),
    })
  )
}

export function deleteAdminKomaComic(
  series: KomaSeries,
  kind: string,
  number: number,
  options?: { migrateTranslationTo?: string }
) {
  const url = adminApiPath(`/koma/${series}/comics/${kind}/${number}`)
  const migrateTo = options?.migrateTranslationTo
  if (migrateTo) {
    return adminApiClient.Delete(
      url,
      undefined,
      parsed(adminKomaDeleteSchema, {
        errorSchema: backofficeProtectedHttpErrorSchema,
        meta: withBackofficeCsrf(),
        headers: { "X-Koma-Migrate-Translation-To": migrateTo },
      })
    )
  }
  return adminApiClient.Delete(
    url,
    undefined,
    parsed(adminKomaDeleteSchema, {
      errorSchema: backofficeProtectedHttpErrorSchema,
      meta: withBackofficeCsrf(),
    })
  )
}
