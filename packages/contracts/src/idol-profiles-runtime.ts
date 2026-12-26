/**
 * 偶像个人介绍（/idols）的纯常量与类型，不依赖 Zod。
 *
 * API 的 domain / repository / runtime 只能使用这里的值与类型；Zod 契约在
 * `./idol-profiles` 中，仅用于 HTTP 请求校验边界与线格式断言。
 * 两个入口共用这里的定义，避免字段白名单与展示标签出现双份维护。
 */

/** 9 个企划页面代码：6 家原有企划 + 765 本家 / 876 DS / 961 星耀季节。 */
export const IDOL_PROFILE_PAGE_CODES = [
  "cg",
  "ml",
  "sc",
  "gk",
  "sdm",
  "va",
  "765",
  "876",
  "961",
] as const
export type IdolProfilePageCode = (typeof IDOL_PROFILE_PAGE_CODES)[number]

/** 入库的语义字段键（不含生日；生日从主库 catalog 派生）。 */
export const IDOL_PROFILE_FIELD_KEYS = [
  "age",
  "birthplace",
  "blood_type",
  "dominant_hand",
  "favorite",
  "height",
  "hobbies",
  "hobby",
  "official_note",
  "skill",
  "talents",
  "three_sizes",
  "weight",
  "zodiac",
] as const
export type IdolProfileFieldKey = (typeof IDOL_PROFILE_FIELD_KEYS)[number]

/** 仅用于展示的派生字段键：值来自主库生日，不写入 facts 表。 */
export const IDOL_PROFILE_DERIVED_FIELD_KEYS = ["birthday", "birthday_month"] as const
export type IdolProfileDerivedFieldKey = (typeof IDOL_PROFILE_DERIVED_FIELD_KEYS)[number]

/** 展示字段键：入库字段与派生字段的并集，供详情响应中的 profile 条目使用。 */
export type IdolProfileDisplayFieldKey = IdolProfileFieldKey | IdolProfileDerivedFieldKey

/** 文本类型：与 catalog_character_profile_texts.text_type 的 CHECK 对齐。 */
export const IDOL_PROFILE_TEXT_TYPES = [
  "catchphrase",
  "chibi_line",
  "copytext",
  "description",
  "hashtag",
  "introduction",
  "line",
  "self_review",
  "serif",
  "statement",
] as const
export type IdolProfileTextType = (typeof IDOL_PROFILE_TEXT_TYPES)[number]

/** 素材类型：与 catalog_character_profile_assets.asset_type 的 CHECK 对齐。 */
export const IDOL_PROFILE_ASSET_TYPES = [
  "3d",
  "anime",
  "background",
  "card",
  "card_cn",
  "chibi",
  "comic",
  "costume",
  "costume_thumb",
  "default",
  "ds_scene",
  "full",
  "icon",
  "letter",
  "main",
  "mobile",
  "name",
  "offer",
  "official_bg",
  "official_card",
  "official_main",
  "official_main_pc",
  "official_sign",
  "photo",
  "portrait",
  "room",
  "room_night",
  "sd",
  "sidem_later",
  "sign",
  "thumb",
  "up",
  "visual",
] as const
export type IdolProfileAssetType = (typeof IDOL_PROFILE_ASSET_TYPES)[number]

export type IdolProfileFieldDefinition = {
  readonly key: IdolProfileDisplayFieldKey
  readonly sortOrder: number
  /** 日文展示标签。 */
  readonly label: string
  /** 中文展示标签。 */
  readonly labelCn: string
}

/**
 * 各企划的字段展示标签与排序，替代原 profile_fields 表。
 * 6 家企划的标签与顺序来自独立站 seed.pg.sql；gk 的 field_0~10 已映射为语义键；
 * 876 / 961 的中文标签取自各自 data.js。
 */
export const IDOL_PROFILE_FIELD_DEFINITIONS = {
  cg: [
    { key: "age", sortOrder: 1, label: "年齢", labelCn: "年龄" },
    { key: "birthday", sortOrder: 2, label: "誕生日", labelCn: "生日" },
    { key: "birthday_month", sortOrder: 3, label: "誕生月", labelCn: "生日月份" },
    { key: "blood_type", sortOrder: 4, label: "血液型", labelCn: "血型" },
    { key: "zodiac", sortOrder: 5, label: "星座", labelCn: "星座" },
    { key: "dominant_hand", sortOrder: 6, label: "利き手", labelCn: "惯用手" },
    { key: "height", sortOrder: 7, label: "身長", labelCn: "身高" },
    { key: "weight", sortOrder: 8, label: "体重", labelCn: "体重" },
    { key: "three_sizes", sortOrder: 9, label: "スリーサイズ", labelCn: "三围" },
    { key: "birthplace", sortOrder: 10, label: "出身地", labelCn: "出生地" },
    { key: "hobby", sortOrder: 11, label: "趣味", labelCn: "爱好" },
  ],
  ml: [
    { key: "age", sortOrder: 1, label: "年齢", labelCn: "年龄" },
    { key: "birthday", sortOrder: 2, label: "誕生日", labelCn: "生日" },
    { key: "blood_type", sortOrder: 3, label: "血液型", labelCn: "血型" },
    { key: "zodiac", sortOrder: 4, label: "星座", labelCn: "星座" },
    { key: "dominant_hand", sortOrder: 5, label: "利き手", labelCn: "惯用手" },
    { key: "height", sortOrder: 6, label: "身長", labelCn: "身高" },
    { key: "weight", sortOrder: 7, label: "体重", labelCn: "体重" },
    { key: "three_sizes", sortOrder: 8, label: "スリーサイズ", labelCn: "三围" },
    { key: "birthplace", sortOrder: 9, label: "出身地", labelCn: "出生地" },
    { key: "hobby", sortOrder: 10, label: "趣味", labelCn: "爱好" },
    { key: "skill", sortOrder: 11, label: "特技", labelCn: "特长" },
    { key: "favorite", sortOrder: 12, label: "好きなもの", labelCn: "喜欢的东西" },
  ],
  sc: [
    { key: "age", sortOrder: 1, label: "年齢", labelCn: "年龄" },
    { key: "birthday", sortOrder: 2, label: "誕生日", labelCn: "生日" },
    { key: "zodiac", sortOrder: 3, label: "星座", labelCn: "星座" },
    { key: "blood_type", sortOrder: 4, label: "血液型", labelCn: "血型" },
    { key: "height", sortOrder: 5, label: "身長", labelCn: "身高" },
    { key: "weight", sortOrder: 6, label: "体重", labelCn: "体重" },
    { key: "birthplace", sortOrder: 7, label: "出身地", labelCn: "出生地" },
  ],
  gk: [
    { key: "age", sortOrder: 0, label: "年齢", labelCn: "年龄" },
    { key: "blood_type", sortOrder: 1, label: "血液型", labelCn: "血型" },
    { key: "birthday", sortOrder: 2, label: "誕生日", labelCn: "生日" },
    { key: "zodiac", sortOrder: 3, label: "星座", labelCn: "星座" },
    { key: "height", sortOrder: 4, label: "身長", labelCn: "身高" },
    { key: "weight", sortOrder: 5, label: "体重", labelCn: "体重" },
    { key: "three_sizes", sortOrder: 6, label: "スリーサイズ", labelCn: "三围" },
    { key: "dominant_hand", sortOrder: 7, label: "利き手", labelCn: "惯用手" },
    { key: "birthplace", sortOrder: 8, label: "出身地", labelCn: "出生地" },
    { key: "hobby", sortOrder: 9, label: "趣味", labelCn: "兴趣" },
    { key: "skill", sortOrder: 10, label: "特技", labelCn: "特长" },
  ],
  sdm: [
    { key: "age", sortOrder: 1, label: "年齢", labelCn: "年龄" },
    { key: "birthday", sortOrder: 2, label: "誕生日", labelCn: "生日" },
    { key: "zodiac", sortOrder: 3, label: "星座", labelCn: "星座" },
    { key: "blood_type", sortOrder: 4, label: "血液型", labelCn: "血型" },
    { key: "height", sortOrder: 5, label: "身長", labelCn: "身高" },
    { key: "weight", sortOrder: 6, label: "体重", labelCn: "体重" },
    { key: "birthplace", sortOrder: 7, label: "出身地", labelCn: "出生地" },
    { key: "hobby", sortOrder: 8, label: "趣味", labelCn: "爱好" },
    { key: "skill", sortOrder: 9, label: "特技", labelCn: "特长" },
  ],
  va: [
    { key: "birthday", sortOrder: 1, label: "誕生日", labelCn: "生日" },
    { key: "height", sortOrder: 2, label: "身長", labelCn: "身高" },
    { key: "blood_type", sortOrder: 3, label: "血液型", labelCn: "血型" },
    { key: "zodiac", sortOrder: 4, label: "星座", labelCn: "星座" },
    { key: "birthplace", sortOrder: 5, label: "出身地", labelCn: "出生地" },
    { key: "hobbies", sortOrder: 6, label: "趣味", labelCn: "兴趣" },
    { key: "talents", sortOrder: 7, label: "特技", labelCn: "特长" },
  ],
  // 765 本家与 ml 共用同一套 Million Live! 字段。
  "765": [
    { key: "age", sortOrder: 1, label: "年齢", labelCn: "年龄" },
    { key: "birthday", sortOrder: 2, label: "誕生日", labelCn: "生日" },
    { key: "blood_type", sortOrder: 3, label: "血液型", labelCn: "血型" },
    { key: "zodiac", sortOrder: 4, label: "星座", labelCn: "星座" },
    { key: "dominant_hand", sortOrder: 5, label: "利き手", labelCn: "惯用手" },
    { key: "height", sortOrder: 6, label: "身長", labelCn: "身高" },
    { key: "weight", sortOrder: 7, label: "体重", labelCn: "体重" },
    { key: "three_sizes", sortOrder: 8, label: "スリーサイズ", labelCn: "三围" },
    { key: "birthplace", sortOrder: 9, label: "出身地", labelCn: "出生地" },
    { key: "hobby", sortOrder: 10, label: "趣味", labelCn: "爱好" },
    { key: "skill", sortOrder: 11, label: "特技", labelCn: "特长" },
    { key: "favorite", sortOrder: 12, label: "好きなもの", labelCn: "喜欢的东西" },
  ],
  "876": [
    { key: "age", sortOrder: 1, label: "年齢", labelCn: "年龄" },
    { key: "height", sortOrder: 2, label: "身長", labelCn: "身高" },
    { key: "weight", sortOrder: 3, label: "体重", labelCn: "体重" },
    { key: "birthday", sortOrder: 4, label: "誕生日", labelCn: "生日" },
    { key: "zodiac", sortOrder: 5, label: "星座", labelCn: "星座" },
    { key: "blood_type", sortOrder: 6, label: "血液型", labelCn: "血型" },
    { key: "three_sizes", sortOrder: 7, label: "スリーサイズ", labelCn: "三围" },
    { key: "birthplace", sortOrder: 8, label: "出身地", labelCn: "出身地" },
    { key: "hobby", sortOrder: 9, label: "趣味", labelCn: "兴趣" },
  ],
  "961": [
    { key: "age", sortOrder: 1, label: "年齢", labelCn: "年龄" },
    { key: "blood_type", sortOrder: 2, label: "血液型", labelCn: "血型" },
    { key: "birthday", sortOrder: 3, label: "誕生日", labelCn: "生日" },
    { key: "zodiac", sortOrder: 4, label: "星座", labelCn: "星座" },
    { key: "height", sortOrder: 5, label: "身長", labelCn: "身高" },
    { key: "weight", sortOrder: 6, label: "体重", labelCn: "体重" },
    { key: "three_sizes", sortOrder: 7, label: "スリーサイズ", labelCn: "三围" },
    { key: "birthplace", sortOrder: 8, label: "出身地", labelCn: "出身地" },
    { key: "dominant_hand", sortOrder: 9, label: "利き手", labelCn: "惯用手" },
    { key: "hobby", sortOrder: 10, label: "趣味", labelCn: "爱好" },
    { key: "skill", sortOrder: 11, label: "特技", labelCn: "特长" },
    { key: "favorite", sortOrder: 12, label: "好きなもの", labelCn: "喜欢的东西" },
    { key: "official_note", sortOrder: 13, label: "公式資料", labelCn: "官方资料" },
  ],
} as const satisfies Record<IdolProfilePageCode, readonly IdolProfileFieldDefinition[]>
