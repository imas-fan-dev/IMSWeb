import { z } from "zod"
import {
  errorResponseSchema,
  exactJsonResponse,
  strictRequestObject,
  successEnvelope,
  successFlagSchema,
} from "./common.js"

// 四格漫画：原版目录和图片由独立的静态页面自带，这里只管后台能改的部分——
// 译文，以及静态目录里还没有的新四格。页面打开时把两边合在一起。

export const komaSeriesSchema = z.enum(["cg", "ml", "sc", "gk"])

/** 静态目录里的编号，例如 00841、wide_0560、one_-5c5gTcV2mJnmT67。 */
const comicIdSchema = z
  .string()
  .max(80)
  .regex(/^[A-Za-z0-9][A-Za-z0-9_-]*$/)
const kindSchema = z
  .string()
  .max(20)
  .regex(/^[a-z0-9]+$/)
const castSchema = z
  .array(
    z
      .string()
      .max(40)
      .regex(/^[a-z0-9_]+$/)
  )
  .max(80)
function isValidCalendarDate(value: string): boolean {
  if (!value) return true
  const parts = value.split("-").map(Number)
  if (parts.length !== 3) return true
  const [year, month, day] = parts
  const parsed = new Date(Date.UTC(year, month - 1, day))
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  )
}

/** 2026-12、2026-12-23，或者不写。 */
const dateSchema = z
  .string()
  .regex(/^(?:\d{4}-(?:0[1-9]|1[0-2])(?:-(?:0[1-9]|[12]\d|3[01]))?)?$/)
  .refine(isValidCalendarDate, "日期不合法")
const numberSchema = z.number().int().min(0).max(999_999)

const pictureFields = {
  image: z.string(),
  thumb: z.string(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
}
const translationFields = {
  id: comicIdSchema,
  title: z.string().max(120),
  ...pictureFields,
}
const comicFields = {
  id: comicIdSchema,
  kind: kindSchema,
  number: numberSchema,
  title: z.string().max(120),
  cast: castSchema,
  date: dateSchema,
  ...pictureFields,
}

/** 公开读取：页面把它叠加到静态目录上。withdrawn 里的编号不再显示静态目录自带的译文。 */
export const komaOverlaySchema = exactJsonResponse({
  series: komaSeriesSchema,
  updatedAt: z.string().datetime().nullable(),
  translations: z.array(exactJsonResponse(translationFields)),
  comics: z.array(exactJsonResponse(comicFields)),
  withdrawn: z.array(comicIdSchema),
})
export const komaErrorResponseSchema = errorResponseSchema

export const komaSeriesParamsSchema = strictRequestObject({
  series: komaSeriesSchema,
})
export const adminKomaTranslationParamsSchema = strictRequestObject({
  series: komaSeriesSchema,
  comicId: comicIdSchema,
})
export const adminKomaComicParamsSchema = strictRequestObject({
  series: komaSeriesSchema,
  kind: kindSchema,
  number: z
    .string()
    .regex(/^(?:0|[1-9]\d{0,5})$/)
    .transform(Number),
})

/** multipart 里 metadata 字段的 JSON；图片放在 image 字段，只改文字时可以不传。 */
export const adminKomaTranslationMetadataSchema = strictRequestObject({
  kind: kindSchema,
  title: z.string().trim().max(120),
})
export const adminKomaComicMetadataSchema = strictRequestObject({
  title: z.string().trim().max(120),
  cast: castSchema,
  date: dateSchema,
})

/** 后台多看到上传时间，以及原文件的 SHA-256（批量上传用它跳过没变的图）。 */
const adminFields = {
  sourceHash: z.string().regex(/^[0-9a-f]{64}$/),
  updatedAt: z.string().datetime(),
}
export const adminKomaTranslationSchema = exactJsonResponse({
  ...translationFields,
  ...adminFields,
})
export const adminKomaComicSchema = exactJsonResponse({
  ...comicFields,
  ...adminFields,
})
export const adminKomaOverlaySchema = exactJsonResponse({
  series: komaSeriesSchema,
  updatedAt: z.string().datetime().nullable(),
  translations: z.array(adminKomaTranslationSchema),
  comics: z.array(adminKomaComicSchema),
  withdrawn: z.array(comicIdSchema),
})
export const adminKomaTranslationSaveSchema = successEnvelope({
  translation: adminKomaTranslationSchema,
})
export const adminKomaComicSaveSchema = successEnvelope({
  comic: adminKomaComicSchema,
})
export const adminKomaDeleteSchema = successFlagSchema

/**
 * 静态页面自带的目录（data/<企划>.json），由四格漫画的生成脚本写出，后台用它列出有哪些话。
 * 每一话依次是：编号、话数、标题、出场角色序号、日期、类型、连号时的最后一话、日文原题。
 */
export const komaCatalogSchema = z
  .object({
    sheets: z.array(z.unknown()),
    groups: z.array(z.tuple([z.string(), z.string()])),
    kinds: z.record(z.string(), z.string()),
    idols: z.array(
      z.object({ k: z.string(), n: z.string(), j: z.string() }).passthrough()
    ),
    comics: z.array(
      z
        .tuple([
          z.string(),
          z.union([z.number(), z.literal("")]),
          z.string(),
          z.array(z.number()),
          z.string(),
          z.string(),
        ])
        .rest(z.union([z.number(), z.string()]))
    ),
    zh: z
      .record(
        z.string(),
        z.tuple([z.number(), z.number(), z.string(), z.string()])
      )
      .optional(),
  })
  .passthrough()

export type KomaSeries = z.infer<typeof komaSeriesSchema>
export type KomaOverlay = z.infer<typeof komaOverlaySchema>
export type KomaErrorResponse = z.infer<typeof komaErrorResponseSchema>
export type KomaSeriesParams = z.infer<typeof komaSeriesParamsSchema>
export type AdminKomaTranslationParams = z.infer<
  typeof adminKomaTranslationParamsSchema
>
export type AdminKomaComicParams = z.infer<typeof adminKomaComicParamsSchema>
export type AdminKomaTranslationMetadata = z.infer<
  typeof adminKomaTranslationMetadataSchema
>
export type AdminKomaComicMetadata = z.infer<
  typeof adminKomaComicMetadataSchema
>
export type AdminKomaTranslation = z.infer<typeof adminKomaTranslationSchema>
export type AdminKomaComic = z.infer<typeof adminKomaComicSchema>
export type AdminKomaOverlay = z.infer<typeof adminKomaOverlaySchema>
export type AdminKomaTranslationSave = z.infer<
  typeof adminKomaTranslationSaveSchema
>
export type AdminKomaComicSave = z.infer<typeof adminKomaComicSaveSchema>
export type AdminKomaDelete = z.infer<typeof adminKomaDeleteSchema>
export type KomaCatalog = z.infer<typeof komaCatalogSchema>
