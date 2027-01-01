import { z } from "zod"
import {
  errorResponseSchema,
  exactJsonResponse,
  strictRequestObject,
} from "./common.js"

// 偶像个人介绍（/idols）的线格式契约。页面、字段、文本与素材枚举与
// catalog_character_profile_* 表的 CHECK 约束一一对齐；详情响应按独立站
// server.py 的真实字段结构（6 家扁平字段 + 765 小人台词）与 876/961 data.js
// 键树定义，不做 transform/default，保证与后端输出精确一致。

import {
  IDOL_PROFILE_ASSET_TYPES,
  IDOL_PROFILE_DERIVED_FIELD_KEYS,
  IDOL_PROFILE_FIELD_KEYS,
  IDOL_PROFILE_PAGE_CODES,
  IDOL_PROFILE_TEXT_TYPES,
} from "./idol-profiles-runtime.js"

// 纯常量与类型住在 zod-free 的 ./idol-profiles-runtime，这里再导出以保持
// 本入口的既有 API；Zod 枚举只在本文件内由这些常量派生。
export {
  IDOL_PROFILE_ASSET_TYPES,
  IDOL_PROFILE_DERIVED_FIELD_KEYS,
  IDOL_PROFILE_FIELD_DEFINITIONS,
  IDOL_PROFILE_FIELD_KEYS,
  IDOL_PROFILE_PAGE_CODES,
  IDOL_PROFILE_TEXT_TYPES,
} from "./idol-profiles-runtime.js"
export type {
  IdolProfileAssetType,
  IdolProfileDerivedFieldKey,
  IdolProfileDisplayFieldKey,
  IdolProfileFieldDefinition,
  IdolProfileFieldKey,
  IdolProfilePageCode,
  IdolProfileTextType,
} from "./idol-profiles-runtime.js"

export const idolProfilePageCodeSchema = z.enum(IDOL_PROFILE_PAGE_CODES)
export const idolProfileFieldKeySchema = z.enum(IDOL_PROFILE_FIELD_KEYS)
export const idolProfileDisplayFieldKeySchema = z.enum([
  ...IDOL_PROFILE_FIELD_KEYS,
  ...IDOL_PROFILE_DERIVED_FIELD_KEYS,
] as const)
export const idolProfileTextTypeSchema = z.enum(IDOL_PROFILE_TEXT_TYPES)
export const idolProfileAssetTypeSchema = z.enum(IDOL_PROFILE_ASSET_TYPES)

// ---------------------------------------------------------------------------
// 查询与路由参数（请求侧：新契约一律 strict）
// ---------------------------------------------------------------------------

export const idolProfileLookupQuerySchema = strictRequestObject({
  agency: z.string().optional(),
  idol: z.string().optional(),
  key: z.string().optional(),
  catalog_id: z.string().regex(/^[1-9]\d*$/).optional(),
})
export type IdolProfileLookupQuery = z.input<typeof idolProfileLookupQuerySchema>

export const idolProfileDetailQuerySchema = strictRequestObject({
  id: z.string().optional(),
})
export type IdolProfileDetailQuery = z.input<typeof idolProfileDetailQuerySchema>

export const idolProfilePageParamSchema = strictRequestObject({
  page: idolProfilePageCodeSchema,
})
export type IdolProfilePageParam = z.input<typeof idolProfilePageParamSchema>

/** 独立站错误体：{ error: string }，与共享 errorResponseSchema 一致。 */
export const idolProfileErrorResponseSchema = errorResponseSchema

// ---------------------------------------------------------------------------
// 响应共享原子
// ---------------------------------------------------------------------------

const nullableText = z.string().nullable()
const optionalNullableText = nullableText.optional()

const localizedTextSchema = exactJsonResponse({
  jp: z.string(),
  cn: z.string(),
})

export const idolProfileStoryLinkSchema = exactJsonResponse({
  label: z.string(),
  url: z.string(),
})

/** 主站接入保留字段：catalog 外键与名片墙链接。 */
const integrationShape = {
  key: z.string(),
  project_code: z.string(),
  catalog_id: z.number().int().positive().nullable(),
  namecard_url: z.string(),
}

/** 详情页通用链接与主站接入字段（attach_detail_links 的输出）。 */
const detailLinkShape = {
  story_url: z.string(),
  home_story_url: z.string(),
  info_home_url: z.string(),
  ...integrationShape,
}

/** 6 家企划与 765 的扁平字段：每个键配 `_cn` 译文，全部可选。 */
const flatProfileShape = {
  age: optionalNullableText,
  age_cn: optionalNullableText,
  birthday: optionalNullableText,
  birthday_cn: optionalNullableText,
  birthday_month: optionalNullableText,
  birthday_month_cn: optionalNullableText,
  birthplace: optionalNullableText,
  birthplace_cn: optionalNullableText,
  blood_type: optionalNullableText,
  blood_type_cn: optionalNullableText,
  dominant_hand: optionalNullableText,
  dominant_hand_cn: optionalNullableText,
  favorite: optionalNullableText,
  favorite_cn: optionalNullableText,
  height: optionalNullableText,
  height_cn: optionalNullableText,
  hobbies: optionalNullableText,
  hobbies_cn: optionalNullableText,
  hobby: optionalNullableText,
  hobby_cn: optionalNullableText,
  official_note: optionalNullableText,
  official_note_cn: optionalNullableText,
  skill: optionalNullableText,
  skill_cn: optionalNullableText,
  talents: optionalNullableText,
  talents_cn: optionalNullableText,
  three_sizes: optionalNullableText,
  three_sizes_cn: optionalNullableText,
  weight: optionalNullableText,
  weight_cn: optionalNullableText,
  zodiac: optionalNullableText,
  zodiac_cn: optionalNullableText,
}

/** vα-liv 的扁平字段只输出单一语言值（优先中文）。 */
const plainProfileShape = {
  age: optionalNullableText,
  birthday: optionalNullableText,
  birthday_month: optionalNullableText,
  birthplace: optionalNullableText,
  blood_type: optionalNullableText,
  dominant_hand: optionalNullableText,
  favorite: optionalNullableText,
  height: optionalNullableText,
  hobbies: optionalNullableText,
  hobby: optionalNullableText,
  official_note: optionalNullableText,
  skill: optionalNullableText,
  talents: optionalNullableText,
  three_sizes: optionalNullableText,
  weight: optionalNullableText,
  zodiac: optionalNullableText,
}

/** idols 表整行（base_idol 的 SELECT * 输出，sc / sdm / va 直接展开）。 */
const idolRowShape = {
  franchise_id: z.string(),
  idol_id: z.string(),
  sort_order: z.number().int(),
  official_id: z.number().int().nullable(),
  name: z.string(),
  name_cn: nullableText,
  name_read: nullableText,
  name_romaji: nullableText,
  cv: nullableText,
  cv_cn: nullableText,
  color: nullableText,
  accent_color: nullableText,
  profile_color: nullableText,
  name_outline: z.number().int(),
  category: nullableText,
  category_cn: nullableText,
}

const indexedImageShape = exactJsonResponse({
  index: z.string(),
  path: z.string(),
})

// ---------------------------------------------------------------------------
// 详情响应：6 家原有企划（server.py 扁平结构）
// ---------------------------------------------------------------------------

export const idolProfileCgDetailSchema = exactJsonResponse({
  idol_id: z.string(),
  idol_number: z.number().int(),
  name_jpn: z.string(),
  name_read: nullableText,
  name_cn: nullableText,
  cv: nullableText,
  cv_cn: nullableText,
  type: nullableText,
  theme_color: nullableText,
  accent_color: nullableText,
  ...flatProfileShape,
  catch_text: nullableText,
  catch_text_cn: nullableText,
  about: nullableText,
  about_cn: nullableText,
  image_thumb: z.string(),
  image_main: z.string(),
  image_full: z.string(),
  image_sd: z.string(),
  image_3d: z.string(),
  image_sign: z.string(),
  image_cards: z.array(z.string()),
  moegirl_url: z.string(),
  extra_story_links: z.array(idolProfileStoryLinkSchema),
  ...detailLinkShape,
})

const mlDetailShape = {
  idol_id: z.string(),
  idol_number: z.number().int(),
  attribute: nullableText,
  name_jpn: z.string(),
  name_read: nullableText,
  name_romaji: nullableText,
  name_cn: nullableText,
  cv: nullableText,
  cv_cn: nullableText,
  color: nullableText,
  ...flatProfileShape,
  copytext: nullableText,
  copytext_cn: nullableText,
  serif: nullableText,
  serif_cn: nullableText,
  image_main: z.string(),
  image_cards: z.array(z.string()),
  image_comic: z.string(),
  has_comic: z.boolean(),
  profile: z.array(
    exactJsonResponse({
      key: z.string(),
      val: nullableText,
      val_cn: nullableText,
    }),
  ),
  moegirl_url: z.string(),
  home_profile_url: z.string(),
  ...detailLinkShape,
}

export const idolProfileMlDetailSchema = exactJsonResponse(mlDetailShape)

/** 765 本家：ml 记录加本家配色、编号与小人台词（chibi_lines 由 765 前端表迁入）。 */
export const idolProfileHome765DetailSchema = exactJsonResponse({
  ...mlDetailShape,
  color_765: z.string(),
  number_765: z.number().int().positive(),
  ml_detail_url: z.string(),
  chibi_lines: z.array(exactJsonResponse({ jp: nullableText, cn: nullableText })),
})

export const idolProfileScDetailSchema = exactJsonResponse({
  ...idolRowShape,
  name_jp: z.string(),
  cv_jp: nullableText,
  idol_color: nullableText,
  official_sign_image: z.string(),
  official_main_images: z.array(indexedImageShape),
  official_main_pc_images: z.array(indexedImageShape),
  official_bg_images: z.array(indexedImageShape),
  official_cards: z.array(
    exactJsonResponse({
      index: z.string(),
      path: z.string(),
      label: z.string(),
      label_cn: z.string(),
    }),
  ),
  extra: exactJsonResponse({}),
  ...flatProfileShape,
  catchphrase: nullableText,
  catchphrase_cn: nullableText,
  introduction: nullableText,
  introduction_cn: nullableText,
  moegirl_url: z.string(),
  ...detailLinkShape,
})

export const idolProfileGkDetailSchema = exactJsonResponse({
  id: z.string(),
  sort_order: z.number().int(),
  color: nullableText,
  name: z.string(),
  name_cn: nullableText,
  eng: nullableText,
  cv: nullableText,
  cv_cn: nullableText,
  thumb_path: z.string(),
  bg_path: z.string(),
  default_path: z.string(),
  text: exactJsonResponse({ jp: nullableText, cn: nullableText }),
  line: z.array(exactJsonResponse({ jp: nullableText, cn: nullableText })),
  profile: z.array(
    exactJsonResponse({
      label: z.string(),
      value: nullableText,
      value_jp: nullableText,
    }),
  ),
  moegirl_url: z.string(),
  ...detailLinkShape,
})

export const idolProfileSdmDetailSchema = exactJsonResponse({
  ...idolRowShape,
  idol_type: nullableText,
  idol_type_cn: nullableText,
  yomigana: nullableText,
  image_up: z.string(),
  image_mobile: z.string(),
  image_full: z.string(),
  image_thumb: z.string(),
  image_name: z.string(),
  extra: exactJsonResponse({}),
  ...flatProfileShape,
  catchphrase: nullableText,
  catchphrase_cn: nullableText,
  introduction: nullableText,
  introduction_cn: nullableText,
  moegirl_url: z.string(),
  ...detailLinkShape,
})

export const idolProfileVaDetailSchema = exactJsonResponse({
  ...idolRowShape,
  theme_color: nullableText,
  ...plainProfileShape,
  catchphrase: nullableText,
  catchphrase_cn: nullableText,
  introduction: nullableText,
  introduction_cn: nullableText,
  profile_background: z.string(),
  x_url: z.string(),
  youtube_url: z.string(),
  moegirl_url: z.string(),
  costumes: z.array(
    exactJsonResponse({
      idol_id: z.string(),
      sort_order: z.number().int(),
      costume_id: z.string(),
      label: nullableText,
      label_cn: nullableText,
      image_path: z.string(),
      thumb_path: z.string(),
    }),
  ),
  hashtags: z.array(
    exactJsonResponse({
      idol_id: z.string(),
      sort_order: z.number().int(),
      label: nullableText,
      label_cn: nullableText,
      value: nullableText,
      value_cn: nullableText,
    }),
  ),
  self_reviews: z.array(
    exactJsonResponse({
      idol_id: z.string(),
      sort_order: z.number().int(),
      label: nullableText,
      label_cn: nullableText,
      value: nullableText,
      value_cn: nullableText,
    }),
  ),
  statements: z.array(
    exactJsonResponse({
      idol_id: z.string(),
      sort_order: z.number().int(),
      statement_id: z.string(),
      title: nullableText,
      title_cn: nullableText,
      body: nullableText,
      body_cn: nullableText,
    }),
  ),
  ...detailLinkShape,
})

// ---------------------------------------------------------------------------
// 详情响应：876 DS / 961 星耀季节（data.js 对象键树）
// ---------------------------------------------------------------------------

/** 展示用字段条目：key 对应 IDOL_PROFILE_FIELD_DEFINITIONS，label 为双语标签。 */
const staticProfileItemSchema = exactJsonResponse({
  key: idolProfileDisplayFieldKeySchema,
  label: localizedTextSchema,
  value: localizedTextSchema,
})

export const idolProfileDs876DetailSchema = exactJsonResponse({
  idol_id: z.enum(["ai", "eri", "ryo"]),
  order: z.number().int().positive(),
  name: localizedTextSchema,
  read: z.string(),
  romaji: z.string(),
  cv: localizedTextSchema,
  color: z.string(),
  appeal: localizedTextSchema,
  quote: localizedTextSchema,
  profile: z.array(staticProfileItemSchema),
  birthday: z.tuple([z.number().int().positive(), z.number().int().positive()]),
  top_screen: z.string(),
  shots: z.number().int().nonnegative(),
  blog_url: z.string().optional(),
  moegirl_url: z.string(),
  later: exactJsonResponse({
    sdm_id: z.string(),
    images: z.array(z.string()),
    quote: localizedTextSchema,
  }).nullable(),
  ...detailLinkShape,
})

export const idolProfileDs961DetailSchema = exactJsonResponse({
  idol_id: z.enum(["leon", "shika", "aya", "kohaku"]),
  order: z.number().int().positive(),
  name: localizedTextSchema,
  read: z.string(),
  romaji: z.string(),
  birthday: z
    .tuple([z.number().int().positive(), z.number().int().positive()])
    .nullable(),
  appearances: z.array(
    exactJsonResponse({
      year: z.string(),
      title: localizedTextSchema,
      note: localizedTextSchema,
    }),
  ),
  cv: localizedTextSchema,
  color: z.string(),
  unit: z.string(),
  affiliation: z.enum(["961", "starlit"]),
  quote: localizedTextSchema,
  intro: localizedTextSchema.nullable(),
  profile: z.array(staticProfileItemSchema),
  moegirl_url: z.string(),
  visual: exactJsonResponse({
    src: z.string(),
    jp: z.string(),
    cn: z.string(),
  }),
  extra_story_links: z.array(idolProfileStoryLinkSchema),
  ...detailLinkShape,
})

export type IdolProfileCgDetail = z.infer<typeof idolProfileCgDetailSchema>
export type IdolProfileMlDetail = z.infer<typeof idolProfileMlDetailSchema>
export type IdolProfileHome765Detail = z.infer<typeof idolProfileHome765DetailSchema>
export type IdolProfileScDetail = z.infer<typeof idolProfileScDetailSchema>
export type IdolProfileGkDetail = z.infer<typeof idolProfileGkDetailSchema>
export type IdolProfileSdmDetail = z.infer<typeof idolProfileSdmDetailSchema>
export type IdolProfileVaDetail = z.infer<typeof idolProfileVaDetailSchema>
export type IdolProfileDs876Detail = z.infer<typeof idolProfileDs876DetailSchema>
export type IdolProfileDs961Detail = z.infer<typeof idolProfileDs961DetailSchema>

/** GET /idols/:page/api/idol：按页面分派的详情响应。 */
export const idolProfileDetailResponseSchema = z.union([
  idolProfileCgDetailSchema,
  idolProfileMlDetailSchema,
  idolProfileHome765DetailSchema,
  idolProfileScDetailSchema,
  idolProfileGkDetailSchema,
  idolProfileSdmDetailSchema,
  idolProfileVaDetailSchema,
  idolProfileDs876DetailSchema,
  idolProfileDs961DetailSchema,
])
export type IdolProfileDetailResponse = z.infer<typeof idolProfileDetailResponseSchema>

// ---------------------------------------------------------------------------
// 列表与登记（GET /idols/api/idols、GET /idols/api/registry）
// ---------------------------------------------------------------------------

export const idolProfileFranchiseSchema = exactJsonResponse({
  franchise_id: z.string(),
  sort_order: z.number().int().nonnegative(),
  name: z.string(),
  name_cn: z.string(),
  short_name: z.string(),
  color: z.string(),
  detail_path: z.string(),
})

export const idolProfileIndexItemSchema = exactJsonResponse({
  franchise_id: z.string(),
  idol_id: z.string(),
  name: z.string(),
  name_cn: nullableText,
  name_read: nullableText,
  name_romaji: nullableText,
  cv: nullableText,
  cv_cn: nullableText,
  color: z.string(),
  group_label: z.string(),
  category_cn: nullableText,
  birthday: z.string(),
  birth_month: z.number().int().min(1).max(12).nullable(),
  birth_day: z.number().int().min(1).max(31).nullable(),
  avatar_url: z.string(),
  thumb: z.string(),
  excerpt_cn: z.string(),
  detail_url: z.string(),
  story_url: z.string(),
  home_story_url: z.string(),
  extra_story_links: z.array(idolProfileStoryLinkSchema),
  ...integrationShape,
})

export const idolProfileListResponseSchema = exactJsonResponse({
  info_home_url: z.string(),
  story_base_url: z.string(),
  franchises: z.array(idolProfileFranchiseSchema),
  idols: z.array(idolProfileIndexItemSchema),
})

export const idolProfileRegistryEntrySchema = exactJsonResponse({
  key: z.string(),
  page: idolProfilePageCodeSchema,
  idol_id: z.string(),
  name: z.string(),
  name_cn: nullableText,
  project_code: z.string(),
  detail_url: z.string(),
  story_url: z.string(),
  home_story_url: z.string(),
  extra_story_links: z.array(idolProfileStoryLinkSchema),
  info_home_url: z.string(),
  catalog_id: z.number().int().positive().nullable(),
  namecard_url: z.string(),
})

/** `/api/registry` 无参返回 { profiles }；带 `key` 参数时直接返回单条登记。 */
export const idolProfileRegistryResponseSchema = z.union([
  exactJsonResponse({ profiles: z.array(idolProfileRegistryEntrySchema) }),
  idolProfileRegistryEntrySchema,
])

export type IdolProfileIndexItem = z.infer<typeof idolProfileIndexItemSchema>
export type IdolProfileListResponse = z.infer<typeof idolProfileListResponseSchema>
export type IdolProfileRegistryEntry = z.infer<typeof idolProfileRegistryEntrySchema>
export type IdolProfileRegistryResponse = z.infer<typeof idolProfileRegistryResponseSchema>
