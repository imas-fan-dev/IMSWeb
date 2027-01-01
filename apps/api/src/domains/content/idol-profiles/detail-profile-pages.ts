import type {
    IdolProfileCgDetail,
    IdolProfileGkDetail,
    IdolProfileHome765Detail,
    IdolProfileMlDetail,
    IdolProfileScDetail,
    IdolProfileSdmDetail,
    IdolProfileVaDetail,
} from "@imsweb/contracts/idol-profiles";
import type {
    IdolProfileDetailRecord,
} from "@/ports/repositories/idol-profiles";
import type { IdolProfileRuntimeConfig } from "@/ports/runtime-services";
import {
    assetPaths,
    assetsOfType,
    firstAssetPath,
    publicImagePath,
} from "@/domains/content/idol-profiles/asset-paths";
import {
    detailLinkFields,
    detailPath,
    displayNameCn,
    flatFields,
    labelledFieldValues,
    numberOf,
    storyUrlFor,
    textOf,
    textsOf,
} from "@/domains/content/idol-profiles/detail-fields";
import { IDOL_PROFILE_TAB_BY_PAGE } from "@/domains/content/idol-profiles/page-catalog";
import {
    extraStoryLinks,
} from "@/domains/content/idol-profiles/story-links";
import {
    sameCharacterPage,
    type IdolProfileSnapshot,
} from "@/domains/content/idol-profiles/index-projection";

type Settings = IdolProfileRuntimeConfig;
type Detail = IdolProfileDetailRecord;

interface IdolRowFields {
    franchise_id: string;
    idol_id: string;
    sort_order: number;
    official_id: number | null;
    name: string;
    name_cn: string | null;
    name_read: string | null;
    name_romaji: string | null;
    cv: string | null;
    cv_cn: string | null;
    color: string | null;
    accent_color: string | null;
    profile_color: string | null;
    name_outline: number;
    category: string | null;
    category_cn: string | null;
}

/** 企划 idol 表的整行字段（契约 idolRowShape）。 */
function idolRow(record: Detail): IdolRowFields {
    return {
        franchise_id: IDOL_PROFILE_TAB_BY_PAGE[record.pageCode],
        idol_id: record.slug,
        sort_order: record.sortOrder,
        official_id: record.officialId,
        name: record.nameJa ?? record.nameCn,
        name_cn: displayNameCn(record),
        name_read: record.nameRead,
        name_romaji: record.nameRomaji,
        cv: record.cvName,
        cv_cn: record.cvCn,
        color: record.representativeColor,
        accent_color: record.accentColor,
        profile_color: record.profileColor,
        name_outline: record.nameOutline ? 1 : 0,
        category: record.attribute,
        category_cn: record.attributeCn,
    };
}

function indexedAssets(record: Detail, type: string): Array<{ index: string; path: string }> {
    return assetsOfType(record.assets, type).map((asset) => ({
        index: asset.assetKey,
        path: publicImagePath(asset.objectKey),
    }));
}

/** 6 家原有企划（cg / sc / sdm / gk / va）与 ml 的 `<key>_cn` 文本段。 */
function textPair(record: Detail, type: string): { ja: string; cn: string } {
    return textOf(record, type);
}

export function cgDetail(record: Detail, settings: Settings): IdolProfileCgDetail {
    const catchphrase = textPair(record, "catchphrase");
    const introduction = textPair(record, "introduction");
    return {
        idol_id: record.slug,
        idol_number: record.sortOrder,
        name_jpn: record.nameJa ?? record.nameCn,
        name_read: record.nameRead,
        name_cn: displayNameCn(record),
        cv: record.cvName,
        cv_cn: record.cvCn,
        type: record.attribute,
        theme_color: record.representativeColor,
        accent_color: record.accentColor,
        ...flatFields(record, record.facts, { plain: false }),
        catch_text: catchphrase.ja,
        catch_text_cn: catchphrase.cn,
        about: introduction.ja,
        about_cn: introduction.cn,
        image_thumb: firstAssetPath(record.assets, "thumb"),
        image_main: firstAssetPath(record.assets, "main"),
        image_full: firstAssetPath(record.assets, "full"),
        image_sd: firstAssetPath(record.assets, "sd"),
        image_3d: firstAssetPath(record.assets, "3d"),
        image_sign: firstAssetPath(record.assets, "sign"),
        image_cards: assetPaths(record.assets, "card"),
        moegirl_url: record.profileUrl ?? "",
        extra_story_links: extraStoryLinks(settings.storyDetailBaseUrl, record.pageCode, record.slug),
        ...detailLinkFields(settings, record),
    };
}

/** ml 页面（百万现场）；765 本家页面复用这里的字段并覆盖自己的部分。 */
export function mlDetail(
    record: Detail,
    settings: Settings,
    snapshot: IdolProfileSnapshot,
): IdolProfileMlDetail {
    const copytext = textPair(record, "copytext");
    const serif = textPair(record, "serif");
    const counterpart765 = sameCharacterPage(snapshot, record, "765");
    const comic = firstAssetPath(record.assets, "comic");
    return {
        idol_id: record.slug,
        idol_number: record.sortOrder,
        attribute: record.attribute,
        name_jpn: record.nameJa ?? record.nameCn,
        name_read: record.nameRead,
        name_romaji: record.nameRomaji,
        name_cn: displayNameCn(record),
        cv: record.cvName,
        cv_cn: record.cvCn,
        color: record.representativeColor ?? record.profileColor ?? "",
        ...flatFields(record, record.facts, { plain: false }),
        copytext: copytext.ja,
        copytext_cn: copytext.cn,
        serif: serif.ja,
        serif_cn: serif.cn,
        image_main: firstAssetPath(record.assets, "main"),
        image_cards: assetPaths(record.assets, "card"),
        image_comic: comic,
        has_comic: comic !== "",
        profile: labelledFieldValues("ml", record, record.facts).map((item) => ({
            key: item.label.cn,
            val: item.value.jp,
            val_cn: item.value.cn,
        })),
        moegirl_url: record.profileUrl ?? "",
        home_profile_url: counterpart765 ? detailPath("765", counterpart765.slug) : "",
        ...detailLinkFields(settings, record, {
            homeStoryUrl: counterpart765 ? storyUrlFor(settings, counterpart765) : "",
        }),
    };
}

/**
 * 765 本家页面：字段来自同一角色的 ml 页面（765 页本身只存配色、编号、小人台词与素材），
 * 链接与配色使用 765 页自己的值。
 */
export function home765Detail(
    record: Detail,
    settings: Settings,
    snapshot: IdolProfileSnapshot,
): IdolProfileHome765Detail {
    const mlRecord = sameCharacterPage(snapshot, record, "ml");
    const source = mlRecord ?? record;
    const homeStory = storyUrlFor(settings, record);
    const mlStory = mlRecord ? storyUrlFor(settings, mlRecord) : "";
    return {
        ...mlDetail(source, settings, snapshot),
        idol_id: record.slug,
        color_765: record.profileColor ?? record.representativeColor ?? "",
        number_765: numberOf(record.extraData.number_765, record.sortOrder),
        ml_detail_url: mlRecord ? detailPath("ml", mlRecord.slug) : "",
        chibi_lines: textsOf(record, "chibi_line").map((text) => ({
            jp: text.bodyJa ?? null,
            cn: text.bodyCn ?? null,
        })),
        home_profile_url: detailPath("765", record.slug),
        ...detailLinkFields(settings, record, { homeStoryUrl: homeStory }),
        story_url: mlStory || homeStory,
    };
}

export function scDetail(record: Detail, settings: Settings): IdolProfileScDetail {
    const catchphrase = textPair(record, "catchphrase");
    const introduction = textPair(record, "introduction");
    return {
        ...idolRow(record),
        name_jp: record.nameJa ?? record.nameCn,
        cv_jp: record.cvName,
        idol_color: record.representativeColor,
        official_sign_image: firstAssetPath(record.assets, "official_sign"),
        official_main_images: indexedAssets(record, "official_main"),
        official_main_pc_images: indexedAssets(record, "official_main_pc"),
        official_bg_images: indexedAssets(record, "official_bg"),
        official_cards: assetsOfType(record.assets, "official_card").map((asset) => ({
            index: asset.assetKey,
            path: publicImagePath(asset.objectKey),
            label: asset.labelJa ?? "",
            label_cn: asset.labelCn ?? "",
        })),
        extra: {},
        ...flatFields(record, record.facts, { plain: false }),
        catchphrase: catchphrase.ja,
        catchphrase_cn: catchphrase.cn,
        introduction: introduction.ja,
        introduction_cn: introduction.cn,
        moegirl_url: record.profileUrl ?? "",
        ...detailLinkFields(settings, record),
    };
}

export function gkDetail(record: Detail, settings: Settings): IdolProfileGkDetail {
    const description = textPair(record, "description");
    return {
        id: record.slug,
        sort_order: record.sortOrder,
        color: record.representativeColor ?? record.profileColor ?? "",
        name: record.nameJa ?? record.nameCn,
        name_cn: displayNameCn(record),
        eng: record.nameRomaji,
        cv: record.cvName,
        cv_cn: record.cvCn,
        thumb_path: firstAssetPath(record.assets, "thumb"),
        bg_path: firstAssetPath(record.assets, "background"),
        default_path: firstAssetPath(record.assets, "default"),
        text: { jp: description.ja || null, cn: description.cn || null },
        line: textsOf(record, "line").map((text) => ({
            jp: text.bodyJa ?? null,
            cn: text.bodyCn ?? null,
        })),
        profile: labelledFieldValues("gk", record, record.facts).map((item) => ({
            label: item.label.cn,
            value: item.value.cn || null,
            value_jp: item.value.jp || null,
        })),
        moegirl_url: record.profileUrl ?? "",
        ...detailLinkFields(settings, record),
    };
}

export function sdmDetail(record: Detail, settings: Settings): IdolProfileSdmDetail {
    const catchphrase = textPair(record, "catchphrase");
    const introduction = textPair(record, "introduction");
    return {
        ...idolRow(record),
        idol_type: record.attribute,
        idol_type_cn: record.attributeCn,
        yomigana: record.nameRead,
        image_up: firstAssetPath(record.assets, "up"),
        image_mobile: firstAssetPath(record.assets, "mobile"),
        image_full: firstAssetPath(record.assets, "full"),
        image_thumb: firstAssetPath(record.assets, "thumb"),
        image_name: firstAssetPath(record.assets, "name"),
        extra: {},
        ...flatFields(record, record.facts, { plain: false }),
        catchphrase: catchphrase.ja,
        catchphrase_cn: catchphrase.cn,
        introduction: introduction.ja,
        introduction_cn: introduction.cn,
        moegirl_url: record.profileUrl ?? "",
        ...detailLinkFields(settings, record),
    };
}

function linkUrl(record: Detail, linkType: string): string {
    return record.extraLinks.find((link) => link.linkType === linkType)?.url ?? "";
}

export function vaDetail(record: Detail, settings: Settings): IdolProfileVaDetail {
    const catchphrase = textPair(record, "catchphrase");
    const introduction = textPair(record, "introduction");
    const thumbs = new Map(
        assetsOfType(record.assets, "costume_thumb").map((asset) => [asset.assetKey, asset.objectKey]),
    );
    const mapTexts = (type: string) =>
        textsOf(record, type).map((text) => ({
            idol_id: record.slug,
            sort_order: text.sortOrder,
            label: text.titleJa,
            label_cn: text.titleCn,
            value: text.bodyJa,
            value_cn: text.bodyCn,
        }));
    return {
        ...idolRow(record),
        theme_color: record.representativeColor,
        ...flatFields(record, record.facts, { plain: true }),
        catchphrase: catchphrase.ja,
        catchphrase_cn: catchphrase.cn,
        introduction: introduction.ja,
        introduction_cn: introduction.cn,
        profile_background: firstAssetPath(record.assets, "background"),
        x_url: linkUrl(record, "x"),
        youtube_url: linkUrl(record, "youtube"),
        moegirl_url: record.profileUrl ?? "",
        costumes: assetsOfType(record.assets, "costume").map((asset) => ({
            idol_id: record.slug,
            sort_order: asset.sortOrder,
            costume_id: asset.assetKey,
            label: asset.labelJa,
            label_cn: asset.labelCn,
            image_path: publicImagePath(asset.objectKey),
            thumb_path: publicImagePath(thumbs.get(asset.assetKey)),
        })),
        hashtags: mapTexts("hashtag"),
        self_reviews: mapTexts("self_review"),
        statements: textsOf(record, "statement").map((text) => ({
            idol_id: record.slug,
            sort_order: text.sortOrder,
            statement_id: text.textKey,
            title: text.titleJa,
            title_cn: text.titleCn,
            body: text.bodyJa,
            body_cn: text.bodyCn,
        })),
        // vα-liv 无可见剧情页：story_url 固定为空（见 storyUrlFor）。
        ...detailLinkFields(settings, record),
    };
}
