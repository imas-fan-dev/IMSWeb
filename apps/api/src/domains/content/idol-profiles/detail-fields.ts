import {
    IDOL_PROFILE_FIELD_DEFINITIONS,
    IDOL_PROFILE_FIELD_KEYS,
    type IdolProfileDisplayFieldKey,
    type IdolProfileFieldDefinition,
    type IdolProfilePageCode,
} from "@imsweb/contracts/idol-profiles/runtime";
import { idolProfilePath } from "@imsweb/contracts/paths";
import type { IdolProfileRuntimeConfig } from "@/ports/runtime-services";
import type {
    IdolProfileDetailRecord,
    IdolProfileFactRecord,
    IdolProfilePageRecord,
    IdolProfileTextRecord,
} from "@/ports/repositories/idol-profiles";
import {
    IDOL_PROFILE_PAGES_WITHOUT_STORY,
    IDOL_PROFILE_PROJECT_CODE_BY_PAGE,
    IDOL_PROFILE_SIDEM_PROJECT_CODE,
} from "@/domains/content/idol-profiles/page-catalog";
import {
    officialDisplayName,
    storyDetailUrl,
} from "@/domains/content/idol-profiles/story-links";

export type Settings = IdolProfileRuntimeConfig;

export interface DetailLinkFields {
    story_url: string;
    home_story_url: string;
    info_home_url: string;
    key: string;
    project_code: string;
    catalog_id: number | null;
    namecard_url: string;
}

export function profileKey(page: IdolProfilePageCode, slug: string): string {
    return `${page}:${slug}`;
}

export function detailPath(page: IdolProfilePageCode, slug: string): string {
    return idolProfilePath(`/${page}/idol?id=${encodeURIComponent(slug)}`);
}

/** 主库结构化生日派生的展示文本；缺失时返回 null。 */
export function birthdayText(record: IdolProfilePageRecord): {
    birthday: string;
    birthdayMonth: string;
} | null {
    const { birthMonth: month, birthDay: day } = record;
    if (month === null || day === null) return null;
    return { birthday: `${month}月${day}日`, birthdayMonth: `${month}` };
}

export function birthTuple(record: IdolProfilePageRecord): [number, number] | null {
    if (record.birthMonth === null || record.birthDay === null) return null;
    return [record.birthMonth, record.birthDay];
}

/**
 * 旧站扁平字段：每个语义键输出 `<key>` 与 `<key>_cn`；`plain` 模式只输出单一值
 * （中文优先），与 vα-liv 契约一致。生日与生日月由主库结构化字段派生。
 */
export type PlainFlatFields = Partial<Record<IdolProfileDisplayFieldKey, string | null>>;
export type BilingualFlatFields = Partial<
    Record<IdolProfileDisplayFieldKey | `${IdolProfileDisplayFieldKey}_cn`, string | null>
>;

export function flatFields(
    record: IdolProfilePageRecord,
    facts: readonly IdolProfileFactRecord[],
    options: { plain: true },
): PlainFlatFields;
export function flatFields(
    record: IdolProfilePageRecord,
    facts: readonly IdolProfileFactRecord[],
    options: { plain: false },
): BilingualFlatFields;
export function flatFields(
    record: IdolProfilePageRecord,
    facts: readonly IdolProfileFactRecord[],
    options: { plain: boolean },
): Record<string, string | null> {
    const output: Record<string, string | null> = {};
    const factByKey = new Map(facts.map((fact) => [fact.fieldKey, fact]));
    for (const key of IDOL_PROFILE_FIELD_KEYS) {
        const fact = factByKey.get(key);
        if (!fact) continue;
        if (options.plain) {
            output[key] = fact.valueCn ?? fact.valueJa ?? null;
        } else {
            output[key] = fact.valueJa ?? null;
            output[`${key}_cn`] = fact.valueCn ?? null;
        }
    }
    const derived = birthdayText(record);
    if (derived) {
        output.birthday = derived.birthday;
        output.birthday_month = derived.birthdayMonth;
        if (!options.plain) {
            output.birthday_cn = derived.birthday;
            output.birthday_month_cn = derived.birthdayMonth;
        }
    }
    return output;
}

export interface LabelledFieldValue {
    key: IdolProfileDisplayFieldKey;
    label: { jp: string; cn: string };
    value: { jp: string; cn: string };
}

/**
 * 按企划的字段定义顺序输出 `{ key, label, value }` 条目（876 / 961 等 data.js 结构）。
 * 没有入库且非生日派生的字段不输出。
 */
export function labelledFieldValues(
    page: IdolProfilePageCode,
    record: IdolProfilePageRecord,
    facts: readonly IdolProfileFactRecord[],
): LabelledFieldValue[] {
    const factByKey = new Map(facts.map((fact) => [fact.fieldKey, fact]));
    const derived = birthdayText(record);
    const items: LabelledFieldValue[] = [];
    for (const definition of sortedDefinitions(page)) {
        const label = { jp: definition.label, cn: definition.labelCn };
        if (definition.key === "birthday" || definition.key === "birthday_month") {
            if (!derived) continue;
            const value = definition.key === "birthday" ? derived.birthday : derived.birthdayMonth;
            items.push({ key: definition.key, label, value: { jp: value, cn: value } });
            continue;
        }
        const fact = factByKey.get(definition.key);
        if (!fact) continue;
        items.push({
            key: definition.key,
            label,
            value: { jp: fact.valueJa ?? "", cn: fact.valueCn ?? fact.valueJa ?? "" },
        });
    }
    return items;
}

function sortedDefinitions(page: IdolProfilePageCode): readonly IdolProfileFieldDefinition[] {
    return [...IDOL_PROFILE_FIELD_DEFINITIONS[page]].sort((a, b) => a.sortOrder - b.sortOrder);
}

export function namecardUrl(template: string, catalogId: number | null): string {
    if (!template || !catalogId || !template.includes("{catalog_id}")) return "";
    return template.replace("{catalog_id}", String(catalogId));
}

/** 出站剧情页：主库可见剧情条目；va 固定无剧情页；SideM 按组合单元进入。 */
export function storyUrlFor(settings: Settings, record: IdolProfilePageRecord): string {
    if (IDOL_PROFILE_PAGES_WITHOUT_STORY.has(record.pageCode)) return "";
    if (record.storyProjectCode && record.storyName) {
        return storyDetailUrl(settings.storyDetailBaseUrl, record.storyProjectCode, record.storyName);
    }
    if (record.pageCode === "sdm" && record.unitStoryName) {
        return storyDetailUrl(
            settings.storyDetailBaseUrl,
            IDOL_PROFILE_SIDEM_PROJECT_CODE,
            record.unitStoryName,
            { compact: false },
        );
    }
    return "";
}

export function detailLinkFields(
    settings: Settings,
    record: IdolProfilePageRecord,
    options: { homeStoryUrl?: string } = {},
): DetailLinkFields {
    return {
        story_url: storyUrlFor(settings, record),
        home_story_url: options.homeStoryUrl ?? "",
        info_home_url: settings.infoHomeUrl,
        key: profileKey(record.pageCode, record.slug),
        project_code: IDOL_PROFILE_PROJECT_CODE_BY_PAGE[record.pageCode],
        catalog_id: record.catalogCharacterId,
        namecard_url: namecardUrl(settings.namecardWallUrlTemplate, record.catalogCharacterId),
    };
}

/** 展示用中文名：仅在展示层应用官译覆盖（不改主库，也不影响出站）。 */
export function displayNameCn(record: IdolProfilePageRecord): string {
    return officialDisplayName(record.pageCode, record.slug, record.nameCn);
}

export function textOf(
    detail: IdolProfileDetailRecord,
    textType: string,
): { ja: string; cn: string } {
    const text = detail.texts.find((item) => item.textType === textType);
    return { ja: text?.bodyJa ?? "", cn: text?.bodyCn ?? "" };
}

export function textOrNull(
    detail: IdolProfileDetailRecord,
    textType: string,
): { ja: string | null; cn: string | null } {
    const text = detail.texts.find((item) => item.textType === textType);
    return { ja: text?.bodyJa ?? null, cn: text?.bodyCn ?? null };
}

/** 同类文本按 sort_order、text_key 排序后返回。 */
export function textsOf(
    detail: IdolProfileDetailRecord,
    textType: string,
): IdolProfileTextRecord[] {
    return detail.texts
        .filter((item) => item.textType === textType)
        .sort((a, b) => a.sortOrder - b.sortOrder || a.textKey.localeCompare(b.textKey));
}

/** 列表摘要：取第一个存在的文本类型的中文译文（无则日文），压缩空白。 */
export function excerptCn(
    texts: readonly IdolProfileTextRecord[],
    types: readonly string[],
): string {
    for (const type of types) {
        const text = texts.find((item) => item.textType === type);
        const value = (text?.bodyCn ?? text?.bodyJa ?? "").trim();
        if (value) return value.replace(/\s+/g, " ");
    }
    return "";
}

export function numberOf(value: unknown, fallback: number): number {
    return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

export function stringOf(value: unknown, fallback = ""): string {
    return typeof value === "string" ? value : fallback;
}

export function recordOf(value: unknown): Record<string, unknown> {
    return value && typeof value === "object" && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : {};
}
