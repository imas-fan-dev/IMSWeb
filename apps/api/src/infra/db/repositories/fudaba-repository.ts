import { SqlFudabaMessageRepository } from '@/infra/db/repositories/fudaba-message-repository';
import type { FudabaPublicWallRecord, FudabaWallQuery } from '@/ports/repositories/fudaba';
import {
    NAMECARD_ACCENT_FALLBACK,
    NAMECARD_FAVORITE_CHARACTER_LIMIT,
} from "@imsweb/contracts/fudaba/runtime";
import {
    classifyNamecardReviewRetry,
    fudabaReviewPolicy,
    isArtworkReorder,
    planNamecardReview,
    sameArtworkOrder,
    sameCardSubmission,
    type CardSubmissionSnapshot,
} from "@/ports/repositories/fudaba-review-policy";
import {
    cardPageObjectKey
} from "@/utils/storage/business-object-keys";
import { namecardSortKey } from "@/utils/sorting/namecard-sort-key";
import { syncNamecardPages } from "@/infra/db/repositories/namecard-page-sync";
import { NAMECARD_COMPAT_ORIGIN } from "@/infra/db/repositories/namecard-origins";
import { SqlNamecardTagRepository } from "@/infra/db/repositories/namecard-tag-repository";
import type {
    AuditLogInput,
    CardFavoriteSelectionRecord,
    CompleteFudabaClaimReviewInput,
    CompleteFudabaSupplementReviewInput,
    CreateFudabaCardClaimInput,
    CreateFudabaCardSupplementInput,
    CreateOwnedFudabaOfficeInput,
    CreateGuestFudabaCardInput,
    CreateOwnedFudabaCardInput,
    FudabaAdminCardClaimRecord,
    FudabaCardClaimRecord,
    FudabaCardClaimState,
    FudabaCardCredit,
    FudabaExchangeMode,
    FudabaCardInteractionStateRecord,
    FudabaCardReactionInput,
    FudabaCardReactionRecord,
    FudabaCardPlacementRecord,
    FudabaCardPlacementRemovalResult,
    FudabaCardPlacementSaveResult,
    FudabaCardRecord,
    FudabaCardPayload,
    FudabaCardSupplementRecord,
    FudabaCardMutationResult,
    FudabaClaimCreateResult,
    FudabaClaimReviewClaim,
    FudabaClaimReviewResult,
    FudabaSupplementCreateResult,
    FudabaSupplementReviewResult,
    CreateNamecardFeedbackInput,
    NamecardFeedbackReason,
    NamecardFeedbackRecord,
    NamecardFeedbackStatus,
    ResolveNamecardFeedbackInput,
    FudabaModerationCaseRecord,
    FudabaOfficeLocationMutationResult,
    FudabaOfficeLocationReviewRecord,
    FudabaOfficeCreateResult,
    FudabaOfficeMutationResult,
    FudabaOfficePublicLocationRecord,
    FudabaOfficeRecord,
    FudabaOfficeReviewRecord,
    FudabaOfficeReviewResult,
    FudabaOwnerOfficeRecord,
    FudabaPublicCardRecord,
    FudabaPublicOfficeDetailRecord,
    FudabaPublicMapOfficeRecord,
    FudabaPublicOfficeRecord,
    FudabaCardPageRecord,
    FudabaCardPageWrite,
    FudabaPublicPlacedCardRecord,
    FudabaPendingCardPayload,
    FudabaPublicSeriesRecord,
    FudabaRegisteredCardReviewClaim,
    FudabaRegisteredCardReviewRecord,
    FudabaRegisteredCardReviewResult,
    FudabaRepository,
    ListFudabaPublicCardsInput,
    ListFudabaPublicMapOfficesInput,
    ListFudabaPublicOfficesInput,
    LegacyNamecardClaimStatusRecord,
    WallInsightContributorRecord,
    WallInsightsRecord,
    NewFudabaCardInput,
    NewFudabaModerationCaseInput,
    NewFudabaOfficeInput,
    SoftDeleteOwnedFudabaCardInput,
    UpdateOwnedFudabaOfficeInput,
    ReplaceOwnedFudabaCardMediaInput,
    RotateOwnedFudabaCardMediaInput,
    UpdateOwnedFudabaCardMetadataInput,
} from "@/ports/repositories";
import type {
    ManagedSqlDatabase,
    SqlDatabase,
    SqlSchemaStrategy,
} from "@/infra/db/sql/database";
import {
    executeSql,
    queryAll,
    queryOne,
    sqlStatement,
} from "@/infra/db/sql/query";
import {
    cardApprovedCopy,
    cardFeedbackAcceptedCopy,
    cardFeedbackRejectedCopy,
    cardLockedCopy,
    cardRejectedCopy,
    cardRevisionFlaggedCopy,
    cardRevisionRejectedCopy,
    cardSupplementApprovedCopy,
    cardSupplementRejectedCopy,
    cardSupplementSupersededCopy,
    legacyCardMatchCopy,
} from "@/infra/db/repositories/namecard-notification-copy";
import { insertNamecardNotification } from "@/infra/db/repositories/namecard-notification-repository";

/**
 * 线上页面行拼出的对象 key：
 * `community/fudaba/cards/<cardId>/<objectQueue>/<pageId>.<version>.webp`。
 * 旧 key 列退役后，正/反面预览从页面行取地址。
 */
function livePageKeyProjection(
    cardAlias: string,
    direction: 'ASC' | 'DESC',
): string {
    return `(SELECT 'community/fudaba/cards/' || ${cardAlias}.id || '/' ||
                    page.object_queue || '/' || page.page_id || '.' ||
                    page.object_version || '.webp'
               FROM fudaba_card_pages page
              WHERE page.card_id=${cardAlias}.id AND page.queue='live'
              ORDER BY page.display_order ${direction} LIMIT 1)`;
}

/** 背面只在 live 页多于一张时存在；单面卡返回 NULL。 */
function liveBackPageKeyProjection(cardAlias: string): string {
    return `(SELECT CASE WHEN (SELECT COUNT(*) FROM fudaba_card_pages count_page
                                WHERE count_page.card_id=${cardAlias}.id
                                  AND count_page.queue='live') > 1
                         THEN 'community/fudaba/cards/' || ${cardAlias}.id || '/' ||
                              page.object_queue || '/' || page.page_id || '.' ||
                              page.object_version || '.webp' END
               FROM fudaba_card_pages page
              WHERE page.card_id=${cardAlias}.id AND page.queue='live'
              ORDER BY page.display_order DESC LIMIT 1)`;
}

const OFFICE_COLUMNS = `id, owner_account_id, slug, name, intro, city, address,
    latitude, longitude, accent, cover_object_key, pending_cover_object_key,
    pending_cover_submitted_at, is_open, visitor_count, status, revision,
    created_at, updated_at, archived_at, review_state, review_submitted_at,
    reviewed_at, reviewed_by, review_note, review_operation_id`;
const OWNER_OFFICE_COLUMNS = `office.id, office.owner_account_id, office.slug,
    office.name, office.intro, office.city, office.address, office.latitude,
    office.longitude, office.accent, office.cover_object_key,
    office.pending_cover_object_key, office.pending_cover_submitted_at,
    office.is_open, office.visitor_count, office.status, office.revision,
    office.created_at, office.updated_at, office.archived_at,
    office.review_state, office.review_submitted_at, office.reviewed_at,
    office.reviewed_by, office.review_note, office.review_operation_id`;
const OFFICE_REVIEW_SELECT = `SELECT ${OWNER_OFFICE_COLUMNS},
    ARRAY(SELECT tag.series_code FROM fudaba_office_series_tags tag
          WHERE tag.office_id=office.id ORDER BY tag.display_order, tag.series_code) AS series_codes,
    owner_email.normalized_email AS owner_email,
    owner_profile.display_name AS owner_display_name,
    reviewer.username AS reviewer_username, reviewer.producername AS reviewer_display_name
    FROM fudaba_offices office
    LEFT JOIN platform_profiles owner_profile ON owner_profile.account_id=office.owner_account_id
    LEFT JOIN platform_email_credentials owner_email ON owner_email.account_id=office.owner_account_id
    LEFT JOIN backoffice_accounts reviewer ON reviewer.id=office.reviewed_by`;
/**
 * An explicit project setting wins. Unset projects retain the legacy Wiki
 * rule, including the built-in 「其他」 option for ordinary namecard tagging.
 */
const cardSeriesEligibility = (alias: string): string =>
    `COALESCE(${alias}.namecard_enabled, ${alias}.wiki_enabled OR ${alias}.code='namecard-other')`;

const CARD_COLUMNS = `id, card_number, owner_account_id, producer_name,
    legacy_card_id, origin,
    accent, accent_source, bio, trade_note, exchange_mode, made_on, group_name, is_group_card, producer_reading,
    is_original,
    made_with_ai, visible, publication_status,
    review_status, review_reason, review_submitted_at, pending_payload,
    revision, created_at, updated_at, deleted_at`;
const CLAIM_COLUMNS = `id, legacy_card_id, claimant_account_id, target_card_id,
    series_code, state, message, payload, review_note, reviewed_by, reviewed_at,
    revision, created_at, updated_at`;
const ADMIN_CLAIM_COLUMNS = `claim.id, claim.legacy_card_id,
    claim.claimant_account_id, claim.target_card_id, claim.series_code,
    claim.state, claim.message, claim.payload, claim.review_note, claim.reviewed_by,
    claim.reviewed_at, claim.revision, claim.created_at, claim.updated_at,
    profile.display_name AS claimant_display_name,
    guest_card.id AS source_card_id,
    ${livePageKeyProjection('guest_card', 'ASC')} AS legacy_front_key,
    ${liveBackPageKeyProjection('guest_card')} AS legacy_back_key,
    (SELECT target.card_number FROM fudaba_cards target
      WHERE target.id=claim.target_card_id) AS target_card_number`;
const SUPPLEMENT_COLUMNS = `supplement.id, supplement.card_id,
    supplement.submitter_account_id, supplement.state, supplement.payload,
    supplement.base_revision, supplement.review_note, supplement.reviewed_by,
    supplement.reviewed_at, supplement.revision, supplement.created_at,
    supplement.updated_at, profile.display_name AS submitter_display_name,
    card.card_number AS card_number, card.producer_name AS card_producer_name,
    card.producer_reading AS card_producer_reading, card.group_name AS card_group_name,
    GREATEST((SELECT COUNT(*)::int FROM fudaba_card_pages page
     WHERE page.card_id=card.id AND page.queue='live') - 2, 0) AS card_middle_count,
    ((SELECT COUNT(*)::int FROM fudaba_card_pages page
       WHERE page.card_id=card.id AND page.queue='live') > 1) AS card_has_back,
    (SELECT COUNT(*)::int FROM fudaba_card_pages page
      WHERE page.card_id=card.id AND page.queue='live') AS card_page_count`;
const MODERATION_COLUMNS = `id, resource_kind, resource_id,
    reporter_account_id, reason, details, state, backoffice_actor_id,
    resolution, created_at, updated_at, resolved_at`;
const PUBLIC_OFFICE_COLUMNS = `office.id, office.slug, office.name, office.intro,
    office.city, office.address, office.accent, office.cover_object_key,
    office.is_open, office.visitor_count`;
const OFFICE_PUBLIC_LOCATION_COLUMNS = `office_id, latitude_e1, longitude_e1,
    precision, latitude_exact, longitude_exact, exact_location_consent_at,
    review_state, revision, submitted_at, reviewed_at, reviewed_by, review_note`;
const QUALIFIED_OFFICE_PUBLIC_LOCATION_COLUMNS = `location.office_id,
    location.precision, location.latitude_exact, location.longitude_exact,
    location.exact_location_consent_at,
    location.latitude_e1, location.longitude_e1, location.review_state,
    location.revision, location.submitted_at, location.reviewed_at,
    location.reviewed_by, location.review_note`;
const PUBLIC_MAP_OFFICE_COLUMNS = `office.id, office.slug, office.name,
    office.city, office.address, office.accent, office.is_open,
    ROUND(office.latitude*10) AS latitude_e1, ROUND(office.longitude*10) AS longitude_e1,
    'exact' AS precision, office.latitude AS latitude_exact, office.longitude AS longitude_exact`;
const OFFICE_LOCATION_REVIEW_COLUMNS = `${QUALIFIED_OFFICE_PUBLIC_LOCATION_COLUMNS},
    office.name AS office_name, office.city AS office_city,
    office.owner_account_id`;
type NamecardFeedbackRow = {
    id: number | string;
    card_id: string;
    reporter_account_id: string;
    reason: NamecardFeedbackReason;
    detail: string | null;
    status: NamecardFeedbackStatus;
    created_at: Date | string;
    card_number: number | string;
    producer_name: string | null;
    front_page_key: string;
    back_page_key: string | null;
    middle_page_count: number | string;
    reporter_name: string;
};

function feedbackRecord(row: NamecardFeedbackRow): NamecardFeedbackRecord {
    return {
        id: Number(row.id),
        cardId: row.card_id,
        cardNumber: Number(row.card_number),
        producerName: row.producer_name,
        frontObjectKey: row.front_page_key,
        backObjectKey: row.back_page_key,
        middlePageCount: Number(row.middle_page_count),
        reporterAccountId: row.reporter_account_id,
        reporterName: row.reporter_name,
        reason: row.reason,
        detail: row.detail,
        status: row.status,
        createdAt: new Date(row.created_at).toISOString(),
    };
}

const PUBLIC_CARD_COLUMNS = `card.id, card.producer_name,
    card.accent, card.bio, card.trade_note,
    card.exchange_mode, card.made_on, card.group_name, card.producer_reading,
    card.is_original,
    card.made_with_ai, card.visible, card.created_at,
    (SELECT COUNT(*) FROM fudaba_card_likes card_like
     WHERE card_like.card_id=card.id) AS like_count,
    EXISTS (
        SELECT 1 FROM fudaba_card_likes viewer_like
        WHERE viewer_like.card_id=card.id AND viewer_like.account_id=?
    ) AS viewer_liked`;
const CARD_PLACEMENT_COLUMNS = `office_id, card_id, pinned_at, world_x AS position_x,
    world_y AS position_y, rotation, z_index, revision, updated_at`;
const PUBLIC_OFFICE_ELIGIBILITY = `office.status='active'
    AND office.review_state='published' AND office.review_operation_id IS NULL
    AND office_owner.status IN ('active', 'restricted')
    AND office_owner.deleted_at IS NULL`;
const OPEN_OFFICE_CARD_WALL_ELIGIBILITY = `${PUBLIC_OFFICE_ELIGIBILITY}
    AND office.is_open`;
// Reports accept legacy cards nobody owns yet, so the owner join is optional.
const FEEDBACK_CARD_ELIGIBILITY = `card.publication_status='published'
    AND card.deleted_at IS NULL
    AND (
        card.owner_account_id IS NULL
        OR (
            card_owner.status IN ('active', 'restricted')
            AND card_owner.deleted_at IS NULL
        )
    )`;

const PUBLIC_CARD_ELIGIBILITY = `card.publication_status='published'
    AND card.deleted_at IS NULL
    AND card_owner.status IN ('active', 'restricted')
    AND card_owner.deleted_at IS NULL`;

type TimestampValue = string | Date;

class InvalidCardFavoriteSelectionError extends Error {}

type FudabaOfficeRow = Omit<
    FudabaOfficeRecord,
    | "is_open"
    | "visitor_count"
    | "revision"
    | "created_at"
    | "updated_at"
    | "archived_at"
    | "pending_cover_submitted_at"
    | 'review_submitted_at'
    | 'reviewed_at'
    | 'reviewed_by'
> & {
    is_open: boolean | number | string;
    visitor_count: number | string;
    revision: number | string;
    created_at: TimestampValue;
    updated_at: TimestampValue;
    archived_at: TimestampValue | null;
    pending_cover_submitted_at: TimestampValue | null;
    review_submitted_at: TimestampValue;
    reviewed_at: TimestampValue | null;
    reviewed_by: number | string | null;
};

type OfficeReviewRow = FudabaOfficeRow & {
    series_codes: string[];
    owner_email: string | null;
    owner_display_name: string | null;
    reviewer_username: string | null;
    reviewer_display_name: string | null;
};

type FudabaCardRow = Omit<
    FudabaCardRecord,
    | "favorite_characters"
    | "middle_object_keys"
    | "pages"
    | "pending_pages"
    | "series_codes"
    | "credits"
    | "legacy_card_id"
    | "review_submitted_at"
    | "revision"
    | "created_at"
    | "updated_at"
    | "deleted_at"
> & {
    legacy_card_id: number | string | null;
    review_submitted_at: TimestampValue | null;
    revision: number | string;
    created_at: TimestampValue;
    updated_at: TimestampValue;
    deleted_at: TimestampValue | null;
};

type CardFavoriteSelectionRow = {
    card_id: string;
    character_id: number | string;
    agency_code: string;
    name_cn: string;
    display_order: number | string;
};

type FudabaCardClaimRow = Omit<
    FudabaCardClaimRecord,
    | "favorite_characters"
    | "legacy_card_id"
    | "payload"
    | "reviewed_by"
    | "reviewed_at"
    | "revision"
    | "created_at"
    | "updated_at"
> & {
    legacy_card_id: number | string;
    payload: unknown;
    reviewed_by: number | string | null;
    reviewed_at: TimestampValue | null;
    revision: number | string;
    created_at: TimestampValue;
    updated_at: TimestampValue;
};

type FudabaCardSupplementRow = Omit<
    FudabaCardSupplementRecord,
    | "payload"
    | "reviewed_by"
    | "reviewed_at"
    | "revision"
    | "created_at"
    | "updated_at"
    | "card_number"
    | "card_producer_name"
    | "card_producer_reading"
    | "card_page_count"
    | "card_middle_count"
    | "card_has_back"
> & {
    payload: unknown;
    reviewed_by: number | string | null;
    reviewed_at: TimestampValue | null;
    revision: number | string;
    created_at: TimestampValue;
    updated_at: TimestampValue;
    card_number: number | string;
    card_producer_name: string | null;
    card_producer_reading: string | null;
    card_group_name: string | null;
    card_page_count: number | string;
    card_middle_count: number | string;
    card_has_back: boolean;
};

type FudabaAdminCardClaimRow = FudabaCardClaimRow & {
    claimant_display_name: string;
    source_card_id: string | null;
    legacy_front_key: string;
    legacy_back_key: string | null;
    target_card_number: number | string | null;
};

type FudabaClaimFavoriteRow = Omit<CardFavoriteSelectionRow, "card_id"> & {
    claim_id: string;
};

type FudabaRegisteredCardReviewRow = FudabaCardRow & {
    owner_display_name: string;
    /** Selected via `card.*`; the public number used in owner-facing copy. */
    card_number: number | string | null;
};

type FudabaModerationCaseRow = Omit<
    FudabaModerationCaseRecord,
    "backoffice_actor_id" | "created_at" | "updated_at" | "resolved_at"
> & {
    backoffice_actor_id: number | string | null;
    created_at: TimestampValue;
    updated_at: TimestampValue;
    resolved_at: TimestampValue | null;
};

type FudabaPublicSeriesRow = Omit<
    FudabaPublicSeriesRecord,
    "id" | "display_order" | "image_transform" | "active_office_count"
> & {
    id: number | string;
    display_order: number | string;
    icon_fit: "cover" | "contain";
    icon_focal_x: number | string;
    icon_focal_y: number | string;
    icon_zoom: number | string;
    icon_rotation: 0 | 90 | 180 | 270 | string;
    active_office_count: number | string;
};

type FudabaPublicOfficeRow = Omit<
    FudabaPublicOfficeRecord,
    "is_open" | "visitor_count" | "series_codes"
> & {
    is_open: boolean | number | string;
    visitor_count: number | string;
};

type FudabaOfficeSeriesRow = {
    office_id: string;
    series_code: string;
};

type FudabaOwnerOfficeSeriesRow = FudabaOfficeRow & {
    series_code: string | null;
};

type FudabaMutationReceiptRow = {
    request_hash: string;
    resource_id: string;
};

type FudabaOfficePublicLocationRow = Omit<
    FudabaOfficePublicLocationRecord,
    | "latitude_e1"
    | "longitude_e1"
    | "revision"
    | "submitted_at"
    | "reviewed_at"
    | "reviewed_by"
    | 'exact_location_consent_at'
> & {
    latitude_e1: number | string;
    longitude_e1: number | string;
    revision: number | string;
    submitted_at: TimestampValue;
    reviewed_at: TimestampValue | null;
    reviewed_by: number | string | null;
    exact_location_consent_at: TimestampValue | null;
};

type FudabaPublicMapOfficeRow = Omit<
    FudabaPublicMapOfficeRecord,
    "is_open" | "series_codes" | "latitude_e1" | "longitude_e1"
> & {
    is_open: boolean | number | string;
    latitude_e1: number | string;
    longitude_e1: number | string;
};

type FudabaOfficeLocationReviewRow = FudabaOfficePublicLocationRow & {
    office_name: string;
    office_city: string;
    owner_account_id: string;
};

type FudabaPublicCardRow = Omit<
    FudabaPublicCardRecord,
    | "accent"
    | "bio"
    | "favorite_characters"
    | "middle_object_keys"
    | "pages"
    | "credits"
    | "is_original"
    | "made_with_ai"
    | "visible"
    | "created_at"
    | "like_count"
    | "viewer_liked"
> & {
    accent: string | null;
    bio: string | null;
    is_original: boolean | number | string;
    made_with_ai: boolean | number | string;
    visible: boolean | number | string;
    created_at: TimestampValue;
    like_count: number | string;
    viewer_liked: boolean | number | string;
};

type FudabaPublicPlacedCardRow = FudabaPublicCardRow & {
    pinned_at: TimestampValue;
    position_x: number | string;
    position_y: number | string;
    rotation: number | string;
    z_index: number | string;
    revision: number | string;
    updated_at: TimestampValue;
    viewer_owned: boolean | number | string;
};

type FudabaCardPlacementRow = Omit<
    FudabaCardPlacementRecord,
    | "pinned_at"
    | "position_x"
    | "position_y"
    | "rotation"
    | "z_index"
    | "revision"
    | "updated_at"
> & {
    pinned_at: TimestampValue;
    position_x: number | string;
    position_y: number | string;
    rotation: number | string;
    z_index: number | string;
    revision: number | string;
    updated_at: TimestampValue;
};

function booleanValue(value: boolean | number | string): boolean {
    return value === true || value === 1 || value === "1" || value === "true";
}

function timestampValue(value: TimestampValue): string {
    return value instanceof Date ? value.toISOString() : value;
}

function nullableTimestampValue(value: TimestampValue | null): string | null {
    return value === null ? null : timestampValue(value);
}

function officeRecord(row: FudabaOfficeRow): FudabaOfficeRecord {
    return {
        ...row,
        latitude: Number(row.latitude),
        longitude: Number(row.longitude),
        is_open: booleanValue(row.is_open),
        visitor_count: Number(row.visitor_count),
        revision: Number(row.revision),
        created_at: timestampValue(row.created_at),
        updated_at: timestampValue(row.updated_at),
        archived_at: nullableTimestampValue(row.archived_at),
        pending_cover_submitted_at: nullableTimestampValue(
            row.pending_cover_submitted_at,
        ),
        review_submitted_at: timestampValue(row.review_submitted_at),
        reviewed_at: nullableTimestampValue(row.reviewed_at),
        reviewed_by: row.reviewed_by === null ? null : Number(row.reviewed_by),
    };
}

/** `pg` hands jsonb back parsed, but a text column would not be. */
function payloadValue<T>(value: unknown): T {
    if (typeof value === "string") {
        try {
            return JSON.parse(value) as T;
        } catch {
            return {} as T;
        }
    }
    return (value ?? {}) as T;
}

function pendingPayloadValue(
    value: unknown,
): FudabaPendingCardPayload | null {
    if (value === null || value === undefined) return null;
    if (typeof value === "string") {
        try {
            return JSON.parse(value) as FudabaPendingCardPayload;
        } catch {
            return null;
        }
    }
    return value as FudabaPendingCardPayload;
}

/** 页面行的对象 key；`object_queue` 缺席时按它所在队列推断。 */
function pageObjectKey(
    cardId: string,
    queue: 'live' | 'pending',
    page: FudabaCardPageRecord,
): string {
    return cardPageObjectKey(
        cardId,
        page.object_queue ?? queue,
        page.page_id,
        page.object_version,
    );
}

/** 中间页 key：正面之后、背面之前的所有页，保持 display_order。 */
function middlePageKeys(
    cardId: string,
    queue: 'live' | 'pending',
    pages: readonly FudabaCardPageRecord[],
): string[] {
    return pages.slice(1, -1).map((page) => pageObjectKey(cardId, queue, page));
}

function cardRecord(row: FudabaCardRow): FudabaCardRecord {
    return {
        ...row,
        card_number: Number(row.card_number),
        favorite_characters: [],
        series_codes: [],
        pages: [],
        pending_pages: [],
        middle_object_keys: [],
        credits: [],
        tags: [],
        legacy_card_id:
            row.legacy_card_id === null ? null : Number(row.legacy_card_id),
        review_submitted_at: nullableTimestampValue(row.review_submitted_at),
        pending_payload: pendingPayloadValue(row.pending_payload),
        revision: Number(row.revision),
        created_at: timestampValue(row.created_at),
        updated_at: timestampValue(row.updated_at),
        deleted_at: nullableTimestampValue(row.deleted_at),
    };
}

function officeReviewRecord(row: OfficeReviewRow): FudabaOfficeReviewRecord {
    return {
        office: { ...officeRecord(row), series_codes: row.series_codes },
        owner_email: row.owner_email,
        owner_display_name: row.owner_display_name,
        reviewer_username: row.reviewer_username,
        reviewer_display_name: row.reviewer_display_name,
    };
}

function claimRecord(row: FudabaCardClaimRow): FudabaCardClaimRecord {
    return {
        ...row,
        legacy_card_id: Number(row.legacy_card_id),
        payload: payloadValue(row.payload),
        reviewed_by: row.reviewed_by === null ? null : Number(row.reviewed_by),
        reviewed_at: nullableTimestampValue(row.reviewed_at),
        revision: Number(row.revision),
        created_at: timestampValue(row.created_at),
        updated_at: timestampValue(row.updated_at),
        favorite_characters: [],
    };
}

function supplementRecord(
    row: FudabaCardSupplementRow,
): FudabaCardSupplementRecord {
    return {
        ...row,
        payload: payloadValue(row.payload),
        reviewed_by: row.reviewed_by === null ? null : Number(row.reviewed_by),
        reviewed_at: nullableTimestampValue(row.reviewed_at),
        revision: Number(row.revision),
        created_at: timestampValue(row.created_at),
        updated_at: timestampValue(row.updated_at),
        card_number: Number(row.card_number),
        card_page_count: Number(row.card_page_count),
        card_middle_count: Number(row.card_middle_count),
        card_has_back: row.card_has_back === true,
    };
}

/**
 * A supplement has to move the card: identical wording would only queue an
 * empty review. Series and favorites compare as sets, wording as text.
 */
function supplementChangesLiveCard(
    payload: FudabaCardPayload,
    live: FudabaCardRecord,
): boolean {
    // 只提旋转也是有效补充：它会在审核通过时改写正反面与中间页。
    const rotations = payload.rotations;
    if (
        rotations &&
        ((rotations.front ?? 0) !== 0 ||
            (rotations.back ?? 0) !== 0 ||
            (rotations.middles ?? []).some((turns) => turns !== 0))
    ) {
        return true;
    }
    if ("producerName" in payload && payload.producerName !== live.producer_name)
        return true;
    if (
        "groupName" in payload &&
        (payload.groupName ?? null) !== live.group_name
    )
        return true;
    const series = payload.seriesCodes;
    if (
        series &&
        (series.length !== live.series_codes.length ||
            series.some((code, index) => code !== live.series_codes[index]))
    ) {
        return true;
    }
    const favorites = payload.favoriteCharacterIds;
    if (favorites) {
        const next = [...favorites].sort((left, right) => left - right);
        const current = live.favorite_characters
            .map((character) => character.character_id)
            .sort((left, right) => left - right);
        if (
            next.length !== current.length ||
            next.some((id, index) => id !== current[index])
        ) {
            return true;
        }
    }
    return false;
}

function adminClaimRecord(
    row: FudabaAdminCardClaimRow,
): FudabaAdminCardClaimRecord {
    return {
        ...claimRecord(row),
        claimant_display_name: row.claimant_display_name,
        source_card_id: row.source_card_id,
        legacy_front_key: row.legacy_front_key,
        legacy_back_key: row.legacy_back_key,
        target_card_number:
            row.target_card_number === null
                ? null
                : Number(row.target_card_number),
    };
}

/**
 * Reviewers judge the submitted revision, not the copy that is still live.
 * The projection is what makes a pending version readable as a card.
 */
function projectPendingContent(card: FudabaCardRecord): FudabaCardRecord {
    const payload = card.pending_payload;
    if (!payload || card.review_status !== "pending") return card;
    // 待审页集是完整快照：有它就以它为准，否则说明这次修订只改文案。
    const pendingPages = card.pending_pages;
    const staged = pendingPages.length > 0;
    const pages = staged ? pendingPages : card.pages;
    return {
        ...card,
        producer_name: payload.producer_name,
        series_codes: payload.series_codes,
        favorite_characters: payload.favorite_character_ids.length
            ? card.favorite_characters.filter((character) =>
                  payload.favorite_character_ids.includes(character.character_id),
              )
            : [],
        pages,
        middle_object_keys: middlePageKeys(
            card.id,
            staged ? 'pending' : 'live',
            pages,
        ),
        bio: payload.bio,
        trade_note: payload.trade_note,
        exchange_mode: payload.exchange_mode,
        made_on: payload.made_on,
        group_name: payload.group_name,
        producer_reading: payload.producer_reading,
        is_original: payload.is_original,
        made_with_ai: payload.made_with_ai,
        visible: payload.visible,
        credits: payload.credits,
    };
}

function registeredCardReviewRecord(
    row: FudabaRegisteredCardReviewRow,
): FudabaRegisteredCardReviewRecord {
    return {
        ...projectPendingContent(cardRecord(row)),
        owner_display_name: row.owner_display_name,
    };
}

function moderationRecord(
    row: FudabaModerationCaseRow,
): FudabaModerationCaseRecord {
    return {
        ...row,
        backoffice_actor_id:
            row.backoffice_actor_id === null
                ? null
                : Number(row.backoffice_actor_id),
        created_at: timestampValue(row.created_at),
        updated_at: timestampValue(row.updated_at),
        resolved_at: nullableTimestampValue(row.resolved_at),
    };
}

function publicSeriesRecord(
    row: FudabaPublicSeriesRow,
): FudabaPublicSeriesRecord {
    return {
        id: Number(row.id),
        code: row.code,
        display_name: row.display_name,
        color: row.color,
        display_order: Number(row.display_order),
        icon_object_key: row.icon_object_key,
        image_transform: {
            fit: row.icon_fit,
            focalX: Number(row.icon_focal_x),
            focalY: Number(row.icon_focal_y),
            zoom: Number(row.icon_zoom),
            rotation: Number(row.icon_rotation) as 0 | 90 | 180 | 270,
        },
        active_office_count: Number(row.active_office_count),
    };
}

function publicOfficeRecord(
    row: FudabaPublicOfficeRow,
    seriesCodes: string[],
): FudabaPublicOfficeRecord {
    return {
        id: row.id,
        slug: row.slug,
        name: row.name,
        intro: row.intro,
        city: row.city,
        address: row.address,
        accent: row.accent,
        cover_object_key: row.cover_object_key,
        is_open: booleanValue(row.is_open),
        visitor_count: Number(row.visitor_count),
        series_codes: seriesCodes,
        ...(row.public_precision !== undefined ? {
            public_latitude_e1: row.public_latitude_e1 == null ? null : Number(row.public_latitude_e1),
            public_longitude_e1: row.public_longitude_e1 == null ? null : Number(row.public_longitude_e1),
            public_precision: row.public_precision,
            public_latitude_exact: row.public_latitude_exact == null ? null : Number(row.public_latitude_exact),
            public_longitude_exact: row.public_longitude_exact == null ? null : Number(row.public_longitude_exact)
        } : {}),
    };
}

function officePublicLocationRecord(
    row: FudabaOfficePublicLocationRow,
): FudabaOfficePublicLocationRecord {
    return {
        ...row,
        latitude_e1: Number(row.latitude_e1),
        longitude_e1: Number(row.longitude_e1),
        revision: Number(row.revision),
        submitted_at: timestampValue(row.submitted_at),
        reviewed_at: nullableTimestampValue(row.reviewed_at),
        exact_location_consent_at: nullableTimestampValue(row.exact_location_consent_at),
        reviewed_by: row.reviewed_by === null ? null : Number(row.reviewed_by),
    };
}

function publicMapOfficeRecord(
    row: FudabaPublicMapOfficeRow,
    seriesCodes: string[],
): FudabaPublicMapOfficeRecord {
    return {
        id: row.id,
        slug: row.slug,
        name: row.name,
        city: row.city,
        address: row.address,
        accent: row.accent,
        is_open: booleanValue(row.is_open),
        series_codes: seriesCodes,
        latitude_e1: Number(row.latitude_e1),
        longitude_e1: Number(row.longitude_e1),
        precision: row.precision,
        latitude_exact: row.latitude_exact == null ? null : Number(row.latitude_exact),
        longitude_exact: row.longitude_exact == null ? null : Number(row.longitude_exact),
    };
}

function officeLocationReviewRecord(
    row: FudabaOfficeLocationReviewRow,
): FudabaOfficeLocationReviewRecord {
    return {
        ...officePublicLocationRecord(row),
        office_name: row.office_name,
        office_city: row.office_city,
        owner_account_id: row.owner_account_id,
    };
}

function publicCardRecord(row: FudabaPublicCardRow): FudabaPublicCardRecord {
    return {
        id: row.id,
        producer_name: row.producer_name,
        series_codes: [],
        favorite_characters: [],
        middle_object_keys: [],
        pages: [],
        credits: [],
        accent: row.accent ?? NAMECARD_ACCENT_FALLBACK,
        bio: row.bio ?? '',
        trade_note: row.trade_note,
        exchange_mode: row.exchange_mode as FudabaExchangeMode,
        made_on: row.made_on,
        group_name: row.group_name,
        producer_reading: row.producer_reading,
        is_original: booleanValue(row.is_original),
        made_with_ai: booleanValue(row.made_with_ai),
        visible: booleanValue(row.visible),
        created_at: timestampValue(row.created_at),
        like_count: Number(row.like_count),
        viewer_liked: booleanValue(row.viewer_liked),
    };
}

function publicPlacedCardRecord(
    row: FudabaPublicPlacedCardRow,
): FudabaPublicPlacedCardRecord {
    return {
        ...publicCardRecord(row),
        pinned_at: timestampValue(row.pinned_at),
        position_x: Number(row.position_x),
        position_y: Number(row.position_y),
        rotation: Number(row.rotation),
        z_index: Number(row.z_index),
        revision: Number(row.revision),
        updated_at: timestampValue(row.updated_at),
        viewer_owned: booleanValue(row.viewer_owned),
    };
}

function cardPlacementRecord(
    row: FudabaCardPlacementRow,
): FudabaCardPlacementRecord {
    return {
        office_id: row.office_id,
        card_id: row.card_id,
        pinned_at: timestampValue(row.pinned_at),
        position_x: Number(row.position_x),
        position_y: Number(row.position_y),
        rotation: Number(row.rotation),
        z_index: Number(row.z_index),
        revision: Number(row.revision),
        updated_at: timestampValue(row.updated_at),
    };
}

/** 贡献值榜单的公共读数：一次补充通过记一条事件，`points` 求和即贡献度。 */
const CONTRIBUTION_LEADER_SQL = `SELECT event.account_id AS account_id,
               profile.display_name AS display_name,
               SUM(event.points)::int AS points,
               COUNT(DISTINCT event.card_id)::int AS cards
          FROM namecard_contribution_events event
          JOIN platform_profiles profile ON profile.account_id=event.account_id
          JOIN platform_accounts account
            ON account.id=event.account_id
           AND account.status='active'
           AND account.deleted_at IS NULL
         GROUP BY event.account_id, profile.display_name`;

export class SqlFudabaRepository implements FudabaRepository {
    private messageStore?: SqlFudabaMessageRepository;
    get messages(): SqlFudabaMessageRepository {
        this.messageStore ??= new SqlFudabaMessageRepository(this.database, {
            wall: (slug,actorId) => this.findPublicWall(slug,actorId,{limit:1,scope:'mixed-wall-base'}),
            hydrate: (officeId,ids,actorId) => this.hydrateMessageWallCards(officeId,ids,actorId),
        });
        return this.messageStore;
    }
    private async hydrateMessageWallCards(officeId: string,ids: string[],actorId: string|null): Promise<FudabaPublicPlacedCardRecord[]> {
        if(!ids.length)return [];
        const rows=await queryAll<FudabaPublicPlacedCardRow>(this.database,
            `SELECT ${PUBLIC_CARD_COLUMNS},placement.pinned_at,placement.world_x AS position_x,
                placement.world_y AS position_y,placement.rotation,placement.z_index,
                placement.revision,placement.updated_at,COALESCE(card.owner_account_id=?,FALSE) AS viewer_owned
             FROM fudaba_office_cards placement JOIN fudaba_cards card ON card.id=placement.card_id
             JOIN platform_accounts card_owner ON card_owner.id=card.owner_account_id
             JOIN (SELECT DISTINCT entry.card_id
                 FROM fudaba_card_series entry
                 JOIN agencies entry_series
                   ON entry_series.code=entry.series_code
                  AND ${cardSeriesEligibility("entry_series")}) card_series
               ON card_series.card_id=card.id
             JOIN fudaba_offices office ON office.id=placement.office_id
             JOIN platform_accounts office_owner ON office_owner.id=office.owner_account_id
             WHERE placement.office_id=? AND card.id IN (${ids.map(()=>'?').join(',')}) AND ${PUBLIC_CARD_ELIGIBILITY} AND ${PUBLIC_OFFICE_ELIGIBILITY}`,
            [actorId,actorId,officeId,...ids]);
        return this.attachCardSelections(this.database,rows.map(publicPlacedCardRecord));
    }
    private initialized?: Promise<void>;
    private writeTail: Promise<void> = Promise.resolve();
    private readonly tagRepository: SqlNamecardTagRepository;

    constructor(
        private readonly database: ManagedSqlDatabase,
        private readonly schema: SqlSchemaStrategy,
    ) {
        this.tagRepository = new SqlNamecardTagRepository(database);
    }

    initialize(): Promise<void> {
        this.initialized ??= this.schema.initializeFudaba(this.database);
        return this.initialized;
    }

    close(): Promise<void> {
        return this.database.close();
    }

    private serializeWrite<Value>(
        operation: () => Promise<Value>,
    ): Promise<Value> {
        const result = this.writeTail.then(operation, operation);
        this.writeTail = result.then(
            () => undefined,
            () => undefined,
        );
        return result;
    }

    private bindBoolean(value: boolean): boolean {
        return value;
    }

    private async validateCardFavorites(
        database: SqlDatabase,
        characterIds: readonly number[],
        retainedCardId: string | null = null,
        reviewedCharacterIds: readonly number[] = [],
    ): Promise<CardFavoriteSelectionRecord[]> {
        if (characterIds.length > NAMECARD_FAVORITE_CHARACTER_LIMIT) {
            throw new InvalidCardFavoriteSelectionError(
                `Fudaba cards accept at most ${NAMECARD_FAVORITE_CHARACTER_LIMIT} selected characters`,
            );
        }
        // 担当角色是可选项：留空时这张名片只是不挂任何角色。
        if (characterIds.length === 0) return [];
        if (new Set(characterIds).size !== characterIds.length) {
            throw new InvalidCardFavoriteSelectionError(
                "Fudaba card character selections must not contain duplicates",
            );
        }
        const placeholders = characterIds.map(() => "?").join(", ");
        const rows = await queryAll<
            Omit<CardFavoriteSelectionRow, "card_id" | "display_order">
        >(
            database,
            `SELECT character.id AS character_id, agency.code AS agency_code, character.name_cn
             FROM namecard_characters character
             JOIN agencies agency ON agency.id=character.agency_id
             WHERE character.id IN (${placeholders}) AND (
                 character.deleted_at IS NULL
                 OR EXISTS (SELECT 1 FROM fudaba_card_favorite_characters retained
                     WHERE retained.card_id=? AND retained.character_id=character.id)
                 OR EXISTS (SELECT 1 FROM fudaba_cards retained WHERE retained.id=? AND (
                     retained.pending_payload->'favorite_character_ids' @> jsonb_build_array(character.id)
                     OR retained.pending_payload->'favoriteCharacterIds' @> jsonb_build_array(character.id)))
                 ${reviewedCharacterIds.length ? `OR character.id IN (${reviewedCharacterIds.map(() => '?').join(',')})` : ''}
             )`,
            [...characterIds, retainedCardId, retainedCardId, ...reviewedCharacterIds],
        );
        const byId = new Map(rows.map((row) => [Number(row.character_id), row]));
        if (byId.size !== characterIds.length) {
            throw new InvalidCardFavoriteSelectionError(
                "One or more selected Fudaba card characters do not exist",
            );
        }
        return characterIds.map((characterId, displayOrder) => {
            const character = byId.get(characterId)!;
            return {
                character_id: characterId,
                agency_code: character.agency_code,
                name_cn: character.name_cn,
                display_order: displayOrder,
            };
        });
    }

    private async replaceCardFavorites(
        database: SqlDatabase,
        cardId: string,
        characters: readonly CardFavoriteSelectionRecord[],
    ): Promise<void> {
        await executeSql(
            database,
            "DELETE FROM fudaba_card_favorite_characters WHERE card_id=?",
            [cardId],
        );
        await database.batch(
            characters.map((character) =>
                database
                    .prepare(
                        `INSERT INTO fudaba_card_favorite_characters (card_id, character_id, display_order)
             VALUES (?, ?, ?)`,
                    )
                    .bind(cardId, character.character_id, character.display_order),
            ),
        );
    }

    private async replaceCardCredits(
        database: SqlDatabase,
        cardId: string,
        credits: readonly FudabaCardCredit[],
    ): Promise<void> {
        await executeSql(
            database,
            "DELETE FROM fudaba_card_credits WHERE card_id=?",
            [cardId],
        );
        for (const [index, credit] of credits.entries()) {
            await executeSql(
                database,
                `INSERT INTO fudaba_card_credits
                 (card_id, display_order, account_id, display_name, url, roles)
                 VALUES (?, ?, ?, ?, ?, ?)`,
                [
                    cardId,
                    index + 1,
                    credit.accountId,
                    credit.displayName,
                    credit.url,
                    credit.roles,
                ],
            );
        }
    }

    /**
     * Page rows of every card in one query: live and pending queues, ordered by
     * display_order. Both the record attach and the media resolvers read from
     * this single source.
     */
    private async listCardPagesFrom(
        database: SqlDatabase,
        cardIds: readonly string[],
    ): Promise<
        Map<
            string,
            { live: FudabaCardPageRecord[]; pending: FudabaCardPageRecord[] }
        >
    > {
        const grouped = new Map<
            string,
            { live: FudabaCardPageRecord[]; pending: FudabaCardPageRecord[] }
        >();
        for (const cardId of cardIds) {
            grouped.set(cardId, { live: [], pending: [] });
        }
        if (!cardIds.length) return grouped;
        const placeholders = cardIds.map(() => "?").join(", ");
        const rows = await queryAll<{
            card_id: string;
            queue: 'live' | 'pending';
            page_id: string;
            display_order: number | string;
            object_version: string;
            object_queue: 'live' | 'pending' | null;
            width: number | string;
            height: number | string;
        }>(
            database,
            `SELECT card_id, queue, page_id, display_order, object_version,
                    object_queue, width, height
               FROM fudaba_card_pages
              WHERE card_id IN (${placeholders})
              ORDER BY card_id, queue, display_order`,
            [...cardIds],
        );
        for (const row of rows) {
            const bucket = grouped.get(row.card_id);
            if (!bucket) continue;
            (row.queue === 'live' ? bucket.live : bucket.pending).push({
                page_id: row.page_id,
                display_order: Number(row.display_order),
                object_version: row.object_version,
                object_queue: row.object_queue ?? row.queue,
                width: Number(row.width),
                height: Number(row.height),
            });
        }
        return grouped;
    }

    private async listCardCreditsFrom(
        database: SqlDatabase,
        cardIds: readonly string[],
    ): Promise<Map<string, FudabaCardCredit[]>> {
        const grouped = new Map<string, FudabaCardCredit[]>();
        for (const cardId of cardIds) grouped.set(cardId, []);
        if (!cardIds.length) return grouped;
        const placeholders = cardIds.map(() => "?").join(", ");
        const rows = await queryAll<{
            card_id: string;
            account_id: string | null;
            display_name: string;
            url: string | null;
            roles: string[];
        }>(
            database,
            `SELECT card_id, account_id, display_name, url, roles
             FROM fudaba_card_credits
             WHERE card_id IN (${placeholders})
             ORDER BY card_id, display_order`,
            [...cardIds],
        );
        for (const row of rows) {
            grouped.get(row.card_id)?.push({
                accountId: row.account_id,
                displayName: row.display_name,
                url: row.url,
                roles: row.roles as FudabaCardCredit["roles"],
            });
        }
        return grouped;
    }

    private async listCardFavoritesFrom(
        database: SqlDatabase,
        cardIds: readonly string[],
    ): Promise<Map<string, CardFavoriteSelectionRecord[]>> {
        const grouped = new Map<string, CardFavoriteSelectionRecord[]>();
        for (const cardId of cardIds) grouped.set(cardId, []);
        if (!cardIds.length) return grouped;
        const placeholders = cardIds.map(() => "?").join(", ");
        const rows = await queryAll<CardFavoriteSelectionRow>(
            database,
            `SELECT selected.card_id, selected.character_id, agency.code AS agency_code,
                    character.name_cn, selected.display_order
             FROM fudaba_card_favorite_characters selected
             JOIN catalog_characters identity ON identity.id=selected.character_id
             JOIN catalog_character_project_profiles character ON character.id=identity.default_profile_id
             JOIN projects agency ON agency.id=character.project_id
             WHERE selected.card_id IN (${placeholders})
             ORDER BY selected.card_id, selected.display_order`,
            cardIds,
        );
        for (const row of rows) {
            grouped.get(row.card_id)?.push({
                character_id: Number(row.character_id),
                agency_code: row.agency_code,
                name_cn: row.name_cn,
                display_order: Number(row.display_order),
            });
        }
        return grouped;
    }

    listCardFavorites(
        cardIds: string[],
    ): Promise<Map<string, CardFavoriteSelectionRecord[]>> {
        return this.listCardFavoritesFrom(this.database, cardIds);
    }

    attachCardFavorites(
        cardId: string,
        characterIds: number[],
    ): Promise<CardFavoriteSelectionRecord[] | null> {
        return this.serializeWrite(() =>
            this.database.transaction(async (database) => {
                const card = await queryOne<{ id: string }>(
                    database,
                    `SELECT id FROM fudaba_cards
                 WHERE id=? AND publication_status<>'approving' FOR UPDATE`,
                    [cardId],
                );
                if (!card) return null;
                let characters: CardFavoriteSelectionRecord[];
                try {
                    characters = await this.validateCardFavorites(database, characterIds, cardId);
                } catch (error) {
                    if (error instanceof InvalidCardFavoriteSelectionError)
                        return null;
                    throw error;
                }
                await this.replaceCardFavorites(database, cardId, characters);
                return characters;
            }),
        );
    }

    private async attachCardSelections<
        Record extends {
            id: string;
            favorite_characters: CardFavoriteSelectionRecord[];
        },
    >(database: SqlDatabase, records: readonly Record[]): Promise<Record[]> {
        const ids = records.map((record) => record.id);
        const [characters, pagesByCard, credits, seriesCodes, tags] =
            await Promise.all([
                this.listCardFavoritesFrom(database, ids),
                this.listCardPagesFrom(database, ids),
                this.listCardCreditsFrom(database, ids),
                this.listCardSeriesFrom(database, ids),
                this.tagRepository.listForCards(ids),
            ]);
        return records.map((record) => {
            const pages = pagesByCard.get(record.id) ?? {
                live: [],
                pending: [],
            };
            return {
                ...record,
                favorite_characters: characters.get(record.id) ?? [],
                pages: pages.live,
                pending_pages: pages.pending,
                middle_object_keys: pages.live
                    .slice(1, -1)
                    .map((page) =>
                        cardPageObjectKey(
                            record.id,
                            page.object_queue ?? 'live',
                            page.page_id,
                            page.object_version,
                        ),
                    ),
                credits: credits.get(record.id) ?? [],
                series_codes: seriesCodes.get(record.id) ?? [],
                tags: tags.get(record.id) ?? [],
            } as Record;
        });
    }

    private async listCardSeriesFrom(
        database: SqlDatabase,
        cardIds: readonly string[],
    ): Promise<Map<string, string[]>> {
        const grouped = new Map<string, string[]>();
        for (const cardId of cardIds) grouped.set(cardId, []);
        if (!cardIds.length) return grouped;
        const placeholders = cardIds.map(() => "?").join(", ");
        const rows = await queryAll<{ card_id: string; series_code: string }>(
            database,
            `SELECT card_id, series_code FROM public.fudaba_card_series
             WHERE card_id IN (${placeholders})
             ORDER BY card_id, display_order`,
            [...cardIds],
        );
        for (const row of rows) grouped.get(row.card_id)?.push(row.series_code);
        return grouped;
    }

    /**
     * A card painted before any artwork existed keeps the column default; the
     * series colour is the honest backdrop for it, and the artwork accent wins
     * as soon as one was extracted.
     */
    /**
     * A sampled colour always wins: only a card whose accent was never taken
     * from artwork is repainted. A single series falls back to the agency
     * colour, a set stays neutral so no member is favoured.
     */
    private async applySeriesAccent(
        database: SqlDatabase,
        cardId: string,
        seriesCodes: string[],
    ): Promise<void> {
        const primary = seriesCodes[0];
        if (!primary) return;
        const single = seriesCodes.length === 1;
        await executeSql(
            database,
            `UPDATE fudaba_cards SET
                 accent=CASE WHEN ? THEN COALESCE(
                     (SELECT color FROM agencies WHERE code=?),
                     CAST(? AS text), accent)
                 ELSE CAST(? AS text) END,
                 accent_source=CASE WHEN ? THEN 'series' ELSE 'fallback' END
             WHERE id=? AND (accent_source IS NULL OR accent_source<>'image')`,
            [
                single,
                primary,
                NAMECARD_ACCENT_FALLBACK,
                NAMECARD_ACCENT_FALLBACK,
                single,
                cardId,
            ],
        );
    }

    private async replaceCardSeries(
        database: SqlDatabase,
        cardId: string,
        seriesCodes: readonly string[],
    ): Promise<void> {
        await executeSql(
            database,
            "DELETE FROM public.fudaba_card_series WHERE card_id = ?",
            [cardId],
        );
        for (const [index, seriesCode] of seriesCodes.entries()) {
            await executeSql(
                database,
                `INSERT INTO public.fudaba_card_series
                    (card_id, series_code, display_order)
                 VALUES (?, ?, ?)
                 ON CONFLICT (card_id, series_code) DO NOTHING`,
                [cardId, seriesCode, index + 1],
            );
        }
    }

    private async listClaimFavoritesFrom(
        database: SqlDatabase,
        claimIds: readonly string[],
    ): Promise<Map<string, CardFavoriteSelectionRecord[]>> {
        const grouped = new Map<string, CardFavoriteSelectionRecord[]>();
        for (const claimId of claimIds) grouped.set(claimId, []);
        if (!claimIds.length) return grouped;
        const placeholders = claimIds.map(() => "?").join(", ");
        const rows = await queryAll<FudabaClaimFavoriteRow>(
            database,
            `SELECT selected.claim_id, selected.character_id,
                    agency.code AS agency_code, character.name_cn,
                    selected.display_order
             FROM fudaba_card_claim_favorite_characters selected
             JOIN catalog_characters identity ON identity.id=selected.character_id
             JOIN catalog_character_project_profiles character ON character.id=identity.default_profile_id
             JOIN projects agency ON agency.id=character.project_id
             WHERE selected.claim_id IN (${placeholders})
             ORDER BY selected.claim_id, selected.display_order`,
            claimIds,
        );
        for (const row of rows) {
            grouped.get(row.claim_id)?.push({
                character_id: Number(row.character_id),
                agency_code: row.agency_code,
                name_cn: row.name_cn,
                display_order: Number(row.display_order),
            });
        }
        return grouped;
    }

    private async attachClaimSelections<Row extends FudabaCardClaimRecord>(
        database: SqlDatabase,
        claims: readonly Row[],
    ): Promise<Row[]> {
        const characters = await this.listClaimFavoritesFrom(
            database,
            claims.map((claim) => claim.id),
        );
        return claims.map((claim) => ({
            ...claim,
            favorite_characters: characters.get(claim.id) ?? [],
        }));
    }

    private async attachOfficeSeries(
        rows: FudabaPublicOfficeRow[],
    ): Promise<FudabaPublicOfficeRecord[]> {
        if (rows.length === 0) return [];
        const seriesByOffice = new Map<string, string[]>(
            rows.map((row) => [row.id, []]),
        );
        const placeholders = rows.map(() => "?").join(", ");
        const seriesRows = await queryAll<FudabaOfficeSeriesRow>(
            this.database,
            `SELECT office_id, series_code
             FROM fudaba_office_series_tags office_series
             JOIN agencies series
               ON series.code=office_series.series_code AND series.wiki_enabled
             WHERE office_id IN (${placeholders})
             ORDER BY office_id, office_series.display_order, series_code`,
            rows.map((row) => row.id),
        );
        for (const series of seriesRows) {
            seriesByOffice.get(series.office_id)?.push(series.series_code);
        }
        return rows.map((row) =>
            publicOfficeRecord(row, seriesByOffice.get(row.id) ?? []),
        );
    }

    private ownerOfficesFromJoinedRows(
        rows: FudabaOwnerOfficeSeriesRow[],
    ): FudabaOwnerOfficeRecord[] {
        const offices = new Map<string, FudabaOwnerOfficeRecord>();
        for (const row of rows) {
            let office = offices.get(row.id);
            if (!office) {
                office = { ...officeRecord(row), series_codes: [] };
                offices.set(row.id, office);
            }
            if (row.series_code !== null)
                office.series_codes.push(row.series_code);
        }
        return [...offices.values()];
    }

    private async enabledOfficeSeriesAvailable(
        seriesCodes: string[],
    ): Promise<boolean> {
        if (seriesCodes.length === 0) return true;
        const placeholders = seriesCodes.map(() => "?").join(", ");
        const row = await queryOne<{ count: number | string }>(
            this.database,
            `SELECT COUNT(*) AS count FROM agencies
             WHERE wiki_enabled=? AND code IN (${placeholders})`,
            [this.bindBoolean(true), ...seriesCodes],
        );
        return Number(row?.count ?? 0) === seriesCodes.length;
    }

    private findMutationReceipt(
        scope: string,
        accountId: string,
        keyHash: string,
    ): Promise<FudabaMutationReceiptRow | null> {
        return queryOne<FudabaMutationReceiptRow>(
            this.database,
            `SELECT request_hash, resource_id FROM fudaba_mutation_receipts
             WHERE scope=? AND account_id=? AND key_hash=?`,
            [scope, accountId, keyHash],
        );
    }

    private async officeMutationFailure(
        officeId: string,
        ownerAccountId: string,
        expectedRevision: number,
        stateAllowed?: (office: FudabaOwnerOfficeRecord) => boolean,
        rejectPending = false,
    ): Promise<FudabaOfficeMutationResult> {
        const current = await this.findOfficeForOwner(officeId, ownerAccountId);
        if (!current) return { status: "unavailable" };
        if (current.revision !== expectedRevision || current.review_operation_id !== null) {
            return { status: "conflict", revision: current.revision };
        }
        if (stateAllowed && !stateAllowed(current)) {
            return {
                status: "state-conflict",
                revision: current.revision,
                officeStatus: current.status,
            };
        }
        if (rejectPending && current.pending_cover_object_key) {
            return { status: "pending-exists", revision: current.revision };
        }
        return { status: "unavailable" };
    }

    private async attachMapOfficeSeries(
        rows: FudabaPublicMapOfficeRow[],
    ): Promise<FudabaPublicMapOfficeRecord[]> {
        if (rows.length === 0) return [];
        const seriesByOffice = new Map<string, string[]>(
            rows.map((row) => [row.id, []]),
        );
        const placeholders = rows.map(() => "?").join(", ");
        const seriesRows = await queryAll<FudabaOfficeSeriesRow>(
            this.database,
            `SELECT office_id, series_code
             FROM fudaba_office_series_tags office_series
             JOIN agencies series
               ON series.code=office_series.series_code AND series.wiki_enabled
             WHERE office_id IN (${placeholders})
             ORDER BY office_id, office_series.display_order, series_code`,
            rows.map((row) => row.id),
        );
        for (const series of seriesRows) {
            seriesByOffice.get(series.office_id)?.push(series.series_code);
        }
        return rows.map((row) =>
            publicMapOfficeRecord(row, seriesByOffice.get(row.id) ?? []),
        );
    }

    async listOfficeReviews(input: {
        reviewState?: FudabaOfficeRecord['review_state']; limit: number;
    }): Promise<FudabaOfficeReviewRecord[]> {
        const rows = await queryAll<OfficeReviewRow>(this.database,
            `${OFFICE_REVIEW_SELECT}
             ${input.reviewState ? 'WHERE office.review_state=?' : ''}
             ORDER BY office.review_submitted_at, office.id LIMIT ?`,
            input.reviewState ? [input.reviewState, input.limit] : [input.limit]);
        return rows.map(officeReviewRecord);
    }

    async findOfficeReview(officeId: string): Promise<FudabaOfficeReviewRecord | null> {
        const row = await queryOne<OfficeReviewRow>(this.database,
            `${OFFICE_REVIEW_SELECT} WHERE office.id=?`, [officeId]);
        return row ? officeReviewRecord(row) : null;
    }

    private async officeReviewFailure(officeId: string): Promise<FudabaOfficeReviewResult> {
        const office = await this.findOfficeById(officeId);
        return office ? { status: 'conflict', revision: office.revision } : { status: 'unavailable' };
    }

    beginOfficeReview(input: {
        officeId: string; expectedRevision: number; operationId: string;
        expectedReviewState?: 'pending' | 'published';
    }): Promise<FudabaOfficeReviewResult> {
        return this.serializeWrite(async () => {
            const result = await executeSql(this.database,
                `UPDATE fudaba_offices office SET review_operation_id=?,
                    revision=revision+1, review_audit_id=NULL
                 WHERE office.id=? AND office.revision=? AND office.review_state=?
                   AND office.status='active' AND office.review_operation_id IS NULL
                   AND EXISTS (SELECT 1 FROM platform_accounts account
                       WHERE account.id=office.owner_account_id AND account.deleted_at IS NULL
                         AND account.status IN ('active', 'restricted'))`,
                [input.operationId, input.officeId, input.expectedRevision, input.expectedReviewState ?? 'pending']);
            if (result.meta.changes !== 1) return this.officeReviewFailure(input.officeId);
            const record = await this.findOfficeReview(input.officeId);
            if (!record) return { status: 'unavailable' };
            return { status: 'saved', office: record.office };
        });
    }

    completeOfficeReview(input: {
        officeId: string; expectedRevision: number; operationId: string;
        decision: 'publish' | 'reject' | 'withdraw'; reviewedAt: string; reviewedBy: number;
        reviewNote: string; pendingCoverObjectKey: string | null; audit: AuditLogInput;
    }): Promise<FudabaOfficeReviewResult> {
        return this.serializeWrite(async () => {
            const withdrawing = input.decision === 'withdraw';
            const state = input.decision === 'publish' ? 'published' : withdrawing ? 'pending' : 'rejected';
            const result = await executeSql(this.database,
                    `WITH changed AS (UPDATE fudaba_offices office SET review_state=?,
                         reviewed_at=?, reviewed_by=?, review_note=?,
                         review_submitted_at=CASE WHEN ?='withdraw' THEN ? ELSE review_submitted_at END,
                         review_operation_id=NULL, review_audit_id=?, revision=revision+1,
                         cover_object_key=CASE WHEN ?='publish' AND pending_cover_object_key IS NOT NULL
                             THEN pending_cover_object_key ELSE cover_object_key END,
                         pending_cover_object_key=CASE WHEN ?='publish' THEN NULL ELSE pending_cover_object_key END,
                         pending_cover_submitted_at=CASE WHEN ?='publish' THEN NULL ELSE pending_cover_submitted_at END
                     WHERE office.id=? AND office.revision=? AND office.review_operation_id=?
                       AND office.review_state=? AND office.status='active'
                       AND office.pending_cover_object_key IS NOT DISTINCT FROM ?
                       AND EXISTS (SELECT 1 FROM platform_accounts account
                           WHERE account.id=office.owner_account_id AND account.deleted_at IS NULL
                             AND account.status IN ('active', 'restricted'))
                     RETURNING office.id)
                     INSERT INTO logs (username, producername, action, target, ip, time)
                     SELECT ?, ?, ?, ?, ?, ? FROM changed`,
                    [state, withdrawing ? null : input.reviewedAt, withdrawing ? null : input.reviewedBy,
                        withdrawing ? '' : input.reviewNote, input.decision, input.reviewedAt, input.operationId,
                        input.decision, input.decision, input.decision, input.officeId,
                        input.expectedRevision, input.operationId, withdrawing ? 'published' : 'pending', input.pendingCoverObjectKey,
                        input.audit.username, input.audit.producername, input.audit.action,
                        input.audit.target, input.audit.ip, input.audit.time]);
            if (result?.meta.changes !== 1) return this.officeReviewFailure(input.officeId);
            const record = await this.findOfficeReview(input.officeId);
            if (!record) return { status: 'unavailable' };
            return { status: 'saved', office: record.office };
        });
    }

    releaseOfficeReview(input: {
        officeId: string; expectedRevision: number; operationId: string;
        expectedReviewState?: 'pending' | 'published';
    }): Promise<boolean> {
        return this.serializeWrite(async () => {
            const result = await executeSql(this.database,
                `UPDATE fudaba_offices SET review_operation_id=NULL, revision=revision+1
                 WHERE id=? AND revision=? AND review_operation_id=? AND review_state=?`,
                [input.officeId, input.expectedRevision, input.operationId, input.expectedReviewState ?? 'pending']);
            return result.meta.changes === 1;
        });
    }

    /** Wall chips and the editor picker read the same card-eligible catalog. */
    async listPublicSeries(): Promise<FudabaPublicSeriesRecord[]> {
        return this.listSeries();
    }

    async listOwnerSeries(): Promise<FudabaPublicSeriesRecord[]> {
        return this.listSeries();
    }

    async listOfficeSeries(): Promise<FudabaPublicSeriesRecord[]> {
        return this.listSeries('series.wiki_enabled');
    }

    private async listSeries(eligibility = cardSeriesEligibility('series')): Promise<FudabaPublicSeriesRecord[]> {
        const rows = await queryAll<FudabaPublicSeriesRow>(
            this.database,
            `SELECT series.id, series.code, series.name_cn AS display_name,
                    series.color, series.display_order, series.icon_object_key,
                    series.icon_fit, series.icon_focal_x, series.icon_focal_y,
                    series.icon_zoom, series.icon_rotation,
                    COUNT(office_owner.id) AS active_office_count
             FROM agencies series
             LEFT JOIN fudaba_office_series_tags office_series
               ON office_series.series_code=series.code
              LEFT JOIN fudaba_offices office
                ON office.id=office_series.office_id AND office.status='active'
               AND office.review_state='published' AND office.review_operation_id IS NULL
             LEFT JOIN platform_accounts office_owner
               ON office_owner.id=office.owner_account_id
              AND office_owner.status IN ('active', 'restricted')
              AND office_owner.deleted_at IS NULL
             WHERE ${eligibility}
             GROUP BY series.id, series.code, series.name_cn, series.color,
                      series.display_order, series.icon_object_key,
                      series.icon_fit, series.icon_focal_x, series.icon_focal_y,
                      series.icon_zoom, series.icon_rotation
             ORDER BY series.display_order, series.code`,
            [],
        );
        return rows.map(publicSeriesRecord);
    }

    async listPublicOffices(
        input: ListFudabaPublicOfficesInput,
    ): Promise<FudabaPublicOfficeRecord[]> {
        const conditions = [PUBLIC_OFFICE_ELIGIBILITY];
        const parameters: unknown[] = [];
        if (input.q) {
            const pattern = `%${input.q.toLowerCase().replace(/[!%_]/g, '!$&')}%`;
            conditions.push("(LOWER(office.name) LIKE ? ESCAPE '!' OR LOWER(office.city) LIKE ? ESCAPE '!' OR LOWER(office.address) LIKE ? ESCAPE '!')");
            parameters.push(pattern, pattern, pattern);
        }
        if (input.city !== undefined) {
            conditions.push("office.city=?");
            parameters.push(input.city);
        }
        if (input.seriesCodes?.length) {
            const placeholders = input.seriesCodes.map(() => "?").join(", ");
            conditions.push(`EXISTS (
                SELECT 1 FROM fudaba_office_series_tags series_filter
                JOIN agencies series
                  ON series.code=series_filter.series_code AND series.wiki_enabled
                WHERE series_filter.office_id=office.id
                  AND series_filter.series_code IN (${placeholders})
            )`);
            parameters.push(...input.seriesCodes);
        }
        if (input.isOpen !== undefined) {
            conditions.push("office.is_open=?");
            parameters.push(this.bindBoolean(input.isOpen));
        }
        if (input.after) {
            conditions.push(`(
                office.visitor_count<? OR (
                    office.visitor_count=? AND office.id>?
                )
            )`);
            parameters.push(
                input.after.visitorCount,
                input.after.visitorCount,
                input.after.id,
            );
        }
        parameters.push(input.limit);
        const rows = await queryAll<FudabaPublicOfficeRow>(
            this.database,
            `SELECT ${PUBLIC_OFFICE_COLUMNS}${input.q ? `,
                'exact' AS public_precision,
                office.latitude AS public_latitude_exact,
                office.longitude AS public_longitude_exact` : ''}
             FROM fudaba_offices office
             JOIN platform_accounts office_owner
               ON office_owner.id=office.owner_account_id
             WHERE ${conditions.join(" AND ")}
             ORDER BY office.visitor_count DESC, office.id ASC
             LIMIT ?`,
            parameters,
        );
        return this.attachOfficeSeries(rows);
    }

    async listPublicMapOffices(
        input: ListFudabaPublicMapOfficesInput,
    ): Promise<FudabaPublicMapOfficeRecord[]> {
        const conditions = [
            PUBLIC_OFFICE_ELIGIBILITY,
            `(NOT EXISTS (
                SELECT 1 FROM fudaba_office_series_tags any_office_series
                WHERE any_office_series.office_id=office.id
            ) OR EXISTS (
                SELECT 1 FROM fudaba_office_series_tags eligible_office_series
                JOIN agencies eligible_series
                  ON eligible_series.code=eligible_office_series.series_code
                 AND eligible_series.wiki_enabled
                WHERE eligible_office_series.office_id=office.id
            ))`,
        ];
        const parameters: unknown[] = [];
        conditions.push(
            `office.longitude>=? AND office.longitude<=?
                AND office.latitude>=? AND office.latitude<=?`,
        );
        parameters.push(
            input.bbox.west,
            input.bbox.east,
            input.bbox.south,
            input.bbox.north,
        );
        if (input.city !== undefined) {
            conditions.push("office.city=?");
            parameters.push(input.city);
        }
        if (input.seriesCodes?.length) {
            const placeholders = input.seriesCodes.map(() => "?").join(", ");
            conditions.push(`EXISTS (
                SELECT 1 FROM fudaba_office_series_tags map_series_filter
                JOIN agencies map_series
                  ON map_series.code=map_series_filter.series_code
                 AND map_series.wiki_enabled
                WHERE map_series_filter.office_id=office.id
                  AND map_series_filter.series_code IN (${placeholders})
            )`);
            parameters.push(...input.seriesCodes);
        }
        if (input.isOpen !== undefined) {
            conditions.push("office.is_open=?");
            parameters.push(this.bindBoolean(input.isOpen));
        }
        parameters.push(input.limit);
        const rows = await queryAll<FudabaPublicMapOfficeRow>(
            this.database,
            `SELECT ${PUBLIC_MAP_OFFICE_COLUMNS}
             FROM fudaba_offices office
             JOIN platform_accounts office_owner
               ON office_owner.id=office.owner_account_id
             WHERE ${conditions.join(" AND ")}
             ORDER BY office.latitude ASC, office.longitude ASC, office.id ASC
             LIMIT ?`,
            parameters,
        );
        return this.attachMapOfficeSeries(rows);
    }

    async findPublicOfficeBySlug(
        slug: string,
        viewerAccountId: string | null,
    ): Promise<FudabaPublicOfficeDetailRecord | null> {
        const row = await queryOne<FudabaPublicOfficeRow>(
            this.database,
            `SELECT ${PUBLIC_OFFICE_COLUMNS}
             FROM fudaba_offices office
             JOIN platform_accounts office_owner
               ON office_owner.id=office.owner_account_id
             WHERE office.slug=? AND ${PUBLIC_OFFICE_ELIGIBILITY}`,
            [slug],
        );
        if (!row) return null;
        const [office] = await this.attachOfficeSeries([row]);
        const cardRows = await queryAll<FudabaPublicPlacedCardRow>(
            this.database,
            `SELECT ${PUBLIC_CARD_COLUMNS}, placement.pinned_at,
                    placement.position_x, placement.position_y,
                    placement.rotation, LEAST(placement.z_index, 999) AS z_index,
                    placement.revision, placement.updated_at,
                    COALESCE(card.owner_account_id=?, FALSE) AS viewer_owned
             FROM fudaba_office_cards placement
             JOIN fudaba_cards card ON card.id=placement.card_id
             JOIN platform_accounts card_owner
               ON card_owner.id=card.owner_account_id
             JOIN (SELECT DISTINCT entry.card_id
                     FROM fudaba_card_series entry
                     JOIN agencies entry_series
                       ON entry_series.code=entry.series_code
                      AND ${cardSeriesEligibility("entry_series")}) card_series
               ON card_series.card_id=card.id
             WHERE placement.office_id=? AND ${PUBLIC_CARD_ELIGIBILITY}
             ORDER BY placement.z_index ASC, placement.pinned_at ASC, card.id ASC`,
            [viewerAccountId, viewerAccountId, row.id],
        );
        return {
            ...office,
            cards: await this.attachCardSelections(
                this.database,
                cardRows.map(publicPlacedCardRecord),
            ),
        };
    }

    async listCardPages(cardId: string): Promise<{
        live: FudabaCardPageRecord[];
        pending: FudabaCardPageRecord[];
    }> {
        const rows = await queryAll<{
            queue: 'live' | 'pending';
            page_id: string;
            display_order: number | string;
            object_version: string;
            object_queue?: 'live' | 'pending';
            width: number | string;
            height: number | string;
        }>(
            this.database,
            `SELECT queue, page_id, display_order, object_version, object_queue, width, height
               FROM fudaba_card_pages
              WHERE card_id=?
              ORDER BY queue, display_order`,
            [cardId]
        );
        const live: FudabaCardPageRecord[] = [];
        const pending: FudabaCardPageRecord[] = [];
        for (const row of rows) {
            const record: FudabaCardPageRecord = {
                page_id: row.page_id,
                display_order: Number(row.display_order),
                object_version: row.object_version,
                object_queue: row.object_queue ?? row.queue,
                width: Number(row.width),
                height: Number(row.height)
            };
            (row.queue === 'live' ? live : pending).push(record);
        }
        return { live, pending };
    }

    async findCardPageKeyForOwner(
        cardId: string,
        ownerAccountId: string,
        pageId: string,
        draft: boolean
    ): Promise<{ key: string; queue: 'live' | 'pending' } | null> {
        const row = await queryOne<{ object_version: string; object_queue?: 'live' | 'pending' }>(
            this.database,
            `SELECT page.object_version, page.object_queue
               FROM fudaba_cards card
               JOIN fudaba_card_pages page
                 ON page.card_id=card.id AND page.page_id=?
                AND page.queue=?
              WHERE card.id=? AND card.owner_account_id=?
                AND card.deleted_at IS NULL
              LIMIT 1`,
            [pageId, draft ? 'pending' : 'live', cardId, ownerAccountId]
        );
        if (!row) return null;
        const queue = draft ? 'pending' : 'live';
        return {
            key: cardPageObjectKey(
                cardId,
                row.object_queue ?? queue,
                pageId,
                row.object_version
            ),
            queue
        };
    }

    async listCardPagesBatch(cardIds: readonly string[]): Promise<
        Map<string, { live: FudabaCardPageRecord[]; pending: FudabaCardPageRecord[] }>
    > {
        const grouped = new Map<
            string,
            { live: FudabaCardPageRecord[]; pending: FudabaCardPageRecord[] }
        >();
        if (cardIds.length === 0) return grouped;
        for (const cardId of cardIds) {
            grouped.set(cardId, { live: [], pending: [] });
        }
        const placeholders = cardIds.map(() => '?').join(', ');
        const rows = await queryAll<{
            card_id: string;
            queue: 'live' | 'pending';
            page_id: string;
            display_order: number | string;
            object_version: string;
            object_queue?: 'live' | 'pending';
            width: number | string;
            height: number | string;
        }>(
            this.database,
            `SELECT card_id, queue, page_id, display_order, object_version, object_queue, width, height
               FROM fudaba_card_pages
              WHERE card_id IN (${placeholders})
              ORDER BY card_id, queue, display_order`,
            [...cardIds]
        );
        for (const row of rows) {
            const bucket = grouped.get(row.card_id);
            if (!bucket) continue;
            (row.queue === 'live' ? bucket.live : bucket.pending).push({
                page_id: row.page_id,
                display_order: Number(row.display_order),
                object_version: row.object_version,
                object_queue: row.object_queue ?? row.queue,
                width: Number(row.width),
                height: Number(row.height)
            });
        }
        return grouped;
    }

    async listCardPagesBatchByNumbers(cardNumbers: readonly number[]): Promise<
        Map<number, { live: FudabaCardPageRecord[]; pending: FudabaCardPageRecord[] }>
    > {
        const grouped = new Map<
            number,
            { live: FudabaCardPageRecord[]; pending: FudabaCardPageRecord[] }
        >();
        if (cardNumbers.length === 0) return grouped;
        for (const number of cardNumbers) {
            grouped.set(number, { live: [], pending: [] });
        }
        const placeholders = cardNumbers.map(() => '?').join(', ');
        const rows = await queryAll<{
            card_number: number | string;
            queue: 'live' | 'pending';
            page_id: string;
            display_order: number | string;
            object_version: string;
            object_queue?: 'live' | 'pending';
            width: number | string;
            height: number | string;
        }>(
            this.database,
            `SELECT card.card_number, page.queue, page.page_id, page.display_order,
                    page.object_version, page.object_queue, page.width, page.height
               FROM fudaba_cards card
               JOIN fudaba_card_pages page ON page.card_id=card.id
              WHERE card.card_number IN (${placeholders})
                AND card.deleted_at IS NULL
              ORDER BY card.card_number, page.queue, page.display_order`,
            [...cardNumbers]
        );
        for (const row of rows) {
            const bucket = grouped.get(Number(row.card_number));
            if (!bucket) continue;
            (row.queue === 'live' ? bucket.live : bucket.pending).push({
                page_id: row.page_id,
                display_order: Number(row.display_order),
                object_version: row.object_version,
                object_queue: row.object_queue ?? row.queue,
                width: Number(row.width),
                height: Number(row.height)
            });
        }
        return grouped;
    }

    async findPublishedCardPageKeyById(
        cardId: string,
        pageId: string
    ): Promise<string | null> {
        const row = await queryOne<{ object_version: string }>(
            this.database,
            `SELECT page.object_version
               FROM fudaba_cards card
               JOIN fudaba_card_pages page
                 ON page.card_id=card.id AND page.queue='live' AND page.page_id=?
              WHERE card.id=? AND card.deleted_at IS NULL
                AND card.publication_status='published'
              LIMIT 1`,
            [pageId, cardId]
        );
        if (!row) return null;
        return cardPageObjectKey(cardId, 'live', pageId, row.object_version);
    }

    async findPublicWall(
        slug: string,
        viewerAccountId: string | null,
        query: FudabaWallQuery,
    ): Promise<FudabaPublicWallRecord | null> {
        const row = await queryOne<FudabaPublicOfficeRow & {
            left_edge: number; top_edge: number; right_edge: number;
            bottom_edge: number; max_z_index: number;
        }>(this.database, `SELECT ${PUBLIC_OFFICE_COLUMNS},
            wall.left_edge, wall.top_edge, wall.right_edge, wall.bottom_edge,
            wall.max_z_index
            FROM fudaba_offices office
            JOIN platform_accounts office_owner ON office_owner.id=office.owner_account_id
            JOIN fudaba_office_walls wall ON wall.office_id=office.id
            WHERE office.slug=? AND ${PUBLIC_OFFICE_ELIGIBILITY}`, [slug]);
        if (!row) return null;
        const joins = `FROM fudaba_office_cards placement
            JOIN fudaba_cards card ON card.id=placement.card_id
            JOIN platform_accounts card_owner ON card_owner.id=card.owner_account_id
            JOIN (SELECT DISTINCT entry.card_id
                 FROM fudaba_card_series entry
                 JOIN agencies entry_series
                   ON entry_series.code=entry.series_code
                  AND ${cardSeriesEligibility("entry_series")}) card_series
               ON card_series.card_id=card.id
            JOIN fudaba_offices office ON office.id=placement.office_id
            JOIN platform_accounts office_owner ON office_owner.id=office.owner_account_id`;
        const eligibility = `placement.office_id=? AND ${PUBLIC_CARD_ELIGIBILITY}
            AND ${PUBLIC_OFFICE_ELIGIBILITY}`;
        const count = await queryOne<{ total: number | string }>(this.database,
            `SELECT COUNT(*) AS total ${joins} WHERE ${eligibility}`, [row.id]);
        const conditions = [eligibility];
        const parameters: unknown[] = [viewerAccountId, viewerAccountId, row.id];
        if (query.bbox) {
            conditions.push('placement.world_x BETWEEN ? AND ? AND placement.world_y BETWEEN ? AND ?');
            parameters.push(query.bbox[0] - 160, query.bbox[2] + 160, query.bbox[1] - 120, query.bbox[3] + 120);
        }
        if (query.owned) {
            conditions.push('card.owner_account_id=?');
            parameters.push(viewerAccountId);
        }
        if (query.cardId) {
            conditions.push('card.id=?');
            parameters.push(query.cardId);
        }
        if (query.after) {
            conditions.push('(placement.pinned_at, card.id) > (?, ?)');
            parameters.push(query.after.pinnedAt, query.after.id);
        }
        parameters.push(query.limit + 1);
        const cards = await queryAll<FudabaPublicPlacedCardRow & { wall_cursor_pinned_at: string }>(this.database,
            `SELECT ${PUBLIC_CARD_COLUMNS}, placement.pinned_at,
                to_char(placement.pinned_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS wall_cursor_pinned_at,
                placement.world_x AS position_x, placement.world_y AS position_y,
                placement.rotation, placement.z_index, placement.revision, placement.updated_at,
                COALESCE(card.owner_account_id=?, FALSE) AS viewer_owned
            ${joins} WHERE ${conditions.join(' AND ')}
            ORDER BY placement.pinned_at ASC, card.id ASC LIMIT ?`, parameters);
        const [office] = await this.attachOfficeSeries([row]);
        const cursorRow = cards[Math.min(query.limit, cards.length) - 1];
        return {
            cursorPosition: cursorRow ? { pinnedAt: cursorRow.wall_cursor_pinned_at, id: cursorRow.id } : null,
            office: { ...office!, cards: await this.attachCardSelections(this.database, cards.map(publicPlacedCardRecord)) },
            wall: {
                layoutVersion: 1, left: Number(row.left_edge), top: Number(row.top_edge),
                right: Number(row.right_edge), bottom: Number(row.bottom_edge),
                maxZIndex: Number(row.max_z_index), total: Number(count?.total ?? 0),
            },
        };
    }

    async listPublicCards(
        input: ListFudabaPublicCardsInput,
    ): Promise<FudabaPublicCardRecord[]> {
        const conditions = [PUBLIC_CARD_ELIGIBILITY];
        const parameters: unknown[] = [input.viewerAccountId];
        if (input.seriesCodes?.length) {
            const placeholders = input.seriesCodes.map(() => "?").join(", ");
            conditions.push(
                `EXISTS (SELECT 1 FROM fudaba_card_series entry
                         JOIN agencies series ON series.code=entry.series_code
                         WHERE entry.card_id=card.id
                           AND ${cardSeriesEligibility('series')}
                           AND entry.series_code IN (${placeholders}))`,
            );
            parameters.push(...input.seriesCodes);
        }
        if (input.exchangeable !== undefined) {
            conditions.push(
                input.exchangeable
                    ? "card.exchange_mode<>'none'"
                    : "card.exchange_mode='none'",
            );
        }
        if (input.officeSlug !== undefined) {
            conditions.push(`EXISTS (
                SELECT 1 FROM fudaba_office_cards office_card
                JOIN fudaba_offices office ON office.id=office_card.office_id
                JOIN platform_accounts office_filter_owner
                  ON office_filter_owner.id=office.owner_account_id
                WHERE office_card.card_id=card.id AND office.slug=?
                  AND office.status='active'
                  AND office.review_state='published' AND office.review_operation_id IS NULL
                  AND office_filter_owner.status IN ('active', 'restricted')
                  AND office_filter_owner.deleted_at IS NULL
            )`);
            parameters.push(input.officeSlug);
        }
        if (input.after) {
            conditions.push(`(
                card.created_at<? OR (
                    card.created_at=? AND card.id<?
                )
            )`);
            parameters.push(
                input.after.createdAt,
                input.after.createdAt,
                input.after.id,
            );
        }
        parameters.push(input.limit);
        const rows = await queryAll<FudabaPublicCardRow>(
            this.database,
            `SELECT ${PUBLIC_CARD_COLUMNS}
             FROM fudaba_cards card
             JOIN platform_accounts card_owner
               ON card_owner.id=card.owner_account_id
             JOIN (SELECT DISTINCT entry.card_id
                     FROM fudaba_card_series entry
                     JOIN agencies entry_series
                       ON entry_series.code=entry.series_code
                      AND ${cardSeriesEligibility("entry_series")}) card_series
               ON card_series.card_id=card.id
             WHERE ${conditions.join(" AND ")}
             ORDER BY card.created_at DESC, card.id DESC
             LIMIT ?`,
            parameters,
        );
        return this.attachCardSelections(
            this.database,
            rows.map(publicCardRecord),
        );
    }

    async createCardFeedback(
        input: CreateNamecardFeedbackInput,
    ): Promise<"created" | "duplicate" | "not-found"> {
        const visible = await queryOne<{ id: string }>(
            this.database,
            `SELECT card.id FROM fudaba_cards card
             LEFT JOIN platform_accounts card_owner
               ON card_owner.id=card.owner_account_id
             WHERE card.id=? AND ${FEEDBACK_CARD_ELIGIBILITY}`,
            [input.cardId],
        );
        if (!visible) return "not-found";
        const open = await queryOne<{ id: number | string }>(
            this.database,
            `SELECT id FROM namecard_feedback
             WHERE card_id=? AND reporter_account_id=? AND status='pending'`,
            [input.cardId, input.reporterAccountId],
        );
        if (open) return "duplicate";
        await executeSql(
            this.database,
            `INSERT INTO namecard_feedback
                (card_id, reporter_account_id, reason, detail, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [
                input.cardId,
                input.reporterAccountId,
                input.reason,
                input.detail,
                input.createdAt,
                input.createdAt,
            ],
        );
        return "created";
    }

    async listPendingCardFeedback(input: {
        page: number;
        pageSize: number;
    }): Promise<{ items: NamecardFeedbackRecord[]; total: number }> {
        const counted = await queryOne<{ total: number | string }>(
            this.database,
            "SELECT COUNT(*) AS total FROM namecard_feedback WHERE status='pending'",
            [],
        );
        const rows = await queryAll<NamecardFeedbackRow>(
            this.database,
            `SELECT feedback.id, feedback.card_id,
                    feedback.reporter_account_id, feedback.reason,
                    feedback.detail, feedback.status, feedback.created_at,
                    card.card_number, card.producer_name,
                    ${livePageKeyProjection('card', 'ASC')} AS front_page_key,
                    ${liveBackPageKeyProjection('card')} AS back_page_key,
                    GREATEST((SELECT COUNT(*)::int FROM fudaba_card_pages page
                      WHERE page.card_id=card.id AND page.queue='live') - 2, 0)
                        AS middle_page_count,
                    COALESCE(profile.display_name, feedback.reporter_account_id)
                        AS reporter_name
             FROM namecard_feedback feedback
             JOIN fudaba_cards card ON card.id=feedback.card_id
             LEFT JOIN platform_profiles profile
               ON profile.account_id=feedback.reporter_account_id
             WHERE feedback.status='pending'
             ORDER BY feedback.created_at ASC, feedback.id ASC
             LIMIT ? OFFSET ?`,
            [input.pageSize, Math.max(0, input.page - 1) * input.pageSize],
        );
        return {
            items: rows.map((row) => feedbackRecord(row)),
            total: Number(counted?.total ?? 0),
        };
    }

    async resolveCardFeedback(
        input: ResolveNamecardFeedbackInput,
    ): Promise<NamecardFeedbackRecord | null> {
        const updated = await queryOne<NamecardFeedbackRow>(
            this.database,
            `WITH handled AS (
                UPDATE namecard_feedback
                   SET status=?, resolution_note=?, handled_by=?, handled_at=?,
                       updated_at=?
                 WHERE id=? AND status='pending'
             RETURNING id, card_id, reporter_account_id, reason, detail, status,
                       created_at
             )
             SELECT handled.id, handled.card_id,
                    handled.reporter_account_id, handled.reason,
                    handled.detail, handled.status, handled.created_at,
                    card.card_number, card.producer_name,
                    ${livePageKeyProjection('card', 'ASC')} AS front_page_key,
                    ${liveBackPageKeyProjection('card')} AS back_page_key,
                    GREATEST((SELECT COUNT(*)::int FROM fudaba_card_pages page
                      WHERE page.card_id=card.id AND page.queue='live') - 2, 0)
                        AS middle_page_count,
                    COALESCE(profile.display_name, handled.reporter_account_id)
                        AS reporter_name
             FROM handled
             JOIN fudaba_cards card ON card.id=handled.card_id
             LEFT JOIN platform_profiles profile
               ON profile.account_id=handled.reporter_account_id`,
            [
                input.outcome,
                input.note,
                input.handledBy,
                input.updatedAt,
                input.updatedAt,
                input.id,
            ],
        );
        if (!updated) return null;
        const record = feedbackRecord(updated);
        const copy =
            record.status === "accepted"
                ? cardFeedbackAcceptedCopy(record.cardNumber)
                : cardFeedbackRejectedCopy(record.cardNumber, input.note ?? '');
        await insertNamecardNotification(this.database, {
            recipientAccountId: record.reporterAccountId,
            kind: copy.kind,
            cardNumber: record.cardNumber,
            title: copy.title,
            body: copy.body,
        });
        return record;
    }

    async findPublicCardInteractions(
        cardId: string,
        viewerAccountId: string | null,
    ): Promise<FudabaCardInteractionStateRecord | null> {
        const row = await queryOne<{
            like_count: number | string;
            viewer_liked: boolean | number;
        }>(
            this.database,
            `SELECT
                (SELECT COUNT(*) FROM fudaba_card_likes card_like
                 WHERE card_like.card_id=card.id) AS like_count,
                EXISTS (
                    SELECT 1 FROM fudaba_card_likes viewer_like
                    WHERE viewer_like.card_id=card.id
                      AND viewer_like.account_id=?
                ) AS viewer_liked
             FROM fudaba_cards card
             JOIN platform_accounts card_owner
               ON card_owner.id=card.owner_account_id
             JOIN (SELECT DISTINCT entry.card_id
                     FROM fudaba_card_series entry
                     JOIN agencies entry_series
                       ON entry_series.code=entry.series_code
                      AND ${cardSeriesEligibility("entry_series")}) card_series
               ON card_series.card_id=card.id
             WHERE card.id=? AND ${PUBLIC_CARD_ELIGIBILITY}`,
            [viewerAccountId, cardId],
        );
        return row
            ? {
                  like_count: Number(row.like_count),
                  viewer_liked: booleanValue(row.viewer_liked),
              }
            : null;
    }

    // Reactions are anonymous counters shared with the compatibility namecard
    // pages, so they key on the card id without a viewer.
    async listPublicCardReactions(
        cardId: string,
    ): Promise<FudabaCardReactionRecord[]> {
        const rows = await queryAll<{ emoji: string; count: number | string }>(
            this.database,
            `SELECT reaction.emoji, reaction.count
             FROM namecard_reactions reaction
             JOIN fudaba_cards card ON card.id=reaction.card_id
             JOIN platform_accounts card_owner
               ON card_owner.id=card.owner_account_id
             JOIN (SELECT DISTINCT entry.card_id
                     FROM fudaba_card_series entry
                     JOIN agencies entry_series
                       ON entry_series.code=entry.series_code
                      AND ${cardSeriesEligibility("entry_series")}) card_series
               ON card_series.card_id=card.id
             WHERE reaction.card_id=? AND ${PUBLIC_CARD_ELIGIBILITY}
             ORDER BY reaction.count DESC, reaction.emoji ASC`,
            [cardId],
        );
        return rows.map((row) => ({
            emoji: row.emoji,
            count: Number(row.count),
        }));
    }

    async applyPublicCardReaction(
        input: FudabaCardReactionInput,
    ): Promise<boolean> {
        const eligible = await queryOne<{ id: string }>(
            this.database,
            `SELECT card.id
             FROM fudaba_cards card
             JOIN platform_accounts card_owner
               ON card_owner.id=card.owner_account_id
             JOIN (SELECT DISTINCT entry.card_id
                     FROM fudaba_card_series entry
                     JOIN agencies entry_series
                       ON entry_series.code=entry.series_code
                      AND ${cardSeriesEligibility("entry_series")}) card_series
               ON card_series.card_id=card.id
             WHERE card.id=? AND ${PUBLIC_CARD_ELIGIBILITY}`,
            [input.cardId],
        );
        if (!eligible) return false;
        if (input.delta === 1) {
            await executeSql(
                this.database,
                `INSERT INTO namecard_reactions (card_id, emoji, count)
                 VALUES (?, ?, 1)
                 ON CONFLICT(card_id, emoji)
                 DO UPDATE SET count=namecard_reactions.count+1`,
                [input.cardId, input.emoji],
            );
            return true;
        }
        await this.database.batch([
            sqlStatement(
                this.database,
                `UPDATE namecard_reactions SET count=count-1
                 WHERE card_id=? AND emoji=? AND count>0`,
                [input.cardId, input.emoji],
            ),
            sqlStatement(
                this.database,
                `DELETE FROM namecard_reactions
                 WHERE card_id=? AND emoji=? AND count<=0`,
                [input.cardId, input.emoji],
            ),
        ]);
        return true;
    }

    createOffice(input: NewFudabaOfficeInput): Promise<FudabaOfficeRecord> {
        return this.serializeWrite(async () => {
            const statements = [
                sqlStatement(
                    this.database,
                    `INSERT INTO fudaba_offices
                        (id, owner_account_id, slug, name, intro, city, address,
                         latitude, longitude, accent, cover_object_key, is_open,
                         visitor_count, status, revision, created_at, updated_at,
                         archived_at)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                    [
                        input.id,
                        input.ownerAccountId,
                        input.slug,
                        input.name,
                        input.intro,
                        input.city,
                        input.address,
                        input.latitude,
                        input.longitude,
                        input.accent,
                        input.coverObjectKey,
                        this.bindBoolean(input.isOpen),
                        input.visitorCount,
                        input.status,
                        input.revision,
                        input.createdAt,
                        input.updatedAt,
                        input.archivedAt,
                    ],
                ),
                ...input.seriesCodes.map((seriesCode, displayOrder) =>
                    sqlStatement(
                        this.database,
                        `INSERT INTO fudaba_office_series_tags
                        (office_id, series_code, display_order)
                     VALUES (?, ?, ?)`,
                        [input.id, seriesCode, displayOrder],
                    ),
                ),
            ];
            await this.database.batch(statements);
            const created = await this.findOfficeById(input.id);
            if (!created) throw new Error("Fudaba office was not created");
            return created;
        });
    }

    async findOfficeById(id: string): Promise<FudabaOfficeRecord | null> {
        const row = await queryOne<FudabaOfficeRow>(
            this.database,
            `SELECT ${OFFICE_COLUMNS} FROM fudaba_offices WHERE id=?`,
            [id],
        );
        return row ? officeRecord(row) : null;
    }

    async listOfficesForOwner(
        ownerAccountId: string,
    ): Promise<FudabaOwnerOfficeRecord[]> {
        const rows = await queryAll<FudabaOwnerOfficeSeriesRow>(
            this.database,
            `SELECT ${OWNER_OFFICE_COLUMNS}, office_series.series_code
             FROM fudaba_offices office
             LEFT JOIN fudaba_office_series_tags office_series
               ON office_series.office_id=office.id
             WHERE office.owner_account_id=?
             ORDER BY CASE office.status WHEN 'archived' THEN 1 ELSE 0 END,
                      office.updated_at DESC, office.id ASC,
                      office_series.display_order, office_series.series_code`,
            [ownerAccountId],
        );
        return this.ownerOfficesFromJoinedRows(rows);
    }

    async findOfficeForOwner(
        officeId: string,
        ownerAccountId: string,
    ): Promise<FudabaOwnerOfficeRecord | null> {
        const rows = await queryAll<FudabaOwnerOfficeSeriesRow>(
            this.database,
            `SELECT ${OWNER_OFFICE_COLUMNS}, office_series.series_code
             FROM fudaba_offices office
             LEFT JOIN fudaba_office_series_tags office_series
               ON office_series.office_id=office.id
             WHERE office.id=? AND office.owner_account_id=?
             ORDER BY office_series.display_order, office_series.series_code`,
            [officeId, ownerAccountId],
        );
        return this.ownerOfficesFromJoinedRows(rows)[0] ?? null;
    }

    createOfficeForOwner(
        input: CreateOwnedFudabaOfficeInput,
    ): Promise<FudabaOfficeCreateResult> {
        return this.serializeWrite(async () => {
            const ownerAccountLockClause = " FOR UPDATE";
            const statements = [
                sqlStatement(
                    this.database,
                    `SELECT account.id FROM platform_accounts account
                     WHERE account.id=? AND account.status='active'
                       AND account.deleted_at IS NULL${ownerAccountLockClause}`,
                    [input.ownerAccountId],
                ),
                sqlStatement(
                    this.database,
                    `INSERT INTO fudaba_mutation_receipts
                        (scope, account_id, key_hash, request_hash,
                         resource_id, created_at)
                     SELECT 'office-create', account.id, ?, ?, ?, ?
                     FROM platform_accounts account
                     WHERE account.id=? AND account.status='active'
                       AND account.deleted_at IS NULL
                     ON CONFLICT(scope, account_id, key_hash) DO NOTHING`,
                    [
                        input.idempotencyKeyHash,
                        input.requestHash,
                        input.id,
                        input.receiptCreatedAt,
                        input.ownerAccountId,
                    ],
                ),
                sqlStatement(
                    this.database,
                    `INSERT INTO fudaba_offices
                        (id, owner_account_id, slug, name, intro, city, address,
                         latitude, longitude, accent, cover_object_key,
                         pending_cover_object_key, pending_cover_submitted_at,
                         is_open, visitor_count, status, revision, created_at,
                         updated_at, archived_at)
                     SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL,
                            ?, ?, ?, ?, ?, ?, ?
                     FROM platform_accounts account
                     JOIN fudaba_mutation_receipts receipt
                       ON receipt.scope='office-create'
                      AND receipt.account_id=account.id
                      AND receipt.key_hash=?
                     WHERE account.id=? AND account.status='active'
                       AND account.deleted_at IS NULL
                       AND receipt.request_hash=? AND receipt.resource_id=?`,
                    [
                        input.id,
                        input.ownerAccountId,
                        input.slug,
                        input.name,
                        input.intro,
                        input.city,
                        input.address,
                        input.latitude,
                        input.longitude,
                        input.accent,
                        input.coverObjectKey,
                        this.bindBoolean(input.isOpen),
                        input.visitorCount,
                        input.status,
                        input.revision,
                        input.createdAt,
                        input.updatedAt,
                        input.archivedAt,
                        input.idempotencyKeyHash,
                        input.ownerAccountId,
                        input.requestHash,
                        input.id,
                    ],
                ),
                ...input.seriesCodes.map((seriesCode, displayOrder) =>
                    sqlStatement(
                        this.database,
                        `INSERT INTO fudaba_office_series_tags
                        (office_id, series_code, display_order)
                     SELECT office.id, (
                         SELECT series.code FROM agencies series
                         WHERE series.code=? AND series.wiki_enabled=?
                     ), ?
                     FROM fudaba_offices office
                     WHERE office.id=? AND office.owner_account_id=?
                       AND office.revision=? AND office.review_state='pending'
                       AND office.review_operation_id IS NULL`,
                        [
                            seriesCode,
                            this.bindBoolean(true),
                            displayOrder,
                            input.id,
                            input.ownerAccountId,
                            input.revision,
                        ],
                    ),
                ),
            ];
            try {
                await this.database.batch(statements);
            } catch (error) {
                if (
                    !(await this.enabledOfficeSeriesAvailable(
                        input.seriesCodes,
                    ))
                ) {
                    return { status: "unavailable" };
                }
                throw error;
            }
            const receipt = await this.findMutationReceipt(
                "office-create",
                input.ownerAccountId,
                input.idempotencyKeyHash,
            );
            if (!receipt) return { status: "unavailable" };
            if (receipt.request_hash !== input.requestHash) {
                return { status: "idempotency-conflict" };
            }
            const created = await this.findOfficeForOwner(
                receipt.resource_id,
                input.ownerAccountId,
            );
            if (!created) {
                throw new Error(
                    "Fudaba office receipt references a missing office",
                );
            }
            return {
                status: "saved",
                office: created,
                previousPendingObjectKey: null,
            };
        });
    }

    updateOfficeForOwner(
        input: UpdateOwnedFudabaOfficeInput,
    ): Promise<FudabaOfficeMutationResult> {
        return this.serializeWrite(async () => {
            const current = await this.findOfficeForOwner(input.officeId, input.ownerAccountId);
            if (current && current.revision === input.expectedRevision && current.status === 'active'
                && current.review_operation_id === null && current.review_state !== 'rejected'
                && current.name === input.name && current.intro === input.intro
                && current.city === input.city && current.address === input.address
                && current.latitude === input.latitude && current.longitude === input.longitude
                && current.accent === input.accent && current.is_open === input.isOpen
                && JSON.stringify(current.series_codes) === JSON.stringify(input.seriesCodes)) {
                return { status: 'saved', office: current, previousPendingObjectKey: null };
            }
            const operationId = crypto.randomUUID();
            const ownerRevisionGuard = `office.id=?
                AND office.owner_account_id=? AND office.revision=?
                AND office.status='active'
                AND office.review_operation_id IS NULL
                AND EXISTS (
                    SELECT 1 FROM platform_accounts account
                    WHERE account.id=office.owner_account_id
                      AND ${input.adminAudit ? "account.status IN ('active', 'restricted')" : "account.status='active'"}
                      AND account.deleted_at IS NULL
                )`;
            const statements = [
                sqlStatement(
                    this.database,
                    `UPDATE fudaba_offices AS office SET revision=revision
                     WHERE ${ownerRevisionGuard}`,
                    [
                        input.officeId,
                        input.ownerAccountId,
                        input.expectedRevision,
                    ],
                ),
                sqlStatement(
                    this.database,
                    `DELETE FROM fudaba_office_series_tags
                     WHERE office_id=? AND EXISTS (
                         SELECT 1 FROM fudaba_offices office
                         WHERE ${ownerRevisionGuard}
                     )`,
                    [
                        input.officeId,
                        input.officeId,
                        input.ownerAccountId,
                        input.expectedRevision,
                    ],
                ),
                ...input.seriesCodes.map((seriesCode, displayOrder) =>
                    sqlStatement(
                        this.database,
                        `INSERT INTO fudaba_office_series_tags
                        (office_id, series_code, display_order)
                     SELECT office.id, (
                         SELECT series.code FROM agencies series
                         WHERE series.code=? AND series.wiki_enabled=?
                     ), ?
                     FROM fudaba_offices office
                     WHERE ${ownerRevisionGuard}`,
                        [
                            seriesCode,
                            this.bindBoolean(true),
                            displayOrder,
                            input.officeId,
                            input.ownerAccountId,
                            input.expectedRevision,
                        ],
                    ),
                ),
                sqlStatement(
                    this.database,
                    `UPDATE fudaba_offices AS office
                     SET name=?, intro=?, city=?, address=?, latitude=?,
                         longitude=?, accent=?, is_open=?, updated_at=?,
                         revision=revision+1, review_state='pending',
                         review_submitted_at=?, reviewed_at=NULL, reviewed_by=NULL,
                         review_note='', review_audit_id=?
                     WHERE ${ownerRevisionGuard}`,
                    [
                        input.name,
                        input.intro,
                        input.city,
                        input.address,
                        input.latitude,
                        input.longitude,
                        input.accent,
                        this.bindBoolean(input.isOpen),
                        input.updatedAt,
                        input.updatedAt,
                        operationId,
                        input.officeId,
                        input.ownerAccountId,
                        input.expectedRevision,
                    ],
                ),
            ];
            if (input.adminAudit) statements.push(sqlStatement(this.database,
                `INSERT INTO logs (username, producername, action, target, ip, time)
                 SELECT ?, ?, ?, ?, ?, ? FROM fudaba_offices
                 WHERE id=? AND review_audit_id=?`,
                [input.adminAudit.username, input.adminAudit.producername, input.adminAudit.action,
                    input.adminAudit.target, input.adminAudit.ip, input.adminAudit.time, input.officeId, operationId]));
            let results;
            try {
                results = await this.database.batch(statements);
            } catch (error) {
                if (
                    !(await this.enabledOfficeSeriesAvailable(
                        input.seriesCodes,
                    ))
                ) {
                    return { status: "unavailable" };
                }
                throw error;
            }
            const first = results[0]?.meta.changes ?? 0;
            const final = results[input.seriesCodes.length + 2]?.meta.changes ?? 0;
            if (first !== 1 || final !== 1) {
                return this.officeMutationFailure(
                    input.officeId,
                    input.ownerAccountId,
                    input.expectedRevision,
                    (office) => office.status === "active",
                );
            }
            const office = await this.findOfficeForOwner(
                input.officeId,
                input.ownerAccountId,
            );
            if (!office)
                throw new Error("Updated Fudaba office is unavailable");
            return { status: "saved", office, previousPendingObjectKey: null };
        });
    }

    archiveOfficeForOwner(input: {
        officeId: string;
        ownerAccountId: string;
        expectedRevision: number;
        archivedAt: string;
    }): Promise<FudabaOfficeMutationResult> {
        return this.serializeWrite(async () => {
            const result = await executeSql(
                this.database,
                `UPDATE fudaba_offices AS office
                 SET status='archived', archived_at=?, updated_at=?,
                     revision=revision+1, review_state='pending', review_submitted_at=?,
                     reviewed_at=NULL, reviewed_by=NULL, review_note='', review_audit_id=NULL
                 WHERE office.id=? AND office.owner_account_id=?
                   AND office.review_operation_id IS NULL
                   AND office.revision=? AND office.status='active'
                   AND EXISTS (
                       SELECT 1 FROM platform_accounts account
                       WHERE account.id=office.owner_account_id
                         AND account.status='active' AND account.deleted_at IS NULL
                   )`,
                [
                    input.archivedAt,
                    input.archivedAt,
                    input.archivedAt,
                    input.officeId,
                    input.ownerAccountId,
                    input.expectedRevision,
                ],
            );
            if (result.meta.changes !== 1) {
                return this.officeMutationFailure(
                    input.officeId,
                    input.ownerAccountId,
                    input.expectedRevision,
                    (office) => office.status === "active",
                );
            }
            const office = await this.findOfficeForOwner(
                input.officeId,
                input.ownerAccountId,
            );
            if (!office)
                throw new Error("Archived Fudaba office is unavailable");
            return { status: "saved", office, previousPendingObjectKey: null };
        });
    }

    restoreOfficeForOwner(input: {
        officeId: string;
        ownerAccountId: string;
        expectedRevision: number;
        restoredAt: string;
    }): Promise<FudabaOfficeMutationResult> {
        return this.serializeWrite(async () => {
            const result = await executeSql(
                this.database,
                `UPDATE fudaba_offices AS office
                 SET status='active', archived_at=NULL, updated_at=?,
                     revision=revision+1, review_state='pending', review_submitted_at=?,
                     reviewed_at=NULL, reviewed_by=NULL, review_note='', review_audit_id=NULL
                 WHERE office.id=? AND office.owner_account_id=?
                   AND office.review_operation_id IS NULL
                   AND office.revision=? AND office.status='archived'
                   AND EXISTS (
                       SELECT 1 FROM platform_accounts account
                       WHERE account.id=office.owner_account_id
                         AND account.status='active' AND account.deleted_at IS NULL
                   )`,
                [
                    input.restoredAt,
                    input.restoredAt,
                    input.officeId,
                    input.ownerAccountId,
                    input.expectedRevision,
                ],
            );
            if (result.meta.changes !== 1) {
                return this.officeMutationFailure(
                    input.officeId,
                    input.ownerAccountId,
                    input.expectedRevision,
                    (office) => office.status === "archived",
                );
            }
            const office = await this.findOfficeForOwner(
                input.officeId,
                input.ownerAccountId,
            );
            if (!office)
                throw new Error("Restored Fudaba office is unavailable");
            return { status: "saved", office, previousPendingObjectKey: null };
        });
    }

    reservePendingOfficeCoverForOwner(input: {
        officeId: string;
        ownerAccountId: string;
        objectKey: string;
        expectedRevision: number;
        submittedAt: string;
    }): Promise<FudabaOfficeMutationResult> {
        return this.serializeWrite(async () => {
            const result = await executeSql(
                this.database,
                `UPDATE fudaba_offices AS office
                 SET pending_cover_object_key=?, pending_cover_submitted_at=?,
                     updated_at=?, revision=revision+1, review_state='pending',
                     review_submitted_at=?, reviewed_at=NULL, reviewed_by=NULL,
                     review_note='', review_audit_id=NULL
                 WHERE office.id=? AND office.owner_account_id=?
                   AND office.review_operation_id IS NULL
                   AND office.revision=? AND office.status='active'
                   AND office.pending_cover_object_key IS NULL
                   AND EXISTS (
                       SELECT 1 FROM platform_accounts account
                       WHERE account.id=office.owner_account_id
                         AND account.status='active' AND account.deleted_at IS NULL
                   )`,
                [
                    input.objectKey,
                    input.submittedAt,
                    input.submittedAt,
                    input.submittedAt,
                    input.officeId,
                    input.ownerAccountId,
                    input.expectedRevision,
                ],
            );
            if (result.meta.changes !== 1) {
                return this.officeMutationFailure(
                    input.officeId,
                    input.ownerAccountId,
                    input.expectedRevision,
                    (office) => office.status === "active",
                    true,
                );
            }
            const office = await this.findOfficeForOwner(
                input.officeId,
                input.ownerAccountId,
            );
            if (!office)
                throw new Error("Reserved Fudaba cover is unavailable");
            return { status: "saved", office, previousPendingObjectKey: null };
        });
    }

    clearPendingOfficeCoverForOwner(input: {
        officeId: string;
        ownerAccountId: string;
        objectKey: string;
        expectedRevision: number;
        updatedAt: string;
    }): Promise<FudabaOfficeMutationResult> {
        return this.serializeWrite(async () => {
            const result = await executeSql(
                this.database,
                `UPDATE fudaba_offices AS office
                 SET pending_cover_object_key=NULL,
                     pending_cover_submitted_at=NULL, updated_at=?,
                     revision=revision+1, review_state='pending', review_submitted_at=?,
                     reviewed_at=NULL, reviewed_by=NULL, review_note='', review_audit_id=NULL
                 WHERE office.id=? AND office.owner_account_id=?
                   AND office.review_operation_id IS NULL
                   AND office.revision=? AND office.pending_cover_object_key=?`,
                [
                    input.updatedAt,
                    input.updatedAt,
                    input.officeId,
                    input.ownerAccountId,
                    input.expectedRevision,
                    input.objectKey,
                ],
            );
            if (result.meta.changes !== 1) {
                return this.officeMutationFailure(
                    input.officeId,
                    input.ownerAccountId,
                    input.expectedRevision,
                    (office) => office.pending_cover_object_key !== null,
                );
            }
            const office = await this.findOfficeForOwner(
                input.officeId,
                input.ownerAccountId,
            );
            if (!office)
                throw new Error("Withdrawn Fudaba cover is unavailable");
            return {
                status: "saved",
                office,
                previousPendingObjectKey: input.objectKey,
            };
        });
    }

    updateOfficeStatusForOwner(input: {
        officeId: string;
        ownerAccountId: string;
        status: FudabaOfficeRecord["status"];
        archivedAt: string | null;
        updatedAt: string;
        expectedRevision: number;
    }): Promise<boolean> {
        return this.serializeWrite(async () => {
            const result = await executeSql(
                this.database,
                `UPDATE fudaba_offices
                 SET status=?, archived_at=?, updated_at=?, revision=revision+1,
                     review_state='pending', review_submitted_at=?, reviewed_at=NULL,
                     reviewed_by=NULL, review_note='', review_audit_id=NULL
                 WHERE id=? AND owner_account_id=? AND revision=? AND review_operation_id IS NULL`,
                [
                    input.status,
                    input.archivedAt,
                    input.updatedAt,
                    input.updatedAt,
                    input.officeId,
                    input.ownerAccountId,
                    input.expectedRevision,
                ],
            );
            return result.meta.changes === 1;
        });
    }

    async findOfficePublicLocationForOwner(
        officeId: string,
        ownerAccountId: string,
    ): Promise<FudabaOfficePublicLocationRecord | null> {
        const row = await queryOne<FudabaOfficePublicLocationRow>(
            this.database,
            `SELECT ${QUALIFIED_OFFICE_PUBLIC_LOCATION_COLUMNS}
             FROM fudaba_office_public_locations location
             JOIN fudaba_offices office ON office.id=location.office_id
             WHERE location.office_id=? AND office.owner_account_id=?`,
            [officeId, ownerAccountId],
        );
        return row ? officePublicLocationRecord(row) : null;
    }

    private async findWritableOfficePublicLocationForOwner(
        officeId: string,
        ownerAccountId: string,
        requireActiveOffice: boolean,
    ): Promise<FudabaOfficePublicLocationRecord | null> {
        const activeOfficeCondition = requireActiveOffice
            ? `AND office.status='active'`
            : "";
        const row = await queryOne<FudabaOfficePublicLocationRow>(
            this.database,
            `SELECT ${QUALIFIED_OFFICE_PUBLIC_LOCATION_COLUMNS}
             FROM fudaba_office_public_locations location
             JOIN fudaba_offices office ON office.id=location.office_id
             JOIN platform_accounts account ON account.id=office.owner_account_id
             WHERE location.office_id=? AND office.owner_account_id=?
               ${activeOfficeCondition}
               AND account.status='active' AND account.deleted_at IS NULL`,
            [officeId, ownerAccountId],
        );
        return row ? officePublicLocationRecord(row) : null;
    }

    private async officeLocationWriteFailure(
        officeId: string,
        ownerAccountId: string,
        requireActiveOffice: boolean,
    ): Promise<FudabaOfficeLocationMutationResult> {
        const current = await this.findWritableOfficePublicLocationForOwner(
            officeId,
            ownerAccountId,
            requireActiveOffice,
        );
        return current
            ? { status: "conflict", revision: current.revision }
            : { status: "unavailable" };
    }

    saveOfficePublicLocationForOwner(input: {
        officeId: string;
        ownerAccountId: string;
        latitudeE1: number;
        longitudeE1: number;
        precision?: 'regional' | 'exact';
        latitudeExact?: number | null;
        longitudeExact?: number | null;
        exactLocationConsentAt?: string | null;
        expectedRevision: number | null;
        submittedAt: string;
    }): Promise<FudabaOfficeLocationMutationResult> {
        return this.serializeWrite(async () => {
            const result = await this.database
                .prepare(
                    `INSERT INTO fudaba_office_public_locations
                    (office_id, latitude_e1, longitude_e1, review_state,
                     precision, latitude_exact, longitude_exact, exact_location_consent_at,
                     revision, submitted_at, reviewed_at, reviewed_by, review_note,
                     review_audit_id)
                 SELECT office.id, ?, ?, 'pending', ?, ?, ?, ?, 0, ?, NULL, NULL, '', NULL
                 FROM fudaba_offices office
                 JOIN platform_accounts account ON account.id=office.owner_account_id
                 WHERE office.id=? AND office.owner_account_id=?
                   AND office.status='active'
                   AND account.status='active' AND account.deleted_at IS NULL
                   AND (COALESCE(?, -1)=-1 OR EXISTS (
                       SELECT 1 FROM fudaba_office_public_locations existing
                       WHERE existing.office_id=office.id
                   ))
                 ON CONFLICT (office_id) DO UPDATE SET
                    latitude_e1=excluded.latitude_e1,
                    longitude_e1=excluded.longitude_e1,
                    precision=excluded.precision,
                    latitude_exact=excluded.latitude_exact,
                    longitude_exact=excluded.longitude_exact,
                    exact_location_consent_at=excluded.exact_location_consent_at,
                    review_state='pending',
                    revision=fudaba_office_public_locations.revision+1,
                    submitted_at=excluded.submitted_at,
                    reviewed_at=NULL,
                    reviewed_by=NULL,
                    review_note='',
                    review_audit_id=NULL
                 WHERE COALESCE(?, -1)>=0
                   AND fudaba_office_public_locations.revision=?
                   AND EXISTS (
                       SELECT 1 FROM fudaba_offices writable_office
                       JOIN platform_accounts writable_account
                         ON writable_account.id=writable_office.owner_account_id
                       WHERE writable_office.id=
                             fudaba_office_public_locations.office_id
                         AND writable_office.owner_account_id=?
                         AND writable_office.status='active'
                         AND writable_account.status='active'
                         AND writable_account.deleted_at IS NULL
                   )
                 RETURNING ${OFFICE_PUBLIC_LOCATION_COLUMNS}`,
                )
                .bind(
                    input.latitudeE1,
                    input.longitudeE1,
                    input.precision ?? 'regional',
                    input.precision === 'exact' ? input.latitudeExact : null,
                    input.precision === 'exact' ? input.longitudeExact : null,
                    input.precision === 'exact' ? input.exactLocationConsentAt : null,
                    input.submittedAt,
                    input.officeId,
                    input.ownerAccountId,
                    input.expectedRevision,
                    input.expectedRevision,
                    input.expectedRevision,
                    input.ownerAccountId,
                )
                .run<FudabaOfficePublicLocationRow>();
            const saved = result.results[0];
            if (saved) {
                return {
                    status: "saved",
                    location: officePublicLocationRecord(saved),
                };
            }
            return this.officeLocationWriteFailure(
                input.officeId,
                input.ownerAccountId,
                true,
            );
        });
    }

    withdrawOfficePublicLocationForOwner(input: {
        officeId: string;
        ownerAccountId: string;
        expectedRevision: number;
    }): Promise<FudabaOfficeLocationMutationResult> {
        return this.serializeWrite(async () => {
            const result = await this.database
                .prepare(
                    `DELETE FROM fudaba_office_public_locations
                 WHERE office_id=? AND revision=?
                   AND EXISTS (
                       SELECT 1 FROM fudaba_offices office
                       JOIN platform_accounts account
                         ON account.id=office.owner_account_id
                       WHERE office.id=fudaba_office_public_locations.office_id
                         AND office.owner_account_id=?
                         AND account.status='active'
                         AND account.deleted_at IS NULL
                   )
                 RETURNING ${OFFICE_PUBLIC_LOCATION_COLUMNS}`,
                )
                .bind(
                    input.officeId,
                    input.expectedRevision,
                    input.ownerAccountId,
                )
                .run<FudabaOfficePublicLocationRow>();
            const removed = result.results[0];
            if (removed) {
                return {
                    status: "saved",
                    location: officePublicLocationRecord(removed),
                };
            }
            return this.officeLocationWriteFailure(
                input.officeId,
                input.ownerAccountId,
                false,
            );
        });
    }

    async listOfficeLocationReviews(input: {
        reviewState?: FudabaOfficeLocationReviewRecord["review_state"];
        limit: number;
    }): Promise<FudabaOfficeLocationReviewRecord[]> {
        const conditions: string[] = [];
        const parameters: unknown[] = [];
        if (input.reviewState !== undefined) {
            conditions.push("location.review_state=?");
            parameters.push(input.reviewState);
        }
        parameters.push(input.limit);
        const rows = await queryAll<FudabaOfficeLocationReviewRow>(
            this.database,
            `SELECT ${OFFICE_LOCATION_REVIEW_COLUMNS}
             FROM fudaba_office_public_locations location
             JOIN fudaba_offices office ON office.id=location.office_id
             ${conditions.length ? `WHERE ${conditions.join(" AND ")}` : ""}
             ORDER BY CASE location.review_state
                          WHEN 'pending' THEN 0
                          WHEN 'published' THEN 1
                          ELSE 2
                      END ASC,
                      location.submitted_at ASC, location.office_id ASC
             LIMIT ?`,
            parameters,
        );
        return rows.map(officeLocationReviewRecord);
    }

    reviewOfficePublicLocation(input: {
        officeId: string;
        decision: "publish" | "reject";
        expectedRevision: number;
        reviewedAt: string;
        reviewedBy: number;
        reviewNote: string;
        reviewOperationId: string;
        audit: AuditLogInput;
    }): Promise<FudabaOfficeLocationMutationResult> {
        return this.serializeWrite(async () => {
            const [result] =
                await this.database.batch<FudabaOfficePublicLocationRow>([
                    this.database
                        .prepare(
                            `UPDATE fudaba_office_public_locations
                     SET review_state=?, revision=revision+1, reviewed_at=?,
                         reviewed_by=?, review_note=?, review_audit_id=?
                     WHERE office_id=? AND revision=?
                       AND (precision='regional' OR (
                           precision='exact' AND latitude_exact IS NOT NULL
                           AND longitude_exact IS NOT NULL
                           AND exact_location_consent_at IS NOT NULL
                           AND exact_location_consent_at=submitted_at))
                     RETURNING ${OFFICE_PUBLIC_LOCATION_COLUMNS}`,
                        )
                        .bind(
                            input.decision === "publish"
                                ? "published"
                                : "rejected",
                            input.reviewedAt,
                            input.reviewedBy,
                            input.reviewNote,
                            input.reviewOperationId,
                            input.officeId,
                            input.expectedRevision,
                        ),
                    this.database
                        .prepare(
                            `INSERT INTO logs
                        (username, producername, action, target, ip, time)
                     SELECT ?, ?, ?, ?, ?, ?
                     FROM fudaba_office_public_locations
                     WHERE office_id=? AND review_audit_id=?`,
                        )
                        .bind(
                            input.audit.username,
                            input.audit.producername,
                            input.audit.action,
                            input.audit.target,
                            input.audit.ip,
                            input.audit.time,
                            input.officeId,
                            input.reviewOperationId,
                        ),
                ]);
            const saved = result?.results[0];
            if (saved) {
                return {
                    status: "saved",
                    location: officePublicLocationRecord(saved),
                };
            }
            const current = await queryOne<FudabaOfficePublicLocationRow>(
                this.database,
                `SELECT ${OFFICE_PUBLIC_LOCATION_COLUMNS}
                 FROM fudaba_office_public_locations
                 WHERE office_id=?`,
                [input.officeId],
            );
            return current
                ? { status: "conflict", revision: Number(current.revision) }
                : { status: "unavailable" };
        });
    }

    createCard(input: NewFudabaCardInput): Promise<FudabaCardRecord> {
        return this.serializeWrite(() =>
            this.database.transaction(async (database) => {
                const characters = await this.validateCardFavorites(
                    database,
                    input.favoriteCharacterIds ?? [],
                );
                const sort = namecardSortKey(
                    input.producerName,
                    input.producerReading,
                    input.groupName,
                );
                await executeSql(
                    database,
                    `INSERT INTO fudaba_cards
                    (id, owner_account_id, producer_name, producer_reading,
                     sort_name_key, sort_name_bucket,
                     legacy_card_id, bio, trade_note, exchange_mode,
                     made_on, group_name, is_group_card, is_original, made_with_ai, visible,
                     publication_status, revision, created_at, updated_at, deleted_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                    [
                        input.id,
                        input.ownerAccountId,
                        input.producerName,
                        input.producerReading ?? null,
                        sort.key,
                        sort.bucket,
                        input.legacyCardId ?? null,
                        input.bio,
                        input.tradeNote,
                        input.exchangeMode,
                        input.madeOn,
                        input.groupName,
                        this.bindBoolean(input.isGroupCard ?? false),
                        this.bindBoolean(input.isOriginal),
                        this.bindBoolean(input.madeWithAi),
                        this.bindBoolean(input.visible),
                        input.publicationStatus,
                        input.revision,
                        input.createdAt,
                        input.updatedAt,
                        input.deletedAt,
                    ],
                );
                await this.replaceCardFavorites(database, input.id, characters);
                await this.replaceCardSeries(database, input.id, input.seriesCodes);
                if (input.pages?.length) {
                    await this.writeCardPages(
                        database,
                        input.id,
                        'live',
                        input.pages,
                        input.updatedAt,
                    );
                }
                const row = await queryOne<FudabaCardRow>(
                    database,
                    `SELECT ${CARD_COLUMNS} FROM fudaba_cards WHERE id=?`,
                    [input.id],
                );
                if (!row) throw new Error("Fudaba card was not created");
                return (
                    await this.attachCardSelections(database, [cardRecord(row)])
                )[0]!;
            }),
        );
    }

    private async findCardByIdFrom(
        database: SqlDatabase,
        id: string,
    ): Promise<FudabaCardRecord | null> {
        const row = await queryOne<FudabaCardRow>(
            database,
            `SELECT ${CARD_COLUMNS} FROM fudaba_cards WHERE id=?`,
            [id],
        );
        if (!row) return null;
        return (
            (await this.attachCardSelections(database, [cardRecord(row)]))[0] ??
            null
        );
    }

    findCardById(id: string): Promise<FudabaCardRecord | null> {
        return this.findCardByIdFrom(this.database, id);
    }

    async listCardsForOwner(
        ownerAccountId: string,
    ): Promise<FudabaCardRecord[]> {
        const rows = await queryAll<FudabaCardRow>(
            this.database,
            `SELECT ${CARD_COLUMNS}
             FROM fudaba_cards
             WHERE owner_account_id=? AND deleted_at IS NULL
               AND publication_status<>'hidden'
             ORDER BY created_at DESC, id DESC`,
            [ownerAccountId],
        );
        return this.attachCardSelections(this.database, rows.map(cardRecord));
    }

    async findCardForOwner(
        cardId: string,
        ownerAccountId: string,
    ): Promise<FudabaCardRecord | null> {
        const row = await queryOne<FudabaCardRow>(
            this.database,
            `SELECT ${CARD_COLUMNS}
             FROM fudaba_cards
             WHERE id=? AND owner_account_id=? AND deleted_at IS NULL
               AND publication_status<>'hidden'`,
            [cardId, ownerAccountId],
        );
        if (!row) return null;
        return (
            (
                await this.attachCardSelections(this.database, [
                    cardRecord(row),
                ])
            )[0] ?? null
        );
    }

    private async findActiveCardForOwner(
        cardId: string,
        ownerAccountId: string,
    ): Promise<FudabaCardRecord | null> {
        const row = await queryOne<FudabaCardRow>(
            this.database,
            `SELECT ${CARD_COLUMNS}
             FROM fudaba_cards
             WHERE id=? AND owner_account_id=? AND deleted_at IS NULL
               AND publication_status<>'hidden'
               AND EXISTS (
                   SELECT 1 FROM platform_accounts account
                   WHERE account.id=fudaba_cards.owner_account_id
                     AND account.status='active' AND account.deleted_at IS NULL
               )`,
            [cardId, ownerAccountId],
        );
        if (!row) return null;
        return (
            (
                await this.attachCardSelections(this.database, [
                    cardRecord(row),
                ])
            )[0] ?? null
        );
    }

    private cardWriteFailure(
        current: FudabaCardRecord | null,
        expectedRevision: number,
    ): FudabaCardMutationResult {
        if (!current) return { status: "unavailable" };
        if (current.revision !== expectedRevision) {
            return { status: "conflict", revision: current.revision };
        }
        return { status: "unavailable" };
    }

    private async reloadCardRow(
        database: SqlDatabase,
        cardId: string,
    ): Promise<FudabaCardRow | null> {
        return queryOne<FudabaCardRow>(
            database,
            `SELECT ${CARD_COLUMNS} FROM fudaba_cards WHERE id=?`,
            [cardId],
        );
    }

    private async savedCardResult(
        row: FudabaCardRow,
        previousObjectKey: string | null,
        database: SqlDatabase = this.database,
    ): Promise<FudabaCardMutationResult> {
        const card = (
            await this.attachCardSelections(database, [cardRecord(row)])
        )[0]!;
        return {
            status: "saved",
            card,
            previousObjectKey,
        };
    }

    /**
     * 把最终页序同步进页面表：新页插入，已知页只更新顺序，页集外的行删除。
     * 旧布局的槽位没有页面行，解析结果里自然缺席，等迁移补齐。
     */
    private async writeCardPages(
        database: SqlDatabase,
        cardId: string,
        queue: 'live' | 'pending',
        pages: readonly FudabaCardPageWrite[],
        updatedAt: string,
    ): Promise<void> {
        await executeSql(
            database,
            'DELETE FROM fudaba_card_pages WHERE card_id=? AND queue=?',
            [cardId, queue],
        );
        for (const [index, page] of pages.entries()) {
            await executeSql(
                database,
                `INSERT INTO fudaba_card_pages
                 (card_id, queue, page_id, display_order, object_version,
                  object_queue, width, height, created_at, updated_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                    cardId,
                    queue,
                    page.pageId,
                    index + 1,
                    page.objectVersion,
                    page.objectQueue ?? queue,
                    page.width,
                    page.height,
                    updatedAt,
                    updatedAt,
                ],
            );
        }
    }

    async getGuestSubmissionEnabled(): Promise<boolean> {
        const row = await queryOne<{ enabled: boolean }>(this.database,
            'SELECT enabled FROM namecard_guest_submission_settings WHERE singleton_id=1');
        return row?.enabled === true;
    }

    async setGuestSubmissionEnabled(enabled: boolean): Promise<boolean> {
        const result = await queryOne<{ enabled: boolean }>(this.database,
            'UPDATE namecard_guest_submission_settings SET enabled=? WHERE singleton_id=1 RETURNING enabled',
            [enabled]);
        if (!result) throw new Error('Namecard guest submission settings unavailable');
        return result.enabled;
    }

    createCardForOwner(input: CreateOwnedFudabaCardInput): Promise<FudabaCardMutationResult> {
        return this.createSubmittedCard(input, input.ownerAccountId);
    }

    createGuestCard(input: CreateGuestFudabaCardInput): Promise<FudabaCardMutationResult> {
        return this.createSubmittedCard(input, null, input.tags);
    }

    private createSubmittedCard(
        input: Omit<CreateOwnedFudabaCardInput, 'ownerAccountId'>,
        ownerAccountId: string | null,
        guestTags?: readonly string[],
    ): Promise<FudabaCardMutationResult> {
        return this.serializeWrite(() =>
            this.database.transaction(async (database) => {
                let characters: CardFavoriteSelectionRecord[];
                try {
                    characters = await this.validateCardFavorites(
                        database,
                        input.favoriteCharacterIds ?? [],
                    );
                } catch (error) {
                    if (error instanceof InvalidCardFavoriteSelectionError) {
                        return { status: "unavailable" };
                    }
                    throw error;
                }
                const sort = namecardSortKey(
                    input.producerName,
                    input.producerReading,
                    input.groupName,
                );
                // Read and lock the setting in the write transaction so disabling it
                // also stops guest uploads that are still being processed.
                if (ownerAccountId === null) {
                    const config = await queryOne<{ enabled: boolean }>(database,
                        'SELECT enabled FROM namecard_guest_submission_settings WHERE singleton_id=1 FOR SHARE');
                    if (!config?.enabled) return { status: "unavailable" };
                }
                const result = await database
                    .prepare(
                        `INSERT INTO fudaba_cards
                    (id, owner_account_id, origin, producer_name, producer_reading,
                     sort_name_key, sort_name_bucket,
                     bio, trade_note,
                     exchange_mode, made_on, group_name, is_group_card, is_original,
                     made_with_ai, visible, publication_status, revision,
                     created_at, updated_at, deleted_at)
                 SELECT ?, account.id, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', 0, ?, ?, NULL
                 FROM agencies series
                 LEFT JOIN platform_accounts account
                   ON account.id=? AND account.status='active' AND account.deleted_at IS NULL
                 WHERE series.code=? AND ${cardSeriesEligibility("series")}
                   AND (account.id IS NOT NULL OR ?)
                 ON CONFLICT(id) DO NOTHING
                 RETURNING ${CARD_COLUMNS}`,
                    )
                    .bind(
                        input.id,
                        ownerAccountId === null ? 'guest' : 'exchange',
                        input.producerName,
                        input.producerReading ?? null,
                        sort.key,
                        sort.bucket,
                        input.bio,
                        ownerAccountId === null ? null : input.tradeNote,
                        ownerAccountId === null ? 'none' : input.exchangeMode,
                        input.madeOn,
                        input.groupName,
                        this.bindBoolean(input.isGroupCard ?? false),
                        this.bindBoolean(input.isOriginal),
                        this.bindBoolean(input.madeWithAi),
                        this.bindBoolean(input.visible),
                        input.createdAt,
                        input.updatedAt,
                        ownerAccountId,
                        input.seriesCodes[0],
                        this.bindBoolean(ownerAccountId === null),
                    )
                    .run<FudabaCardRow>();
                const saved = result.results[0];
                if (!saved) return { status: "unavailable" };
                if (guestTags?.length) {
                    await this.tagRepository.replaceForCard(database, input.id, guestTags);
                }
                await this.replaceCardFavorites(database, input.id, characters);
                await this.replaceCardSeries(database, input.id, input.seriesCodes);
                await this.replaceCardCredits(database, input.id, input.credits ?? []);
                if (input.pages?.length) {
                    await this.writeCardPages(
                        database,
                        input.id,
                        'live',
                        input.pages,
                        input.updatedAt,
                    );
                }
                if (input.accent) {
                    await executeSql(
                        database,
                        `UPDATE fudaba_cards SET accent=?, accent_source='image' WHERE id=?`,
                        [input.accent, input.id],
                    );
                }
                await this.applySeriesAccent(database, input.id, input.seriesCodes);
                // The insert returned the row before the accent, credits and
                // series writes landed, so the response reads it back.
                return this.savedCardResult(
                    (await this.reloadCardRow(database, input.id)) ?? saved,
                    null,
                    database,
                );
            }),
        );
    }

    updateCardMetadataForOwner(
        input: UpdateOwnedFudabaCardMetadataInput,
    ): Promise<FudabaCardMutationResult> {
        return this.serializeWrite(() =>
            this.database.transaction(async (database) => {
                let characters: CardFavoriteSelectionRecord[];
                try {
                    characters = await this.validateCardFavorites(
                        database,
                        input.favoriteCharacterIds ?? [],
                        input.cardId,
                    );
                } catch (error) {
                    if (error instanceof InvalidCardFavoriteSelectionError) {
                        return { status: "unavailable" };
                    }
                    throw error;
                }
                const payload: FudabaPendingCardPayload = {
                    producer_name: input.producerName,
                    is_group_card: input.isGroupCard ?? false,
                    series_codes: input.seriesCodes,
                    favorite_character_ids: characters.map((character) =>
                        Number(character.character_id),
                    ),
                    bio: input.bio,
                    trade_note: input.tradeNote,
                    exchange_mode: input.exchangeMode,
                    made_on: input.madeOn,
                    group_name: input.groupName,
                    producer_reading: input.producerReading,
                    is_original: input.isOriginal,
                    made_with_ai: input.madeWithAi,
                    visible: input.visible,
                    credits: input.credits ?? [],
                };
                const current = await queryOne<FudabaCardRow>(
                    database,
                    `SELECT ${CARD_COLUMNS} FROM fudaba_cards
                     WHERE id=? AND owner_account_id=? AND deleted_at IS NULL`,
                    [input.cardId, input.ownerAccountId],
                );
                // A caller that omits the flag keeps whatever the row has; only
                // an explicit value flips a card between personal and group.
                if (input.isGroupCard === undefined && current) {
                    payload.is_group_card = current.is_group_card;
                }
                // 页面行是唯一媒体来源：比较当前 live/暂存两套页集时先取页面行。
                const currentPages = current
                    ? (
                          await this.listCardPagesFrom(database, [input.cardId])
                      ).get(input.cardId)
                    : undefined;
                const currentArtwork = {
                    id: input.cardId,
                    pages: currentPages?.live ?? [],
                    pending_pages: currentPages?.pending ?? [],
                };
                // Resubmitting the approved copy — a mistaken save, or an owner
                // changing their mind while a revision waits — withdraws the
                // staged revision instead of queueing an identical one.
                if (
                    current &&
                    current.publication_status === "published" &&
                    current.review_status === "pending" &&
                    current.pending_payload !== null &&
                    sameCardSubmission(
                        await this.liveSubmissionSnapshot(database, current),
                        payload,
                    ) &&
                    sameArtworkOrder(
                        this.stagedArtworkKeys(currentArtwork),
                        this.liveArtworkKeys(currentArtwork),
                    )
                ) {
                    const withdrawn = await database
                        .prepare(
                            `UPDATE fudaba_cards
                 SET pending_payload=NULL,
                     review_status=NULL, review_reason=NULL, review_submitted_at=NULL,
                     revision=revision+1, updated_at=?
                 WHERE id=? AND owner_account_id=? AND revision=?
                   AND deleted_at IS NULL AND publication_status='published'
                 RETURNING ${CARD_COLUMNS}`,
                        )
                        .bind(
                            input.updatedAt,
                            input.cardId,
                            input.ownerAccountId,
                            input.expectedRevision,
                        )
                        .run<FudabaCardRow>();
                    const restored = withdrawn.results[0];
                    if (!restored) {
                        return this.cardWriteFailure(
                            await this.findActiveCardForOwner(
                                input.cardId,
                                input.ownerAccountId,
                            ),
                            input.expectedRevision,
                        );
                    }
                    // 撤回修订也必须清掉 pending 页行，否则属主再打开编辑窗
                    // 仍会看到已经放弃的页。
                    await executeSql(
                        database,
                        `DELETE FROM public.fudaba_card_pages
                          WHERE card_id=? AND queue='pending'`,
                        [input.cardId],
                    );
                    const restoredResult = await this.savedCardResult(
                        restored,
                        null,
                        database,
                    );
                    if (restoredResult.status === "saved") {
                        // Staged pages the approved copy never used can be
                        // dropped; the shared ones are still on the wall.
                        const live = this.liveArtworkKeys(currentArtwork);
                        restoredResult.previousObjectKeys =
                            this.stagedArtworkKeys(currentArtwork).filter(
                                (key) => !live.includes(key),
                            );
                    }
                    return restoredResult;
                }
                const needsReview = !current || fudabaReviewPolicy.requiresCardReview(
                    {
                        producerName: current.producer_name ?? null,
                        bio: current.bio ?? null,
                        tradeNote: current.trade_note ?? null,
                        isOriginal: current.is_original,
                        isGroupCard: current.is_group_card,
                        groupName: current.group_name ?? null,
                    },
                    payload,
                );
                // Editing only the exempt fields must not queue a review: they are
                // written to the live row right away, and a staged payload (if one
                // exists) carries the same values so publishing cannot revert them.
                if (current?.publication_status === "published" && !needsReview) {
                    // Case and whitespace-only upgrades still land on the live
                    // row; the reviewer never saw a content change.
                    const sort = namecardSortKey(
                        payload.producer_name,
                        payload.producer_reading,
                        payload.group_name,
                    );
                    const exempt = await database
                        .prepare(
                            `UPDATE fudaba_cards
                 SET producer_name=?, bio=?, trade_note=?,
                     producer_reading=?, sort_name_key=?, sort_name_bucket=?,
                     made_on=?, group_name=?, is_original=?, made_with_ai=?,
                     visible=?, exchange_mode=?,
                     pending_payload=CASE WHEN pending_payload IS NULL THEN NULL
                         ELSE pending_payload || jsonb_build_object(
                             'producer_name', CAST(? AS text),
                             'bio', CAST(? AS text),
                             'trade_note', CAST(? AS text),
                             'producer_reading', CAST(? AS text),
                             'made_on', CAST(? AS text),
                             'group_name', CAST(? AS text),
                             'is_original', CAST(? AS boolean),
                             'made_with_ai', CAST(? AS boolean),
                             'visible', CAST(? AS boolean),
                             'exchange_mode', CAST(? AS text))
                             || jsonb_build_object(
                             'series_codes', CAST(? AS jsonb),
                             'favorite_character_ids', CAST(? AS jsonb),
                             'credits', CAST(? AS jsonb)) END,
                     revision=revision+1, updated_at=?
                 WHERE id=? AND owner_account_id=? AND revision=?
                   AND deleted_at IS NULL AND publication_status='published'
                   AND EXISTS (
                       SELECT 1 FROM platform_accounts account
                       WHERE account.id=fudaba_cards.owner_account_id
                         AND account.status='active' AND account.deleted_at IS NULL
                   )
                 RETURNING ${CARD_COLUMNS}`,
                        )
                        .bind(
                            payload.producer_name,
                            payload.bio,
                            payload.trade_note,
                            payload.producer_reading,
                            sort.key,
                            sort.bucket,
                            payload.made_on,
                            payload.group_name,
                            this.bindBoolean(payload.is_original),
                            this.bindBoolean(payload.made_with_ai),
                            this.bindBoolean(payload.visible),
                            payload.exchange_mode,
                            payload.producer_name,
                            payload.bio,
                            payload.trade_note,
                            payload.producer_reading,
                            payload.made_on,
                            payload.group_name,
                            this.bindBoolean(payload.is_original),
                            this.bindBoolean(payload.made_with_ai),
                            this.bindBoolean(payload.visible),
                            payload.exchange_mode,
                            JSON.stringify(payload.series_codes),
                            JSON.stringify(payload.favorite_character_ids ?? []),
                            JSON.stringify(payload.credits ?? []),
                            input.updatedAt,
                            input.cardId,
                            input.ownerAccountId,
                            input.expectedRevision,
                        )
                        .run<FudabaCardRow>();
                    const exemptSaved = exempt.results[0];
                    if (!exemptSaved) {
                        return this.cardWriteFailure(
                            await this.findActiveCardForOwner(input.cardId, input.ownerAccountId),
                            input.expectedRevision,
                        );
                    }
                    await this.replaceCardSeries(database, input.cardId, payload.series_codes);
                    await this.replaceCardFavorites(database, input.cardId, characters);
                    await this.replaceCardCredits(database, input.cardId, payload.credits ?? []);
                    return this.savedCardResult(exemptSaved, null, database);
                }
                // A published card keeps serving its approved copy while the new
                // revision waits in `pending_payload`; anything else is edited in
                // place and goes back to the review queue as before.
                const livePublished = current?.publication_status === "published";
                const sort = namecardSortKey(
                    livePublished ? current?.producer_name ?? null : payload.producer_name,
                    livePublished
                        ? current?.producer_reading ?? null
                        : payload.producer_reading,
                    livePublished ? current?.group_name ?? null : payload.group_name,
                );
                const result = await database
                    .prepare(
                        `UPDATE fudaba_cards
                 SET producer_name=CASE WHEN publication_status='published' THEN producer_name ELSE ? END,
                     bio=CASE WHEN publication_status='published' THEN bio ELSE ? END,
                     trade_note=CASE WHEN publication_status='published' THEN trade_note ELSE ? END,
                     exchange_mode=CASE WHEN publication_status='published' THEN exchange_mode ELSE ? END,
                     made_on=CASE WHEN publication_status='published' THEN made_on ELSE ? END,
                     group_name=CASE WHEN publication_status='published' THEN group_name ELSE ? END,
                     producer_reading=CASE WHEN publication_status='published' THEN producer_reading ELSE ? END,
                     sort_name_key=CASE WHEN publication_status='published' THEN sort_name_key ELSE ? END,
                     sort_name_bucket=CASE WHEN publication_status='published' THEN sort_name_bucket ELSE ? END,
                     is_original=CASE WHEN publication_status='published' THEN is_original ELSE ? END,
                     made_with_ai=CASE WHEN publication_status='published' THEN made_with_ai ELSE ? END,
                     visible=CASE WHEN publication_status='published' THEN visible ELSE ? END,
                     is_group_card=CASE WHEN publication_status='published'
                         THEN is_group_card ELSE ? END,
                     pending_payload=CASE WHEN publication_status='published' THEN CAST(? AS jsonb) ELSE pending_payload END,
                     review_status=CASE WHEN publication_status='published' THEN 'pending' ELSE review_status END,
                     review_reason=CASE WHEN publication_status='published' THEN NULL ELSE review_reason END,
                     review_submitted_at=CASE WHEN publication_status='published' THEN ? ELSE review_submitted_at END,
                     publication_status=CASE WHEN publication_status='published' THEN publication_status ELSE 'pending' END,
                     revision=revision+1, updated_at=?
                 WHERE id=? AND owner_account_id=? AND revision=?
                   AND deleted_at IS NULL AND publication_status<>'approving'
                   AND publication_status<>'locked'
                   AND publication_status<>'hidden'
                   AND EXISTS (
                       SELECT 1 FROM platform_accounts account
                       WHERE account.id=fudaba_cards.owner_account_id
                         AND account.status='active' AND account.deleted_at IS NULL
                   )
                   AND EXISTS (
                       SELECT 1 FROM agencies series
                       WHERE series.code=? AND ${cardSeriesEligibility("series")}
                   )
                 RETURNING ${CARD_COLUMNS}`,
                    )
                    .bind(
                        payload.producer_name,
                        payload.bio,
                        payload.trade_note,
                        payload.exchange_mode,
                        payload.made_on,
                        payload.group_name,
                        payload.producer_reading,
                        sort.key,
                        sort.bucket,
                        this.bindBoolean(payload.is_original),
                        this.bindBoolean(payload.made_with_ai),
                        this.bindBoolean(payload.visible),
                        this.bindBoolean(payload.is_group_card),
                        JSON.stringify(payload),
                        input.updatedAt,
                        input.updatedAt,
                        input.cardId,
                        input.ownerAccountId,
                        input.expectedRevision,
                        input.seriesCodes[0],
                    )
                    .run<FudabaCardRow>();
                const saved = result.results[0];
                if (saved) {
                    if (saved.publication_status !== "published") {
                        await this.replaceCardFavorites(database, input.cardId, characters);
                        await this.replaceCardSeries(
                            database,
                            input.cardId,
                            payload.series_codes,
                        );
                        await this.replaceCardCredits(
                            database,
                            input.cardId,
                            payload.credits ?? [],
                        );
                        await this.applySeriesAccent(
                            database,
                            input.cardId,
                            payload.series_codes,
                        );
                    }
                    return this.savedCardResult(saved, null, database);
                }
                return this.cardWriteFailure(
                    await this.findActiveCardForOwner(
                        input.cardId,
                        input.ownerAccountId,
                    ),
                    input.expectedRevision,
                );
            }),
        );
    }

    /**
     * A published card can start a revision from one attachment only; the review
     * still needs the whole submission, so the live copy seeds `pending_payload`.
     */
    private async pendingPayloadFromLive(
        database: SqlDatabase,
        row: FudabaCardRow,
    ): Promise<FudabaPendingCardPayload> {
        const [favorites, credits, seriesCodes] = await Promise.all([
            this.listCardFavoritesFrom(database, [row.id]),
            this.listCardCreditsFrom(database, [row.id]),
            this.listCardSeriesFrom(database, [row.id]),
        ]);
        return {
            producer_name: row.producer_name ?? "",
            is_group_card: row.is_group_card,
            series_codes: seriesCodes.get(row.id) ?? [],
            favorite_character_ids: (favorites.get(row.id) ?? []).map(
                (favorite) => Number(favorite.character_id),
            ),
            bio: row.bio ?? "",
            trade_note: row.trade_note ?? "",
            exchange_mode: row.exchange_mode,
            made_on: row.made_on ?? null,
            group_name: row.group_name ?? null,
            producer_reading: row.producer_reading ?? null,
            is_original: row.is_original,
            made_with_ai: row.made_with_ai,
            visible: row.visible,
            credits: credits.get(row.id) ?? [],
        };
    }

    /** Live values a resubmission is compared against to detect a no-op. */
    private async liveSubmissionSnapshot(
        database: SqlDatabase,
        row: FudabaCardRow,
    ): Promise<CardSubmissionSnapshot> {
        const [series, favorites, credits] = await Promise.all([
            this.listCardSeriesFrom(database, [row.id]),
            this.listCardFavoritesFrom(database, [row.id]),
            this.listCardCreditsFrom(database, [row.id]),
        ]);
        return {
            producerName: row.producer_name ?? null,
            producerReading: row.producer_reading ?? null,
            bio: row.bio ?? null,
            tradeNote: row.trade_note ?? null,
            groupName: row.group_name ?? null,
            isGroupCard: row.is_group_card,
            madeOn: row.made_on ?? null,
            exchangeMode: row.exchange_mode,
            isOriginal: row.is_original,
            madeWithAi: row.made_with_ai,
            visible: row.visible,
            seriesCodes: series.get(row.id) ?? [],
            favoriteCharacterIds: (favorites.get(row.id) ?? []).map((entry) =>
                Number(entry.character_id),
            ),
            credits: credits.get(row.id) ?? [],
        };
    }

    /** 线上页集的对象 key，按 display_order：正面、中间页、背面。 */
    private liveArtworkKeys(card: Pick<FudabaCardRecord, "id" | "pages">): string[] {
        return card.pages.map((page) => pageObjectKey(card.id, "live", page));
    }

    /** 属主正在编辑的那一套：有暂存页集就是它，否则是线上页集。 */
    private stagedArtworkKeys(
        card: Pick<FudabaCardRecord, "id" | "pages" | "pending_pages">,
    ): string[] {
        // 暂存页集是完整快照：中间页被全部删除时它就是空的那一套，不能再回退
        // 线上页集，否则下一次保存文案会把「已删除的中间页」当成没删过。
        const staged = card.pending_pages.length > 0;
        const pages = staged ? card.pending_pages : card.pages;
        return pages.map((page) =>
            pageObjectKey(card.id, staged ? "pending" : "live", page),
        );
    }

    private hasStagedArtwork(
        card: Pick<FudabaCardRecord, "pending_pages">,
    ): boolean {
        return card.pending_pages.length > 0;
    }

    replaceCardMediaForOwner(
        input: ReplaceOwnedFudabaCardMediaInput,
    ): Promise<FudabaCardMutationResult> {
        return this.serializeWrite(() =>
            this.database.transaction(async (database) => {
                const current = await this.findActiveCardForOwner(
                    input.cardId,
                    input.ownerAccountId,
                );
                if (!current || current.revision !== input.expectedRevision) {
                    return this.cardWriteFailure(
                        current,
                        input.expectedRevision,
                    );
                }
                const published = current.publication_status === "published";
                const orderedSurface = [
                    input.frontObjectKey,
                    ...input.middleObjectKeys,
                    input.backObjectKey,
                ];
                // 页面行是唯一媒体来源：提交的整套顺序覆盖属主正在编辑的那一套。
                const submittedKeys = orderedSurface.filter(
                    (key): key is string => key !== null,
                );
                const surfaceKeys = published
                    ? this.stagedArtworkKeys(current)
                    : this.liveArtworkKeys(current);
                // The submitted set replaces whichever surface the owner edits,
                // so the objects that set currently references are the replaced
                // ones.
                const previousObjectKeys = [...surfaceKeys];
                // Moving existing pages around changes nothing reviewers read, so
                // it lands on the surface the owner edits instead of queueing a
                // revision. A staged revision keeps its own page set.
                const guards = `id=? AND owner_account_id=? AND revision=?
                   AND deleted_at IS NULL
                   AND publication_status NOT IN ('approving', 'locked')
                   AND EXISTS (
                       SELECT 1 FROM platform_accounts account
                       WHERE account.id=fudaba_cards.owner_account_id
                         AND account.status='active' AND account.deleted_at IS NULL
                   )`;
                if (published && sameArtworkOrder(submittedKeys, surfaceKeys)) {
                    return this.savedCardResult(current, null, database);
                }
                const reorderOnly =
                    published && isArtworkReorder(submittedKeys, surfaceKeys);
                if (reorderOnly) {
                    const staged = this.hasStagedArtwork(current);
                    const reordered = await database
                        .prepare(
                            `UPDATE fudaba_cards
                 SET revision=revision+1, updated_at=?
                 WHERE ${guards}
                 RETURNING ${CARD_COLUMNS}`,
                        )
                        .bind(
                            input.updatedAt,
                            input.cardId,
                            input.ownerAccountId,
                            input.expectedRevision,
                        )
                        .run<FudabaCardRow>();
                    const moved = reordered.results[0];
                    if (!moved) {
                        return this.cardWriteFailure(
                            await this.findActiveCardForOwner(
                                input.cardId,
                                input.ownerAccountId,
                            ),
                            input.expectedRevision,
                        );
                    }
                    await syncNamecardPages(
                        database,
                        input.cardId,
                        staged ? "pending" : "live",
                        orderedSurface,
                        input.pages ?? [],
                        input.updatedAt,
                    );
                    return this.savedCardResult(moved, null, database);
                }
                const pendingPayload =
                    published && current.pending_payload === null
                        ? await this.pendingPayloadFromLive(database, current)
                        : null;
                const accent = input.accent ?? null;
                // Two statements instead of one CASE pile: the staged and live
                // surfaces differ, and every previous edit bug here came from a
                // bind list drifting out of step with the placeholders. The
                // artwork itself lives in the page rows, written by the
                // `syncNamecardPages` call below.
                const statement = published
                    ? database
                          .prepare(
                              `UPDATE fudaba_cards
                 SET review_status='pending', review_reason=NULL,
                     review_submitted_at=?,
                     pending_payload=COALESCE(pending_payload, CAST(? AS jsonb)),
                     accent=COALESCE(CAST(? AS text), accent),
                     accent_source=CASE WHEN CAST(? AS text) IS NULL THEN accent_source ELSE 'image' END,
                     revision=revision+1, updated_at=?
                 WHERE ${guards}
                 RETURNING ${CARD_COLUMNS}`,
                          )
                          .bind(
                              input.updatedAt,
                              pendingPayload === null
                                  ? null
                                  : JSON.stringify(pendingPayload),
                              accent,
                              accent,
                              input.updatedAt,
                              input.cardId,
                              input.ownerAccountId,
                              input.expectedRevision,
                          )
                    : database
                          .prepare(
                              `UPDATE fudaba_cards
                 SET accent=COALESCE(CAST(? AS text), accent),
                     accent_source=CASE WHEN CAST(? AS text) IS NULL THEN accent_source ELSE 'image' END,
                     revision=revision+1, updated_at=?
                 WHERE ${guards}
                 RETURNING ${CARD_COLUMNS}`,
                          )
                          .bind(
                              accent,
                              accent,
                              input.updatedAt,
                              input.cardId,
                              input.ownerAccountId,
                              input.expectedRevision,
                          );
                const result = await statement.run<FudabaCardRow>();
                const saved = result.results[0];
                if (!saved) {
                    return this.cardWriteFailure(
                        await this.findActiveCardForOwner(
                            input.cardId,
                            input.ownerAccountId,
                        ),
                        input.expectedRevision,
                    );
                }
                await syncNamecardPages(
                    database,
                    input.cardId,
                    published ? "pending" : "live",
                    orderedSurface,
                    input.pages ?? [],
                    input.updatedAt,
                );
                const savedResult = await this.savedCardResult(
                    saved,
                    null,
                    database,
                );
                if (savedResult.status === "saved") {
                    savedResult.previousObjectKeys = previousObjectKeys;
                }
                return savedResult;
            }),
        );
    }


    rotateCardMediaForOwner(
        input: RotateOwnedFudabaCardMediaInput,
    ): Promise<FudabaCardMutationResult> {
        return this.serializeWrite(() =>
            this.database.transaction(async (database) => {
                const current = await this.findActiveCardForOwner(
                    input.cardId,
                    input.ownerAccountId,
                );
                if (!current || current.revision !== input.expectedRevision) {
                    return this.cardWriteFailure(
                        current,
                        input.expectedRevision,
                    );
                }
                const previousObjectKeys = input.staged
                    ? this.stagedArtworkKeys(current)
                    : this.liveArtworkKeys(current);
                const guards = `id=? AND owner_account_id=? AND revision=?
                   AND deleted_at IS NULL
                   AND publication_status NOT IN ('approving', 'locked')
                   AND EXISTS (
                       SELECT 1 FROM platform_accounts account
                       WHERE account.id=fudaba_cards.owner_account_id
                         AND account.status='active' AND account.deleted_at IS NULL
                   )`;
                // 只换图：状态、待审标记、payload 都不动，因此不需要审核。
                // 页面行由 syncNamecardPages 按提交的键重写。
                const rotated = await database
                    .prepare(
                        `UPDATE fudaba_cards
                 SET revision=revision+1, updated_at=?
                 WHERE ${guards}
                 RETURNING ${CARD_COLUMNS}`,
                    )
                    .bind(
                        input.updatedAt,
                        input.cardId,
                        input.ownerAccountId,
                        input.expectedRevision,
                    )
                    .run<FudabaCardRow>();
                const row = rotated.results[0];
                if (!row) {
                    return this.cardWriteFailure(
                        await this.findActiveCardForOwner(
                            input.cardId,
                            input.ownerAccountId,
                        ),
                        input.expectedRevision,
                    );
                }
                await syncNamecardPages(
                    database,
                    input.cardId,
                    input.staged ? "pending" : "live",
                    [input.frontObjectKey, ...input.middleObjectKeys, input.backObjectKey],
                    input.pages ?? [],
                    input.updatedAt,
                );
                const savedResult = await this.savedCardResult(
                    row,
                    null,
                    database,
                );
                if (savedResult.status === 'saved') {
                    savedResult.previousObjectKeys = previousObjectKeys;
                }
                return savedResult;
            }),
        );
    }

    softDeleteCardForOwner(
        input: SoftDeleteOwnedFudabaCardInput,
    ): Promise<FudabaCardMutationResult> {
        return this.serializeWrite(async () => {
            const result = await this.database
                .prepare(
                    // Owner deletion only hides the card. The row and its media
                    // stay so the backoffice can still review it, which is also
                    // why `deleted_at` is left alone: every query above keys off
                    // `publication_status<>'hidden'` instead.
                    `UPDATE fudaba_cards
                 SET publication_status='hidden', lock_reason=NULL,
                     review_status=NULL, review_reason=NULL, review_submitted_at=NULL,
                     pending_payload=NULL,
                     updated_at=?, revision=revision+1
                 WHERE id=? AND owner_account_id=? AND revision=?
                   AND deleted_at IS NULL
                   AND publication_status NOT IN ('approving', 'locked', 'hidden')
                   AND EXISTS (
                       SELECT 1 FROM platform_accounts account
                       WHERE account.id=fudaba_cards.owner_account_id
                         AND account.status='active' AND account.deleted_at IS NULL
                   )
                 RETURNING ${CARD_COLUMNS}`,
                )
                .bind(
                    input.deletedAt,
                    input.cardId,
                    input.ownerAccountId,
                    input.expectedRevision,
                )
                .run<FudabaCardRow>();
            const saved = result.results[0];
            if (saved) {
                // 隐藏即放弃暂存修订：待审页行一并清掉，否则重新公开时旧快照会复活。
                await executeSql(
                    this.database,
                    `DELETE FROM fudaba_card_pages
                      WHERE card_id=? AND queue='pending'`,
                    [input.cardId],
                );
                return this.savedCardResult(saved, null);
            }
            return this.cardWriteFailure(
                await this.findActiveCardForOwner(
                    input.cardId,
                    input.ownerAccountId,
                ),
                input.expectedRevision,
            );
        });
    }

    /**
     * A claim row's `series_code` is NOT NULL and foreign-keyed into
     * `agencies`, and the approval path copies it onto the owned card. The claim
     * dialog therefore lets 企划 stay unset, and the server takes the first
     * candidate that is a live, wiki-enabled agency: the explicit choice, the
     * card this claim binds to, the selected characters' agency, then the legacy
     * card's own series. Returning null means the caller has to ask for one.
     */
    private async resolveClaimSeriesCode(
        database: SqlDatabase,
        input: CreateFudabaCardClaimInput,
        characters: readonly CardFavoriteSelectionRecord[],
    ): Promise<string | null> {
        const candidates: Array<string | null | undefined> = [
            input.payload.seriesCodes?.[0],
        ];
        if (input.targetCardId) {
            const target = await queryOne<{ series_code: string | null }>(
                database,
                `SELECT entry.series_code
                 FROM fudaba_card_series entry
                 JOIN fudaba_cards card ON card.id=entry.card_id
                 WHERE entry.card_id=? AND card.owner_account_id=?
                   AND card.deleted_at IS NULL
                 ORDER BY entry.display_order
                 LIMIT 1`,
                [input.targetCardId, input.claimantAccountId],
            );
            candidates.push(target?.series_code);
        }
        candidates.push(characters[0]?.agency_code);
        // 补充审核把企划写进 fudaba_card_series，旧 cards 归档表只读且不会跟着更新，
        // 所以先读名片墙看到的同一份数据；archive 只作为更早的兜底。
        const stored = await queryOne<{ series_code: string | null }>(
            database,
            `SELECT entry.series_code
               FROM fudaba_cards card
               JOIN fudaba_card_series entry ON entry.card_id=card.id
              WHERE card.card_number=? AND card.deleted_at IS NULL
              ORDER BY entry.display_order
              LIMIT 1`,
            [input.legacyCardId],
        );
        candidates.push(stored?.series_code);
        for (const candidate of candidates) {
            if (typeof candidate !== 'string' || !candidate) continue;
            const agency = await queryOne<{ code: string }>(
                database,
                `SELECT code FROM agencies series WHERE code=? AND ${cardSeriesEligibility('series')}`,
                [candidate],
            );
            if (agency) return candidate;
        }
        return null;
    }

    private async createCardClaimInTransaction(
        database: SqlDatabase,
        input: CreateFudabaCardClaimInput,
    ): Promise<FudabaClaimCreateResult> {
        // 担当角色 is optional for a legacy claim, so an empty selection skips
        // validation instead of failing; owner-card writes stay strict.
        const characterIds = input.payload.favoriteCharacterIds ?? [];
        let characters: CardFavoriteSelectionRecord[] = [];
        if (characterIds.length > 0) {
            try {
                characters = await this.validateCardFavorites(database, characterIds);
            } catch (error) {
                if (error instanceof InvalidCardFavoriteSelectionError) {
                    return { status: "unavailable" };
                }
                throw error;
            }
        }
        const seriesCode = await this.resolveClaimSeriesCode(
            database,
            input,
            characters,
        );
        if (!seriesCode) return { status: "series-required" };
        // 已经有人在认领时先说冲突，必填校验不该盖过它。
        const open = await queryOne<{ id: string; state: FudabaCardClaimState }>(
            database,
            `SELECT id, state FROM fudaba_card_claims
              WHERE legacy_card_id=? AND state IN ('pending', 'approving', 'approved')
              LIMIT 1`,
            [input.legacyCardId],
        );
        if (open) {
            return { status: "conflict", claimId: open.id, state: open.state };
        }
        // 认领可以不带任何改动（卡可能已被他人补充完整），但建卡路径上
        // 制作人名称不能空着。绑定已有名片时资料以那张卡为准，不检查这里。
        if (!input.targetCardId) {
            const live = await queryOne<{ producer_name: string | null }>(
                database,
                `SELECT producer_name FROM fudaba_cards
                  WHERE card_number=? AND deleted_at IS NULL`,
                [input.legacyCardId],
            );
            const producerName =
                "producerName" in input.payload
                    ? input.payload.producerName
                    : live?.producer_name;
            if (!producerName || !producerName.trim()) {
                return { status: "producer-required" };
            }
        }
        const result = await database
            .prepare(
                `INSERT INTO fudaba_card_claims
                (id, legacy_card_id, claimant_account_id, target_card_id,
                 series_code, state, message, payload, review_note, reviewed_by,
                 reviewed_at, revision, created_at, updated_at)
             SELECT ?, guest.card_number, account.id, target.id, series.code,
                    'pending', ?, CAST(? AS jsonb), '', NULL, NULL, 0, ?, ?
             FROM fudaba_cards guest
             JOIN platform_accounts account
               ON account.id=? AND account.status='active'
              AND account.deleted_at IS NULL
             JOIN agencies series
               ON series.code=? AND ${cardSeriesEligibility('series')}
             LEFT JOIN fudaba_cards target
               ON target.id=? AND target.owner_account_id=account.id
              AND target.deleted_at IS NULL
              AND target.publication_status<>'approving'
              AND target.id<>guest.id
             WHERE guest.card_number=? AND guest.owner_account_id IS NULL
               AND guest.deleted_at IS NULL
               AND guest.publication_status='published'
               AND (CAST(? AS TEXT) IS NULL OR target.id IS NOT NULL)
               AND NOT EXISTS (
                   SELECT 1 FROM fudaba_card_merges merged
                   WHERE merged.legacy_card_id=guest.card_number
               )
             ON CONFLICT DO NOTHING
             RETURNING ${CLAIM_COLUMNS}`,
            )
            .bind(
                input.id,
                input.message,
                JSON.stringify(input.payload),
                input.createdAt,
                input.updatedAt,
                input.claimantAccountId,
                seriesCode,
                input.targetCardId,
                input.legacyCardId,
                input.targetCardId,
            )
            .run<FudabaCardClaimRow>();
        const saved = result.results[0];
        if (!saved) {
            const conflict = await queryOne<{
                id: string;
                state: FudabaCardClaimState;
            }>(
                database,
                `SELECT id, state FROM fudaba_card_claims
                 WHERE legacy_card_id=?
                   AND state IN ('pending', 'approving', 'approved')`,
                [input.legacyCardId],
            );
            return conflict
                ? {
                      status: "conflict",
                      claimId: conflict.id,
                      state: conflict.state,
                  }
                : { status: "unavailable" };
        }
        await database.batch(
            characters.map((character) =>
                database
                    .prepare(
                        `INSERT INTO fudaba_card_claim_favorite_characters
                (claim_id, character_id, display_order)
             VALUES (?, ?, ?)`,
                    )
                    .bind(input.id, character.character_id, character.display_order),
            ),
        );
        // A claim asserts ownership, so it outranks any pending supplement:
        // the claim carries the owner's own wording and the supplement is moot.
        await this.cancelOpenSupplementsForCard(
            database,
            input.legacyCardId,
            input.updatedAt,
        );
        const claim = (
            await this.attachClaimSelections(database, [claimRecord(saved)])
        )[0]!;
        return { status: "created", claim };
    }

    /**
     * Withdraws every open supplement for the wall card with this number. The
     * submitter hears why: their wording lost to the new owner's claim.
     */
    private async cancelOpenSupplementsForCard(
        database: SqlDatabase,
        cardNumber: number,
        at: string,
    ): Promise<void> {
        const rows = await queryAll<{ submitter_account_id: string }>(
            database,
            `UPDATE fudaba_card_supplements supplement
                SET state='cancelled', updated_at=?, revision=supplement.revision+1
               FROM fudaba_cards card
              WHERE card.id=supplement.card_id
                AND card.card_number=?
                AND supplement.state IN ('pending', 'approving')
            RETURNING supplement.submitter_account_id`,
            [at, cardNumber],
        );
        for (const row of rows) {
            const copy = cardSupplementSupersededCopy(cardNumber);
            await insertNamecardNotification(database, {
                recipientAccountId: row.submitter_account_id,
                kind: copy.kind,
                cardNumber,
                title: copy.title,
                body: copy.body,
            });
        }
    }

    createCardClaimForOwner(
        input: CreateFudabaCardClaimInput,
    ): Promise<FudabaClaimCreateResult> {
        return this.serializeWrite(() =>
            this.database.transaction((database) =>
                this.createCardClaimInTransaction(database, input),
            ),
        );
    }

    async listCardClaimsForOwner(
        claimantAccountId: string,
        limit: number,
    ): Promise<FudabaCardClaimRecord[]> {
        const rows = await queryAll<FudabaCardClaimRow>(
            this.database,
            `SELECT ${CLAIM_COLUMNS}
             FROM fudaba_card_claims
             WHERE claimant_account_id=?
             ORDER BY created_at DESC, id DESC
             LIMIT ?`,
            [claimantAccountId, limit],
        );
        return this.attachClaimSelections(this.database, rows.map(claimRecord));
    }

    async wallInsights(viewerAccountId: string | null): Promise<WallInsightsRecord> {
        const [counts, contributors] = await Promise.all([
            queryOne<{
                guest_total: number;
                ownerless: number;
                ownerless_missing_series: number;
                claimed: number;
                claims_pending: number;
                supplemented: number;
                supplements_pending: number;
            }>(
                this.database,
                `WITH guest AS (
                     SELECT card.id, card.owner_account_id
                       FROM fudaba_cards card
                      WHERE card.${NAMECARD_COMPAT_ORIGIN}
                        AND card.deleted_at IS NULL
                        AND card.publication_status='published'
                 )
                 SELECT
                    (SELECT COUNT(*)::int FROM guest) AS guest_total,
                    (SELECT COUNT(*)::int FROM fudaba_cards card
                      WHERE card.owner_account_id IS NULL
                        AND card.deleted_at IS NULL
                        AND card.publication_status='published') AS ownerless,
                    (SELECT COUNT(*)::int FROM fudaba_cards card
                      WHERE card.owner_account_id IS NULL
                        AND card.deleted_at IS NULL
                        AND card.publication_status='published'
                        AND NOT EXISTS (
                            SELECT 1 FROM fudaba_card_series series WHERE series.card_id=card.id
                        )) AS ownerless_missing_series,
                    (SELECT COUNT(*)::int FROM guest
                      WHERE guest.owner_account_id IS NOT NULL) AS claimed,
                    (SELECT COUNT(*)::int FROM fudaba_card_claims claim
                      WHERE claim.state IN ('pending', 'approving')) AS claims_pending,
                    (SELECT COUNT(*)::int FROM guest
                      WHERE EXISTS (
                          SELECT 1 FROM fudaba_card_series series WHERE series.card_id=guest.id
                      )) AS supplemented,
                    (SELECT COUNT(*)::int FROM fudaba_card_supplements supplement
                      WHERE supplement.state IN ('pending', 'approving')) AS supplements_pending`,
                [],
            ),
            queryAll<WallInsightContributorRecord>(
                this.database,
                `${CONTRIBUTION_LEADER_SQL}
                 ORDER BY points DESC, display_name ASC, account_id ASC
                 LIMIT 5`,
                [],
            ),
        ]);
        const viewer = viewerAccountId
            ? await queryOne<WallInsightContributorRecord & { rank_position: number | null }>(
                  this.database,
                  `WITH leader AS (${CONTRIBUTION_LEADER_SQL}),
                        viewer AS (
                            SELECT * FROM leader WHERE account_id=?
                        )
                   SELECT viewer.account_id, viewer.display_name, viewer.points, viewer.cards,
                          COALESCE((
                              SELECT 1 + COUNT(*)::int FROM leader other
                               WHERE other.points > viewer.points
                                  OR (other.points = viewer.points AND other.display_name < viewer.display_name)
                                  OR (other.points = viewer.points AND other.display_name = viewer.display_name
                                      AND other.account_id < viewer.account_id)
                          ), NULL)::int AS rank_position
                     FROM viewer`,
                  [viewerAccountId],
              )
            : null;
        return {
            guest_total: Number(counts?.guest_total ?? 0),
            ownerless: Number(counts?.ownerless ?? 0),
            ownerless_missing_series: Number(counts?.ownerless_missing_series ?? 0),
            claimed: Number(counts?.claimed ?? 0),
            claims_pending: Number(counts?.claims_pending ?? 0),
            supplemented: Number(counts?.supplemented ?? 0),
            supplements_pending: Number(counts?.supplements_pending ?? 0),
            contributors: contributors.map((row) => ({
                account_id: row.account_id,
                display_name: row.display_name,
                points: Number(row.points),
                cards: Number(row.cards),
            })),
            viewer: viewer
                ? {
                      account_id: viewer.account_id,
                      display_name: viewer.display_name,
                      points: Number(viewer.points),
                      cards: Number(viewer.cards),
                      rank: viewer.rank_position === null ? null : Number(viewer.rank_position),
                  }
                : null,
        };
    }

    async listNamecardContributors(input: { page: number; pageSize: number }) {
        const [count, rows] = await Promise.all([
            queryOne<{ total: number }>(
                this.database,
                `SELECT COUNT(*)::int AS total FROM (${CONTRIBUTION_LEADER_SQL}) leader`,
                [],
            ),
            queryAll<WallInsightContributorRecord>(
                this.database,
                `${CONTRIBUTION_LEADER_SQL}
                 ORDER BY points DESC, display_name ASC, account_id ASC
                 LIMIT ? OFFSET ?`,
                [input.pageSize, (input.page - 1) * input.pageSize],
            ),
        ]);
        return {
            total: Number(count?.total ?? 0),
            items: rows.map((row) => ({
                account_id: row.account_id,
                display_name: row.display_name,
                points: Number(row.points),
                cards: Number(row.cards),
            })),
        };
    }

    /**
     * Picks one ownerless wall card that still has missing fields.
     *
     * Weighted by the smallest useful unit of work: a card with no series (or
     * no info at all) is most likely to need a supplement; a missing producer
     * name or character comes next; only a missing group name is deliberately
     * rare. Cards with all four fields filled are never returned.
     */
    async randomOwnerlessCardMissingInfo(
        viewerAccountId: string | null,
    ): Promise<number | null> {
        const row = await queryOne<{ card_number: number }>(
            this.database,
            `WITH candidates AS (
                 SELECT card.card_number,
                        NOT EXISTS (
                            SELECT 1 FROM fudaba_card_series series
                             WHERE series.card_id=card.id
                        ) AS missing_series,
                        NOT EXISTS (
                            SELECT 1 FROM fudaba_card_favorite_characters favorite
                             WHERE favorite.card_id=card.id
                        ) AS missing_characters,
                        btrim(COALESCE(card.producer_name, '')) = '' AS missing_producer,
                        btrim(COALESCE(card.group_name, '')) = '' AS missing_group
                   FROM fudaba_cards card
                  WHERE card.owner_account_id IS NULL
                    AND card.deleted_at IS NULL
                    AND card.publication_status='published'
                    AND NOT EXISTS (
                        SELECT 1 FROM fudaba_card_supplements open_supplement
                         WHERE open_supplement.card_id=card.id
                           AND open_supplement.state IN ('pending', 'approving')
                    )
                    AND NOT EXISTS (
                        SELECT 1 FROM fudaba_card_claims open_claim
                         WHERE open_claim.legacy_card_id=card.card_number
                           AND open_claim.state IN ('pending', 'approving')
                    )
                    AND (
                        CAST(? AS text) IS NULL
                        OR NOT EXISTS (
                            SELECT 1 FROM fudaba_card_supplements own_supplement
                             WHERE own_supplement.card_id=card.id
                               AND own_supplement.submitter_account_id=?
                               AND own_supplement.state IN ('pending', 'approving')
                        )
                    )
             )
             SELECT card_number
               FROM candidates
              WHERE missing_series
                 OR missing_characters
                 OR missing_producer
                 OR missing_group
              ORDER BY -ln(1 - random()) / CASE
                  WHEN missing_series THEN 1000
                  WHEN missing_characters OR missing_producer THEN 100
                  ELSE 1
              END
              LIMIT 1`,
            [viewerAccountId, viewerAccountId],
        );
        return row ? Number(row.card_number) : null;
    }

    async listLegacyNamecardClaimStatuses(
        legacyCardIds: number[],
        viewerAccountId: string | null,
    ): Promise<LegacyNamecardClaimStatusRecord[]> {
        if (!legacyCardIds.length) return [];
        const values = legacyCardIds
            .map(() => "(CAST(? AS BIGINT))")
            .join(", ");
        return queryAll<LegacyNamecardClaimStatusRecord>(
            this.database,
            `SELECT wanted.card_number AS legacy_card_id,
                    CASE
                        WHEN guest.owner_account_id IS NOT NULL
                          OR EXISTS (
                              SELECT 1 FROM fudaba_card_merges merged
                              WHERE merged.legacy_card_id=wanted.card_number
                          ) THEN 'claimed'
                        WHEN EXISTS (
                            SELECT 1 FROM fudaba_card_claims claim
                            WHERE claim.legacy_card_id=wanted.card_number
                              AND claim.state IN ('pending', 'approving')
                        ) THEN 'pending'
                        ELSE 'unclaimed'
                    END AS claim_status,
                    (
                        SELECT claim.state
                        FROM fudaba_card_claims claim
                        WHERE claim.legacy_card_id=wanted.card_number
                          AND claim.claimant_account_id=?
                        ORDER BY claim.created_at DESC, claim.id DESC
                        LIMIT 1
                    ) AS viewer_claim_state,
                    EXISTS (
                        SELECT 1
                        FROM fudaba_card_supplements supplement
                        WHERE supplement.card_id=guest.id
                          AND supplement.state IN ('pending', 'approving')
                    ) AS supplement_pending,
                    COALESCE(
                        CASE
                            WHEN guest.owner_account_id IS NOT NULL
                                THEN NULLIF(BTRIM(owner_profile.display_name), '')
                        END,
                        (
                            SELECT NULLIF(BTRIM(merged_profile.display_name), '')
                            FROM fudaba_card_merges merged
                            JOIN fudaba_cards merged_card
                              ON merged_card.id=merged.target_card_id
                            LEFT JOIN platform_profiles merged_profile
                              ON merged_profile.account_id=merged_card.owner_account_id
                            WHERE merged.legacy_card_id=wanted.card_number
                            LIMIT 1
                        )
                    ) AS claimer_name,
                    COALESCE(
                        CASE
                            WHEN claimer_account.status IN ('active', 'restricted')
                                AND claimer_account.deleted_at IS NULL
                                THEN guest.owner_account_id
                        END,
                        (
                            SELECT merged_card.owner_account_id
                            FROM fudaba_card_merges merged
                            JOIN fudaba_cards merged_card
                              ON merged_card.id=merged.target_card_id
                            JOIN platform_accounts merged_account
                              ON merged_account.id=merged_card.owner_account_id
                            WHERE merged.legacy_card_id=wanted.card_number
                              AND merged_account.status IN ('active', 'restricted')
                              AND merged_account.deleted_at IS NULL
                            LIMIT 1
                        )
                    ) AS claimer_account_id,
                    COALESCE(
                        CASE
                            WHEN claimer_account.status IN ('active', 'restricted')
                                AND claimer_account.deleted_at IS NULL
                                THEN owner_profile.uid
                        END,
                        (
                            SELECT merged_profile.uid
                            FROM fudaba_card_merges merged
                            JOIN fudaba_cards merged_card
                              ON merged_card.id=merged.target_card_id
                            JOIN platform_accounts merged_account
                              ON merged_account.id=merged_card.owner_account_id
                            JOIN platform_profiles merged_profile
                              ON merged_profile.account_id=merged_card.owner_account_id
                            WHERE merged.legacy_card_id=wanted.card_number
                              AND merged_account.status IN ('active', 'restricted')
                              AND merged_account.deleted_at IS NULL
                            LIMIT 1
                        )
                    ) AS claimer_uid
             FROM (VALUES ${values}) AS wanted(card_number)
             LEFT JOIN fudaba_cards guest
                    ON guest.card_number=wanted.card_number
                   AND guest.deleted_at IS NULL
             LEFT JOIN platform_profiles owner_profile
                    ON owner_profile.account_id=guest.owner_account_id
             LEFT JOIN platform_accounts claimer_account
                    ON claimer_account.id=guest.owner_account_id`,
            [viewerAccountId, ...legacyCardIds],
        );
    }

    async findRegisteredCardForAdmin(
        cardId: string,
    ): Promise<FudabaCardRecord | null> {
        const row = await queryOne<FudabaCardRow>(
            this.database,
            `SELECT ${CARD_COLUMNS}
             FROM fudaba_cards
             WHERE id=? AND deleted_at IS NULL`,
            [cardId],
        );
        if (!row) return null;
        const [card] = await this.attachCardSelections(this.database, [
            cardRecord(row),
        ]);
        return card ?? null;
    }

    async listAdminPendingCards(
        limit: number,
    ): Promise<FudabaRegisteredCardReviewRecord[]> {
        const rows = await queryAll<FudabaRegisteredCardReviewRow>(
            this.database,
            `SELECT card.*, profile.display_name AS owner_display_name
             FROM fudaba_cards card
             JOIN platform_profiles profile ON profile.account_id=card.owner_account_id
             WHERE (
                   card.publication_status IN ('pending', 'approving')
                   OR card.review_status='pending'
               )
               AND card.deleted_at IS NULL
             ORDER BY COALESCE(card.review_submitted_at, card.created_at) ASC,
                      card.id ASC
             LIMIT ?`,
            [limit],
        );
        return this.attachCardSelections(
            this.database,
            rows.map(registeredCardReviewRecord),
        );
    }

    async findAdminCardClaim(
        claimId: string,
    ): Promise<FudabaAdminCardClaimRecord | null> {
        const row = await queryOne<FudabaAdminCardClaimRow>(
            this.database,
            `SELECT ${ADMIN_CLAIM_COLUMNS}
             FROM fudaba_card_claims claim
             JOIN platform_profiles profile
               ON profile.account_id=claim.claimant_account_id
             LEFT JOIN fudaba_cards guest_card
                    ON guest_card.card_number=claim.legacy_card_id
                   AND guest_card.deleted_at IS NULL
             WHERE claim.id=?`,
            [claimId],
        );
        if (!row) return null;
        const [claim] = await this.attachClaimSelections(this.database, [
            adminClaimRecord(row),
        ]);
        return claim ?? null;
    }

    async listAdminPendingClaims(
        limit: number,
    ): Promise<FudabaAdminCardClaimRecord[]> {
        const rows = await queryAll<FudabaAdminCardClaimRow>(
            this.database,
            `SELECT ${ADMIN_CLAIM_COLUMNS}
             FROM fudaba_card_claims claim
             JOIN platform_profiles profile
               ON profile.account_id=claim.claimant_account_id
             LEFT JOIN fudaba_cards guest_card
                    ON guest_card.card_number=claim.legacy_card_id
                   AND guest_card.deleted_at IS NULL
             WHERE claim.state IN ('pending', 'approving')
             ORDER BY claim.created_at ASC, claim.id ASC
             LIMIT ?`,
            [limit],
        );
        return this.attachClaimSelections(
            this.database,
            rows.map(adminClaimRecord),
        );
    }

    beginRegisteredCardReview(
        cardId: string,
        expectedRevision: number,
    ): Promise<FudabaRegisteredCardReviewClaim> {
        return this.serializeWrite(() =>
            this.database.transaction(async (database) => {
                // A staged revision is claimed the same way, but the published
                // copy must keep its status so the wall keeps serving it.
                const claimed = await queryOne<{ id: string }>(
                    database,
                    `UPDATE fudaba_cards
                 SET publication_status=CASE
                         WHEN publication_status='pending' THEN 'approving'
                         ELSE publication_status
                     END,
                     revision=revision+1, updated_at=CURRENT_TIMESTAMP
                 WHERE id=? AND revision=? AND deleted_at IS NULL
                   AND (
                       publication_status='pending'
                       OR review_status='pending'
                   )
                 RETURNING id`,
                    [cardId, expectedRevision],
                );
                if (claimed) {
                    const { record } = await this.loadRegisteredCardReview(
                        database,
                        cardId,
                    );
                    return { status: "claimed", card: record };
                }
                const current = await queryOne<{
                    revision: number | string;
                    publication_status: FudabaRegisteredCardReviewRecord["publication_status"];
                    review_status: FudabaRegisteredCardReviewRecord["review_status"];
                }>(
                    database,
                    `SELECT revision, publication_status, review_status
                 FROM fudaba_cards WHERE id=? AND deleted_at IS NULL`,
                    [cardId],
                );
                if (!current) return { status: "unavailable" };
                // 与 P1 共用同一张状态机：失败/并发留下的 `approving`（或待审改版）
                // 仍是「上次的残留」，拿最新 revision 重试即可续做，不能报冲突——
                // 否则这一步失败过的行永远无法再通过。
                const retry = classifyNamecardReviewRetry(
                    {
                        publicationStatus: current.publication_status,
                        reviewStatus: current.review_status,
                        revision: Number(current.revision),
                    },
                    expectedRevision,
                );
                if (retry === "resumed") {
                    const { record } = await this.loadRegisteredCardReview(
                        database,
                        cardId,
                    );
                    return { status: "resumed", card: record };
                }
                return {
                    status: "conflict",
                    revision: Number(current.revision),
                    publicationStatus: current.publication_status,
                };
            }),
        );
    }

    /**
     * 审核行 + 属主显示名：`begin*` 的 claimed/resumed 与落地判决共用这一份投影。
     * 通知要原始行（`owner_account_id`/`card_number`），响应要记录。
     */
    private async loadRegisteredCardReview(
        database: SqlDatabase,
        cardId: string,
    ): Promise<{
        row: FudabaRegisteredCardReviewRow;
        record: FudabaRegisteredCardReviewRecord;
    }> {
        const row = await queryOne<FudabaRegisteredCardReviewRow>(
            database,
            `SELECT card.*, profile.display_name AS owner_display_name
             FROM fudaba_cards card
             JOIN platform_profiles profile
               ON profile.account_id=card.owner_account_id
             WHERE card.id=?`,
            [cardId],
        );
        if (!row) throw new Error("Fudaba card review row disappeared");
        const record = (
            await this.attachCardSelections(database, [
                registeredCardReviewRecord(row),
            ])
        )[0]!;
        return { row, record };
    }

    private async notifyRegisteredCardReview(
        database: SqlDatabase,
        row: FudabaRegisteredCardReviewRow,
        input: {
            decision: "publish" | "reject" | "flag";
            note?: string | null;
            /** True when only a staged revision was judged, not the card. */
            staged: boolean;
        },
    ): Promise<void> {
        if (!row.owner_account_id) return;
        const cardNumber = Number(row.card_number);
        // Legacy rows without a public number cannot be referred to in copy.
        if (!Number.isSafeInteger(cardNumber) || cardNumber <= 0) return;
        const copy = input.staged
            ? input.decision === "publish"
                ? cardApprovedCopy(cardNumber)
                : input.decision === "flag"
                  ? cardRevisionFlaggedCopy(cardNumber, input.note ?? "")
                  : cardRevisionRejectedCopy(cardNumber, input.note ?? null)
            : input.decision === "publish"
              ? cardApprovedCopy(cardNumber)
              : input.decision === "flag"
                ? cardLockedCopy(cardNumber, input.note ?? "")
                : cardRejectedCopy(cardNumber, input.note ?? null);
        await insertNamecardNotification(database, {
            recipientAccountId: row.owner_account_id,
            cardNumber,
            ...copy,
        });
    }

    completeRegisteredCardReview(input: {
        cardId: string;
        approvingRevision: number;
        decision: "publish" | "reject" | "flag";
        reviewedAt: string;
        /** Reviewer note; surfaces as the rejection reason in the notification. */
        note?: string | null;
        audit: AuditLogInput;
    }): Promise<FudabaRegisteredCardReviewResult> {
        return this.serializeWrite(() =>
            this.database.transaction(async (database) => {
                const reviewed = await queryOne<FudabaCardRow>(
                    database,
                    `SELECT ${CARD_COLUMNS} FROM fudaba_cards
                 WHERE id=? AND revision=? AND deleted_at IS NULL
                   AND (
                       publication_status='approving'
                       OR review_status='pending'
                   )
                 FOR UPDATE`,
                    [input.cardId, input.approvingRevision],
                );
                const plan = reviewed
                    ? planNamecardReview(
                          {
                              publicationStatus: reviewed.publication_status,
                              reviewStatus: reviewed.review_status
                          },
                          input.decision
                      )
                    : null;
                if (reviewed && plan && plan.allowed) {
                    const replacedObjectKeys: string[] = [];
                    if (plan.promotesPages) {
                        await this.publishStagedRevision(
                            database,
                            reviewed,
                            input.reviewedAt,
                            replacedObjectKeys,
                        );
                    } else if (plan.subject === "revision") {
                        // A verdict on the submission only; the published copy
                        // keeps serving the wall.
                        await executeSql(
                            database,
                            `UPDATE fudaba_cards
                             SET review_status=?, review_reason=?,
                                 revision=revision+1, updated_at=?
                             WHERE id=?`,
                            [
                                plan.reviewStatus,
                                input.note ?? null,
                                input.reviewedAt,
                                input.cardId,
                            ],
                        );
                    } else {
                        // First submission: the card itself takes the verdict.
                        await executeSql(
                            database,
                            `UPDATE fudaba_cards
                             SET publication_status=?,
                                 lock_reason=CASE WHEN ?='flag' THEN ? ELSE lock_reason END,
                                 revision=revision+1, updated_at=?
                             WHERE id=?`,
                            [
                                plan.publicationStatus,
                                input.decision,
                                input.note ?? null,
                                input.reviewedAt,
                                input.cardId,
                            ],
                        );
                    }
                    await executeSql(
                        database,
                        `INSERT INTO logs
                        (username, producername, action, target, ip, time)
                     VALUES (?, ?, ?, ?, ?, ?)`,
                        [
                            input.audit.username,
                            input.audit.producername,
                            input.audit.action,
                            input.audit.target,
                            input.audit.ip,
                            input.audit.time,
                        ],
                    );
                    const { row, record } = await this.loadRegisteredCardReview(
                        database,
                        input.cardId,
                    );
                    // This pipeline used to decide silently; owners now hear
                    // about the outcome the same way the exchange queue does.
                    await this.notifyRegisteredCardReview(database, row, {
                        decision: input.decision,
                        note: input.note ?? null,
                        staged: plan.subject === "revision",
                    });
                    return { status: "saved", card: record, replacedObjectKeys };
                }
                const current = await queryOne<{
                    revision: number | string;
                    publication_status: FudabaRegisteredCardReviewRecord["publication_status"];
                }>(
                    database,
                    `SELECT revision, publication_status
                 FROM fudaba_cards WHERE id=? AND deleted_at IS NULL`,
                    [input.cardId],
                );
                return current
                    ? {
                          status: "conflict",
                          revision: Number(current.revision),
                          publicationStatus: current.publication_status,
                      }
                    : { status: "unavailable" };
            }),
        );
    }

    /** Copies a reviewed submission over the published columns. */
    private async publishStagedRevision(
        database: SqlDatabase,
        reviewed: FudabaCardRow,
        reviewedAt: string,
        replacedObjectKeys: string[],
    ): Promise<void> {
        const payload = pendingPayloadValue(reviewed.pending_payload);
        if (!payload) throw new Error("Staged revision lost its payload");
        const pageRows = await queryAll<{
            queue: 'live' | 'pending';
            page_id: string;
            object_version: string;
            object_queue: 'live' | 'pending';
            width: number | string;
            height: number | string;
        }>(
            database,
            `SELECT queue, page_id, object_version, object_queue, width, height
               FROM fudaba_card_pages
              WHERE card_id=?
              ORDER BY queue, display_order`,
            [reviewed.id],
        );
        const livePages = pageRows.filter((row) => row.queue === 'live');
        const pendingPages = pageRows.filter((row) => row.queue === 'pending');
        if (pendingPages.length > 0) {
            // 待审页集是完整的。旧线上对象只有在新的页集里完全不再出现时才
            // 作废；例如旧正面被搬到中间页时，它的对象仍被新页集引用，不能
            // 当作“已替换”删掉。
            const nextKeys = new Set(
                pendingPages.map((row) =>
                    cardPageObjectKey(
                        reviewed.id,
                        row.object_queue,
                        row.page_id,
                        row.object_version,
                    ),
                ),
            );
            for (const row of livePages) {
                const previous = cardPageObjectKey(
                    reviewed.id,
                    row.object_queue,
                    row.page_id,
                    row.object_version,
                );
                if (!nextKeys.has(previous)) replacedObjectKeys.push(previous);
            }
        }
        const sort = namecardSortKey(
            payload.producer_name,
            payload.producer_reading,
            payload.group_name,
        );
        await executeSql(
            database,
            `UPDATE fudaba_cards
             SET producer_name=?,
                 bio=?, trade_note=?, exchange_mode=?, made_on=?, group_name=?,
                 producer_reading=?, sort_name_key=?, sort_name_bucket=?,
                 is_original=?, made_with_ai=?, visible=?,
                 publication_status='published',
                 review_status=NULL, review_reason=NULL, review_submitted_at=NULL,
                 pending_payload=NULL,
                 revision=revision+1, updated_at=?
             WHERE id=?`,
            [
                payload.producer_name,
                payload.bio,
                payload.trade_note,
                payload.exchange_mode,
                payload.made_on,
                payload.group_name,
                payload.producer_reading,
                sort.key,
                sort.bucket,
                this.bindBoolean(payload.is_original),
                this.bindBoolean(payload.made_with_ai),
                this.bindBoolean(payload.visible),
                reviewedAt,
                reviewed.id,
            ],
        );
        // 待审页集就是批准后的完整线上页序，整组替换 live 页行即可，不能只把
        // pending 行改 queue，否则被保留的 live 页行会丢失。逐行保留各自的
        // object_queue：未变化页仍指向 live 对象，新上传页指向批准时已发布的
        // pending 对象。
        if (pendingPages.length > 0) {
            await executeSql(
                database,
                `DELETE FROM fudaba_card_pages WHERE card_id=?`,
                [reviewed.id],
            );
            for (const [index, row] of pendingPages.entries()) {
                await executeSql(
                    database,
                    `INSERT INTO fudaba_card_pages
                     (card_id, queue, page_id, display_order, object_version,
                      object_queue, width, height, created_at, updated_at)
                     VALUES (?, 'live', ?, ?, ?, ?, ?, ?, ?, ?)`,
                    [
                        reviewed.id,
                        row.page_id,
                        index + 1,
                        row.object_version,
                        row.object_queue,
                        Number(row.width),
                        Number(row.height),
                        reviewedAt,
                        reviewedAt,
                    ],
                );
            }
        }
        await this.replaceCardCredits(database, reviewed.id, payload.credits ?? []);
        // Favourites live in their own table, so the published selection is only
        // swapped once the revision actually goes live.
        try {
            const characters = await this.validateCardFavorites(
                database,
                payload.favorite_character_ids ?? [],
                reviewed.id,
                payload.favorite_character_ids ?? [],
            );
            await this.replaceCardFavorites(database, reviewed.id, characters);
        } catch (error) {
            if (!(error instanceof InvalidCardFavoriteSelectionError))
                throw error;
        }
        await this.replaceCardSeries(database, reviewed.id, payload.series_codes);
        await this.applySeriesAccent(database, reviewed.id, payload.series_codes);
    }

    /**
     * 认领审核分两步提交：这里先把行推进到 approving，再由 complete 落结果。
     * 两步之间进程中断会留下一行 approving，队列仍会把它列出来，所以这里也接受
     * 该状态：管理员拿着最新 revision 重试即可续做，否则这行永远无法通过。
     */
    beginCardClaimReview(
        claimId: string,
        expectedRevision: number,
    ): Promise<FudabaClaimReviewClaim> {
        return this.serializeWrite(() =>
            this.database.transaction(async (database) => {
                const row = await queryOne<FudabaCardClaimRow>(
                    database,
                    `UPDATE fudaba_card_claims
                 SET state='approving', revision=revision+1,
                     updated_at=CURRENT_TIMESTAMP
                 WHERE id=? AND state IN ('pending', 'approving') AND revision=?
                 RETURNING ${CLAIM_COLUMNS}`,
                    [claimId, expectedRevision],
                );
                if (row) {
                    const claim = (
                        await this.attachClaimSelections(database, [
                            claimRecord(row),
                        ])
                    )[0]!;
                    return { status: "claimed", claim };
                }
                const current = await queryOne<{
                    revision: number | string;
                    state: FudabaCardClaimState;
                }>(
                    database,
                    "SELECT revision, state FROM fudaba_card_claims WHERE id=?",
                    [claimId],
                );
                return current
                    ? {
                          status: "conflict",
                          revision: Number(current.revision),
                          state: current.state,
                      }
                    : { status: "unavailable" };
            }),
        );
    }

    rollbackCardClaimReview(
        claimId: string,
        approvingRevision: number,
    ): Promise<boolean> {
        return this.serializeWrite(async () => {
            const result = await executeSql(
                this.database,
                `UPDATE fudaba_card_claims
                 SET state='pending', revision=revision+1,
                     updated_at=CURRENT_TIMESTAMP
                 WHERE id=? AND state='approving' AND revision=?`,
                [claimId, approvingRevision],
            );
            return result.meta.changes === 1;
        });
    }

    completeCardClaimReview(
        input: CompleteFudabaClaimReviewInput,
    ): Promise<FudabaClaimReviewResult> {
        return this.serializeWrite(() =>
            this.database.transaction(async (database) => {
                const lockedRow = await queryOne<FudabaCardClaimRow>(
                    database,
                    `SELECT ${CLAIM_COLUMNS}
                 FROM fudaba_card_claims WHERE id=? FOR UPDATE`,
                    [input.claimId],
                );
                if (!lockedRow) return { status: "unavailable" };
                const locked = (
                    await this.attachClaimSelections(database, [
                        claimRecord(lockedRow),
                    ])
                )[0]!;
                if (
                    locked.state !== "approving" ||
                    locked.revision !== input.approvingRevision
                ) {
                    return {
                        status: "conflict",
                        revision: locked.revision,
                        state: locked.state,
                    };
                }

                let card: FudabaCardRecord | null = null;
                let targetCardId = locked.target_card_id;
                const payload = locked.payload;
                if (input.decision === "approve") {
                    if (input.media === null) {
                        // Binding to a card the claimant already owns: that
                        // card's own wording wins and only the linkage moves.
                        const updated = await queryOne<FudabaCardRow>(
                            database,
                            `UPDATE fudaba_cards
                         SET revision=revision+1, updated_at=?
                         WHERE id=? AND owner_account_id=? AND deleted_at IS NULL
                           AND publication_status<>'approving'
                           AND NOT EXISTS (
                               SELECT 1 FROM fudaba_card_merges merged
                               WHERE merged.legacy_card_id=?
                           )
                         RETURNING ${CARD_COLUMNS}`,
                            [
                                input.reviewedAt,
                                locked.target_card_id,
                                locked.claimant_account_id,
                                locked.legacy_card_id,
                            ],
                        );
                        if (!updated) return { status: "unavailable" };
                        // A served card keeps absorbing guest uploads, so the
                        // linkage is recorded per merge instead of per card.
                        await executeSql(
                            database,
                            `INSERT INTO fudaba_card_merges
                                 (claim_id, target_card_id, legacy_card_id, merged_at)
                             VALUES (?, ?, ?, ?)
                             ON CONFLICT (legacy_card_id) DO NOTHING`,
                            [
                                locked.id,
                                locked.target_card_id,
                                locked.legacy_card_id,
                                input.reviewedAt,
                            ],
                        );
                        const ownerless = await queryOne<{ id: string }>(
                            database,
                            `SELECT id FROM fudaba_cards
                         WHERE card_number=? AND owner_account_id IS NULL
                           AND deleted_at IS NULL`,
                            [locked.legacy_card_id],
                        );
                        if (ownerless) {
                            // Reactions are the only live interaction data the
                            // ownerless duplicate still holds, so fold them into
                            // the bound card before the duplicate disappears.
                            await executeSql(
                                database,
                                `INSERT INTO namecard_reactions (card_id, emoji, count)
                             SELECT ?, emoji, count FROM namecard_reactions
                             WHERE card_id=?
                             ON CONFLICT (card_id, emoji)
                             DO UPDATE SET count=namecard_reactions.count+EXCLUDED.count`,
                                [updated.id, ownerless.id],
                            );
                        }
                        if (ownerless) {
                            // 标签随认领并入目标名片：并集、按归一化去重、最多 20 个
                            // （与编辑器上限一致）。目标已有标签保留原顺序。
                            await executeSql(
                                database,
                                `INSERT INTO namecard_tags (card_id, name, normalized, preset_id, display_order)
                                 SELECT ?, merged.name, merged.normalized, merged.preset_id,
                                        merged.base + merged.rn
                                   FROM (
                                        SELECT name, normalized, preset_id,
                                               COALESCE(
                                                   (SELECT MAX(display_order)
                                                      FROM namecard_tags
                                                     WHERE card_id = ?),
                                                   -1
                                               ) AS base,
                                               ROW_NUMBER() OVER (ORDER BY display_order, normalized) AS rn,
                                               (SELECT COUNT(*)
                                                  FROM namecard_tags
                                                 WHERE card_id = ?) AS existing
                                          FROM namecard_tags
                                         WHERE card_id = ?
                                   ) merged
                                  WHERE merged.rn <= 20 - merged.existing
                                 ON CONFLICT (card_id, normalized) DO NOTHING`,
                                [updated.id, updated.id, updated.id, ownerless.id],
                            );
                        }
                        // The legacy card now lives twice: once on the
                        // claimant's own card (just bound above) and once as
                        // the ownerless row the unification backfill created.
                        // Soft delete the ownerless row instead of dropping
                        // it so namecard_guest_attributes and
                        // namecard_reactions history stay intact; every
                        // compat read path already filters deleted_at IS
                        // NULL, so this alone removes the duplicate from the
                        // wall.
                        await executeSql(
                            database,
                            `UPDATE fudaba_cards
                         SET deleted_at=?
                         WHERE card_number=? AND owner_account_id IS NULL
                           AND deleted_at IS NULL`,
                            [input.reviewedAt, locked.legacy_card_id],
                        );
                        targetCardId = updated.id;
                        card = (
                            await this.attachCardSelections(database, [
                                cardRecord(updated),
                            ])
                        )[0]!;
                    } else {
                        // The claim target is already a row in fudaba_cards --
                        // ownerless, card_number equal to this claim's
                        // legacy_card_id. Upgrade it in place instead of
                        // inserting a second row for the same physical card:
                        // that would let the wall show it twice and leave the
                        // numeric compat id pointing at the now-stale
                        // ownerless copy. origin stays untouched because it is
                        // immutable provenance, so a claimed guest upload keeps
                        // origin 'guest' and simply gains an owner.
                        // legacy_card_id only references the frozen legacy
                        // `cards` table, so it is written only when that table
                        // really holds this number: guest uploads number above
                        // the legacy id range and would otherwise violate
                        // fudaba_cards_legacy_card_id_fkey.
                        // 名称/读音可能只改其中一项，重算排序键需要另一项的现值。
                        const claimTarget = await queryOne<{
                            producer_name: string | null;
                            producer_reading: string | null;
                            group_name: string | null;
                        }>(
                            database,
                            `SELECT producer_name, producer_reading, group_name
                               FROM fudaba_cards
                              WHERE card_number=(
                                    SELECT legacy_card_id
                                    FROM fudaba_card_claims WHERE id=?
                                )
                                AND owner_account_id IS NULL
                                AND deleted_at IS NULL`,
                            [input.claimId],
                        );
                        const sort = namecardSortKey(
                            "producerName" in payload
                                ? payload.producerName ?? null
                                : claimTarget?.producer_name ?? null,
                            "producerReading" in payload
                                ? payload.producerReading ?? null
                                : claimTarget?.producer_reading ?? null,
                            "groupName" in payload
                                ? payload.groupName ?? null
                                : claimTarget?.group_name ?? null,
                        );
                        const updated = await database
                            .prepare(
                                `UPDATE fudaba_cards AS target
                         SET owner_account_id=(
                                 SELECT claimant_account_id
                                 FROM fudaba_card_claims WHERE id=?
                             ),
                             producer_name=COALESCE(
                                 CASE WHEN ? THEN ? ELSE producer_name END, ''
                             ),
                             producer_reading=CASE WHEN ? THEN ? ELSE producer_reading END,
                             sort_name_key=?, sort_name_bucket=?,
                             group_name=CASE WHEN ? THEN ? ELSE group_name END,
                             is_group_card=CASE WHEN ? THEN ? ELSE is_group_card END,
                             made_on=CASE WHEN ? THEN ? ELSE made_on END,
                             trade_note=COALESCE(trade_note, ''),
                             exchange_mode=CASE
                                 WHEN exchange_mode='none' THEN 'manual'
                                 ELSE exchange_mode
                             END,
                             accent=COALESCE(CAST(? AS text), accent),
                             legacy_card_id=CASE
                                 WHEN EXISTS (
                                     SELECT 1 FROM cards legacy
                                      WHERE legacy.id=target.card_number
                                 ) THEN target.card_number
                                 ELSE target.legacy_card_id
                             END,
                             publication_status='published',
                             revision=revision+1,
                             updated_at=?
                         WHERE card_number=(
                               SELECT legacy_card_id
                               FROM fudaba_card_claims WHERE id=?
                           )
                           AND owner_account_id IS NULL
                           AND deleted_at IS NULL
                           AND EXISTS (
                               SELECT 1 FROM fudaba_card_claims claim
                               JOIN platform_accounts account
                                 ON account.id=claim.claimant_account_id
                                AND account.status='active'
                                AND account.deleted_at IS NULL
                               JOIN agencies series
                                 ON series.code=claim.series_code
                                AND ${cardSeriesEligibility('series')}
                               WHERE claim.id=?
                           )
                           AND NOT EXISTS (
                               SELECT 1 FROM fudaba_cards bound
                               WHERE bound.legacy_card_id=target.card_number
                                 AND bound.id<>target.id
                           )
                         RETURNING ${CARD_COLUMNS}`,
                            )
                            .bind(
                                input.claimId,
                                "producerName" in payload ? 1 : 0,
                                payload.producerName ?? null,
                                "producerReading" in payload ? 1 : 0,
                                payload.producerReading ?? null,
                                sort.key,
                                sort.bucket,
                                "groupName" in payload ? 1 : 0,
                                payload.groupName ?? null,
                                "isGroupCard" in payload ? 1 : 0,
                                this.bindBoolean(payload.isGroupCard === true),
                                "madeOn" in payload ? 1 : 0,
                                payload.madeOn ?? null,
                                input.media!.accent,
                                input.reviewedAt,
                                input.claimId,
                                input.claimId,
                            )
                            .run<FudabaCardRow>();
                        const saved = updated.results[0];
                        if (!saved) return { status: "unavailable" };
                        if (input.media?.pages?.length) {
                            await syncNamecardPages(
                                database,
                                saved.id,
                                "live",
                                [
                                    input.media.frontObjectKey,
                                    ...(input.media.middleObjectKeys ?? []),
                                    input.media.backObjectKey,
                                ],
                                input.media.pages,
                                input.reviewedAt,
                            );
                        }
                        if ("favoriteCharacterIds" in payload) {
                            await this.replaceCardFavorites(
                                database,
                                saved.id,
                                locked.favorite_characters,
                            );
                        }
                        if (payload.seriesCodes?.length) {
                            await this.replaceCardSeries(
                                database,
                                saved.id,
                                payload.seriesCodes,
                            );
                        }
                        targetCardId = saved.id;
                        card = (
                            await this.attachCardSelections(database, [
                                cardRecord(saved),
                            ])
                        )[0]!;
                    }
                }

                const state: FudabaCardClaimState =
                    input.decision === "approve" ? "approved" : "rejected";
                const updatedClaimRow = await queryOne<FudabaCardClaimRow>(
                    database,
                    `UPDATE fudaba_card_claims
                 SET state=?, target_card_id=?, review_note=?, reviewed_by=?,
                     reviewed_at=?, revision=revision+1, updated_at=?
                 WHERE id=? AND state='approving' AND revision=?
                 RETURNING ${CLAIM_COLUMNS}`,
                    [
                        state,
                        targetCardId,
                        input.reviewNote,
                        input.reviewedBy,
                        input.reviewedAt,
                        input.reviewedAt,
                        input.claimId,
                        input.approvingRevision,
                    ],
                );
                if (!updatedClaimRow) {
                    throw new Error("Fudaba claim review lost its row lock");
                }
                // Claim results used to land in fudaba_claim_envelopes, where
                // the ON CONFLICT DO NOTHING clause silently dropped a second
                // result for the same card. The inbox reads notifications, so
                // write there instead.
                await insertNamecardNotification(database, {
                    recipientAccountId: locked.claimant_account_id,
                    kind:
                        input.decision === "approve"
                            ? "claim-approved"
                            : "claim-rejected",
                    cardNumber: locked.legacy_card_id,
                    title: input.notificationTitle,
                    body: input.notificationBody,
                });
                await executeSql(
                    database,
                    `INSERT INTO logs
                    (username, producername, action, target, ip, time)
                 VALUES (?, ?, ?, ?, ?, ?)`,
                    [
                        input.audit.username,
                        input.audit.producername,
                        input.audit.action,
                        input.audit.target,
                        input.audit.ip,
                        input.audit.time,
                    ],
                );
                const claim = (
                    await this.attachClaimSelections(database, [
                        claimRecord(updatedClaimRow),
                    ])
                )[0]!;
                return { status: "saved", claim, card };
            }),
        );
    }

    /**
     * An ownerless wall card whose producer name matches an account's display
     * name is most likely that account's own card, so it invites the account
     * to claim it. Called when an account is created and whenever a
     * supplement changes the name on a wall card.
     */
    async notifyLegacyCardMatchesForAccount(accountId: string): Promise<number> {
        return this.serializeWrite(() =>
            this.database.transaction(async (database) => {
                const matches = await this.matchOwnerlessCardsForAccounts(
                    database,
                    { accountId },
                );
                for (const match of matches) {
                    await this.sendLegacyMatchNotification(
                        database,
                        match.recipient_account_id,
                        Number(match.card_number),
                        match.producer_name,
                    );
                }
                return matches.length;
            }),
        );
    }

    private async notifyLegacyCardMatchesForCard(
        database: SqlDatabase,
        cardId: string,
    ): Promise<void> {
        const matches = await this.matchOwnerlessCardsForAccounts(database, {
            cardId,
        });
        for (const match of matches) {
            await this.sendLegacyMatchNotification(
                database,
                match.recipient_account_id,
                Number(match.card_number),
                match.producer_name,
            );
        }
    }

    private async sendLegacyMatchNotification(
        database: SqlDatabase,
        accountId: string,
        cardNumber: number,
        producerName: string,
    ): Promise<void> {
        const copy = legacyCardMatchCopy(cardNumber, producerName);
        await insertNamecardNotification(database, {
            recipientAccountId: accountId,
            kind: copy.kind,
            cardNumber,
            title: copy.title,
            body: copy.body,
        });
    }

    /**
     * Rows pair an ownerless wall card with the account whose display name it
     * carries. Cards already claimed, or already announced to that account,
     * drop out so the notice is sent once per card and account.
     */
    private async matchOwnerlessCardsForAccounts(
        database: SqlDatabase,
        scope: { accountId?: string; cardId?: string },
    ): Promise<
        Array<{
            recipient_account_id: string;
            card_number: number | string;
            producer_name: string;
        }>
    > {
        return queryAll<{
            recipient_account_id: string;
            card_number: number | string;
            producer_name: string;
        }>(
            database,
            `SELECT account.id AS recipient_account_id, card.card_number,
                    card.producer_name
               FROM fudaba_cards card
               JOIN platform_profiles profile
                 ON namecard_match_key(profile.display_name)
                  = namecard_match_key(card.producer_name)
               JOIN platform_accounts account
                 ON account.id=profile.account_id
                AND account.status='active' AND account.deleted_at IS NULL
              WHERE card.owner_account_id IS NULL
                AND card.deleted_at IS NULL
                AND card.publication_status='published'
                AND btrim(card.producer_name)<>''
                AND namecard_match_key(card.producer_name)<>''
                AND namecard_match_key(profile.display_name)<>''
                AND (CAST(? AS text) IS NULL OR account.id=CAST(? AS text))
                AND (CAST(? AS text) IS NULL OR card.id=CAST(? AS text))
                AND NOT EXISTS (
                    SELECT 1 FROM fudaba_card_claims claim
                    WHERE claim.legacy_card_id=card.card_number
                      AND claim.state IN ('pending', 'approving', 'approved')
                )
                AND NOT EXISTS (
                    SELECT 1 FROM namecard_notifications sent
                    WHERE sent.recipient_account_id=account.id
                      AND sent.kind='legacy-card-match'
                      AND sent.card_number=card.card_number
                )
              ORDER BY card.card_number`,
            [scope.accountId ?? null, scope.accountId ?? null, scope.cardId ?? null, scope.cardId ?? null],
        );
    }

    createCardSupplementForOwner(
        input: CreateFudabaCardSupplementInput,
    ): Promise<FudabaSupplementCreateResult> {
        return this.serializeWrite(() =>
            this.database.transaction(async (database) => {
                const card = await queryOne<FudabaCardRow>(
                    database,
                    `SELECT ${CARD_COLUMNS}
                     FROM fudaba_cards
                     WHERE id=? AND owner_account_id IS NULL
                       AND deleted_at IS NULL
                       AND publication_status='published'
                     FOR UPDATE`,
                    [input.cardId],
                );
                if (!card) return { status: "unavailable" };
                const [live] = await this.attachCardSelections(database, [
                    cardRecord(card),
                ]);
                if (!live) return { status: "unavailable" };
                if (!supplementChangesLiveCard(input.payload, live)) {
                    return { status: "unchanged" };
                }
                const inserted = await queryOne<{ id: string }>(
                    database,
                    `INSERT INTO fudaba_card_supplements
                    (id, card_id, submitter_account_id, state, payload,
                     base_revision, review_note, reviewed_by, reviewed_at,
                     revision, created_at, updated_at)
                 VALUES (?, ?, ?, 'pending', CAST(? AS jsonb), ?, '', NULL,
                         NULL, 0, ?, ?)
                 ON CONFLICT DO NOTHING
                 RETURNING id`,
                    [
                        input.id,
                        input.cardId,
                        input.submitterAccountId,
                        JSON.stringify(input.payload),
                        live.revision,
                        input.createdAt,
                        input.updatedAt,
                    ],
                );
                if (!inserted) {
                    const open = await queryOne<{
                        id: string;
                        state: FudabaCardClaimState;
                    }>(
                        database,
                        `SELECT id, state FROM fudaba_card_supplements
                         WHERE card_id=? AND state IN ('pending', 'approving')`,
                        [input.cardId],
                    );
                    return open
                        ? {
                              status: "conflict",
                              supplementId: open.id,
                              state: open.state,
                          }
                        : { status: "unavailable" };
                }
                const supplement = await this.findSupplementInTransaction(
                    database,
                    input.id,
                );
                if (!supplement) return { status: "unavailable" };
                return { status: "created", supplement };
            }),
        );
    }

    async findCardSupplement(
        supplementId: string,
    ): Promise<{
        supplement: FudabaCardSupplementRecord;
        live: FudabaCardRecord;
    } | null> {
        const supplement = await this.findSupplementInTransaction(
            this.database,
            supplementId,
        );
        if (!supplement) return null;
        const card = await queryOne<FudabaCardRow>(
            this.database,
            `SELECT ${CARD_COLUMNS} FROM fudaba_cards WHERE id=?`,
            [supplement.card_id],
        );
        if (!card) return null;
        const [live] = await this.attachCardSelections(this.database, [
            cardRecord(card),
        ]);
        return live ? { supplement, live } : null;
    }

    async listAdminPendingSupplements(
        limit: number,
    ): Promise<FudabaCardSupplementRecord[]> {
        const rows = await queryAll<FudabaCardSupplementRow>(
            this.database,
            `SELECT ${SUPPLEMENT_COLUMNS}
             FROM fudaba_card_supplements supplement
             JOIN platform_profiles profile
               ON profile.account_id=supplement.submitter_account_id
             JOIN fudaba_cards card ON card.id=supplement.card_id
             WHERE supplement.state IN ('pending', 'approving')
             ORDER BY supplement.created_at ASC, supplement.id ASC
             LIMIT ?`,
            [limit],
        );
        return rows.map(supplementRecord);
    }

    private async findSupplementInTransaction(
        database: SqlDatabase,
        supplementId: string,
    ): Promise<FudabaCardSupplementRecord | null> {
        const row = await queryOne<FudabaCardSupplementRow>(
            database,
            `SELECT ${SUPPLEMENT_COLUMNS}
             FROM fudaba_card_supplements supplement
             JOIN platform_profiles profile
               ON profile.account_id=supplement.submitter_account_id
             JOIN fudaba_cards card ON card.id=supplement.card_id
             WHERE supplement.id=?`,
            [supplementId],
        );
        return row ? supplementRecord(row) : null;
    }

    /**
     * Approving copies the submitted fields onto the wall card, unless the
     * card moved on since the visitor read it (base_revision drift), and
     * awards contribution points once per account and card.
     */
    completeCardSupplementReview(
        input: CompleteFudabaSupplementReviewInput,
    ): Promise<FudabaSupplementReviewResult> {
        return this.serializeWrite(() =>
            this.database.transaction(async (database) => {
                let awardedPoints = 0;
                const lockedRow = await queryOne<FudabaCardSupplementRow>(
                    database,
                    `SELECT ${SUPPLEMENT_COLUMNS}
                     FROM fudaba_card_supplements supplement
                     JOIN platform_profiles profile
                       ON profile.account_id=supplement.submitter_account_id
                     JOIN fudaba_cards card ON card.id=supplement.card_id
                     WHERE supplement.id=? FOR UPDATE OF supplement`,
                    [input.supplementId],
                );
                if (!lockedRow) return { status: "unavailable" };
                const locked = supplementRecord(lockedRow);
                if (
                    locked.state !== "pending" ||
                    locked.revision !== input.expectedRevision
                ) {
                    return {
                        status: "conflict",
                        revision: locked.revision,
                        state: locked.state,
                    };
                }
                const state: FudabaCardClaimState =
                    input.decision === "approve" ? "approved" : "rejected";
                let card: FudabaCardRecord | null = null;
                if (input.decision === "approve") {
                    const sort = namecardSortKey(
                        "producerName" in locked.payload
                            ? locked.payload.producerName ?? null
                            : locked.card_producer_name,
                        locked.card_producer_reading,
                        "groupName" in locked.payload
                            ? locked.payload.groupName ?? null
                            : locked.card_group_name,
                    );
                    const updated = await queryOne<FudabaCardRow>(
                        database,
                        `UPDATE fudaba_cards
                         SET producer_name=CASE WHEN ? THEN ? ELSE producer_name END,
                             sort_name_key=?, sort_name_bucket=?,
                             group_name=CASE WHEN ? THEN ? ELSE group_name END,
                             is_group_card=CASE WHEN ? THEN ? ELSE is_group_card END,
                             revision=revision+1,
                             updated_at=?
                         WHERE id=? AND owner_account_id IS NULL
                           AND deleted_at IS NULL
                           AND revision=?
                         RETURNING ${CARD_COLUMNS}`,
                        [
                            "producerName" in locked.payload ? 1 : 0,
                            locked.payload.producerName ?? null,
                            sort.key,
                            sort.bucket,
                            "groupName" in locked.payload ? 1 : 0,
                            locked.payload.groupName ?? null,
                            "isGroupCard" in locked.payload ? 1 : 0,
                            this.bindBoolean(locked.payload.isGroupCard === true),
                            input.reviewedAt,
                            locked.card_id,
                            locked.base_revision,
                        ],
                    );
                    if (!updated) {
                        return {
                            status: "conflict",
                            revision: locked.revision,
                            state: locked.state,
                        };
                    }
                    if (input.media?.pages?.length) {
                        await syncNamecardPages(
                            database,
                            updated.id,
                            "live",
                            [
                                input.media.frontObjectKey,
                                ...(input.media.middleObjectKeys ?? []),
                                input.media.backObjectKey,
                            ],
                            input.media.pages,
                            input.reviewedAt,
                        );
                    }
                    if (locked.payload.seriesCodes?.length) {
                        await this.replaceCardSeries(
                            database,
                            updated.id,
                            locked.payload.seriesCodes,
                        );
                    }
                    if (locked.payload.favoriteCharacterIds) {
                        await this.replaceCardFavorites(
                            database,
                            updated.id,
                            await this.validateCardFavorites(
                                database,
                                locked.payload.favoriteCharacterIds,
                                updated.id,
                            ),
                        );
                    }
                    card = (
                        await this.attachCardSelections(database, [
                            cardRecord(updated),
                        ])
                    )[0]!;
                    // One award per (account, card): a repeat supplement on
                    // the same card still gets reviewed, just silently.
                    const award = await queryOne<{ id: string }>(
                        database,
                        `INSERT INTO namecard_contribution_events
                        (id, account_id, card_id, kind, points, supplement_id,
                         created_at)
                     VALUES (?, ?, ?, 'card-supplement-approved', ?, ?, ?)
                     ON CONFLICT (account_id, card_id, kind) DO NOTHING
                     RETURNING id`,
                        [
                            input.contributionId,
                            locked.submitter_account_id,
                            locked.card_id,
                            input.contributionPoints,
                            locked.id,
                            input.reviewedAt,
                        ],
                    );
                    awardedPoints = award ? input.contributionPoints : 0;
                    // The corrected producer name may now belong to an
                    // account that has never heard about this card.
                    await this.notifyLegacyCardMatchesForCard(
                        database,
                        locked.card_id,
                    );
                }
                const updatedRow = await queryOne<FudabaCardSupplementRow>(
                    database,
                    `UPDATE fudaba_card_supplements
                     SET state=?, review_note=?, reviewed_by=?, reviewed_at=?,
                         revision=revision+1, updated_at=?
                     WHERE id=? AND state='pending' AND revision=?
                     RETURNING id`,
                    [
                        state,
                        input.reviewNote,
                        input.reviewedBy,
                        input.reviewedAt,
                        input.reviewedAt,
                        locked.id,
                        input.expectedRevision,
                    ],
                );
                if (!updatedRow) {
                    throw new Error("Fudaba supplement review lost its lock");
                }
                const copy =
                    state === "approved"
                        ? cardSupplementApprovedCopy(
                              locked.card_number,
                              awardedPoints,
                          )
                        : cardSupplementRejectedCopy(
                              locked.card_number,
                              input.reviewNote,
                          );
                await insertNamecardNotification(database, {
                    recipientAccountId: locked.submitter_account_id,
                    kind: copy.kind,
                    cardNumber: locked.card_number,
                    title: copy.title,
                    body: copy.body,
                });
                await executeSql(
                    database,
                    `INSERT INTO logs
                    (username, producername, action, target, ip, time)
                 VALUES (?, ?, ?, ?, ?, ?)`,
                    [
                        input.audit.username,
                        input.audit.producername,
                        input.audit.action,
                        input.audit.target,
                        input.audit.ip,
                        input.audit.time,
                    ],
                );
                const saved = await this.findSupplementInTransaction(
                    database,
                    locked.id,
                );
                if (!saved) return { status: "unavailable" };
                return { status: "saved", supplement: saved, card };
            }),
        );
    }

    placeOwnedCard(input: {
        officeId: string;
        cardId: string;
        ownerAccountId: string;
        pinnedAt: string;
        positionX: number;
        positionY: number;
        rotation: number;
        zIndex: number;
    }): Promise<boolean> {
        return this.serializeWrite(async () => {
            const result = await executeSql(
                this.database,
                `INSERT INTO fudaba_office_cards
                    (office_id, card_id, pinned_at, position_x, position_y,
                     rotation, z_index, revision, updated_at)
                 SELECT office.id, card.id, ?, ?, ?, ?, ?, 0, ?
                 FROM fudaba_offices office
                 JOIN fudaba_cards card ON card.id=?
                 WHERE office.id=? AND office.status='active'
                   AND office.review_state='published' AND office.review_operation_id IS NULL
                   AND card.owner_account_id=? AND card.deleted_at IS NULL
                 ON CONFLICT(office_id, card_id) DO NOTHING`,
                [
                    input.pinnedAt,
                    input.positionX,
                    input.positionY,
                    input.rotation,
                    input.zIndex,
                    input.pinnedAt,
                    input.cardId,
                    input.officeId,
                    input.ownerAccountId,
                ],
            );
            return result.meta.changes === 1;
        });
    }

    private async cardPlacementSaveFailure(input: {
        officeId: string;
        cardId: string;
        ownerAccountId: string;
    }, database: SqlDatabase = this.database): Promise<FudabaCardPlacementSaveResult> {
        const current = await queryOne<{ revision: number | string }>(
            database,
            `SELECT placement.revision
             FROM fudaba_office_cards placement
             JOIN fudaba_offices office ON office.id=placement.office_id
             JOIN platform_accounts office_owner
               ON office_owner.id=office.owner_account_id
             JOIN fudaba_cards card ON card.id=placement.card_id
             JOIN platform_accounts account ON account.id=card.owner_account_id
             JOIN fudaba_card_series card_entry ON card_entry.card_id=card.id
             JOIN agencies series ON series.code=card_entry.series_code
             WHERE placement.office_id=? AND placement.card_id=?
               AND EXISTS (SELECT 1 FROM platform_accounts actor WHERE actor.id=? AND actor.status='active' AND actor.deleted_at IS NULL AND (actor.id=card.owner_account_id OR actor.id=office.owner_account_id))
               AND account.status IN ('active','restricted') AND account.deleted_at IS NULL
               AND ${OPEN_OFFICE_CARD_WALL_ELIGIBILITY}
               AND card.publication_status='published'
               AND card.deleted_at IS NULL`,
            [input.officeId, input.cardId, input.ownerAccountId],
        );
        return current
            ? { status: "conflict", revision: Number(current.revision) }
            : { status: "unavailable" };
    }

    private async cardPlacementRemovalFailure(input: {
        officeId: string;
        cardId: string;
        ownerAccountId: string;
        expectedRevision: number;
    }): Promise<FudabaCardPlacementRemovalResult> {
        const current = await queryOne<{ revision: number | string }>(
            this.database,
            `SELECT placement.revision
             FROM fudaba_office_cards placement
             JOIN fudaba_cards card ON card.id=placement.card_id
             JOIN fudaba_offices office ON office.id=placement.office_id
             JOIN platform_accounts account ON account.id=card.owner_account_id
             WHERE placement.office_id=? AND placement.card_id=?
               AND EXISTS (SELECT 1 FROM platform_accounts actor WHERE actor.id=? AND actor.status='active' AND actor.deleted_at IS NULL AND (actor.id=card.owner_account_id OR actor.id=office.owner_account_id))
               AND account.status IN ('active','restricted') AND account.deleted_at IS NULL`,
            [input.officeId, input.cardId, input.ownerAccountId],
        );
        if (!current) return { status: "unavailable" };
        const revision = Number(current.revision);
        if (revision !== input.expectedRevision) {
            return { status: "conflict", revision };
        }
        return { status: "conflict", revision };
    }

    saveCardPlacementForOwner(input: {
        officeId: string;
        cardId: string;
        ownerAccountId: string;
        positionX: number;
        positionY: number;
        rotation: number;
        zIndex: number;
        expectedRevision: number | null;
        updatedAt: string;
    }): Promise<FudabaCardPlacementSaveResult> {
        return this.serializeWrite(() => this.database.transaction(async (database) => {
            // Allocate stack order and expand the wall under the active-office lock.
            await queryOne(database, 'SELECT id FROM fudaba_offices WHERE id=? FOR NO KEY UPDATE', [input.officeId]);
            let row: FudabaCardPlacementRow | undefined;
            if (input.expectedRevision === null) {
                const result = await database
                    .prepare(
                        `INSERT INTO fudaba_office_cards
                        (office_id, card_id, pinned_at, world_x, world_y,
                         rotation, z_index, revision, updated_at)
                     SELECT office.id, card.id, ?, ?, ?, ?, (SELECT max_z_index+1 FROM fudaba_office_walls WHERE office_id=office.id), 0, ?
                     FROM fudaba_offices office
                     JOIN platform_accounts office_owner
                       ON office_owner.id=office.owner_account_id
                     JOIN fudaba_cards card ON card.id=?
                     JOIN platform_accounts account
                       ON account.id=card.owner_account_id
                     JOIN (SELECT DISTINCT entry.card_id
                             FROM fudaba_card_series entry
                             JOIN agencies entry_series
                               ON entry_series.code=entry.series_code
                               AND ${cardSeriesEligibility("entry_series")}) series
                       ON series.card_id=card.id
                     WHERE office.id=?
                       AND ${OPEN_OFFICE_CARD_WALL_ELIGIBILITY}
                       AND card.owner_account_id=?
                       AND card.publication_status='published'
                       AND card.deleted_at IS NULL
                       AND account.status='active' AND account.deleted_at IS NULL
                     ON CONFLICT (office_id, card_id) DO NOTHING
                     RETURNING ${CARD_PLACEMENT_COLUMNS}`,
                    )
                    .bind(
                        input.updatedAt,
                        input.positionX,
                        input.positionY,
                        input.rotation,
                        input.updatedAt,
                        input.cardId,
                        input.officeId,
                        input.ownerAccountId,
                    )
                    .run<FudabaCardPlacementRow>();
                row = result.results[0];
            } else {
                const result = await database
                    .prepare(
                        `UPDATE fudaba_office_cards AS placement
                     SET world_x=?, world_y=?, rotation=?,
                         z_index=CASE WHEN placement.z_index=? THEN placement.z_index
                             ELSE (SELECT max_z_index+1 FROM fudaba_office_walls WHERE office_id=placement.office_id) END,
                         revision=placement.revision+1, updated_at=?
                     WHERE placement.office_id=? AND placement.card_id=?
                       AND placement.revision=?
                       AND EXISTS (
                           SELECT 1
                           FROM fudaba_offices office
                           JOIN platform_accounts office_owner
                             ON office_owner.id=office.owner_account_id
                           JOIN fudaba_cards card ON card.id=placement.card_id
                           JOIN platform_accounts account
                             ON account.id=card.owner_account_id
                           JOIN (SELECT DISTINCT entry.card_id
                                   FROM fudaba_card_series entry
                                   JOIN agencies entry_series
                                     ON entry_series.code=entry.series_code
                                     AND ${cardSeriesEligibility("entry_series")}) series
                             ON series.card_id=card.id
                           WHERE office.id=placement.office_id
                             AND ${OPEN_OFFICE_CARD_WALL_ELIGIBILITY}
                             AND EXISTS (SELECT 1 FROM platform_accounts actor WHERE actor.id=? AND actor.status='active' AND actor.deleted_at IS NULL AND (actor.id=card.owner_account_id OR actor.id=office.owner_account_id))
                             AND card.publication_status='published'
                                   AND card.deleted_at IS NULL
                             AND account.status='active'
                             AND account.deleted_at IS NULL
                       )
                     RETURNING ${CARD_PLACEMENT_COLUMNS}`,
                    )
                    .bind(
                        input.positionX,
                        input.positionY,
                        input.rotation,
                        input.zIndex,
                        input.updatedAt,
                        input.officeId,
                        input.cardId,
                        input.expectedRevision,
                        input.ownerAccountId,
                    )
                    .run<FudabaCardPlacementRow>();
                row = result.results[0];
            }
            if (row) {
                return {
                    status: "saved",
                    placement: cardPlacementRecord(row),
                    created: input.expectedRevision === null,
                };
            }
            return this.cardPlacementSaveFailure({
                officeId: input.officeId,
                cardId: input.cardId,
                ownerAccountId: input.ownerAccountId,
            }, database);
        }));
    }

    removeCardPlacementForOwner(input: {
        officeId: string;
        cardId: string;
        ownerAccountId: string;
        expectedRevision: number;
    }): Promise<FudabaCardPlacementRemovalResult> {
        return this.serializeWrite(async () => {
            const result = await this.database
                .prepare(
                    `DELETE FROM fudaba_office_cards AS placement
                 WHERE placement.office_id=? AND placement.card_id=?
                   AND placement.revision=?
                   AND EXISTS (
                       SELECT 1 FROM fudaba_cards card
                       JOIN fudaba_offices office ON office.id=placement.office_id
                       JOIN platform_accounts account
                         ON account.id=card.owner_account_id
                       WHERE card.id=placement.card_id
                         AND EXISTS (SELECT 1 FROM platform_accounts actor WHERE actor.id=? AND actor.status='active' AND actor.deleted_at IS NULL AND (actor.id=card.owner_account_id OR actor.id=office.owner_account_id))
                         AND account.status IN ('active','restricted')
                         AND account.deleted_at IS NULL
                   )
                 RETURNING revision`,
                )
                .bind(
                    input.officeId,
                    input.cardId,
                    input.expectedRevision,
                    input.ownerAccountId,
                )
                .run<{ revision: number | string }>();
            const removed = result.results[0];
            if (removed) {
                return {
                    status: "removed",
                    revision: Number(removed.revision) + 1,
                };
            }
            return this.cardPlacementRemovalFailure({
                officeId: input.officeId,
                cardId: input.cardId,
                ownerAccountId: input.ownerAccountId,
                expectedRevision: input.expectedRevision,
            });
        });
    }

    createMessage(input: {
        id: string;
        officeId: string;
        authorAccountId: string;
        content: string;
        createdAt: string;
    }): Promise<boolean> {
        return this.serializeWrite(() => this.database.transaction(async (database) => {
            const office = await queryOne<{ id: string }>(database,
                `SELECT id FROM fudaba_offices WHERE id = ? AND status <> 'archived' FOR NO KEY UPDATE`,
                [input.officeId]);
            if (!office) return false;
            const result = await executeSql(database, `
                INSERT INTO fudaba_messages (id, office_id, author_account_id, content, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (id) DO NOTHING
            `, [input.id, input.officeId, input.authorAccountId, input.content, input.createdAt, input.createdAt]);
            if (result.meta.changes !== 1) return false;
            await executeSql(database, `INSERT INTO fudaba_office_walls (office_id) VALUES (?) ON CONFLICT DO NOTHING`, [input.officeId]);
            const layer = await queryOne<{ max_z_index: number }>(database, `
                UPDATE fudaba_office_walls SET max_z_index = max_z_index + 1 WHERE office_id = ? RETURNING max_z_index
            `, [input.officeId]);
            await executeSql(database, `
                INSERT INTO fudaba_message_placements (message_id, office_id, pinned_at, world_x, world_y, z_index, updated_at)
                VALUES (?, ?, ?, 800, 450, ?, ?)
            `, [input.id, input.officeId, input.createdAt, layer!.max_z_index, input.createdAt]);
            return true;
        }));
    }

    setCardInteraction(input: {
        kind: "like";
        cardId: string;
        accountId: string;
        active: boolean;
        createdAt: string;
    }): Promise<boolean> {
        return this.serializeWrite(async () => {
            const result = input.active
                ? await executeSql(
                      this.database,
                      `INSERT INTO fudaba_card_likes (card_id, account_id, created_at)
                     SELECT card.id, account.id, ?
                     FROM fudaba_cards card
                     JOIN platform_accounts account ON account.id=?
                     WHERE card.id=? AND card.deleted_at IS NULL
                     ON CONFLICT(card_id, account_id) DO NOTHING`,
                      [input.createdAt, input.accountId, input.cardId],
                  )
                : await executeSql(
                      this.database,
                      `DELETE FROM fudaba_card_likes WHERE card_id=? AND account_id=?`,
                      [input.cardId, input.accountId],
                  );
            return result.meta.changes === 1;
        });
    }

    createModerationCase(
        input: NewFudabaModerationCaseInput,
    ): Promise<FudabaModerationCaseRecord> {
        return this.serializeWrite(async () => {
            const row = await queryOne<FudabaModerationCaseRow>(
                this.database,
                `INSERT INTO fudaba_moderation_cases
                    (id, resource_kind, resource_id, reporter_account_id, reason,
                     details, state, backoffice_actor_id, resolution, created_at,
                     updated_at, resolved_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                 RETURNING ${MODERATION_COLUMNS}`,
                [
                    input.id,
                    input.resourceKind,
                    input.resourceId,
                    input.reporterAccountId,
                    input.reason,
                    input.details,
                    input.state,
                    input.backofficeActorId,
                    input.resolution,
                    input.createdAt,
                    input.updatedAt,
                    input.resolvedAt,
                ],
            );
            if (!row) throw new Error("Fudaba moderation case was not created");
            return moderationRecord(row);
        });
    }
}
