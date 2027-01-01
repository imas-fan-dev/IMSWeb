import {
  fudabaWallLayoutResponseSchema,
  fudabaWallSceneResponseSchema,
} from "@imsweb/contracts/fudaba/messages"
import {
  fudabaMixedWallQuerySchema,
  fudabaMixedWallResponseSchema,
  fudabaMessageCreateRequestSchema,
  fudabaMessageEditRequestSchema,
  fudabaMessagePlacementRequestSchema,
  fudabaMessageModerationRequestSchema,
  fudabaMessageListQuerySchema,
  fudabaMessageResponseSchema,
  fudabaMessageDestroyResponseSchema,
  fudabaMessageListResponseSchema,
  fudabaMessageErrorResponseSchema,
} from "@imsweb/contracts/fudaba/messages"
import {
  fudabaWallQuerySchema,
  fudabaWallResponseSchema,
  fudabaWorldPlacementRequestSchema,
  fudabaWorldPlacementResponseSchema,
} from "@imsweb/contracts/fudaba/wall"
import {
  adminKomaComicSaveSchema,
  adminKomaDeleteSchema,
  adminKomaOverlaySchema,
  adminKomaTranslationSaveSchema,
  komaErrorResponseSchema,
  komaOverlaySchema,
} from "@imsweb/contracts/koma"
import {
  communityContentSchema,
  communityContentErrorResponseSchema,
  adminCommunityContentSnapshotSchema,
  adminCommunityContentUpdateSchema,
  adminCommunityContentUpdateRequestSchema,
  adminCommunityContentImageUploadSchema,
} from "@imsweb/contracts/community-content"
import { catalogBirthdaysSchema } from "@imsweb/contracts/catalog"
import {
  aboutAdminSnapshotSchema,
  aboutAdminUpdateSchema,
  aboutErrorResponseSchema,
  aboutImageUploadSchema,
  aboutPageContentSchema,
  aboutPageUpdateRequestSchema,
} from "@imsweb/contracts/about"
import {
  adminAccountEndpointErrorResponseSchema,
  adminAccountListSchema,
} from "@imsweb/contracts/admin"
import {
  backofficeProtectedHttpErrorSchema,
  successFlagSchema,
} from "@imsweb/contracts/common"
import {
  editorialArticleSchema,
  editorialChroniclePageSchema,
  editorialChronicleQuerySchema,
  editorialErrorResponseSchema,
  editorialSpotlightSchema,
} from "@imsweb/contracts/editorial"
import {
  adminCardClaimListSchema,
  adminCardSupplementDetailSchema,
  claimMutationSchema,
  fudabaCardReviewRequestSchema,
  fudabaCardSupplementRequestSchema,
  fudabaLegacyCardClaimRequestSchema,
  fudabaSupplementReviewRequestSchema,
  namecardNotificationReadRequestSchema,
  namecardNotificationReadResponseSchema,
  reviewQueueListSchema,
  reviewQueueQuerySchema as reviewQueueQuerySchemaRef,
  supplementListSchema,
  supplementMutationSchema,
  fudabaAdminCardClaimHttpErrorSchema,
  fudabaCardClaimErrorSchema,
  registeredCardReviewListSchema,
  reviewMutationSchema,
} from "@imsweb/contracts/fudaba/card-claims"
import {
  adminOfficeReviewListSchema,
  adminOfficeReviewDetailSchema,
  adminOfficeMutationSchema,
  adminOfficeReviewQuerySchema,
  adminOfficeReviewRequestSchema,
  adminOfficeHttpErrorSchema,
} from "@imsweb/contracts/fudaba/office-review"
import {
  fudabaCardPageSchema,
  fudabaCardPlacementDeleteRequestSchema,
  fudabaCardPlacementDeleteResponseSchema,
  fudabaCardPlacementSaveRequestSchema,
  fudabaCardPlacementSaveResponseSchema,
  fudabaCardQuerySchema,
  fudabaCardReactionsResponseSchema,
  fudabaCardInteractionResponseSchema,
  fudabaCardUpdateRequestSchema,
  fudabaCardMutationResponseSchema,
  adminFudabaGuestSubmissionSettingsRequestSchema,
  fudabaGuestSubmissionResponseSchema,
  fudabaGuestSubmissionSettingsResponseSchema,
  fudabaErrorResponseSchema,
  fudabaIgnoredQuerySchema,
  fudabaMapConfigSchema,
  fudabaMapOfficeListSchema,
  fudabaMapQuerySchema,
  fudabaOfficeDetailSchema,
  fudabaOfficeMutationResponseSchema,
  fudabaOfficePageSchema,
  fudabaOfficeQuerySchema,
  fudabaOfficeUpdateRequestSchema,
  fudabaOfficeFieldsRequestSchema,
  fudabaOwnerCardDetailSchema,
  fudabaOwnerCardListSchema,
  fudabaOwnerLocationDetailSchema,
  fudabaOwnerLocationMutationResponseSchema,
  fudabaOwnerLocationSaveRequestSchema,
  fudabaOwnerLocationWithdrawalResponseSchema,
  fudabaOwnerOfficeDetailSchema,
  fudabaOwnerOfficeListSchema,
  fudabaPlaceReverseQuerySchema,
  fudabaPlaceReverseResponseSchema,
  fudabaPlaceSearchQuerySchema,
  fudabaPlaceSearchResponseSchema,
  fudabaRevisionRequestSchema,
  fudabaSeriesListSchema,
} from "@imsweb/contracts/fudaba"
import {
  namecardCharacterCandidatesQuerySchema,
  namecardCharacterCandidatesSchema,
  namecardCharacterCatalogSchema,
} from "@imsweb/contracts/fudaba/characters"
import {
  namecardCharacterAgencyListSchema,
  namecardCharacterListSchema,
  namecardCharacterListQuerySchema,
} from "@imsweb/contracts/fudaba/admin-characters"
import {
  adminCatalogSchema,
  adminCatalogHttpErrorSchema,
  adminCatalogProfileRequestSchema,
  adminCatalogGroupKindRequestSchema,
  adminCatalogBindingRequestSchema,
  adminCatalogMutationSchema,
} from "@imsweb/contracts/catalog"
import {
  liveScheduleErrorResponseSchema,
  liveScheduleListSchema,
  liveScheduleQuerySchema,
} from "@imsweb/contracts/live"
import {
  homepageLinkErrorResponseSchema,
  homepageLinkOrderRequestSchema,
  homepageLinksSchema,
} from "@imsweb/contracts/homepage-links"
import {
  adminPolicyCreateRequestSchema,
  adminPolicyDeleteRequestSchema,
  adminPolicyDeleteResponseSchema,
  adminPolicyMutationSchema,
  adminPolicyOrderRequestSchema,
  adminPolicyOrderResponseSchema,
  adminPolicyRegistrationRequestSchema,
  adminPolicyRegistrationResponseSchema,
  adminPolicySnapshotSchema,
  adminPolicyUpdateRequestSchema,
  policyErrorResponseSchema,
  publicPolicyListSchema,
  registrationPolicyListSchema,
} from "@imsweb/contracts/policy"
import {
  adminNamecardHttpErrorSchema,
  adminNamecardListQuerySchema,
  adminNamecardDeleteRequestSchema,
  adminNamecardDiffSchema,
  adminNamecardListResponseSchema,
  namecardErrorResponseSchema,
  adminNamecardMutationSchema,
  adminNamecardUpdateRequestSchema,
  adminNamecardFeedbackListResponseSchema,
  namecardFeedbackAuditListResponseSchema,
  namecardFeedbackAuditQuerySchema,
  namecardLockAuditListResponseSchema,
  namecardLockAuditQuerySchema,
  adminNamecardFeedbackListQuerySchema,
  createNamecardFeedbackRequestSchema,
  resolveNamecardFeedbackRequestSchema,
  namecardFeedbackMutationSchema,
  expectedNamecardRevisionRequestSchema,
  flaggedNamecardRequestSchema,
  lockedNamecardRequestSchema,
  namecardCardLayoutRequestSchema,
  namecardCardLayoutSchema,
  namecardListErrorResponseSchema,
  namecardListQuerySchema,
  namecardMutationResponseSchema,
  rejectedNamecardRequestSchema,
  namecardPageSchema,
  publicProfileSchema,
  randomOwnerlessCardErrorSchema,
  randomOwnerlessCardSchema,
  publicNamecardResponseSchema,
  wallInsightsSchema,
  myPlatformAccountsSchema,
  namecardReactionListQuerySchema,
  reactionSchema,
  namecardCollectionPageSchema,
  namecardCollectionQuerySchema,
} from "@imsweb/contracts/namecards"
import {
  newsErrorResponseSchema,
  newsListQuerySchema,
  recommendationResponseSchema,
} from "@imsweb/contracts/news"
import {
  adminPlatformEmailConfigurationTestRequestSchema,
  adminPlatformEmailConfigurationWriteRequestSchema,
  adminPlatformEmailHttpErrorSchema,
  adminPlatformEmailMutationResponseSchema,
  adminPlatformEmailSettingsResponseSchema,
  adminPlatformEmailTestResponseSchema,
} from "@imsweb/contracts/platform/admin-email"
import {
  platformAvatarRemovalRequestSchema,
  platformHttpErrorSchema,
  platformLoginRequestSchema,
  platformOAuthProvidersResponseSchema,
  platformProfileHttpErrorSchema,
  platformProfileMutationResponseSchema,
  platformProfileResponseSchema,
  platformProfileUpdateRequestSchema,
  platformRegisterRequestSchema,
  platformRegistrationVerificationRequestSchema,
  platformRegistrationVerificationResponseSchema,
  platformSessionSchema,
} from "@imsweb/contracts/platform"
import { producerMapAdminSnapshotSchema } from "@imsweb/contracts/producer-map"
import {
  platformOAuthLinkListResponseSchema,
  platformSessionListResponseSchema,
} from "@imsweb/contracts/platform/account-security"
import {
  sitePackageHttpErrorSchema,
  sitePackageListSchema,
} from "@imsweb/contracts/site-packages"
import {
  wikiAdminCatalogSchema,
  wikiErrorResponseSchema,
  wikiHttpErrorResponseSchema,
  wikiCatalogQuerySchema,
  wikiPublicCatalogSchema,
  wikiPublicStoriesSchema,
  wikiRandomBackgroundSchema,
  wikiRandomIdolSchema,
  wikiStoriesQuerySchema,
  wikiStoryCoverAssetsSchema,
} from "@imsweb/contracts/wiki"
import {
  eventErrorResponseSchema,
  eventListQuerySchema,
  eventPageSchema,
} from "@imsweb/contracts/events"
import { z } from "@imsweb/contracts/z"
import {
  adminPlatformUserDetailResponseSchema,
  adminPlatformUserListSchema,
  adminPlatformUserListQuerySchema,
  adminPlatformUserHttpErrorSchema,
} from "@imsweb/contracts/platform/admin-users"

const aboutAvatarMultipartSchema = z
  .string()
  .min(1)
  .refine(
    (body) => body.includes('name="image"'),
    "expected image multipart field"
  )
const komaMultipartSchema = z
  .string()
  .refine(
    (body) => body.includes('name="metadata"'),
    "expected metadata multipart field"
  )
const platformAvatarMultipartSchema = z
  .string()
  .min(1)
  .refine((body) => {
    const fieldNames = Array.from(
      body.matchAll(/content-disposition:\s*form-data;\s*name="([^"]+)"/gi),
      (match) => match[1]
    )
    return (
      fieldNames.length === 2 &&
      fieldNames.filter((name) => name === "image").length === 1 &&
      fieldNames.filter((name) => name === "expectedUpdatedAt").length === 1 &&
      /content-disposition:\s*form-data;\s*name="image";\s*filename="[^"]+"/i.test(
        body
      )
    )
  }, "expected exactly one image and one expectedUpdatedAt multipart field")
const multipartFormDataContentTypeSchema = z
  .string()
  .regex(/^multipart\/form-data;\s*boundary=\S+$/i)

export type CatalogContract = {
  query?: z.ZodTypeAny
  body?: z.ZodTypeAny
  rawBody?: {
    name: string
    reason: string
    schema: z.ZodTypeAny
    contentType?: z.ZodTypeAny
  }
  responses: Record<number, z.ZodTypeAny | readonly z.ZodTypeAny[]>
}

const protectedErrors = {
  400: backofficeProtectedHttpErrorSchema,
  401: backofficeProtectedHttpErrorSchema,
  403: backofficeProtectedHttpErrorSchema,
  404: backofficeProtectedHttpErrorSchema,
  500: backofficeProtectedHttpErrorSchema,
}
const fudabaErrors = {
  400: fudabaErrorResponseSchema,
  401: fudabaErrorResponseSchema,
  403: fudabaErrorResponseSchema,
  404: fudabaErrorResponseSchema,
  409: fudabaErrorResponseSchema,
  503: fudabaErrorResponseSchema,
}
const fudabaClaimErrors = {
  400: fudabaCardClaimErrorSchema,
  401: fudabaCardClaimErrorSchema,
  403: fudabaCardClaimErrorSchema,
  404: fudabaCardClaimErrorSchema,
  409: fudabaCardClaimErrorSchema,
}

export function resolveApiContract(
  method: string,
  path: string
): CatalogContract {
  if (method === "GET" && path === "/api/admin/platform/users")
    return {
      query: adminPlatformUserListQuerySchema,
      responses: { ...protectedErrors, 200: adminPlatformUserListSchema },
    }
  if (method === "GET" && /^\/api\/admin\/platform\/users\/[^/]+$/.test(path))
    return {
      responses: {
        ...protectedErrors,
        200: adminPlatformUserDetailResponseSchema,
        404: adminPlatformUserHttpErrorSchema,
      },
    }
  if (method === "GET" && path === "/api/events")
    return {
      query: eventListQuerySchema,
      responses: { 200: eventPageSchema, 503: eventErrorResponseSchema },
    }
  if (method === "GET" && path === "/api/chronicle")
    return {
      query: editorialChronicleQuerySchema,
      responses: {
        200: editorialChroniclePageSchema,
        500: editorialErrorResponseSchema,
      },
    }
  if (method === "GET" && path === "/api/live-schedule")
    return {
      query: liveScheduleQuerySchema,
      responses: {
        200: liveScheduleListSchema,
        500: liveScheduleErrorResponseSchema,
      },
    }
  if (method === "GET" && path === "/api/about")
    return {
      responses: {
        200: aboutPageContentSchema,
        500: aboutErrorResponseSchema,
      },
    }
  if (method === "GET" && /^\/api\/events\/[^/]+$/.test(path))
    return {
      responses: {
        200: editorialArticleSchema,
        404: editorialErrorResponseSchema,
      },
    }
  if (method === "GET" && path === "/api/news")
    return {
      query: newsListQuerySchema,
      responses: {
        200: recommendationResponseSchema,
        500: newsErrorResponseSchema,
      },
    }
  if (method === "GET" && path === "/api/community-posts/spotlight")
    return {
      responses: {
        200: editorialSpotlightSchema,
        500: editorialErrorResponseSchema,
      },
    }
  if (method === "GET" && path === "/api/homepage-links")
    return {
      responses: {
        200: homepageLinksSchema,
        500: homepageLinkErrorResponseSchema,
      },
    }
  if (method === "GET" && path === "/api/policy")
    return {
      responses: {
        200: publicPolicyListSchema,
        500: policyErrorResponseSchema,
      },
    }
  if (method === "GET" && path === "/api/policy/registration")
    return {
      responses: {
        200: registrationPolicyListSchema,
        500: policyErrorResponseSchema,
      },
    }
  if (method === "GET" && path === "/api/birthdays")
    return {
      responses: {
        200: catalogBirthdaysSchema,
        500: adminCatalogHttpErrorSchema,
      },
    }
  if (method === "GET" && path === "/api/wiki/catalog")
    return {
      query: wikiCatalogQuerySchema,
      responses: {
        200: [wikiPublicCatalogSchema, wikiErrorResponseSchema],
        400: wikiHttpErrorResponseSchema,
        500: wikiHttpErrorResponseSchema,
      },
    }
  if (method === "GET" && path === "/api/wiki/random_idol")
    return {
      responses: {
        200: [wikiRandomIdolSchema, wikiErrorResponseSchema],
        400: wikiHttpErrorResponseSchema,
        500: wikiHttpErrorResponseSchema,
      },
    }
  if (method === "GET" && path === "/api/wiki/random_bg")
    return {
      responses: {
        200: [wikiRandomBackgroundSchema, wikiErrorResponseSchema],
        400: wikiHttpErrorResponseSchema,
        500: wikiHttpErrorResponseSchema,
      },
    }
  if (method === "GET" && path === "/api/wiki/stories")
    return {
      query: wikiStoriesQuerySchema,
      responses: {
        200: [wikiPublicStoriesSchema, wikiErrorResponseSchema],
        400: wikiHttpErrorResponseSchema,
        500: wikiHttpErrorResponseSchema,
      },
    }
  if (method === "GET" && path === "/api/cards")
    return {
      query: namecardListQuerySchema,
      responses: {
        200: namecardPageSchema,
        400: namecardErrorResponseSchema,
        500: namecardErrorResponseSchema,
        503: namecardListErrorResponseSchema,
      },
    }
  if (method === "GET" && path === "/api/cards/wall-insights")
    return {
      responses: {
        200: wallInsightsSchema,
        500: namecardErrorResponseSchema,
      },
    }
  if (method === "GET" && path === "/api/cards/random-ownerless")
    return {
      responses: {
        200: randomOwnerlessCardSchema,
        404: randomOwnerlessCardErrorSchema,
      },
    }
  // 深链与随机补充按编号取单张公开名片；静态段已在上方优先匹配。
  if (method === "GET" && /^\/api\/cards\/[^/]+$/.test(path))
    return {
      responses: {
        200: publicNamecardResponseSchema,
        400: namecardErrorResponseSchema,
        404: namecardErrorResponseSchema,
      },
    }
  if (method === "GET" && path === "/api/reactions")
    return {
      query: namecardReactionListQuerySchema,
      responses: {
        200: reactionSchema,
        400: namecardErrorResponseSchema,
        500: namecardErrorResponseSchema,
      },
    }

  const exchange = "/api/community/exchange"
  const messageErrors = {
    400: fudabaMessageErrorResponseSchema,
    401: fudabaMessageErrorResponseSchema,
    403: fudabaMessageErrorResponseSchema,
    404: fudabaMessageErrorResponseSchema,
    409: fudabaMessageErrorResponseSchema,
    410: fudabaMessageErrorResponseSchema,
    429: fudabaMessageErrorResponseSchema,
    500: fudabaMessageErrorResponseSchema,
    503: fudabaMessageErrorResponseSchema,
  }
  if (
    method === "GET" &&
    /^\/api\/community\/exchange\/offices\/[^/]+\/wall-layout$/.test(path)
  )
    return {
      query: fudabaMixedWallQuerySchema,
      responses: { 200: fudabaWallLayoutResponseSchema, ...messageErrors },
    }
  if (
    method === "GET" &&
    /^\/api\/community\/exchange\/offices\/[^/]+\/wall-scene$/.test(path)
  )
    return {
      query: fudabaMixedWallQuerySchema,
      responses: { 200: fudabaWallSceneResponseSchema, ...messageErrors },
    }
  if (
    method === "GET" &&
    /^\/api\/community\/exchange\/offices\/[^/]+\/mixed-wall$/.test(path)
  )
    return {
      query: fudabaMixedWallQuerySchema,
      responses: { 200: fudabaMixedWallResponseSchema, ...messageErrors },
    }
  if (
    method === "GET" &&
    (/^\/api\/community\/exchange\/offices\/[^/]+\/messages$/.test(path) ||
      path === exchange + "/me/messages" ||
      path === exchange + "/messages")
  )
    return {
      query: fudabaMessageListQuerySchema,
      responses: { 200: fudabaMessageListResponseSchema, ...messageErrors },
    }
  if (
    method === "POST" &&
    /^\/api\/community\/exchange\/offices\/[^/]+\/messages$/.test(path)
  )
    return {
      body: fudabaMessageCreateRequestSchema,
      responses: {
        200: fudabaMessageResponseSchema,
        201: fudabaMessageResponseSchema,
        ...messageErrors,
      },
    }
  if (
    method === "GET" &&
    /^\/api\/community\/exchange\/messages\/[^/]+$/.test(path)
  )
    return { responses: { 200: fudabaMessageResponseSchema, ...messageErrors } }
  if (
    method === "PUT" &&
    /^\/api\/community\/exchange\/messages\/[^/]+$/.test(path)
  )
    return {
      body: fudabaMessageEditRequestSchema,
      responses: { 200: fudabaMessageResponseSchema, ...messageErrors },
    }
  if (
    method === "DELETE" &&
    /^\/api\/community\/exchange\/messages\/[^/]+$/.test(path)
  )
    return {
      responses: { 200: fudabaMessageDestroyResponseSchema, ...messageErrors },
    }
  if (
    method === "PUT" &&
    /^\/api\/community\/exchange\/messages\/[^/]+\/placement$/.test(path)
  )
    return {
      body: fudabaMessagePlacementRequestSchema,
      responses: { 200: fudabaMessageResponseSchema, ...messageErrors },
    }
  if (
    method === "PUT" &&
    /^\/api\/community\/exchange\/messages\/[^/]+\/(office-moderation|moderation)$/.test(
      path
    )
  )
    return {
      body: fudabaMessageModerationRequestSchema,
      responses: { 200: fudabaMessageResponseSchema, ...messageErrors },
    }

  if (
    method === "GET" &&
    (path === `${exchange}/series` || path === `${exchange}/office-series`)
  )
    return { responses: { 200: fudabaSeriesListSchema, ...fudabaErrors } }
  if (method === "GET" && path === `${exchange}/characters/candidates`)
    return {
      query: namecardCharacterCandidatesQuerySchema,
      responses: { 200: namecardCharacterCandidatesSchema, ...fudabaErrors },
    }
  if (method === "GET" && path === `${exchange}/characters`)
    return {
      responses: { 200: namecardCharacterCatalogSchema, ...fudabaErrors },
    }
  if (method === "GET" && path === `${exchange}/offices`)
    return {
      query: fudabaOfficeQuerySchema,
      responses: { 200: fudabaOfficePageSchema, ...fudabaErrors },
    }
  if (method === "GET" && path === `${exchange}/cards`)
    return {
      query: fudabaCardQuerySchema,
      responses: { 200: fudabaCardPageSchema, ...fudabaErrors },
    }
  if (method === "GET" && path === `${exchange}/cards/guest-submission`)
    return { responses: { 200: fudabaGuestSubmissionSettingsResponseSchema } }
  if (method === "POST" && path === `${exchange}/cards`)
    return {
      rawBody: {
        name: "Namecard creation multipart request",
        reason:
          "Card artwork and metadata arrive together as multipart form data.",
        schema: z.string().min(1),
        contentType: multipartFormDataContentTypeSchema,
      },
      responses: {
        201: z.union([
          fudabaGuestSubmissionResponseSchema,
          fudabaCardMutationResponseSchema,
        ]),
        ...fudabaErrors,
      },
    }
  if (
    method === "GET" &&
    /^\/api\/community\/exchange\/cards\/[^/]+\/reactions$/.test(path)
  )
    return {
      responses: { 200: fudabaCardReactionsResponseSchema, ...fudabaErrors },
    }
  if (
    (method === "PUT" || method === "DELETE") &&
    /^\/api\/community\/exchange\/cards\/[^/]+\/like$/.test(path)
  )
    return {
      body: z.object({}).strict(),
      responses: { 200: fudabaCardInteractionResponseSchema, ...fudabaErrors },
    }
  if (
    method === "GET" &&
    /^\/api\/community\/exchange\/offices\/[^/]+\/wall$/.test(path)
  )
    return {
      query: fudabaWallQuerySchema,
      responses: { 200: fudabaWallResponseSchema, ...fudabaErrors },
    }
  if (
    method === "PUT" &&
    /^\/api\/community\/exchange\/offices\/[^/]+\/cards\/[^/]+\/world-placement$/.test(
      path
    )
  )
    return {
      body: fudabaWorldPlacementRequestSchema,
      responses: {
        200: fudabaWorldPlacementResponseSchema,
        201: fudabaWorldPlacementResponseSchema,
        ...fudabaErrors,
      },
    }
  if (
    method === "GET" &&
    /^\/api\/community\/exchange\/offices\/[^/]+$/.test(path)
  )
    return { responses: { 200: fudabaOfficeDetailSchema, ...fudabaErrors } }
  if (method === "GET" && path === `${exchange}/map/config`)
    return { responses: { 200: fudabaMapConfigSchema, ...fudabaErrors } }
  if (method === "GET" && path === `${exchange}/map/offices`)
    return {
      query: fudabaMapQuerySchema,
      responses: { 200: fudabaMapOfficeListSchema, ...fudabaErrors },
    }
  if (method === "GET" && path === `${exchange}/places/reverse`)
    return {
      query: fudabaPlaceReverseQuerySchema,
      responses: { 200: fudabaPlaceReverseResponseSchema, ...fudabaErrors },
    }
  if (method === "GET" && path === `${exchange}/places/search`)
    return {
      query: fudabaPlaceSearchQuerySchema,
      responses: { 200: fudabaPlaceSearchResponseSchema, ...fudabaErrors },
    }
  if (
    method === "GET" &&
    (path === `${exchange}/me/series` ||
      path === `${exchange}/me/office-series`)
  )
    return {
      query: fudabaIgnoredQuerySchema,
      responses: { 200: fudabaSeriesListSchema, ...fudabaErrors },
    }
  if (
    method === "PUT" &&
    (path === `${exchange}/uploads/front` ||
      path === `${exchange}/uploads/back`)
  )
    return {
      rawBody: {
        name: "Owner card media multipart request",
        reason:
          "One image, owner card ID and expected revision form a non-JSON boundary.",
        schema: z
          .string()
          .min(1)
          .refine((body) => {
            const fields = Array.from(
              body.matchAll(
                /content-disposition:\s*form-data;\s*name="([^"]+)"/gi
              ),
              (match) => match[1]
            ).sort()
            return fields.join(",") === "cardId,expectedRevision,image"
          }, "expected exactly image, cardId and expectedRevision fields"),
        contentType: multipartFormDataContentTypeSchema,
      },
      responses: { 200: fudabaCardMutationResponseSchema, ...fudabaErrors },
    }
  if (method === "POST" && path === `${exchange}/me/notifications/read`)
    return {
      body: namecardNotificationReadRequestSchema,
      responses: {
        200: namecardNotificationReadResponseSchema,
        401: fudabaCardClaimErrorSchema,
      },
    }
  if (method === "GET" && path === `${exchange}/me/cards`)
    return {
      query: fudabaIgnoredQuerySchema,
      responses: { 200: fudabaOwnerCardListSchema, ...fudabaErrors },
    }
  // 精确匹配必须排在下面的名片详情正则之前，否则 `/cards/layout` 会被当成详情。
  if (method === "GET" && path === `${exchange}/me/cards/layout`)
    return {
      query: fudabaIgnoredQuerySchema,
      responses: { 200: namecardCardLayoutSchema, ...fudabaErrors },
    }
  if (method === "PUT" && path === `${exchange}/me/cards/layout`)
    return {
      body: namecardCardLayoutRequestSchema,
      responses: { 200: namecardCardLayoutSchema, ...fudabaErrors },
    }
  if (
    method === "GET" &&
    /^\/api\/community\/exchange\/me\/cards\/[^/]+$/.test(path)
  )
    return { responses: { 200: fudabaOwnerCardDetailSchema, ...fudabaErrors } }
  if (
    method === "PUT" &&
    /^\/api\/community\/exchange\/me\/cards\/[^/]+$/.test(path)
  )
    return {
      body: fudabaCardUpdateRequestSchema,
      responses: { 200: fudabaCardMutationResponseSchema, ...fudabaErrors },
    }
  if (
    method === "POST" &&
    /^\/api\/community\/exchange\/cards\/[^/]+\/feedback$/.test(path)
  )
    return {
      body: createNamecardFeedbackRequestSchema,
      responses: { 200: namecardFeedbackMutationSchema, ...fudabaErrors },
    }
  if (
    method === "PUT" &&
    /^\/api\/community\/exchange\/me\/cards\/[^/]+\/media$/.test(path)
  )
    return {
      rawBody: {
        name: "Ordered card artwork multipart request",
        reason:
          "Artwork slots travel as repeated images plus a JSON order, which JSON cannot express.",
        schema: z
          .string()
          .min(1)
          .refine((body) => {
            const names = Array.from(
              body.matchAll(
                /content-disposition:\s*form-data;\s*name="([^"]+)"/gi
              ),
              (match) => match[1]
            )
            const images = names.filter((name) => name === "images")
            const others = names.filter((name) => name !== "images").sort()
            return (
              images.length > 0 && others.join(",") === "expectedRevision,order"
            )
          }, "expected images plus expectedRevision and order fields"),
        contentType: multipartFormDataContentTypeSchema,
      },
      responses: { 200: fudabaCardMutationResponseSchema, ...fudabaErrors },
    }
  if (method === "POST" && path === `${exchange}/offices`)
    return {
      body: fudabaOfficeFieldsRequestSchema,
      responses: { 200: fudabaOfficeMutationResponseSchema, ...fudabaErrors },
    }
  if (method === "GET" && path === `${exchange}/me/collection`)
    return {
      query: namecardCollectionQuerySchema,
      responses: { 200: namecardCollectionPageSchema, ...fudabaErrors },
    }
  if (method === "GET" && path === `${exchange}/me/offices`)
    return {
      query: fudabaIgnoredQuerySchema,
      responses: { 200: fudabaOwnerOfficeListSchema, ...fudabaErrors },
    }
  if (
    method === "GET" &&
    /^\/api\/community\/exchange\/me\/offices\/[^/]+$/.test(path)
  )
    return {
      responses: { 200: fudabaOwnerOfficeDetailSchema, ...fudabaErrors },
    }
  if (
    method === "PUT" &&
    /^\/api\/community\/exchange\/me\/offices\/[^/]+$/.test(path)
  )
    return {
      body: fudabaOfficeUpdateRequestSchema,
      responses: { 200: fudabaOfficeMutationResponseSchema, ...fudabaErrors },
    }
  if (
    method === "GET" &&
    /^\/api\/community\/exchange\/me\/offices\/[^/]+\/location$/.test(path)
  )
    return {
      responses: { 200: fudabaOwnerLocationDetailSchema, ...fudabaErrors },
    }
  if (
    method === "PUT" &&
    /^\/api\/community\/exchange\/me\/offices\/[^/]+\/location$/.test(path)
  )
    return {
      body: fudabaOwnerLocationSaveRequestSchema,
      responses: {
        200: fudabaOwnerLocationMutationResponseSchema,
        ...fudabaErrors,
      },
    }
  if (
    method === "DELETE" &&
    /^\/api\/community\/exchange\/me\/offices\/[^/]+\/location$/.test(path)
  )
    return {
      body: fudabaRevisionRequestSchema,
      responses: {
        200: fudabaOwnerLocationWithdrawalResponseSchema,
        ...fudabaErrors,
      },
    }
  if (
    method === "PUT" &&
    /^\/api\/community\/exchange\/offices\/[^/]+\/cards\/[^/]+\/placement$/.test(
      path
    )
  )
    return {
      body: fudabaCardPlacementSaveRequestSchema,
      responses: {
        200: fudabaCardPlacementSaveResponseSchema,
        201: fudabaCardPlacementSaveResponseSchema,
        ...fudabaErrors,
      },
    }
  if (
    method === "DELETE" &&
    /^\/api\/community\/exchange\/offices\/[^/]+\/cards\/[^/]+\/placement$/.test(
      path
    )
  )
    return {
      body: fudabaCardPlacementDeleteRequestSchema,
      responses: {
        200: fudabaCardPlacementDeleteResponseSchema,
        ...fudabaErrors,
      },
    }
  if (
    method === "POST" &&
    /^\/api\/community\/exchange\/legacy-cards\/[^/]+\/claims$/.test(path)
  )
    return {
      body: fudabaLegacyCardClaimRequestSchema,
      responses: {
        200: claimMutationSchema,
        201: claimMutationSchema,
        ...fudabaClaimErrors,
      },
    }
  if (
    method === "POST" &&
    /^\/api\/community\/exchange\/cards\/[^/]+\/supplements$/.test(path)
  )
    return {
      body: fudabaCardSupplementRequestSchema,
      responses: {
        200: supplementMutationSchema,
        201: supplementMutationSchema,
        ...fudabaClaimErrors,
      },
    }

  if (method === "GET" && path === "/api/platform/auth/oauth/providers")
    return {
      responses: {
        200: platformOAuthProvidersResponseSchema,
        500: platformHttpErrorSchema,
      },
    }
  if (method === "GET" && path === "/api/platform/auth/session")
    return {
      responses: { 200: platformSessionSchema, 401: platformHttpErrorSchema },
    }
  if (method === "POST" && path === "/api/platform/auth/refresh")
    return {
      responses: { 200: platformSessionSchema, 401: platformHttpErrorSchema },
    }
  if (method === "POST" && path === "/api/platform/auth/logout")
    return {
      responses: { 200: successFlagSchema, 401: platformHttpErrorSchema },
    }
  if (method === "POST" && path === "/api/platform/auth/login")
    return {
      body: platformLoginRequestSchema,
      responses: {
        200: platformSessionSchema,
        400: platformHttpErrorSchema,
        401: platformHttpErrorSchema,
      },
    }
  if (
    method === "POST" &&
    path === "/api/platform/auth/register/verification-code"
  )
    return {
      body: platformRegistrationVerificationRequestSchema,
      responses: {
        200: platformRegistrationVerificationResponseSchema,
        202: platformRegistrationVerificationResponseSchema,
        400: platformHttpErrorSchema,
        429: platformHttpErrorSchema,
      },
    }
  if (method === "POST" && path === "/api/platform/auth/register")
    return {
      body: platformRegisterRequestSchema,
      responses: {
        200: platformSessionSchema,
        201: platformSessionSchema,
        400: platformHttpErrorSchema,
        409: platformHttpErrorSchema,
      },
    }
  if (method === "GET" && path === "/api/platform/me")
    return {
      responses: {
        200: platformProfileResponseSchema,
        401: platformHttpErrorSchema,
      },
    }
  if (method === "GET" && path === "/api/platform/me/accounts")
    return {
      responses: {
        200: myPlatformAccountsSchema,
        401: platformHttpErrorSchema,
      },
    }
  if (method === "GET" && path === "/api/platform/me/sessions")
    return {
      responses: { 200: platformSessionListResponseSchema },
    }
  if (method === "GET" && path === "/api/platform/me/oauth-links")
    return {
      responses: {
        200: platformOAuthLinkListResponseSchema,
      },
    }
  if (method === "PUT" && path === "/api/platform/me/avatar")
    return {
      rawBody: {
        name: "Platform avatar upload multipart body",
        reason:
          "Avatar uploads carry one image and the current profile revision.",
        schema: platformAvatarMultipartSchema,
        contentType: multipartFormDataContentTypeSchema,
      },
      responses: {
        200: platformProfileMutationResponseSchema,
        400: platformProfileHttpErrorSchema,
        401: platformProfileHttpErrorSchema,
        403: platformProfileHttpErrorSchema,
        409: platformProfileHttpErrorSchema,
        413: platformProfileHttpErrorSchema,
        429: platformProfileHttpErrorSchema,
        500: platformProfileHttpErrorSchema,
      },
    }
  if (method === "DELETE" && path === "/api/platform/me/avatar")
    return {
      body: platformAvatarRemovalRequestSchema,
      responses: {
        200: platformProfileMutationResponseSchema,
        400: platformProfileHttpErrorSchema,
        401: platformProfileHttpErrorSchema,
        403: platformProfileHttpErrorSchema,
        409: platformProfileHttpErrorSchema,
        429: platformProfileHttpErrorSchema,
        500: platformProfileHttpErrorSchema,
      },
    }
  if (method === "PUT" && path === "/api/platform/me")
    return {
      body: platformProfileUpdateRequestSchema,
      responses: {
        200: platformProfileMutationResponseSchema,
        400: platformProfileHttpErrorSchema,
        401: platformProfileHttpErrorSchema,
        409: platformProfileHttpErrorSchema,
      },
    }

  if (method === "GET" && path === "/api/admin/homepage-links")
    return {
      responses: { 200: homepageLinksSchema, ...protectedErrors },
    }
  if (method === "PUT" && path === "/api/admin/homepage-links/navigation/order")
    return {
      body: homepageLinkOrderRequestSchema,
      responses: { 200: successFlagSchema, ...protectedErrors },
    }
  if (method === "GET" && path === "/api/admin/community/exchange/offices")
    return {
      query: adminOfficeReviewQuerySchema,
      responses: {
        200: [adminOfficeReviewListSchema, adminOfficeHttpErrorSchema],
        400: adminOfficeHttpErrorSchema,
        401: adminOfficeHttpErrorSchema,
        403: adminOfficeHttpErrorSchema,
      },
    }
  if (
    method === "PUT" &&
    /^\/api\/admin\/community\/exchange\/offices\/[^/]+\/review$/.test(path)
  )
    return {
      body: adminOfficeReviewRequestSchema,
      responses: {
        200: [adminOfficeMutationSchema, adminOfficeHttpErrorSchema],
        400: adminOfficeHttpErrorSchema,
        401: adminOfficeHttpErrorSchema,
        403: adminOfficeHttpErrorSchema,
        404: adminOfficeHttpErrorSchema,
        409: adminOfficeHttpErrorSchema,
        500: adminOfficeHttpErrorSchema,
      },
    }
  if (
    /^\/api\/admin\/community\/exchange\/offices\/[^/]+$/.test(path) &&
    (method === "GET" || method === "PUT")
  )
    return {
      ...(method === "PUT" ? { body: fudabaOfficeUpdateRequestSchema } : {}),
      responses: {
        200:
          method === "GET"
            ? adminOfficeReviewDetailSchema
            : adminOfficeMutationSchema,
        400: adminOfficeHttpErrorSchema,
        401: adminOfficeHttpErrorSchema,
        403: adminOfficeHttpErrorSchema,
        404: adminOfficeHttpErrorSchema,
        409: adminOfficeHttpErrorSchema,
        500: adminOfficeHttpErrorSchema,
      },
    }
  if (
    method === "GET" &&
    path === "/api/admin/community/exchange/office-series"
  )
    return {
      responses: {
        200: fudabaSeriesListSchema,
        401: adminOfficeHttpErrorSchema,
        403: adminOfficeHttpErrorSchema,
        500: adminOfficeHttpErrorSchema,
      },
    }
  if (method === "GET" && path === "/api/admin/community/exchange/map/config")
    return {
      responses: {
        200: fudabaMapConfigSchema,
        401: adminOfficeHttpErrorSchema,
        403: adminOfficeHttpErrorSchema,
        503: adminOfficeHttpErrorSchema,
      },
    }
  if (
    method === "GET" &&
    path === "/api/admin/community/exchange/places/search"
  )
    return {
      query: fudabaPlaceSearchQuerySchema,
      responses: {
        200: fudabaPlaceSearchResponseSchema,
        400: adminOfficeHttpErrorSchema,
        401: adminOfficeHttpErrorSchema,
        403: adminOfficeHttpErrorSchema,
        429: adminOfficeHttpErrorSchema,
        503: adminOfficeHttpErrorSchema,
      },
    }
  if (
    method === "GET" &&
    path === "/api/admin/community/exchange/places/reverse"
  )
    return {
      query: fudabaPlaceReverseQuerySchema,
      responses: {
        200: fudabaPlaceReverseResponseSchema,
        400: adminOfficeHttpErrorSchema,
        401: adminOfficeHttpErrorSchema,
        403: adminOfficeHttpErrorSchema,
        429: adminOfficeHttpErrorSchema,
        502: adminOfficeHttpErrorSchema,
        503: adminOfficeHttpErrorSchema,
      },
    }
  if (method === "GET" && path === "/api/admin/community/exchange/card-reviews")
    return {
      responses: {
        200: [registeredCardReviewListSchema, fudabaCardClaimErrorSchema],
        400: fudabaCardClaimErrorSchema,
        401: fudabaAdminCardClaimHttpErrorSchema,
        403: fudabaAdminCardClaimHttpErrorSchema,
      },
    }
  if (
    method === "PUT" &&
    /^\/api\/admin\/community\/exchange\/card-reviews\/[^/]+$/.test(path)
  )
    return {
      body: fudabaCardReviewRequestSchema,
      responses: {
        200: [reviewMutationSchema, fudabaCardClaimErrorSchema],
        400: fudabaCardClaimErrorSchema,
        401: fudabaAdminCardClaimHttpErrorSchema,
        403: fudabaAdminCardClaimHttpErrorSchema,
      },
    }
  if (method === "GET" && path === "/api/admin/community/exchange/card-claims")
    return {
      responses: {
        200: [adminCardClaimListSchema, fudabaCardClaimErrorSchema],
        400: fudabaCardClaimErrorSchema,
        401: fudabaAdminCardClaimHttpErrorSchema,
        403: fudabaAdminCardClaimHttpErrorSchema,
      },
    }
  if (
    method === "PUT" &&
    /^\/api\/admin\/community\/exchange\/card-claims\/[^/]+$/.test(path)
  )
    return {
      body: fudabaCardReviewRequestSchema,
      responses: {
        200: [reviewMutationSchema, fudabaCardClaimErrorSchema],
        400: fudabaCardClaimErrorSchema,
        401: fudabaAdminCardClaimHttpErrorSchema,
        403: fudabaAdminCardClaimHttpErrorSchema,
      },
    }
  if (method === "GET" && path === "/api/admin/community/exchange/review-queue")
    return {
      query: reviewQueueQuerySchemaRef,
      responses: {
        200: [reviewQueueListSchema, fudabaCardClaimErrorSchema],
        400: fudabaCardClaimErrorSchema,
        401: fudabaAdminCardClaimHttpErrorSchema,
        403: fudabaAdminCardClaimHttpErrorSchema,
      },
    }
  if (
    method === "GET" &&
    path === "/api/admin/community/exchange/card-supplements"
  )
    return {
      responses: {
        200: [supplementListSchema, fudabaCardClaimErrorSchema],
        400: fudabaCardClaimErrorSchema,
        401: fudabaAdminCardClaimHttpErrorSchema,
        403: fudabaAdminCardClaimHttpErrorSchema,
      },
    }
  if (
    method === "GET" &&
    /^\/api\/admin\/community\/exchange\/card-supplements\/[^/]+$/.test(path)
  )
    return {
      responses: {
        200: [adminCardSupplementDetailSchema, fudabaCardClaimErrorSchema],
        401: fudabaAdminCardClaimHttpErrorSchema,
        403: fudabaAdminCardClaimHttpErrorSchema,
        404: fudabaCardClaimErrorSchema,
      },
    }
  if (
    method === "PUT" &&
    /^\/api\/admin\/community\/exchange\/card-supplements\/[^/]+$/.test(path)
  )
    return {
      body: fudabaSupplementReviewRequestSchema,
      responses: {
        200: [supplementMutationSchema, fudabaCardClaimErrorSchema],
        400: fudabaCardClaimErrorSchema,
        401: fudabaAdminCardClaimHttpErrorSchema,
        403: fudabaAdminCardClaimHttpErrorSchema,
        404: fudabaCardClaimErrorSchema,
        409: fudabaCardClaimErrorSchema,
      },
    }
  if (method === "GET" && /^\/api\/users\/[^/]+$/.test(path))
    return {
      responses: { 200: publicProfileSchema, 404: namecardErrorResponseSchema },
    }
  if (method === "GET" && /^\/api\/users\/[^/]+\/cards$/.test(path))
    return {
      responses: { 200: namecardPageSchema, 404: namecardErrorResponseSchema },
    }
  if (path === "/api/admin/cards/guest-submission") {
    if (method === "GET")
      return { responses: { 200: fudabaGuestSubmissionSettingsResponseSchema } }
    if (method === "PUT")
      return {
        body: adminFudabaGuestSubmissionSettingsRequestSchema,
        responses: { 200: fudabaGuestSubmissionSettingsResponseSchema },
      }
  }
  if (method === "GET" && path === "/api/admin/cards")
    return {
      query: adminNamecardListQuerySchema,
      responses: {
        200: adminNamecardListResponseSchema,
        401: adminNamecardHttpErrorSchema,
      },
    }
  if (method === "GET" && /^\/api\/admin\/cards\/[^/]+\/diff$/.test(path))
    return {
      responses: {
        200: adminNamecardDiffSchema,
        401: adminNamecardHttpErrorSchema,
        403: adminNamecardHttpErrorSchema,
        404: namecardErrorResponseSchema,
      },
    }
  if (method === "POST" && /^\/api\/admin\/cards\/approve\/[^/]+$/.test(path))
    return {
      body: expectedNamecardRevisionRequestSchema,
      responses: {
        200: adminNamecardMutationSchema,
        400: namecardErrorResponseSchema,
        401: adminNamecardHttpErrorSchema,
        403: adminNamecardHttpErrorSchema,
        404: namecardErrorResponseSchema,
        409: namecardErrorResponseSchema,
        410: namecardErrorResponseSchema,
      },
    }
  if (method === "POST" && /^\/api\/admin\/cards\/reject\/[^/]+$/.test(path))
    return {
      body: rejectedNamecardRequestSchema,
      responses: {
        200: successFlagSchema,
        400: namecardErrorResponseSchema,
        401: adminNamecardHttpErrorSchema,
        403: adminNamecardHttpErrorSchema,
        404: namecardErrorResponseSchema,
        409: namecardErrorResponseSchema,
        410: namecardErrorResponseSchema,
      },
    }
  if (method === "POST" && /^\/api\/admin\/cards\/lock\/[^/]+$/.test(path))
    return {
      body: lockedNamecardRequestSchema,
      responses: {
        200: namecardMutationResponseSchema,
        400: namecardErrorResponseSchema,
        401: adminNamecardHttpErrorSchema,
        403: adminNamecardHttpErrorSchema,
        404: namecardErrorResponseSchema,
        409: namecardErrorResponseSchema,
        410: namecardErrorResponseSchema,
      },
    }
  if (method === "POST" && /^\/api\/admin\/cards\/flag\/[^/]+$/.test(path))
    return {
      body: flaggedNamecardRequestSchema,
      responses: {
        200: namecardMutationResponseSchema,
        400: namecardErrorResponseSchema,
        401: adminNamecardHttpErrorSchema,
        403: adminNamecardHttpErrorSchema,
        404: namecardErrorResponseSchema,
        409: namecardErrorResponseSchema,
        410: namecardErrorResponseSchema,
      },
    }
  if (method === "POST" && /^\/api\/admin\/cards\/unlock\/[^/]+$/.test(path))
    return {
      body: expectedNamecardRevisionRequestSchema,
      responses: {
        200: namecardMutationResponseSchema,
        400: namecardErrorResponseSchema,
        401: adminNamecardHttpErrorSchema,
        403: adminNamecardHttpErrorSchema,
        404: namecardErrorResponseSchema,
        409: namecardErrorResponseSchema,
        410: namecardErrorResponseSchema,
      },
    }
  if (method === "GET" && path === "/api/admin/cards/audit/locks")
    return {
      query: namecardLockAuditQuerySchema,
      responses: {
        200: namecardLockAuditListResponseSchema,
        401: adminNamecardHttpErrorSchema,
        403: adminNamecardHttpErrorSchema,
      },
    }
  if (method === "GET" && path === "/api/admin/cards/audit/feedback")
    return {
      query: namecardFeedbackAuditQuerySchema,
      responses: {
        200: namecardFeedbackAuditListResponseSchema,
        401: adminNamecardHttpErrorSchema,
        403: adminNamecardHttpErrorSchema,
      },
    }
  if (method === "GET" && path === "/api/admin/cards/feedback")
    return {
      query: adminNamecardFeedbackListQuerySchema,
      responses: {
        200: adminNamecardFeedbackListResponseSchema,
        401: adminNamecardHttpErrorSchema,
        403: adminNamecardHttpErrorSchema,
      },
    }
  if (
    method === "POST" &&
    /^\/api\/admin\/cards\/feedback\/[^/]+\/resolve$/.test(path)
  )
    return {
      body: resolveNamecardFeedbackRequestSchema,
      responses: {
        200: namecardFeedbackMutationSchema,
        400: namecardErrorResponseSchema,
        401: adminNamecardHttpErrorSchema,
        403: adminNamecardHttpErrorSchema,
        404: namecardFeedbackMutationSchema,
      },
    }
  if (method === "PUT" && /^\/api\/admin\/cards\/[^/]+$/.test(path))
    return {
      body: adminNamecardUpdateRequestSchema,
      responses: {
        200: adminNamecardDiffSchema,
        400: namecardErrorResponseSchema,
        401: adminNamecardHttpErrorSchema,
        403: adminNamecardHttpErrorSchema,
        404: namecardErrorResponseSchema,
        409: namecardErrorResponseSchema,
      },
    }
  if (method === "DELETE" && /^\/api\/admin\/cards\/[^/]+$/.test(path))
    return {
      body: adminNamecardDeleteRequestSchema,
      responses: {
        200: adminNamecardMutationSchema,
        400: namecardErrorResponseSchema,
        401: adminNamecardHttpErrorSchema,
        403: adminNamecardHttpErrorSchema,
        404: namecardErrorResponseSchema,
        409: namecardErrorResponseSchema,
      },
    }
  if (method === "GET" && path === "/api/admin/accounts")
    return {
      responses: {
        200: adminAccountListSchema,
        401: adminAccountEndpointErrorResponseSchema,
        403: adminAccountEndpointErrorResponseSchema,
      },
    }
  if (method === "GET" && path === "/api/admin/platform/email")
    return {
      responses: {
        200: adminPlatformEmailSettingsResponseSchema,
        401: adminPlatformEmailHttpErrorSchema,
        403: adminPlatformEmailHttpErrorSchema,
        500: adminPlatformEmailHttpErrorSchema,
      },
    }
  if (method === "PUT" && path === "/api/admin/platform/email")
    return {
      body: adminPlatformEmailConfigurationWriteRequestSchema,
      responses: {
        200: adminPlatformEmailMutationResponseSchema,
        400: adminPlatformEmailHttpErrorSchema,
        401: adminPlatformEmailHttpErrorSchema,
        403: adminPlatformEmailHttpErrorSchema,
        409: adminPlatformEmailHttpErrorSchema,
        500: adminPlatformEmailHttpErrorSchema,
        502: adminPlatformEmailHttpErrorSchema,
      },
    }
  if (method === "POST" && path === "/api/admin/platform/email/test")
    return {
      body: adminPlatformEmailConfigurationTestRequestSchema,
      responses: {
        200: adminPlatformEmailTestResponseSchema,
        400: adminPlatformEmailHttpErrorSchema,
        401: adminPlatformEmailHttpErrorSchema,
        403: adminPlatformEmailHttpErrorSchema,
        409: adminPlatformEmailHttpErrorSchema,
        500: adminPlatformEmailHttpErrorSchema,
        502: adminPlatformEmailHttpErrorSchema,
      },
    }
  if (method === "GET" && path === "/api/admin/site-packages")
    return {
      responses: {
        200: sitePackageListSchema,
        401: sitePackageHttpErrorSchema,
      },
    }
  if (method === "GET" && path === "/api/community/content")
    return {
      responses: {
        200: communityContentSchema,
        500: communityContentErrorResponseSchema,
      },
    }
  if (method === "GET" && /^\/api\/koma\/[^/]+$/.test(path))
    return {
      responses: { 200: komaOverlaySchema, 400: komaErrorResponseSchema },
    }
  if (method === "GET" && /^\/api\/admin\/koma\/[^/]+$/.test(path))
    return { responses: { 200: adminKomaOverlaySchema, ...protectedErrors } }
  const komaWrite =
    /^\/api\/admin\/koma\/[^/]+\/(?:(translations)\/[^/]+|comics\/[^/]+\/\d+)$/.exec(
      path
    )
  if (method === "DELETE" && komaWrite)
    return { responses: { 200: adminKomaDeleteSchema, ...protectedErrors } }
  if (method === "PUT" && komaWrite)
    return {
      rawBody: {
        name: "koma multipart request",
        reason: "FormData is a Web-local non-JSON boundary",
        schema: komaMultipartSchema,
        contentType: multipartFormDataContentTypeSchema,
      },
      responses: {
        200: komaWrite[1]
          ? adminKomaTranslationSaveSchema
          : adminKomaComicSaveSchema,
        ...protectedErrors,
        409: komaErrorResponseSchema,
        413: komaErrorResponseSchema,
      },
    }
  if (method === "GET" && path === "/api/admin/community-content")
    return {
      responses: {
        200: adminCommunityContentSnapshotSchema,
        ...protectedErrors,
      },
    }
  if (method === "PUT" && path === "/api/admin/community-content")
    return {
      body: adminCommunityContentUpdateRequestSchema,
      responses: {
        200: adminCommunityContentUpdateSchema,
        ...protectedErrors,
        409: communityContentErrorResponseSchema,
      },
    }
  if (method === "POST" && path === "/api/admin/community-content/images")
    return {
      rawBody: {
        name: "community image multipart request",
        reason: "FormData is a Web-local non-JSON boundary",
        schema: aboutAvatarMultipartSchema,
        contentType: multipartFormDataContentTypeSchema,
      },
      responses: {
        200: adminCommunityContentImageUploadSchema,
        ...protectedErrors,
        413: communityContentErrorResponseSchema,
      },
    }
  if (method === "GET" && path === "/api/admin/producer-map")
    return {
      responses: { 200: producerMapAdminSnapshotSchema, ...protectedErrors },
    }
  if (method === "GET" && path === "/api/admin/policy")
    return {
      responses: { 200: adminPolicySnapshotSchema, ...protectedErrors },
    }
  if (method === "POST" && path === "/api/admin/policy")
    return {
      body: adminPolicyCreateRequestSchema,
      responses: {
        200: adminPolicyMutationSchema,
        ...protectedErrors,
        400: policyErrorResponseSchema,
        409: policyErrorResponseSchema,
      },
    }
  if (method === "PUT" && path === "/api/admin/policy/order")
    return {
      body: adminPolicyOrderRequestSchema,
      responses: {
        200: adminPolicyOrderResponseSchema,
        ...protectedErrors,
        409: policyErrorResponseSchema,
      },
    }
  if (method === "PUT" && path === "/api/admin/policy/registration")
    return {
      body: adminPolicyRegistrationRequestSchema,
      responses: {
        200: adminPolicyRegistrationResponseSchema,
        ...protectedErrors,
        409: policyErrorResponseSchema,
      },
    }
  if (method === "PUT" && /^\/api\/admin\/policy\/[^/]+$/.test(path))
    return {
      body: adminPolicyUpdateRequestSchema,
      responses: {
        200: adminPolicyMutationSchema,
        ...protectedErrors,
        400: policyErrorResponseSchema,
        404: policyErrorResponseSchema,
        409: policyErrorResponseSchema,
      },
    }
  if (method === "DELETE" && /^\/api\/admin\/policy\/[^/]+$/.test(path))
    return {
      body: adminPolicyDeleteRequestSchema,
      responses: {
        200: adminPolicyDeleteResponseSchema,
        ...protectedErrors,
        409: policyErrorResponseSchema,
      },
    }
  if (method === "GET" && path === "/api/admin/about")
    return {
      responses: { 200: aboutAdminSnapshotSchema, ...protectedErrors },
    }
  if (method === "PUT" && path === "/api/admin/about")
    return {
      body: aboutPageUpdateRequestSchema,
      responses: { 200: aboutAdminUpdateSchema, ...protectedErrors },
    }
  if (method === "POST" && path === "/api/admin/about/member-avatar")
    return {
      rawBody: {
        name: "about avatar multipart request",
        reason:
          "FormData is a Web-local non-JSON boundary without a shared request schema",
        schema: aboutAvatarMultipartSchema,
        contentType: multipartFormDataContentTypeSchema,
      },
      responses: { 200: aboutImageUploadSchema, ...protectedErrors },
    }
  if (method === "GET" && path === "/api/admin/catalog")
    return {
      responses: {
        200: adminCatalogSchema,
        401: adminCatalogHttpErrorSchema,
        403: adminCatalogHttpErrorSchema,
        500: adminCatalogHttpErrorSchema,
      },
    }
  if (method === "PUT" && path === "/api/admin/catalog/profiles")
    return {
      body: adminCatalogProfileRequestSchema,
      responses: {
        200: adminCatalogMutationSchema,
        400: adminCatalogHttpErrorSchema,
        403: adminCatalogHttpErrorSchema,
        409: adminCatalogHttpErrorSchema,
      },
    }
  if (method === "PUT" && path === "/api/admin/catalog/group-kind")
    return {
      body: adminCatalogGroupKindRequestSchema,
      responses: {
        200: adminCatalogMutationSchema,
        400: adminCatalogHttpErrorSchema,
        403: adminCatalogHttpErrorSchema,
        409: adminCatalogHttpErrorSchema,
      },
    }
  if (method === "PUT" && path === "/api/admin/catalog/wiki-bindings")
    return {
      body: adminCatalogBindingRequestSchema,
      responses: {
        200: adminCatalogMutationSchema,
        400: adminCatalogHttpErrorSchema,
        403: adminCatalogHttpErrorSchema,
        409: adminCatalogHttpErrorSchema,
      },
    }
  if (method === "GET" && path === "/api/admin/cards/characters/agencies")
    return {
      responses: { 200: namecardCharacterAgencyListSchema, ...protectedErrors },
    }
  if (method === "GET" && path === "/api/admin/cards/characters")
    return {
      query: namecardCharacterListQuerySchema,
      responses: { 200: namecardCharacterListSchema, ...protectedErrors },
    }
  if (method === "GET" && path === "/api/admin/wiki/catalog")
    return {
      responses: {
        200: [wikiAdminCatalogSchema, wikiErrorResponseSchema],
        400: wikiHttpErrorResponseSchema,
        401: wikiHttpErrorResponseSchema,
        403: wikiHttpErrorResponseSchema,
        500: wikiHttpErrorResponseSchema,
      },
    }
  if (
    method === "GET" &&
    /^\/api\/admin\/wiki\/agencies\/[^/]+\/story-cover-assets$/.test(path)
  )
    return {
      responses: {
        200: [wikiStoryCoverAssetsSchema, wikiErrorResponseSchema],
        400: wikiHttpErrorResponseSchema,
        401: wikiHttpErrorResponseSchema,
        403: wikiHttpErrorResponseSchema,
        500: wikiHttpErrorResponseSchema,
      },
    }

  throw new Error(`No contracts catalog entry for ${method} ${path}`)
}
