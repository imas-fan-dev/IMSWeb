import {
  NAMECARD_EXCHANGE_CARD_LIMIT,
  NAMECARD_EXCHANGE_PENDING_TTL_MS,
  NAMECARD_PROFILE_GROUP_LIMIT,
  NAMECARD_SCAN_TOKEN_TTL_MS,
} from "./namecards-runtime.js"

import { z } from "zod"
import { cardPageSchema } from "./fudaba/index.js"
import {
  namecardTagFilterNamesSchema,
  namecardTagListSchema,
} from "./namecard-tags.js"
import {
  backofficeProtectedHttpErrorSchema,
  exactJsonError,
  exactJsonResponse,
  legacyStripRequestObject,
  numberedPageInfoSchema,
  strictRequestObject,
  successEnvelope,
} from "./common.js"
import {
  NAMECARD_FAVORITE_CHARACTER_LIMIT,
  fudabaCardFieldsRequestSchema,
  namecardCreditSchema,
  namecardReactionEmojiSchema,
  readonlyCardContentFields,
  readonlyCardContentFieldsSchema,
  type NamecardCredit,
} from "./fudaba/index.js"
import {
  NAMECARD_MIDDLE_IMAGE_LIMIT,
  NAMECARD_SERIES_LIMIT,
} from "./fudaba/namecard-runtime.js"

export const cardIdSchema = z.number().int().positive()

export const namecardFavoriteCharacterSchema = z
  .object({
    id: z.number().int().positive(),
    name: z.string().min(1),
    seriesCode: z.string().min(1),
  })
  .strict()

export const namecardMetadataSchema = {
  seriesCode: z.string().min(1).nullable(),
  favoriteCharacters: z
    .array(namecardFavoriteCharacterSchema)
    .max(NAMECARD_FAVORITE_CHARACTER_LIMIT),
  claimStatus: z.enum(["unclaimed", "pending", "claimed"]),
  viewerClaimState: z
    .enum(["pending", "approving", "approved", "rejected", "cancelled"])
    .nullable(),
  /** The claimant's account name, shown on the wall badge. */
  claimerName: z.string().min(1).nullable(),
  /** Where that name links to; null for the legacy rows with no account. */
  claimerUid: z.number().int().positive().nullable(),
  /** Someone's supplement is waiting for review, so nobody else may submit. */
  supplementPending: z.boolean(),
}

/**
 * The public wall reads the same `fudaba_cards` rows the editor writes, so the
 * detail view can show the lifecycle fields without a second request. Every
 * optional text field is null when the producer left it empty.
 */
export const namecardPublicDetailSchema = {
  ...readonlyCardContentFields,
  /** Fudaba row id, used to deep-link the owner editor. */
  cardId: z.string().min(1),
  cardNumber: z.number().int().positive(),
  revision: z.number().int().nonnegative(),
  /** 墙上详情按上限截断企划，评审 diff 则保留全部。 */
  seriesCodes: z.array(z.string().min(1)).max(NAMECARD_SERIES_LIMIT),
  accent: z.string().min(1).nullable(),
  /** True when the signed-in viewer owns the row; drives the edit action. */
  canEdit: z.boolean(),
  /** False keeps the claim/complete actions visible on the detail dialog. */
  hasOwner: z.boolean(),
  /**
   * 标签即时生效、不进审核载荷；旧客户端不读这个字段，所以先 optional。
   */
  tags: namecardTagListSchema.optional(),
}

/**
 * One side of the review diff: the published copy next to the submitted one.
 * Images are ordered front, back, then the middle pages.
 */
export const namecardDiffSideSchema = readonlyCardContentFieldsSchema
  .extend({
    visible: z.boolean(),
    /** 与墙上详情同源：提交侧本来就按上限收，响应侧一并对齐。 */
    seriesCodes: z.array(z.string().min(1)).max(NAMECARD_SERIES_LIMIT),
    favoriteCharacters: z
      .array(namecardFavoriteCharacterSchema)
      .max(NAMECARD_FAVORITE_CHARACTER_LIMIT),
    /** 统一布局的页面（后台作用域），正/反/中间由顺序推导。 */
    pages: z.array(cardPageSchema).optional(),
  })
  .strict()

/** The lifecycle column, verbatim; `status` above stays in the legacy
 * vocabulary the review badges read. */
export const namecardLifecycleStatusSchema = z.enum([
  "draft",
  "pending",
  "approving",
  "published",
  "hidden",
  "rejected",
  "withdrawn",
  "locked",
])

export const namecardReviewStatusSchema = z.enum([
  "pending",
  "rejected",
  "locked",
])

/**
 * Addresses one page of the live artwork: `#0` is the front, `#n-1` the back.
 * The admin console may reorder or drop pages but never adds new artwork.
 */
export const namecardMediaSlotTokenSchema = z.string().regex(/^#\d{1,2}$/)

export const adminNamecardDiffSchema = exactJsonResponse({
  id: cardIdSchema,
  status: z.string(),
  publicationStatus: namecardLifecycleStatusSchema,
  reviewStatus: namecardReviewStatusSchema.nullable(),
  revision: z.number().int().nonnegative(),
  /** The account the card belongs to; null for an unclaimed row. */
  ownerAccountId: z.string().min(1).nullable(),
  /** 公开主页地址使用 uid；它和 account id 都指向同一个帐号。 */
  ownerUid: z.number().int().positive().nullable(),
  ownerDisplayName: z.string().min(1).nullable(),
  lockReason: z.string().min(1).nullable(),
  reviewReason: z.string().min(1).nullable(),
  live: namecardDiffSideSchema,
  /** The revision waiting for review; null when nothing is queued. */
  pending: namecardDiffSideSchema.nullable(),
  /**
   * 标签不进 live/pending 对比（即时生效），管理窗需要单独展示当前标签。
   */
  tags: namecardTagListSchema.optional(),
})

export const namecardSchema = exactJsonResponse({
  id: cardIdSchema,
  /** 统一布局的页面：正面在前、背面在后，中间页按顺序排在中间。 */
  pages: z.array(cardPageSchema).optional(),
  /**
   * 正面 + 中间页 + 背面（即 `pages` 的长度），与后台同一套算法。
   * 页面行没读到的入口整份省略，读取侧按「只有正面」处理。
   */
  pageCount: z.number().int().positive().optional(),
  /**
   * 登录浏览者的名片册里是否已有这张卡（不看 `hidden_at`，与交换系统的
   * `already-owned` 同口径）。未登录浏览、或读取侧没查时整个字段省略。
   */
  collected: z.boolean().optional(),
  ...namecardMetadataSchema,
  ...namecardPublicDetailSchema,
  status: z.string().optional(),
  created_at: z.string().nullable().optional(),
})

/** 公开主页按属主布局展示的分组；没有布局时整个字段省略。 */
export const namecardPageGroupSchema = exactJsonResponse({
  title: z.string().min(1),
  cardNumbers: z.array(cardIdSchema),
})

export const namecardPageSchema = exactJsonResponse({
  list: z.array(namecardSchema),
  total: z.number().int().nonnegative(),
  totalPage: z.number().int().nonnegative(),
  /** 公开主页：属主配置的分组（只含仍有公开卡片的分组）。 */
  groups: z.array(namecardPageGroupSchema).optional(),
})

/** One platform handle as the profile page renders it. */
export const platformAccountLinkSchema = exactJsonResponse({
  kindId: z.string().min(1),
  name: z.string().min(1),
  group: z.enum(["game", "social", "showcase", "game-platform", "link"]),
  value: z.string().min(1),
  /** An optional display name that replaces the platform name on the badge. */
  username: z.string().min(1).nullable(),
  /** Null for id-only platforms, which show a copy button instead of a link. */
  url: z.string().min(1).nullable(),
  color: z.string().min(1).nullable(),
  icon: z.string().min(1).nullable(),
  /** The mark uploaded in the backoffice, when there is one. */
  iconUrl: z.string().nullable(),
})

export type PlatformAccountLink = z.infer<typeof platformAccountLinkSchema>

/** Someone's public page: the profile half, then their own wall cards. */
export const publicProfileSchema = exactJsonResponse({
  accountId: z.string().min(1),
  /** Short, permanent handle: /user/<uid>. */
  uid: z.number().int().positive(),
  /** Vanity path segment the owner picked, when they picked one. */
  pageSlug: z.string().min(1).nullable(),
  displayName: z.string().min(1),
  avatarUrl: z.string().min(1).nullable(),
  homeCity: z.string().min(1).nullable(),
  bio: z.string(),
  accounts: z.array(platformAccountLinkSchema),
})

export const reactionSchema = z.record(z.string(), z.number().int().nonnegative())

export type Namecard = z.infer<typeof namecardSchema>
export type NamecardPage = z.infer<typeof namecardPageSchema>
export type PublicProfile = z.infer<typeof publicProfileSchema>

/** 深链与随机补充需要按编号取单张公开名片，列表分页拿不到当前页以外的卡。 */
export const publicNamecardResponseSchema = exactJsonResponse({
  card: namecardSchema.nullable(),
})

export type PublicNamecardResponse = z.infer<
  typeof publicNamecardResponseSchema
>

/** 公开主页只有「有」和「没有」两种结果，没有更多错误码。 */
export const publicProfileErrorSchema = exactJsonError({
  success: z.literal(false),
  code: z.literal("PUBLIC_PROFILE_UNAVAILABLE"),
})

export type PublicProfileError = z.infer<typeof publicProfileErrorSchema>
export type NamecardReactions = z.infer<typeof reactionSchema>

export const adminNamecardSchema = exactJsonResponse({
  id: z.number().int().positive(),
  status: z.string(),
  revision: z.number().int().nonnegative(),
  producerName: z.string().nullable(),
  /** 制作人名读法：排序辅助，只有填写过的名片才带值。 */
  producerReading: z.string().min(1).max(80).nullable(),
  origin: z.string().min(1),
  /** 绑定注册账号的 ID；游客投稿为 null。 */
  ownerAccountId: z.string().min(1).nullable(),
  /** 公开主页地址使用的 uid；与 ownerAccountId 同源。 */
  ownerUid: z.number().int().positive().nullable(),
  /** 锁定理由；只有 `locked` 状态的名片会带值。 */
  lockReason: z.string().min(1).nullable(),
  /**
   * 待审版本的复核结果。为 `pending` 时列表里的内容来自待审版本，
   * 已发布版本仍在对外展示。
   */
  reviewStatus: z.enum(["pending", "rejected", "locked"]).nullable(),
  reviewReason: z.string().min(1).nullable(),
  /** Front, back and every middle page; drives the multi-page badge. */
  pageCount: z.number().int().positive(),
  /** 统一布局的页面（后台作用域）；旧字段保留一个版本。 */
  pages: z.array(cardPageSchema).optional(),
})

export type AdminNamecardDiff = z.infer<typeof adminNamecardDiffSchema>
export type NamecardDiffSide = z.infer<typeof namecardDiffSideSchema>

export const adminNamecardListSchema = successEnvelope({
  data: z.array(adminNamecardSchema),
  pageInfo: numberedPageInfoSchema,
})
export const adminNamecardListBusinessErrorSchema = exactJsonError({
  success: z.literal(false),
})
export const adminNamecardListResponseSchema = z.union([
  adminNamecardListSchema,
  adminNamecardListBusinessErrorSchema,
])

export type AdminNamecard = z.infer<typeof adminNamecardSchema>

export type AdminNamecardList = z.infer<typeof adminNamecardListSchema>
export type AdminNamecardListResponse = z.infer<typeof adminNamecardListResponseSchema>

export type NamecardInput = z.input<typeof namecardSchema>

export type NamecardFavoriteCharacterInput = z.input<
  typeof namecardFavoriteCharacterSchema
>

export type NamecardPageInput = z.input<typeof namecardPageSchema>

export type AdminNamecardInput = z.input<typeof adminNamecardSchema>

export type AdminNamecardListInput = z.input<typeof adminNamecardListSchema>

export const adminNamecardMutationSchema = successEnvelope({
  revision: z.number().int().nonnegative(),
})

/**
 * The management window always submits the whole card, so the API can diff it
 * against the live copy and tell the owner exactly what changed.
 *
 * `ownerAccountId` is omitted to keep the current owner and `null` to clear it;
 * `reason` is required whenever the submission changes anything.
 */
/**
 * The backoffice may save a card whose producer name or series list is still
 * empty; the owner editor keeps the strict shape.
 */
const adminNamecardFieldsSchema = fudabaCardFieldsRequestSchema
  .extend({
    producerName: z.string().trim().max(80),
    seriesCodes: z.array(z.string().trim().min(1)).max(NAMECARD_SERIES_LIMIT),
  })
  .strict()

export const adminNamecardUpdateRequestSchema = adminNamecardFieldsSchema
  .extend({
    expected_revision: z.number().int().nonnegative(),
    reason: z.string().trim().max(400).nullable(),
    ownerAccountId: z.string().trim().min(1).max(128).nullable().optional(),
    status: namecardLifecycleStatusSchema,
    review_status: namecardReviewStatusSchema.nullable(),
    media_order: z
      .array(namecardMediaSlotTokenSchema)
      .min(1)
      .max(2 + NAMECARD_MIDDLE_IMAGE_LIMIT),
    /** 保存时对正/背/中间页应用的旋转圈数（0-3），随这次保存立即生效。 */
    rotations: z
      .object({
        front: z.number().int().min(0).max(3).optional(),
        back: z.number().int().min(0).max(3).optional(),
        /** 按中间页顺序排列；长度覆盖到最后一张被旋转的中间页。 */
        middles: z
          .array(z.number().int().min(0).max(3))
          .max(NAMECARD_MIDDLE_IMAGE_LIMIT)
          .optional(),
      })
      .strict()
      .optional(),
    /** Only the review-status axis; content/media/owner fields are ignored. */
    version_only: z.boolean().optional(),
  })
  .strict()

/**
 * Readers report a published card from the wall. The three presets cover every
 * case the queue is meant to handle; `detail` carries whatever the reporter
 * wants to add.
 */
export const namecardFeedbackReasonSchema = z.enum([
  "info-error",
  "ownership-error",
  "content-violation",
])

export const NAMECARD_FEEDBACK_NOTE_LIMIT = 400

export const createNamecardFeedbackRequestSchema = z
  .object({
    reason: namecardFeedbackReasonSchema,
    /** The reporter describes the problem themselves; the server never fills it. */
    detail: z.string().trim().min(1).max(NAMECARD_FEEDBACK_NOTE_LIMIT),
  })
  .strict()

export const namecardFeedbackMutationSchema = successEnvelope({})

/** One row of the report queue: the card on the wall plus who reported it. */
export const adminNamecardFeedbackSchema = exactJsonResponse({
  id: z.number().int().positive(),
  cardNumber: z.number().int().positive(),
  producerName: z.string().nullable(),
  pageCount: z.number().int().positive(),
  /** 统一布局的页面（后台作用域）。 */
  pages: z.array(cardPageSchema).optional(),
  reporterName: z.string().min(1),
  reason: namecardFeedbackReasonSchema,
  detail: z.string().min(1).nullable(),
  createdAt: z.string().min(1),
})

export const adminNamecardFeedbackListSchema = successEnvelope({
  data: z.array(adminNamecardFeedbackSchema),
  pageInfo: numberedPageInfoSchema,
})

/** The queue can also refuse: the operator session died or the read failed. */
export const adminNamecardFeedbackListResponseSchema = z.union([
  adminNamecardFeedbackListSchema,
  z.object({ success: z.literal(false) }).strict(),
])

/** Resolving a report answers a flag, or a reason when the row is already gone. */
export const namecardFeedbackResponseSchema = z.union([
  namecardFeedbackMutationSchema,
  z.object({ success: z.literal(false), message: z.string().min(1) }).strict(),
])

export const adminNamecardFeedbackListQuerySchema = legacyStripRequestObject({
  page: z.unknown().optional(),
})

/** A person as the audit tables show them: a name plus both tallies. */
export const namecardAuditUserSchema = exactJsonResponse({
  /** Display name, falling back to the account id when no profile exists. */
  name: z.string().min(1),
  /** Records for this account across the whole audit. */
  total: z.number().int().nonnegative(),
  /** Records for this account inside the returned page. */
  pageCount: z.number().int().nonnegative(),
})

export const namecardLockAuditActionSchema = z.enum([
  "locked",
  "unlocked",
  "flagged",
])

export const namecardLockAuditRowSchema = exactJsonResponse({
  id: z.number().int().positive(),
  cardNumber: z.number().int().positive(),
  producerName: z.string().nullable(),
  owner: namecardAuditUserSchema.nullable(),
  action: namecardLockAuditActionSchema,
  /** Present on a lock entry; releases keep whatever the operator typed. */
  reason: z.string().min(1).nullable(),
  handledBy: z.string().min(1).nullable(),
  occurredAt: z.string().min(1),
})

export const namecardLockAuditListSchema = successEnvelope({
  data: z.array(namecardLockAuditRowSchema),
  pageInfo: numberedPageInfoSchema,
})

export const namecardFeedbackAuditRowSchema = exactJsonResponse({
  id: z.number().int().positive(),
  cardNumber: z.number().int().positive(),
  producerName: z.string().nullable(),
  owner: namecardAuditUserSchema.nullable(),
  reporter: namecardAuditUserSchema,
  reason: namecardFeedbackReasonSchema,
  outcome: z.enum(["accepted", "rejected"]),
  handledBy: z.string().min(1).nullable(),
  handledAt: z.string().min(1).nullable(),
})

export const namecardFeedbackAuditListSchema = successEnvelope({
  data: z.array(namecardFeedbackAuditRowSchema),
  pageInfo: numberedPageInfoSchema,
})

const namecardAuditFailureSchema = z.object({ success: z.literal(false) }).strict()

export const namecardLockAuditListResponseSchema = z.union([
  namecardLockAuditListSchema,
  namecardAuditFailureSchema,
])

export const namecardFeedbackAuditListResponseSchema = z.union([
  namecardFeedbackAuditListSchema,
  namecardAuditFailureSchema,
])

export const namecardLockAuditQuerySchema = legacyStripRequestObject({
  page: z.unknown().optional(),
  owner: z.unknown().optional(),
  reason: z.unknown().optional(),
  handler: z.unknown().optional(),
  action: z.unknown().optional(),
})

export const namecardFeedbackAuditQuerySchema = legacyStripRequestObject({
  page: z.unknown().optional(),
  owner: z.unknown().optional(),
  reporter: z.unknown().optional(),
  outcome: z.unknown().optional(),
  handler: z.unknown().optional(),
})

export type NamecardAuditUser = z.infer<typeof namecardAuditUserSchema>
export type NamecardLockAuditRow = z.infer<typeof namecardLockAuditRowSchema>
export type NamecardFeedbackAuditRow = z.infer<typeof namecardFeedbackAuditRowSchema>
export type NamecardLockAuditList = z.infer<typeof namecardLockAuditListSchema>
export type NamecardFeedbackAuditList = z.infer<typeof namecardFeedbackAuditListSchema>
export type AdminNamecardLockAuditListResponse = z.infer<
  typeof namecardLockAuditListResponseSchema
>
export type AdminNamecardFeedbackAuditListResponse = z.infer<
  typeof namecardFeedbackAuditListResponseSchema
>

export const namecardFeedbackIdParamsSchema = z.object({
  feedbackId: z.coerce.number().int().positive(),
})

/** The reporter always gets the same template; only the outcome varies. */
export const resolveNamecardFeedbackRequestSchema = z
  .object({
    outcome: z.enum(["accepted", "rejected"]),
    /** Required when rejecting: it travels to the reporter verbatim. */
    note: z.string().trim().max(NAMECARD_FEEDBACK_NOTE_LIMIT).nullable(),
  })
  .strict()

export type AdminNamecardFeedback = z.infer<typeof adminNamecardFeedbackSchema>
/** The success payload the client parses. */
export type AdminNamecardFeedbackList = z.infer<
  typeof adminNamecardFeedbackListSchema
>
export type AdminNamecardFeedbackListResponse = z.infer<
  typeof adminNamecardFeedbackListResponseSchema
>
export type NamecardFeedbackResponse = z.infer<
  typeof namecardFeedbackResponseSchema
>
export type NamecardFeedbackReason = z.infer<typeof namecardFeedbackReasonSchema>
export type ResolveNamecardFeedbackInput = z.input<
  typeof resolveNamecardFeedbackRequestSchema
>
export type CreateNamecardFeedbackInput = z.input<
  typeof createNamecardFeedbackRequestSchema
>
export type CreateNamecardFeedbackRequest = z.infer<
  typeof createNamecardFeedbackRequestSchema
>
export type ResolveNamecardFeedbackRequest = z.infer<
  typeof resolveNamecardFeedbackRequestSchema
>
export type NamecardFeedbackIdParams = z.infer<
  typeof namecardFeedbackIdParamsSchema
>

export const adminNamecardDeleteRequestSchema = z
  .object({
    expected_revision: z.number().int().nonnegative(),
  })
  .strict()
export const namecardEmptyResponseSchema = exactJsonResponse({})
export const namecardListErrorResponseSchema = exactJsonError({ msg: z.string() })
export const namecardMutationResponseSchema = z.union([
  z.object({ success: z.literal(true), revision: z.number().int().nonnegative().optional() }).strict(),
  exactJsonError({ success: z.literal(false) }),
  exactJsonError({ success: z.literal(false), error: z.string() }),
  exactJsonError({ success: z.literal(false), error: z.string(), revision: z.number().int().nonnegative() }),
])

export const reactionMutationSchema = z.object({ ok: z.literal(true) }).strict()
export const legacyEmojiMutationSchema = z.object({ success: z.literal(true) }).strict()
export const reactionMutationResponseSchema = z.union([
  reactionMutationSchema,
  legacyEmojiMutationSchema,
])
export const reactionErrorResponseSchema = exactJsonError({
  error: z.enum(["Invalid card id", "Unsupported reaction", "Card not found", "Database error"]),
})

// The old Namecards surface intentionally projects unknown fields and retains
// its parseInt/Number compatibility behavior in the API adapter.
export const namecardReactionRequestSchema = legacyStripRequestObject({
  id: z.unknown(),
  emoji: namecardReactionEmojiSchema,
})
export const namecardReactionListQuerySchema = legacyStripRequestObject({ id: z.unknown() })
export const compatibleNamecardIdParamsSchema = legacyStripRequestObject({ id: z.unknown() })
/** Artwork routes carry the page handle (and the live/draft variant) in the path. */
export const namecardMediaParamsSchema = legacyStripRequestObject({
  id: z.unknown(),
  side: z.unknown(),
  variant: z.unknown().optional(),
})
export const publicProfileParamsSchema = legacyStripRequestObject({
  accountId: z.string().min(1),
})
export const adminNamecardListQuerySchema = legacyStripRequestObject({
  page: z.unknown().optional(),
  query: z.unknown().optional(),
  status: z.unknown().optional(),
  origin: z.unknown().optional(),
  owner: z.unknown().optional(),
})
export const expectedNamecardRevisionRequestSchema = legacyStripRequestObject({
  expected_revision: z.unknown(),
})
/** 驳回请求额外带驳回理由（通过请求仍用上面那个 schema，忽略 reason）。 */
export const rejectedNamecardRequestSchema = legacyStripRequestObject({
  expected_revision: z.unknown(),
  reason: z.unknown().optional(),
})
/** 锁定请求必须带锁定理由，解锁请求沿用 {@link expectedNamecardRevisionRequestSchema}。 */
export const lockedNamecardRequestSchema = legacyStripRequestObject({
  expected_revision: z.unknown(),
  reason: z.unknown(),
})

/**
 * Marks the pending submission as a violation. Same shape as locking, but the
 * verdict lands on the submission: the published version stays online.
 */
export const flaggedNamecardRequestSchema = legacyStripRequestObject({
  expected_revision: z.unknown(),
  reason: z.unknown(),
})
export const expectedNamecardRevisionQuerySchema = legacyStripRequestObject({
  expected_revision: z.unknown().optional(),
})
export const namecardErrorResponseSchema = z.union([
  exactJsonError({ error: z.string() }),
  /** The backoffice points the operator at the field that failed. */
  exactJsonError({ error: z.string(), field: z.literal("reason") }),
  exactJsonError({ msg: z.string() }),
  exactJsonError({ success: z.literal(false) }),
  exactJsonError({ success: z.literal(false), error: z.string() }),
  exactJsonError({ success: z.literal(false), error: z.string(), revision: z.number().int().nonnegative() }),
])
export const adminNamecardHttpErrorSchema = z.union([
  backofficeProtectedHttpErrorSchema,
  namecardErrorResponseSchema,
])

export type AdminNamecardMutation = z.infer<typeof adminNamecardMutationSchema>
export type AdminNamecardUpdateRequest = z.infer<
  typeof adminNamecardUpdateRequestSchema
>
export type AdminNamecardDeleteRequest = z.infer<
  typeof adminNamecardDeleteRequestSchema
>
export type NamecardLifecycleStatus = z.infer<
  typeof namecardLifecycleStatusSchema
>
export type NamecardReviewStatus = z.infer<typeof namecardReviewStatusSchema>
export type NamecardEmptyResponse = z.infer<typeof namecardEmptyResponseSchema>
export type NamecardListErrorResponse = z.infer<typeof namecardListErrorResponseSchema>
export type NamecardMutationResponse = z.infer<typeof namecardMutationResponseSchema>
export type NamecardErrorResponse = z.infer<typeof namecardErrorResponseSchema>
export type AdminNamecardHttpError = z.infer<typeof adminNamecardHttpErrorSchema>
export type ReactionMutation = z.infer<typeof reactionMutationSchema>
export type LegacyEmojiMutation = z.infer<typeof legacyEmojiMutationSchema>
export type ReactionMutationResponse = z.infer<typeof reactionMutationResponseSchema>
export type ReactionErrorResponse = z.infer<typeof reactionErrorResponseSchema>

/** 名片墙顶部的临时面板：进度、贡献榜与当前用户的贡献。 */
export const wallInsightContributorSchema = z
  .object({
    accountId: z.string().min(1),
    displayName: z.string().min(1),
    points: z.number().int().nonnegative(),
    cards: z.number().int().nonnegative(),
  })
  .strict()

export const wallInsightViewerSchema = z
  .object({
    accountId: z.string().min(1),
    displayName: z.string().min(1),
    points: z.number().int().nonnegative(),
    /** 1 起的全局名次；没有贡献时为 null。 */
    rank: z.number().int().positive().nullable(),
  })
  .strict()

export const wallInsightsSchema = exactJsonResponse({
  /** 名片墙上还没有主人的名片总数（认领进度的分母）。 */
  /** Every published guest submission, the shared denominator of both bars. */
  guestTotal: z.number().int().nonnegative(),
  ownerless: z.number().int().nonnegative(),
  /** 这些无主名片里连企划都没有的张数（补充进度的分母）。 */
  ownerlessMissingSeries: z.number().int().nonnegative(),
  claimed: z.number().int().nonnegative(),
  claimsPending: z.number().int().nonnegative(),
  supplemented: z.number().int().nonnegative(),
  supplementsPending: z.number().int().nonnegative(),
  contributors: z.array(wallInsightContributorSchema).max(10),
  viewer: wallInsightViewerSchema.nullable(),
})

export const namecardContributorsQuerySchema = strictRequestObject({
  page: z.unknown().optional(),
  limit: z.unknown().optional(),
})

export const namecardContributorsSchema = exactJsonResponse({
  contributors: z.array(wallInsightContributorSchema),
  pageInfo: numberedPageInfoSchema,
})

export type NamecardContributors = z.infer<typeof namecardContributorsSchema>

export const randomOwnerlessCardSchema = exactJsonResponse({
  cardNumber: z.number().int().positive(),
})

export const randomOwnerlessCardErrorSchema = exactJsonError({
  success: z.literal(false),
  code: z.literal("FUDABA_NO_OWNERLESS_CARD"),
})

export type WallInsightContributor = z.infer<typeof wallInsightContributorSchema>
export type WallInsights = z.infer<typeof wallInsightsSchema>
export type RandomOwnerlessCard = z.infer<typeof randomOwnerlessCardSchema>
export type RandomOwnerlessCardError = z.infer<
  typeof randomOwnerlessCardErrorSchema
>

export {
  NAMECARD_EXCHANGE_CARD_LIMIT,
  NAMECARD_EXCHANGE_PENDING_TTL_MS,
  NAMECARD_SCAN_TOKEN_TTL_MS,
}

export const namecardExchangeSourceSchema = z.enum([
  "card-share",
  "card-request",
  "quick",
  "scan",
  /** 单向送礼：我把它直接放进对方名片册，对方无需确认。 */
  "gift",
])

export const namecardExchangeStatusSchema = z.enum([
  "pending",
  "completed",
  "declined",
  "expired",
])

/** 某张名片没能参与交换的原因；整次交换仍然可以成功。 */
export const namecardExchangeSkipReasonSchema = z.enum([
  "already-owned",
  "owned-by-target",
  "unavailable",
])

export const namecardExchangeSkippedSchema = z
  .object({
    cardNumber: cardIdSchema,
    side: z.enum(["target", "initiator"]),
    reason: namecardExchangeSkipReasonSchema,
  })
  .strict()

/** 交换入口在页面上呈现的状态；`unavailable` 直接走 404。 */
export const namecardShareStateSchema = z.enum([
  "available",
  "not-accepting",
  "own-card",
])

export const namecardShareOwnerSchema = exactJsonResponse({
  accountId: z.string().min(1),
  uid: z.number().int().positive(),
  pageSlug: z.string().min(1).nullable(),
  displayName: z.string().min(1),
})

/** 单张名片的分享页：卡片本身、持有者与「我有对方没有」的提示数。 */
export const namecardCardShareSchema = exactJsonResponse({
  state: namecardShareStateSchema,
  card: namecardSchema,
  owner: namecardShareOwnerSchema,
  /** 我有、可交换、对方名片册里还没有的张数；未登录时为 0。 */
  targetMissingCount: z.number().int().nonnegative(),
})

export const namecardQuickExchangeSchema = exactJsonResponse({
  handle: z.string().min(1),
  accountId: z.string().min(1),
  uid: z.number().int().positive(),
  displayName: z.string().min(1),
  cards: z.array(namecardSchema),
  targetMissingCount: z.number().int().nonnegative(),
})

/** 属主侧单卡分享链接：只回分享短链的路径段，URL 由前端按当前 origin 拼。 */
export const namecardCardShareLinkSchema = exactJsonResponse({
  slug: z.string().regex(/^[a-z0-9]{12}$/),
})

/**
 * 选卡界面的一侧投影：`cards` 是**全部**可展示的候选（含 `manual` / `none`），
 * 只有 `selected` 表示该卡真的在快速交换清单里（清单只收 `published + auto`）。
 */
export const namecardQuickCandidateSchema = exactJsonResponse({
  cardNumber: cardIdSchema,
  /** 统一布局的页面，正面在首、背面在末。 */
  pages: z.array(cardPageSchema),
  exchangeMode: z.enum(["auto", "manual", "none"]),
  selected: z.boolean(),
  /**
   * 目标用户的名片册里是否已有这张卡（与 `collected` 同口径、同来源）。
   * 只有带 `target` 查询参数、且命中的卡才出现；没传目标或未命中整份省略。
   */
  targetOwns: z.boolean().optional(),
})

export const namecardQuickSettingsSchema = exactJsonResponse({
  limit: z.number().int().positive(),
  cards: z.array(namecardQuickCandidateSchema),
  /** 我有、可交换、目标用户还没有的张数；没传目标时整份省略。 */
  targetMissingCount: z.number().int().nonnegative().optional(),
})

/**
 * 选卡窗口的目标视角：`target` 认 uid、主页 slug 或账号 ID（与
 * `namecardExchangeHandleParamsSchema` 同款校验）；`targetCard` 是目标的公开卡号
 * （名片墙 / 主页的公开投影里没有可用的 `claimerUid`，只能从卡反查卡主）。
 * 两者互斥，都不传就是没有目标。
 */
export const namecardQuickCandidatesQuerySchema = strictRequestObject({
  target: z.string().trim().min(1).max(128).optional(),
  targetCard: z.string().trim().regex(/^\d{1,18}$/).optional(),
})

export const namecardQuickSelectionSchema = strictRequestObject({
  cardNumbers: z.array(cardIdSchema).max(NAMECARD_EXCHANGE_CARD_LIMIT),
})

/**
 * 布局里的一个分组；`id` 传 null 表示新建（服务端分配）。
 *
 * 写侧的 `id` 与读侧（`namecardCardLayoutGroupViewSchema`）同口径放开成 `min(1)`：
 * 库里存过非 uuid 的组 id 时，GET 能正常返回，写侧再用 `uuid()` 会让同一份布局在
 * 客户端 `.parse()` 永久失败。标题仍按设计保持 1–40 字。
 */
export const namecardCardLayoutGroupSchema = strictRequestObject({
  id: z.string().min(1).nullable(),
  title: z.string().trim().min(1).max(40),
  cardNumbers: z.array(cardIdSchema),
})

/** 一次保存：布局 + 快速清单 + 批量字段差异（同一事务，全成或全不成）。 */
export const namecardCardLayoutRequestSchema = strictRequestObject({
  groups: z
    .array(namecardCardLayoutGroupSchema)
    .max(NAMECARD_PROFILE_GROUP_LIMIT),
  /** 默认分组（无标题、永远排第一）的顺序。 */
  defaultCardNumbers: z.array(cardIdSchema),
  quickCardNumbers: z
    .array(cardIdSchema)
    .max(NAMECARD_EXCHANGE_CARD_LIMIT)
    .default([]),
  /** 只放有变化的卡：可见性与交换模式都是免审字段。 */
  cardSettings: z
    .array(
      z
        .object({
          cardId: z.string().min(1),
          visible: z.boolean().optional(),
          exchangeMode: z.enum(["auto", "manual", "none"]).optional(),
        })
        .strict()
    )
    .max(500)
    .default([]),
})

export const namecardCardLayoutGroupViewSchema = exactJsonResponse({
  id: z.string().min(1),
  title: z.string().min(1),
  cardNumbers: z.array(cardIdSchema),
})

/** 归一后的布局；读与写都返回它。 */
export const namecardCardLayoutSchema = exactJsonResponse({
  groups: z.array(namecardCardLayoutGroupViewSchema),
  defaultCardNumbers: z.array(cardIdSchema),
  quickCardNumbers: z.array(cardIdSchema),
  /** 快速交换清单的上限，前端不要自己写死。 */
  limit: z.number().int().positive(),
})

/** 发起一次交换：幂等锚点 + 我交出的名片（可以为空）。 */
export const namecardExchangeCommitSchema = strictRequestObject({
  clientExchangeId: z.string().trim().min(8).max(64),
  giveCardNumbers: z.array(cardIdSchema).max(NAMECARD_EXCHANGE_CARD_LIMIT).default([]),
})

/** 单向送名片：只交出我的名片，对方不用确认，也没有要收的卡。 */
export const namecardExchangeGiftSchema = strictRequestObject({
  clientExchangeId: z.string().trim().min(8).max(64),
  cardNumbers: z
    .array(cardIdSchema)
    .min(1)
    .max(NAMECARD_EXCHANGE_CARD_LIMIT),
})

export const namecardExchangeResultSchema = exactJsonResponse({
  exchangeId: z.string().min(1),
  status: namecardExchangeStatusSchema,
  targetCardNumbers: z.array(cardIdSchema),
  initiatorCardNumbers: z.array(cardIdSchema),
  skipped: z.array(namecardExchangeSkippedSchema),
  targetMissingCount: z.number().int().nonnegative(),
})

export const namecardExchangeDecisionSchema = exactJsonResponse({
  success: z.literal(true),
  status: z.enum(["completed", "declined"]),
})

/** 名片册留存的那份只读投影；原卡被删除后靠它继续展示。 */
export const namecardCollectionSnapshotSchema =
  readonlyCardContentFieldsSchema
    .omit({ isGroupCard: true })
    .extend({
      producerName: z.string().min(1).nullable(),
      /**
       * PRD §3.4 的排序元数据：原卡删除后仍按同一规则排序。
       * 旧快照写在两列之前，缺省 / 坏值都退回「特殊符号垫底」。
       */
      sortNameKey: z.string().catch(""),
      sortNameBucket: z.number().int().min(0).max(3).catch(3),
      /** 快照把空文本也记成 null，故没有最小长度。 */
      bio: z.string().nullable(),
      tradeNote: z.string().nullable(),
      accent: z.string().min(1).nullable(),
      seriesCodes: z.array(z.string().min(1)).max(NAMECARD_SERIES_LIMIT),
      /**
       * 担当角色的目录 id（顺序就是名片上的担当顺序）。原卡删除后筛选与「按企划」
       * 排序仍要按同一批角色工作，因此快照也带上；旧快照没有这一项，按空处理。
       */
      favoriteCharacterIds: z
        .array(z.number().int().positive())
        .max(NAMECARD_FAVORITE_CHARACTER_LIMIT)
        .catch([]),
      /** 快照不截断致谢名单。 */
      credits: z.array(namecardCreditSchema),
    })
    .strict()

/** 名片册里的一条：原卡行还在就给最新投影（含持有者已下线的 `hidden`），行被删除才只剩快照。 */
export const namecardCollectionEntrySchema = exactJsonResponse({
  cardNumber: cardIdSchema,
  obtainedAt: z.string().min(1),
  hiddenAt: z.string().min(1).nullable(),
  /**
   * 卡主身份：瓦片底部的制作人名称点击后跳转 `/user/<uid>`。已收集条目取
   * 原卡卡主，`own` 行取自己；资料不可用（账号停用/删除、历史数据）时为
   * null，前端降级成纯文本。
   */
  owner: z
    .object({
      accountId: z.string().min(1),
      uid: z.string().min(1),
      displayName: z.string().min(1),
    })
    .strict()
    .nullable(),
  /**
   * 原卡是否仍对外可见（`published`）。为 false 时 `card` **可能仍在**——持有者删卡（`hidden`）
   * 后已收集者照旧拿到投影与图；只有 `card === null` 才必须渲染 `snapshot`。
   */
  available: z.boolean(),
  /**
   * 这一条是「我自己的名片」（【显示我的名片】带出）而不是收到的：没有交换时间
   * （`obtainedAt` 回退名片创建时间）、没有隐藏入口（PRD §5 / §6）。
   */
  own: z.boolean(),
  card: namecardSchema.nullable(),
  snapshot: namecardCollectionSnapshotSchema,
})

export const namecardCollectionPageSchema = exactJsonResponse({
  list: z.array(namecardCollectionEntrySchema),
  total: z.number().int().nonnegative(),
  totalPage: z.number().int().nonnegative(),
})

/**
 * 筛选项里的一个卡主（含自己）。数据只来自平台账号与自己册内的卡主，
 * 不是全站用户目录。
 */
export const namecardCollectionOwnerSchema = exactJsonResponse({
  accountId: z.string().min(1),
  uid: z.number().int().positive(),
  displayName: z.string().min(1),
  avatarUrl: z.string().min(1).nullable(),
})

export const namecardCollectionOwnersSchema = exactJsonResponse({
  list: z.array(namecardCollectionOwnerSchema),
})

export const namecardCollectionVisibilityResponseSchema = exactJsonResponse({
  success: z.literal(true),
})

export type NamecardCollectionVisibilityResponse = z.infer<
  typeof namecardCollectionVisibilityResponseSchema
>

/**
 * 名片册排序键（PRD §3）。`exchange` 用交换时间；`name` 用名片上的排序元数据；
 * `series` 按单一 / 多企划分层（单企划按企划目录顺序，多企划不比较企划），
 * 再按第一个担当角色的业务分类与目录排序值；`date` 用 `madeOn` 的精度与日期。
 */
export const namecardCollectionSortSchema = z.enum([
  "exchange",
  "name",
  "series",
  "date",
])

export const namecardCollectionDirectionSchema = z.enum(["asc", "desc"])

export type NamecardCollectionSort = z.infer<typeof namecardCollectionSortSchema>
export type NamecardCollectionDirection = z.infer<
  typeof namecardCollectionDirectionSchema
>

/** 查询串里的布尔开关：接受 `true` / `false` / `1` / `0`，缺省为 false。 */
const queryBoolean = z
  .union([z.literal("true"), z.literal("false"), z.literal("1"), z.literal("0")])
  .optional()
  .transform((value) => value === "true" || value === "1")

/** 单值文本参数；同一键出现多次会被 zod 拒绝（数组进不了 `z.string()`）。 */
const queryText = (maximum: number) => z.string().trim().max(maximum).optional()

/** 可重复的文本参数：`?series=765&series=cg`；单值时 hono 给字符串。 */
function repeatableQueryTextList(maxItems: number, maxLength: number) {
  return z
    .union([z.string(), z.array(z.string())])
    .optional()
    .transform((value) =>
      value === undefined ? [] : Array.isArray(value) ? value : [value]
    )
    .pipe(z.array(z.string().trim().min(1).max(maxLength)).max(maxItems))
}

/** 名片墙排序键：`created` 用创建时间，`random` 用浏览种子。 */
export const namecardWallSortSchema = z.enum([
  "random",
  "created",
  "name",
  "series",
  "date",
])

export type NamecardWallSort = z.infer<typeof namecardWallSortSchema>

export const namecardWallSeedSchema = z.string().max(64).regex(/^[A-Za-z0-9_-]+$/)

/**
 * 名片墙列表：筛选与排序参数与名片册同名，`created` 取代交换时间；
 * 所属用户与「显示我的 / 隐藏名片」开关不属于墙。
 *
 * `page` / `size` 保留旧的 parseInt 兼容语义（由 API 适配器归一化），
 * 其余参数在这里做形状校验。
 */
export const namecardListQuerySchema = legacyStripRequestObject({
  /** 旧入口的 parseInt 别名由服务端归一化；`size` 归一化后上限 100。 */
  page: z.unknown().optional(),
  size: z.unknown().optional(),
  sort: namecardWallSortSchema.optional(),
  /** 随机排序必须提供种子，同一轮的所有分页共享它。 */
  seed: namecardWallSeedSchema.optional(),
  /** 随机排序忽略方向；其他排序的默认值由读取侧补齐。 */
  dir: namecardCollectionDirectionSchema.optional(),
  q: queryText(64),
  series: repeatableQueryTextList(16, 40),
  group: queryText(64),
  /** 标签筛选：重复参数即多选，词之间 OR（最多 5 个）。 */
  tags: namecardTagFilterNamesSchema,
  /** 担当角色目录 id；重复出现即多选。 */
  character: repeatableQueryTextList(64, 18)
    .pipe(z.array(z.string().regex(/^[1-9]\d{0,17}$/)))
    .transform((values) => [...new Set(values.map(Number))]),
  /** `all` = 【同时包含】：名片必须包含全部筛选项。 */
  match: z.enum(["any", "all"]).optional(),
  /** 【不含其他】：名片的担当角色必须全部落在筛选项里。 */
  excludeOther: queryBoolean,
  /** 【不含越境】：排除企划数为复数的名片。 */
  excludeCross: queryBoolean,
  /**
   * 创作声明：`original` 只留原创（`is_original`），`ai` 只留 AI 制作
   * （`made_with_ai`）。与其它内容条件同属「命中集合」，可被 `invert` 一并取反。
   */
  declaration: z.enum(["original", "ai"]).optional(),
  /**
   * 反向排除：把内容筛选整体取反；没有任何内容条件时等价于不筛。
   */
  invert: queryBoolean,
}).refine(({ sort, seed }) => sort !== "random" || seed !== undefined, {
  path: ["seed"],
  message: "随机排序需要种子",
})

/** 复用 `fudabaCardQuerySchema` 的 series 写法：重复出现即多值。 */
export const namecardPageQueryShape = {
  page: z.coerce.number().int().min(1).default(1),
  size: z.coerce.number().int().min(1).max(100).default(24),
}

/** 名片册列表（PRD §7.1）：分页 + 排序 + 搜索 + 高级筛选 + 两个开关。 */
export const namecardCollectionQuerySchema = strictRequestObject({
  ...namecardPageQueryShape,
  sort: namecardCollectionSortSchema.default("exchange"),
  /** 缺省值取决于 `sort`：交换时间与制作日期倒序，其余正序（读取侧补默认值）。 */
  dir: namecardCollectionDirectionSchema.optional(),
  q: queryText(64),
  /**
   * 所属用户：卡主（平台账号 id）。只保留该账号名片册里的卡主；
   * `includeOwn` 同用时，卡主不是自己时「我的名片」不参与。
   */
  owner: z.string().trim().min(1).max(128).optional(),
  series: repeatableQueryTextList(16, 40),
  group: queryText(64),
  /** 担当角色目录 id；重复出现即多选。 */
  character: repeatableQueryTextList(64, 18)
    .pipe(z.array(z.string().regex(/^[1-9]\d{0,17}$/)))
    .transform((values) => [...new Set(values.map(Number))]),
  /** `all` = 【同时包含】：名片必须包含全部筛选项。 */
  match: z.enum(["any", "all"]).optional(),
  /** 【不含其他】：名片的担当角色必须全部落在筛选项里。 */
  excludeOther: queryBoolean,
  /** 【不含越境】：排除企划数为复数的名片。 */
  excludeCross: queryBoolean,
  /**
   * 创作声明：`original` 只留原创（`is_original`），`ai` 只留 AI 制作
   * （`made_with_ai`）。与其它内容条件同属「命中集合」，可被 `invert` 一并取反。
   */
  declaration: z.enum(["original", "ai"]).optional(),
  /**
   * 反向排除：把内容筛选（`q` / `series` / `group` / `character` + `match` +
   * `excludeOther` / `excludeCross` / `declaration`）整体取反；`owner` /
   * `includeOwn` / `includeHidden` 这类范围条件不参与。没有任何内容条件时等价于不筛。
   */
  invert: queryBoolean,
  /** 【显示我的名片】：并入自己 `published` 的名片（交换时间回退创建时间）。 */
  includeOwn: queryBoolean,
  /** 【显示隐藏名片】：并入被手动隐藏（`hidden_at`）的条目。 */
  includeHidden: queryBoolean,
})

/** 所属用户选择器：只按显示名搜索，最多返回 50 条（默认 20）。 */
export const namecardCollectionOwnersQuerySchema = strictRequestObject({
  q: queryText(64),
  limit: z.coerce.number().int().min(1).max(50).default(20),
})

/** 交换记录只有页码（`namecardCollectionQuerySchema` 的其余参数与它无关）。 */
export const namecardExchangeHistoryQuerySchema = strictRequestObject({
  ...namecardPageQueryShape,
})

/** 隐藏或恢复名片册里的一条；隐藏后原卡改动仍然同步。 */
export const namecardCollectionVisibilitySchema = strictRequestObject({
  hidden: z.boolean(),
})

export const namecardExchangeHistoryEntrySchema = exactJsonResponse({
  id: z.string().min(1),
  source: namecardExchangeSourceSchema,
  status: namecardExchangeStatusSchema,
  direction: z.enum(["incoming", "outgoing"]),
  counterpart: namecardShareOwnerSchema,
  targetCardNumbers: z.array(cardIdSchema),
  initiatorCardNumbers: z.array(cardIdSchema),
  createdAt: z.string().min(1),
  resolvedAt: z.string().min(1).nullable(),
})

/** 交换详情窗口里的一方：账号与展示名（名字缺失时由读取侧补默认值）。 */
export const namecardExchangePartySchema = exactJsonResponse({
  accountId: z.string().min(1),
  displayName: z.string().min(1),
})

/**
 * 单笔交换的详情：通知窗口据此画出对方要的名片、我给出的名片与过期时间。
 * `expiresAt` 只在 `pending` / `expired` 有意义，其它状态为 null。
 */
export const namecardExchangeDetailSchema = exactJsonResponse({
  id: z.string().min(1),
  status: namecardExchangeStatusSchema,
  source: namecardExchangeSourceSchema,
  createdAt: z.string().min(1),
  expiresAt: z.string().min(1).nullable(),
  initiator: namecardExchangePartySchema,
  target: namecardExchangePartySchema,
  targetCards: z.array(namecardSchema),
  initiatorCards: z.array(namecardSchema),
  skipped: z.array(namecardExchangeSkippedSchema),
})

export const namecardExchangeHistoryPageSchema = exactJsonResponse({
  list: z.array(namecardExchangeHistoryEntrySchema),
  total: z.number().int().nonnegative(),
  totalPage: z.number().int().nonnegative(),
})

/** 分享短链的路径段：12 位小写字母与数字。 */
export const namecardExchangeSlugParamsSchema = strictRequestObject({
  slug: z.string().trim().regex(/^[a-z0-9]{12}$/),
})

/** 快速交换页的 handle：uid、主页路径或账号 ID 都落在这里。 */
export const namecardExchangeHandleParamsSchema = strictRequestObject({
  handle: z.string().trim().min(1).max(128),
})

export const namecardExchangeCardParamsSchema = strictRequestObject({
  cardNumber: z.string().trim().regex(/^\d{1,18}$/),
})

/** 他人主页上的账号 id：送礼端点用它定位收件人。 */
export const namecardExchangeAccountParamsSchema = strictRequestObject({
  accountId: z.string().trim().min(1).max(64),
})

export const namecardExchangeIdParamsSchema = strictRequestObject({
  id: z.string().trim().min(1).max(64),
})

export const namecardScanTokenParamsSchema = strictRequestObject({
  token: z.string().trim().regex(/^[0-9a-f]{64}$/),
})

export const namecardCollectionEntryParamsSchema = strictRequestObject({
  cardNumber: z.string().trim().regex(/^\d{1,18}$/),
})

export const namecardScanSessionRequestSchema = strictRequestObject({
  cardNumbers: z
    .array(cardIdSchema)
    .min(1)
    .max(NAMECARD_EXCHANGE_CARD_LIMIT),
})

/** 出示方轮询的那一面：二维码还没被扫、已过期，或被某次交换消费掉。 */
export const namecardScanSessionStatusSchema = z.enum([
  "active",
  "expired",
  "committed",
])

/** 二维码里放的就是这个令牌；服务端只存它的 sha256。 */
export const namecardScanSessionSchema = exactJsonResponse({
  token: z.string().min(1),
  expiresAt: z.string().min(1),
})

/** 只有会话创建者能读；`exchangeId` 仅在被消费后给值。 */
export const namecardScanSessionStatusResponseSchema = exactJsonResponse({
  status: namecardScanSessionStatusSchema,
  expiresAt: z.string().min(1),
  exchangeId: z.string().min(1).nullable(),
})

/**
 * 扫码方 / 浏览器落地页：出示方与本次名片，只在还能交换时给名片。
 * `own-card` 是出示方自己打开了链接，与分享页同口径。
 */
export const namecardScanLandingSchema = exactJsonResponse({
  state: z.enum(["active", "committed", "expired", "own-card"]),
  expiresAt: z.string().min(1),
  /** 只有 active / own-card 才给出示方；已用 / 过期不再露出是谁的码。 */
  owner: namecardShareOwnerSchema.nullable(),
  cards: z.array(namecardSchema),
  targetMissingCount: z.number().int().nonnegative(),
})

export type NamecardExchangeSource = z.infer<typeof namecardExchangeSourceSchema>
export type NamecardExchangeStatus = z.infer<typeof namecardExchangeStatusSchema>
export type NamecardExchangeSkipped = z.infer<
  typeof namecardExchangeSkippedSchema
>
export type NamecardCardShare = z.infer<typeof namecardCardShareSchema>
export type NamecardQuickExchange = z.infer<typeof namecardQuickExchangeSchema>
export type NamecardCardShareLink = z.infer<typeof namecardCardShareLinkSchema>
export type NamecardQuickSettings = z.infer<typeof namecardQuickSettingsSchema>
export type NamecardQuickCandidatesQuery = z.infer<
  typeof namecardQuickCandidatesQuerySchema
>
export type NamecardCardLayout = z.infer<typeof namecardCardLayoutSchema>
export type NamecardCardLayoutRequest = z.infer<
  typeof namecardCardLayoutRequestSchema
>
export type NamecardExchangeResult = z.infer<
  typeof namecardExchangeResultSchema
>
export type NamecardCollectionSnapshot = z.infer<
  typeof namecardCollectionSnapshotSchema
>
export type NamecardCollectionEntry = z.infer<
  typeof namecardCollectionEntrySchema
>
export type NamecardCollectionPage = z.infer<typeof namecardCollectionPageSchema>
export type NamecardCollectionOwnersQuery = z.infer<
  typeof namecardCollectionOwnersQuerySchema
>
export type NamecardCollectionOwner = z.infer<
  typeof namecardCollectionOwnerSchema
>
export type NamecardCollectionOwners = z.infer<
  typeof namecardCollectionOwnersSchema
>
export type NamecardExchangeHistoryQuery = z.infer<
  typeof namecardExchangeHistoryQuerySchema
>
export type NamecardExchangeHistoryEntry = z.infer<
  typeof namecardExchangeHistoryEntrySchema
>
export type NamecardExchangeHistoryPage = z.infer<
  typeof namecardExchangeHistoryPageSchema
>
export type NamecardExchangeDetail = z.infer<
  typeof namecardExchangeDetailSchema
>
export type NamecardScanSession = z.infer<typeof namecardScanSessionSchema>
export type NamecardScanSessionStatusResponse = z.infer<
  typeof namecardScanSessionStatusResponseSchema
>
export type NamecardScanLanding = z.infer<typeof namecardScanLandingSchema>
export type NamecardScanSessionRequest = z.infer<
  typeof namecardScanSessionRequestSchema
>
export type NamecardExchangeCommitRequest = z.infer<
  typeof namecardExchangeCommitSchema
>
export type NamecardExchangeGiftRequest = z.infer<
  typeof namecardExchangeGiftSchema
>
export type NamecardQuickSelection = z.infer<typeof namecardQuickSelectionSchema>
export type NamecardCollectionVisibilityRequest = z.infer<
  typeof namecardCollectionVisibilitySchema
>
export type NamecardExchangeDecision = z.infer<typeof namecardExchangeDecisionSchema>
export type NamecardCollectionQuery = z.infer<typeof namecardCollectionQuerySchema>
export type NamecardExchangeSlugParams = z.infer<
  typeof namecardExchangeSlugParamsSchema
>
export type NamecardExchangeHandleParams = z.infer<
  typeof namecardExchangeHandleParamsSchema
>
export type NamecardExchangeCardParams = z.infer<
  typeof namecardExchangeCardParamsSchema
>
export type NamecardExchangeAccountParams = z.infer<
  typeof namecardExchangeAccountParamsSchema
>
export type NamecardExchangeIdParams = z.infer<typeof namecardExchangeIdParamsSchema>
export type NamecardScanTokenParams = z.infer<typeof namecardScanTokenParamsSchema>
export type NamecardCollectionEntryParams = z.infer<
  typeof namecardCollectionEntryParamsSchema
>

/** The catalogue the backoffice edits; the profile page renders it as-is. */
export const platformAccountKindSchema = exactJsonResponse({
  id: z.string().min(1).max(32),
  name: z.string().min(1).max(40),
  group: z.enum(["game", "social", "showcase", "game-platform", "link"]),
  pattern: z.string().min(1).max(200),
  baseUrl: z.string().min(1).nullable(),
  color: z.string().min(4).max(9).nullable(),
  icon: z.string().min(1).max(40).nullable(),
  /** An uploaded mark wins over the icon key's default. */
  iconUrl: z.string().nullable(),
  displayOrder: z.number().int().nonnegative(),
  enabled: z.boolean(),
  uppercase: z.boolean(),
})

/** 值的格式化与校验是纯运行时逻辑，住在 Zod-free 入口里，见 `./namecards-runtime`. */
export {
  decodePlatformValue,
  encodePlatformValue,
  formatPlatformValue,
  matchPlatformAccountKind,
  platformValueError,
  type PlatformAccountFormat,
} from "./namecards-runtime.js";

/** One account the visitor filled in, normalized to the bare identifier. */
export const platformAccountEntrySchema = exactJsonResponse({
  kindId: z.string().min(1).max(32),
  value: z.string().min(1).max(200),
  /** Link accounts may carry the display name they are known by. */
  username: z.string().min(1).max(60).nullable(),
})

export const myPlatformAccountsSchema = exactJsonResponse({
  catalog: z.array(platformAccountKindSchema),
  entries: z.array(platformAccountEntrySchema),
})

export const platformAccountValueRequestSchema = strictRequestObject({
  value: z.string().trim().min(1).max(200),
  username: z.string().trim().min(1).max(60).nullable().optional(),
})

/** Removing a value reports how many rows the delete touched. */
export const platformAccountRemovalSchema = exactJsonResponse({
  success: z.literal(true),
  removed: z.number().int().nonnegative(),
})

export type PlatformAccountRemoval = z.infer<
  typeof platformAccountRemovalSchema
>

/** 后台填的正则要能直接编译，否则名片编辑器永远判定格式不符。 */
function isUsableRegExp(pattern: string): boolean {
  try {
    new RegExp(pattern, "u");
    return true;
  } catch {
    return false;
  }
}

export const platformAccountKindRequestSchema = strictRequestObject({
  name: z.string().trim().min(1).max(40),
  group: z.enum(["game", "social", "showcase", "game-platform", "link"]),
  pattern: z
    .string()
    .trim()
    .min(1)
    .max(200)
    .refine(isUsableRegExp, "校验正则无效"),
  baseUrl: z
    .string()
    .trim()
    .min(1)
    .max(200)
    .nullable()
    .refine(
      (value) => value === null || value.includes("{value}"),
      "链接模板必须包含 {value}"
    ),
  color: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .nullable(),
  icon: z.string().trim().min(1).max(40).nullable(),
  displayOrder: z.number().int().min(0).max(9999),
  enabled: z.boolean(),
  /** Game handles are stored in capitals; the editor upper-cases as you type. */
  uppercase: z.boolean().optional(),
})

/** What the editor needs to turn raw input into the stored identifier. */
/** What the upload route answers: the object key it just stored. */
/** The catalogue key, as the icon route takes it. */
export const platformAccountKindParamsSchema = legacyStripRequestObject({
  id: z.string().min(1).max(32),
})

export const platformAccountIconUploadSchema = exactJsonResponse({
  success: z.literal(true),
  iconObjectKey: z.string().min(1),
})

export type PlatformAccountIconUpload = z.infer<
  typeof platformAccountIconUploadSchema
>

export const platformAccountKindListSchema = exactJsonResponse({
  kinds: z.array(platformAccountKindSchema),
})

export type PlatformAccountKind = z.infer<typeof platformAccountKindSchema>
export type PlatformAccountKindList = z.infer<typeof platformAccountKindListSchema>
export type PlatformAccountEntry = z.infer<typeof platformAccountEntrySchema>
export type MyPlatformAccounts = z.infer<typeof myPlatformAccountsSchema>

/**
 * Tag contracts live in their own module (they are imported by the Fudaba card
 * schemas too), but consumers keep reading them from `@imsweb/contracts/namecards`.
 */
export * from "./namecard-tags.js"
