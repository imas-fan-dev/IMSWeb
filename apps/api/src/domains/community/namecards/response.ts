import type { CardPageView } from "@/domains/community/fudaba/cards/artwork-view";
import type { FudabaCardClaimState } from '@/ports/repositories';
import type { NamecardDiffRecord, NamecardDiffSide } from '@/ports/repositories/namecards';
import type { CardFavoriteSelectionRecord } from '@/ports/repositories';
import type { NamecardCredit } from '@imsweb/contracts/fudaba';
import { namecardPageCount } from '@/domains/community/namecards/page-count';
import type {
    AdminNamecard,
    AdminNamecardDiff,
    AdminNamecardFeedback,
    AdminNamecardFeedbackAuditListResponse as AdminNamecardFeedbackAuditContractResponse,
    AdminNamecardFeedbackListResponse as AdminNamecardFeedbackListContractResponse,
    AdminNamecardLockAuditListResponse as AdminNamecardLockAuditContractResponse,
    NamecardFeedbackResponse as NamecardFeedbackReplyContract,
    AdminNamecardListResponse as AdminNamecardListContractResponse,
    Namecard,
    NamecardContributors,
    NamecardEmptyResponse,
    NamecardErrorResponse,
    NamecardFavoriteCharacterInput,
    NamecardListErrorResponse,
    NamecardMutationResponse,
    NamecardPage,
    PublicProfile as PublicProfileContract,
    RandomOwnerlessCard as RandomOwnerlessCardContract,
    RandomOwnerlessCardError as RandomOwnerlessCardErrorContract,
    NamecardCardLayout as NamecardCardLayoutContract,
    NamecardCardShare as NamecardCardShareContract,
    NamecardCardShareLink as NamecardCardShareLinkContract,
    NamecardCollectionPage as NamecardCollectionPageContract,
    NamecardCollectionOwners as NamecardCollectionOwnersContract,
    NamecardCollectionVisibilityResponse as NamecardCollectionVisibilityContract,
    NamecardExchangeDecision as NamecardExchangeDecisionContract,
    NamecardExchangeDetail as NamecardExchangeDetailContract,
    NamecardExchangeHistoryPage as NamecardExchangeHistoryPageContract,
    NamecardExchangeResult as NamecardExchangeResultContract,
    NamecardQuickExchange as NamecardQuickExchangeContract,
    NamecardQuickSettings as NamecardQuickSettingsContract,
    NamecardScanSession as NamecardScanSessionContract,
    NamecardScanLanding as NamecardScanLandingContract,
    NamecardScanSessionStatusResponse as NamecardScanSessionStatusContract,
    PublicProfileError as PublicProfileErrorContract,
    WallInsights as WallInsightsContract,
    NamecardTagError,
    NamecardTagSetResponse as NamecardTagSetContract,
    NamecardTagSuggestResponse as NamecardTagSuggestContract,
    NamecardTagValidateResponse as NamecardTagValidateContract,
} from '@imsweb/contracts/namecards';

export type NamecardResponseId = number;

export type NamecardFavoriteCharacterResponse = NamecardFavoriteCharacterInput;
export type PublicNamecardResponse = Namecard;
export type AdminNamecardResponse = AdminNamecard;
export type AdminNamecardDiffResponse = AdminNamecardDiff;
/** Artwork routes answer with a bare 404: the page either exists or it does not. */
export const NAMECARD_MEDIA_NOT_FOUND = 'Not Found';
/** 平台图标读取路由与媒体路由一样，只有「有图」和「没有图」两种结果。 */
export const PLATFORM_ICON_NOT_FOUND = '图标不可用';

export type { NamecardEmptyResponse, NamecardErrorResponse, NamecardListErrorResponse, NamecardMutationResponse };
export type NamecardPageResponse = NamecardPage;
export type AdminNamecardListResponse = AdminNamecardListContractResponse;
export type AdminNamecardFeedbackResponse = AdminNamecardFeedback;
export type AdminNamecardFeedbackListResponse =
    AdminNamecardFeedbackListContractResponse;
export type NamecardFeedbackResponse = NamecardFeedbackReplyContract;
export type AdminNamecardLockAuditListResponse = AdminNamecardLockAuditContractResponse;
export type AdminNamecardFeedbackAuditListResponse =
    AdminNamecardFeedbackAuditContractResponse;
/** 墙顶面板与「随机补充一张」两条公开只读接口。 */
export type WallInsightsResponse = WallInsightsContract;
export type NamecardContributorsResponse = NamecardContributors;
export type PublicProfileResponse = PublicProfileContract;
export type PublicProfileErrorResponse = PublicProfileErrorContract;
export type RandomOwnerlessCardResponse = RandomOwnerlessCardContract;
export type RandomOwnerlessCardErrorResponse = RandomOwnerlessCardErrorContract;
/** 交换系统的响应体，按入口各取一份。 */
export type NamecardCardShareResponse = NamecardCardShareContract;
export type NamecardQuickExchangeResponse = NamecardQuickExchangeContract;
export type NamecardQuickSettingsResponse = NamecardQuickSettingsContract;
export type NamecardExchangeResultResponse = NamecardExchangeResultContract;
export type NamecardCollectionPageResponse = NamecardCollectionPageContract;
/** 所属用户选择器只回一份精简名单（卡主 + 自己）。 */
export type NamecardCollectionOwnersResponse =
    NamecardCollectionOwnersContract;
export type NamecardExchangeHistoryPageResponse =
    NamecardExchangeHistoryPageContract;
export type NamecardExchangeDecisionResponse = NamecardExchangeDecisionContract;
/** 通知窗口的交换详情。 */
export type NamecardExchangeDetailResponse = NamecardExchangeDetailContract;
export type NamecardScanSessionResponse = NamecardScanSessionContract;
export type NamecardScanLandingResponse = NamecardScanLandingContract;
/** 出示方轮询二维码状态：未扫 / 已过期 / 已被某次交换消费。 */
export type NamecardScanSessionStatusResponse =
    NamecardScanSessionStatusContract;
/** 属主清单布局的读写共用一份返回体。 */
export type NamecardCardLayoutResponse = NamecardCardLayoutContract;
/** 属主侧单卡分享链接：只回短链路径段，URL 由前端按当前 origin 拼。 */
export type NamecardCardShareLinkResponse = NamecardCardShareLinkContract;
/** 名片册的可见性切换只回一个确认标记。 */
export type NamecardCollectionVisibilityResponse =
    NamecardCollectionVisibilityContract;
/** 内联标签保存与候选的响应体。 */
export type NamecardTagSetResponse = NamecardTagSetContract;
export type NamecardTagSuggestResponse = NamecardTagSuggestContract;
export type NamecardTagValidateResponse = NamecardTagValidateContract;
/** 标签写入失败的业务错误（400/404/409/500 共用）。 */
export type NamecardTagErrorResponse = NamecardTagError;


interface NamecardRow {
    id?: unknown;
    status?: unknown;
    created_at?: unknown;
    revision?: unknown;
    series_code?: unknown;
    favorite_characters?: unknown;
    producer_reading?: unknown;
    producer_name?: unknown;
    origin?: unknown;
    owner_account_id?: unknown;
    ownerUid?: unknown;
    lockReason?: unknown;
    reviewStatus?: unknown;
    reviewReason?: unknown;
    claim_status?: unknown;
    viewer_claim_state?: unknown;
    claimer_name?: unknown;
    claimer_account_id?: unknown;
    claimer_uid?: unknown;
    supplement_pending?: unknown;
    cardId?: unknown;
    card_number?: unknown;
    group_name?: unknown;
    is_group_card?: unknown;
    made_on?: unknown;
    is_original?: unknown;
    made_with_ai?: unknown;
    bio?: unknown;
    trade_note?: unknown;
    exchange_mode?: unknown;
    accent?: unknown;
    series_codes?: unknown;
    credits?: unknown;
    tags?: unknown;
}

function responseId(value: unknown): NamecardResponseId {
    const id = typeof value === 'string' ? Number(value) : value;
    if (typeof id === 'number' && Number.isSafeInteger(id) && id > 0) return id;
    throw new Error('Namecard response has an invalid id');
}

function responseOptionalUid(value: unknown): number | null {
    return typeof value === 'number' && Number.isSafeInteger(value) && value > 0
        ? value
        : null;
}

function responseOptionalString(value: unknown): string | null {
    return typeof value === 'string' && value.trim() !== '' ? value.trim() : null;
}

function responseString(value: unknown, field: string): string {
    if (typeof value === 'string') return value;
    throw new Error(`Namecard response has an invalid ${field}`);
}

function responseTimestamp(value: unknown): string | null {
    if (value === null) return null;
    if (typeof value === 'string') return value;
    if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toISOString();
    throw new Error('Namecard response has an invalid created_at');
}

function responseSeriesCode(value: unknown): string | null {
    return typeof value === 'string' && value ? value : null;
}

function responseFavoriteCharacters(value: unknown): NamecardFavoriteCharacterResponse[] {
    if (!Array.isArray(value)) return [];
    return (value as CardFavoriteSelectionRecord[]).map((character) => ({
        id: character.character_id,
        name: character.name_cn,
        seriesCode: character.agency_code
    }));
}

function responseBoolean(value: unknown): boolean {
    return value === true;
}

function responseExchangeMode(
    value: unknown
): PublicNamecardResponse['exchangeMode'] {
    return value === 'auto' || value === 'manual' ? value : 'none';
}

function responseStringList(value: unknown): string[] {
    return Array.isArray(value)
        ? value.filter((entry): entry is string => typeof entry === 'string')
        : [];
}

function responseCredits(value: unknown): PublicNamecardResponse['credits'] {
    if (!Array.isArray(value)) return [];
    return (value as NamecardCredit[])
        .filter((entry) => typeof entry?.displayName === 'string')
        .map((entry) => ({
            accountId: typeof entry.accountId === 'string' ? entry.accountId : null,
            displayName: String(entry.displayName),
            url: typeof entry.url === 'string' ? entry.url : null,
            roles: responseCreditRoles(entry.roles)
        }));
}

function responseTags(
    value: unknown
): Array<{ name: string; presetId: number | null }> {
    if (!Array.isArray(value)) return [];
    return value.flatMap((entry) => {
        if (!entry || typeof entry !== 'object') return [];
        const name = 'name' in entry ? entry.name : undefined;
        if (typeof name !== 'string' || name.trim() === '') return [];
        const presetId = 'presetId' in entry ? entry.presetId : null;
        return [{
            name,
            presetId:
                typeof presetId === 'number' && Number.isSafeInteger(presetId)
                    ? presetId
                    : null
        }];
    });
}

function responseCreditRoles(
    value: unknown
): PublicNamecardResponse['credits'][number]['roles'] {
    const roles = Array.isArray(value)
        ? value.filter((role): role is 'design' | 'illustration' | 'other' =>
            role === 'design' || role === 'illustration' || role === 'other')
        : [];
    return roles.length ? roles : ['other'];
}

function responseClaimStatus(value: unknown): PublicNamecardResponse['claimStatus'] {
    return value === 'claimed' || value === 'pending' ? value : 'unclaimed';
}

function responseViewerClaimState(value: unknown): FudabaCardClaimState | null {
    return value === 'pending' || value === 'approving' || value === 'approved' ||
        value === 'rejected' || value === 'cancelled'
        ? value
        : null;
}

function responseClaimerName(value: unknown): string | null {
    if (typeof value !== 'string') return null;
    const name = value.trim();
    return name ? name : null;
}

export function toPublicNamecardResponse(
    row: NamecardRow,
    viewerAccountId: string | null = null,
    pages?: readonly CardPageView[]
): PublicNamecardResponse {
    const response = {
        id: responseId(row.id),
        cardId:
            typeof row.cardId === 'string' && row.cardId
                ? row.cardId
                : String(responseId(row.id)),
        cardNumber: responseId(row.card_number ?? row.id),
        revision: responseRevision(row.revision ?? 0),
        producerName: responseOptionalString(row.producer_name),
        producerReading: responseOptionalString(row.producer_reading),
        groupName: responseOptionalString(row.group_name),
        madeOn: responseOptionalString(row.made_on),
        isOriginal: responseBoolean(row.is_original),
        madeWithAi: responseBoolean(row.made_with_ai),
        bio: responseOptionalString(row.bio),
        tradeNote: responseOptionalString(row.trade_note),
        exchangeMode: responseExchangeMode(row.exchange_mode),
        accent: responseOptionalString(row.accent),
        seriesCodes: responseStringList(row.series_codes),
        credits: responseCredits(row.credits),
        tags: responseTags(row.tags),
        canEdit:
            typeof row.owner_account_id === 'string' &&
            row.owner_account_id === viewerAccountId,
        hasOwner: typeof row.owner_account_id === 'string',
        seriesCode: responseSeriesCode(row.series_code),
        isGroupCard: row.is_group_card === true,
        favoriteCharacters: responseFavoriteCharacters(row.favorite_characters),
        claimStatus: responseClaimStatus(row.claim_status),
        supplementPending: row.supplement_pending === true,
        viewerClaimState: responseViewerClaimState(row.viewer_claim_state),
        // 页数只在真的读到页面行时给出（同 `pages` 的出现条件），
        // 与后台 `toAdminNamecardResponse` 的「正 + 中间 + 反」是同一个数。
        ...(pages && pages.length > 0
            ? { pages: [...pages], pageCount: pages.length }
            : {}),
        status: responseString(row.status, 'status'),
        created_at: responseTimestamp(row.created_at)
    };
    return Object.assign(response, {
        claimerName: responseClaimerName(row.claimer_name),
        claimerUid:
            typeof row.claimer_uid === 'number' ||
            typeof row.claimer_uid === 'string'
                ? Number(row.claimer_uid)
                : null
    });
}


type NamecardDiffSideResponse = AdminNamecardDiffResponse['live'];

function diffSide(side: NamecardDiffSide): NamecardDiffSideResponse {
    return {
        producerName: side.producerName,
        producerReading: side.producerReading,
        groupName: side.groupName,
        isGroupCard: side.isGroupCard === true,
        madeOn: side.madeOn,
        // Legacy rows carry empty strings; the diff contract speaks `null` for "not filled in".
        bio: side.bio?.trim() ? side.bio : null,
        tradeNote: side.tradeNote?.trim() ? side.tradeNote : null,
        isOriginal: side.isOriginal,
        madeWithAi: side.madeWithAi,
        visible: side.visible,
        exchangeMode: side.exchangeMode,
        seriesCodes: side.seriesCodes,
        credits: responseCredits(side.credits),
        favoriteCharacters: responseFavoriteCharacters(
            side.favoriteCharacters.map((character) => ({
                character_id: character.character_id,
                agency_code: character.agency_code,
                name_cn: character.name_cn,
                display_order: character.display_order
            }))
        ),
    };
}

export function toAdminNamecardDiffResponse(
    record: NamecardDiffRecord
): AdminNamecardDiffResponse {
    return {
        id: record.id,
        status: record.status,
        publicationStatus: record.publicationStatus,
        reviewStatus: record.reviewStatus,
        revision: record.revision,
        ownerAccountId: record.ownerAccountId,
        ownerUid: record.ownerUid,
        ownerDisplayName: record.ownerDisplayName,
        lockReason: record.lockReason,
        reviewReason: record.reviewReason,
        live: diffSide(record.live),
        pending: record.pending ? diffSide(record.pending) : null,
        tags: responseTags(record.tags)
    };
}

export function toAdminNamecardResponse(
    row: NamecardRow,
    pages?: readonly CardPageView[]
): AdminNamecardResponse {
    return {
        ...(pages && pages.length > 0 ? { pages: [...pages] } : {}),
        id: responseId(row.id),
        status: responseString(row.status, 'status'),
        revision: responseRevision(row.revision),
        producerReading: responseOptionalString(row.producer_reading),
        producerName: responseOptionalString(row.producer_name),
        origin: responseOptionalString(row.origin) ?? 'legacy',
        ownerAccountId: responseOptionalString(row.owner_account_id),
        ownerUid: responseOptionalUid(row.ownerUid),
        lockReason: responseOptionalString(row.lockReason),
        reviewStatus: responseReviewStatus(row.reviewStatus),
        reviewReason: responseOptionalString(row.reviewReason),
        pageCount: Math.max(pages?.length ?? 0, 1)
    };
}

function responseReviewStatus(
    value: unknown
): 'pending' | 'rejected' | 'locked' | null {
    return value === 'pending' || value === 'rejected' || value === 'locked'
        ? value
        : null;
}

function responseRevision(value: unknown): number {
    if (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0) return value;
    throw new Error('Namecard response has an invalid revision');
}
