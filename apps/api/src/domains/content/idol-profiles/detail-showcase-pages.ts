import type {
    IdolProfileDs876Detail,
    IdolProfileDs961Detail,
} from "@imsweb/contracts/idol-profiles";
import type { IdolProfileDetailRecord } from "@/ports/repositories/idol-profiles";
import type { IdolProfileRuntimeConfig } from "@/ports/runtime-services";
import {
    assetsOfType,
    publicImagePath,
} from "@/domains/content/idol-profiles/asset-paths";
import {
    birthTuple,
    detailLinkFields,
    displayNameCn,
    labelledFieldValues,
    numberOf,
    recordOf,
    stringOf,
    textOf,
} from "@/domains/content/idol-profiles/detail-fields";
import { extraStoryLinks } from "@/domains/content/idol-profiles/story-links";

type Detail = IdolProfileDetailRecord;

function localized(value: unknown): { jp: string; cn: string } {
    const record = recordOf(value);
    return { jp: stringOf(record.jp), cn: stringOf(record.cn) };
}

function arrayOf(value: unknown): unknown[] {
    return Array.isArray(value) ? value : [];
}

/** 876 DS（data.js 结构）：`later` 为 SideM 转职区块，来自 extra_data。 */
export function dsDetail(record: Detail, settings: IdolProfileRuntimeConfig): IdolProfileDs876Detail {
    const appeal = textOf(record, "catchphrase");
    const quote = textOf(record, "introduction");
    const extra = record.extraData;
    const later = recordOf(extra.later);
    const laterPresent = Object.keys(later).length > 0;
    return {
        idol_id: record.slug as IdolProfileDs876Detail["idol_id"],
        order: record.sortOrder,
        name: { jp: record.nameJa ?? record.nameCn, cn: displayNameCn(record) },
        read: record.nameRead ?? "",
        romaji: record.nameRomaji ?? "",
        cv: { jp: record.cvName ?? "", cn: record.cvCn ?? "" },
        color: record.profileColor ?? record.representativeColor ?? "",
        appeal: { jp: appeal.ja, cn: appeal.cn },
        quote: { jp: quote.ja, cn: quote.cn },
        profile: labelledFieldValues("876", record, record.facts),
        birthday: birthTuple(record) ?? [1, 1],
        top_screen: publicImagePath(stringOf(extra.top_screen_object_key)),
        shots: numberOf(extra.shots, 0),
        blog_url:
            stringOf(extra.blog_url) ||
            (record.slug === "eri" ? "https://ds.idolmaster.top/" : ""),
        moegirl_url: record.profileUrl ?? "",
        later: laterPresent
            ? {
                sdm_id: stringOf(later.sdm_slug),
                images: arrayOf(later.image_object_keys).map((key) =>
                    publicImagePath(stringOf(key)),
                ),
                quote: {
                    jp: stringOf(later.quote_ja),
                    cn: stringOf(later.quote_cn),
                },
            }
            : null,
        ...detailLinkFields(settings, record),
    };
}

/** 961 星耀季节：出场年表、所属与官方主视觉来自 extra_data 与 visual 素材。 */
export function ds961Detail(record: Detail, settings: IdolProfileRuntimeConfig): IdolProfileDs961Detail {
    const quote = textOf(record, "catchphrase");
    const intro = textOf(record, "introduction");
    const extra = record.extraData;
    const visual = assetsOfType(record.assets, "visual")[0];
    const hasIntro = intro.ja !== "" || intro.cn !== "";
    return {
        idol_id: record.slug as IdolProfileDs961Detail["idol_id"],
        order: record.sortOrder,
        name: { jp: record.nameJa ?? record.nameCn, cn: displayNameCn(record) },
        read: record.nameRead ?? "",
        romaji: record.nameRomaji ?? "",
        birthday: birthTuple(record),
        appearances: arrayOf(extra.appearances).map((item) => {
            const appearance = recordOf(item);
            return {
                year: stringOf(appearance.year),
                title: localized(appearance.title),
                note: localized(appearance.note),
            };
        }),
        cv: { jp: record.cvName ?? "", cn: record.cvCn ?? "" },
        color: record.profileColor ?? record.representativeColor ?? "",
        unit: stringOf(extra.unit),
        affiliation: extra.affiliation === "starlit" ? "starlit" : "961",
        quote: { jp: quote.ja, cn: quote.cn },
        intro: hasIntro ? { jp: intro.ja, cn: intro.cn } : null,
        profile: labelledFieldValues("961", record, record.facts),
        moegirl_url: record.profileUrl ?? "",
        visual: {
            src: publicImagePath(visual?.objectKey),
            jp: visual?.labelJa ?? "",
            cn: visual?.labelCn ?? "",
        },
        extra_story_links: extraStoryLinks(
            settings.storyDetailBaseUrl,
            record.pageCode,
            record.slug,
        ),
        ...detailLinkFields(settings, record),
    };
}
