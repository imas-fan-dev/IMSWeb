import type { IdolProfilePageCode } from "@imsweb/contracts/idol-profiles/runtime";
import type { IdolProfileDetailRecord } from "@/ports/repositories/idol-profiles";
import type { IdolProfileRuntimeConfig } from "@/ports/runtime-services";
import {
    IDOL_PROFILE_EXCERPT_TYPES,
    IDOL_PROFILE_TAB_BY_PAGE,
    IDOL_PROFILE_TAB_DISPLAY,
    IDOL_PROFILE_THUMB_PRIORITY,
} from "@/domains/content/idol-profiles/page-catalog";
import {
    firstAssetPath,
} from "@/domains/content/idol-profiles/asset-paths";
import {
    detailLinkFields,
    detailPath,
    displayNameCn,
    excerptCn,
    storyUrlFor,
} from "@/domains/content/idol-profiles/detail-fields";
import { extraStoryLinks } from "@/domains/content/idol-profiles/story-links";
import { idolProfilePath } from "@imsweb/contracts/paths";

export interface IdolProfileStoryLink {
    label: string;
    url: string;
}

export interface IdolProfileIndexItem {
    franchise_id: string;
    idol_id: string;
    name: string;
    name_cn: string | null;
    name_read: string | null;
    name_romaji: string | null;
    cv: string | null;
    cv_cn: string | null;
    color: string;
    group_label: string;
    category_cn: string | null;
    birthday: string;
    birth_month: number | null;
    birth_day: number | null;
    avatar_url: string;
    thumb: string;
    excerpt_cn: string;
    detail_url: string;
    story_url: string;
    home_story_url: string;
    extra_story_links: IdolProfileStoryLink[];
    key: string;
    project_code: string;
    catalog_id: number | null;
    namecard_url: string;
}

export interface IdolProfileFranchise {
    franchise_id: string;
    sort_order: number;
    name: string;
    name_cn: string;
    short_name: string;
    color: string;
    detail_path: string;
}

export interface IdolProfileIndexPayload {
    info_home_url: string;
    story_base_url: string;
    franchises: IdolProfileFranchise[];
    idols: IdolProfileIndexItem[];
}

export interface IdolProfileRegistryEntry {
    key: string;
    page: IdolProfilePageCode;
    idol_id: string;
    name: string;
    name_cn: string | null;
    project_code: string;
    detail_url: string;
    story_url: string;
    home_story_url: string;
    extra_story_links: IdolProfileStoryLink[];
    info_home_url: string;
    catalog_id: number | null;
    namecard_url: string;
}

/** 一次修订下的只读快照：索引、登记与跨页查找表。 */
export interface IdolProfileSnapshot {
    records: IdolProfileDetailRecord[];
    index: IdolProfileIndexPayload;
    registry: IdolProfileRegistryEntry[];
    byKey: Map<string, IdolProfileDetailRecord>;
    /** 同一角色（catalog_character_id）在各企划的页面。 */
    byCharacter: Map<number, IdolProfileDetailRecord[]>;
}

const TAB_ORDER = ["765", "cg", "ml", "sc", "sdm", "gk", "va", "961"];

const TAB_FRANCHISE_ORDER = new Map(TAB_ORDER.map((tab, index) => [tab, index]));

export function tabOf(page: IdolProfilePageCode): string {
    return IDOL_PROFILE_TAB_BY_PAGE[page];
}

/** 企划内排序：876 DS 排在 vα-liv 之后，其余按页面顺序。 */
function sortKey(record: IdolProfileDetailRecord): [number, number, number, string] {
    const tabRank = TAB_FRANCHISE_ORDER.get(tabOf(record.pageCode)) ?? TAB_ORDER.length;
    const secondary = record.pageCode === "876" ? 1 : 0;
    return [tabRank, secondary, record.sortOrder, record.slug];
}

function compareRecords(a: IdolProfileDetailRecord, b: IdolProfileDetailRecord): number {
    const left = sortKey(a);
    const right = sortKey(b);
    for (let index = 0; index < left.length; index += 1) {
        if (left[index] < right[index]) return -1;
        if (left[index] > right[index]) return 1;
    }
    return 0;
}

/** 列表颜色：765 / 876 / 961 使用页面主题色，其余使用主库代表色。 */
function listColor(record: IdolProfileDetailRecord): string {
    const pageColor = ["765", "876", "961"].includes(record.pageCode)
        ? record.profileColor ?? record.representativeColor
        : record.representativeColor ?? record.accentColor ?? record.profileColor;
    return pageColor ?? "";
}

function groupLabelOf(record: IdolProfileDetailRecord): string {
    if (record.pageCode === "sdm" || record.pageCode === "sc") {
        return record.unitStoryName ?? record.attributeCn ?? record.attribute ?? "";
    }
    if (record.pageCode === "cg") {
        return record.attribute ?? record.attributeCn ?? "";
    }
    if (record.pageCode === "876" || record.pageCode === "961") {
        return record.attributeCn ?? record.attribute ?? "";
    }
    const tabLabel = IDOL_PROFILE_TAB_DISPLAY[tabOf(record.pageCode)]?.groupLabel;
    return tabLabel || record.attributeCn || record.attribute || record.category;
}

function birthdayLabelOf(month: number | null, day: number | null): string {
    if (!month || !day) return "";
    return `${month}月${day}日`;
}

function avatarUrlOf(record: IdolProfileDetailRecord): string {
    const tab = tabOf(record.pageCode);
    if (tab === "sdm") return "";
    return idolProfilePath(`/images/common/hd-avatars/${tab}/${record.slug}.webp`);
}

function indexItemFor(
    record: IdolProfileDetailRecord,
    settings: IdolProfileRuntimeConfig,
    counterpart765: IdolProfileDetailRecord | undefined,
): IdolProfileIndexItem {
    const homeStoryUrl =
        record.pageCode === "ml" && counterpart765 ? storyUrlFor(settings, counterpart765) : "";
    const links = detailLinkFields(settings, record, { homeStoryUrl });
    const groupLabel = groupLabelOf(record);
    return {
        franchise_id: tabOf(record.pageCode),
        idol_id: record.slug,
        name: record.nameJa ?? record.nameCn,
        name_cn: displayNameCn(record),
        name_read: record.nameRead,
        name_romaji: record.nameRomaji,
        cv: record.cvName,
        cv_cn: record.cvCn,
        color: listColor(record),
        group_label: groupLabel,
        category_cn: record.attributeCn ?? (groupLabel || null),
        birthday: birthdayLabelOf(record.birthMonth, record.birthDay),
        birth_month: record.birthMonth,
        birth_day: record.birthDay,
        avatar_url: avatarUrlOf(record),
        thumb: thumbOf(record),
        excerpt_cn: excerptCn(record.texts, IDOL_PROFILE_EXCERPT_TYPES[record.pageCode]),
        detail_url: detailPath(record.pageCode, record.slug),
        story_url: links.story_url,
        home_story_url: links.home_story_url,
        extra_story_links: extraStoryLinks(settings.storyDetailBaseUrl, record.pageCode, record.slug),
        key: links.key,
        project_code: links.project_code,
        catalog_id: links.catalog_id,
        namecard_url: links.namecard_url,
    };
}

function thumbOf(record: IdolProfileDetailRecord): string {
    for (const type of IDOL_PROFILE_THUMB_PRIORITY[record.pageCode]) {
        const path = firstAssetPath(record.assets, type);
        if (path) return path;
    }
    return "";
}

function franchisesPayload(): IdolProfileFranchise[] {
    return [...TAB_ORDER]
        .map((tab) => ({ tab, display: IDOL_PROFILE_TAB_DISPLAY[tab] }))
        .sort((a, b) => {
            const rank = (position: string) => (position === "first" ? 0 : position === "last" ? 2 : 1);
            return rank(a.display.position) - rank(b.display.position) || a.display.sortOrder - b.display.sortOrder;
        })
        .map(({ tab, display }) => ({
            franchise_id: tab,
            sort_order: display.sortOrder,
            name: display.name,
            name_cn: display.nameCn,
            short_name: display.shortName,
            color: display.color,
            detail_path: idolProfilePath(`/${tab}/idol?id={idol_id}`),
        }));
}

export function sameCharacterPage(
    snapshot: Pick<IdolProfileSnapshot, "byCharacter" | "byKey">,
    record: IdolProfileDetailRecord,
    page: IdolProfilePageCode,
): IdolProfileDetailRecord | undefined {
    const byChar = snapshot.byCharacter
        .get(record.catalogCharacterId)
        ?.find((item) => item.pageCode === page);
    if (byChar) return byChar;
    // 765 与 ml 的部分主库记录拥有独立 character_id，此时回退到 extra_data.ml_slug / 同 slug 关联。
    if (record.pageCode === "765" && page === "ml") {
        const mlSlug =
            typeof record.extraData.ml_slug === "string" && record.extraData.ml_slug
                ? record.extraData.ml_slug
                : record.slug;
        return snapshot.byKey.get(`ml:${mlSlug}`);
    }
    if (record.pageCode === "ml" && page === "765") {
        return snapshot.byKey.get(`765:${record.slug}`);
    }
    return undefined;
}

export function buildSnapshot(
    records: readonly IdolProfileDetailRecord[],
    settings: IdolProfileRuntimeConfig,
): IdolProfileSnapshot {
    const ordered = [...records].sort(compareRecords);
    const byKey = new Map<string, IdolProfileDetailRecord>();
    const byCharacter = new Map<number, IdolProfileDetailRecord[]>();
    for (const record of ordered) {
        byKey.set(profileKeyOf(record), record);
        const bucket = byCharacter.get(record.catalogCharacterId);
        if (bucket) bucket.push(record);
        else byCharacter.set(record.catalogCharacterId, [record]);
    }
    const snapshot: Pick<IdolProfileSnapshot, "byCharacter" | "byKey"> = { byCharacter, byKey };
    const items = ordered.map((record) => {
        const counterpart =
            record.pageCode === "ml" ? sameCharacterPage(snapshot, record, "765") : undefined;
        return { record, item: indexItemFor(record, settings, counterpart) };
    });
    const registry: IdolProfileRegistryEntry[] = items.map(({ record, item }) => ({
        key: item.key,
        page: record.pageCode,
        idol_id: item.idol_id,
        name: item.name,
        name_cn: item.name_cn,
        project_code: item.project_code,
        detail_url: item.detail_url,
        story_url: item.story_url,
        home_story_url: item.home_story_url,
        extra_story_links: item.extra_story_links,
        info_home_url: settings.infoHomeUrl,
        catalog_id: item.catalog_id,
        namecard_url: item.namecard_url,
    }));
    return {
        records: ordered,
        index: {
            info_home_url: settings.infoHomeUrl,
            story_base_url: settings.storyDetailBaseUrl,
            franchises: franchisesPayload(),
            idols: items.map(({ item }) => item),
        },
        registry,
        byKey,
        byCharacter,
    };
}

function profileKeyOf(record: IdolProfileDetailRecord): string {
    return `${record.pageCode}:${record.slug}`;
}
