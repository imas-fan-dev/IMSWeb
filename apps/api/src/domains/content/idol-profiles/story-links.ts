import type { IdolProfilePageCode } from "@imsweb/contracts/idol-profiles/runtime";
import {
    IDOL_PROFILE_AGENCY_ALIASES,
    IDOL_PROFILE_EXTRA_STORY_PAGES,
    IDOL_PROFILE_LOOKUP_ALIASES,
    IDOL_PROFILE_OFFICIAL_CN_NAMES,
} from "@/domains/content/idol-profiles/page-catalog";

/** 剧情站单页地址：`<base>?agency=<项目代码>&idol=<显示名>`。 */
export function storyDetailUrl(
    baseUrl: string,
    projectCode: string,
    name: string,
    options: { compact: boolean } = { compact: true },
): string {
    const displayName = options.compact ? name.replace(/\s+/g, "") : name.trim();
    if (!projectCode || !displayName) return "";
    return `${baseUrl}?agency=${encodeURIComponent(projectCode)}&idol=${encodeURIComponent(displayName)}`;
}

/** 额外剧情页按钮（带可选卡片锚点）。 */
export function extraStoryLinks(
    baseUrl: string,
    page: IdolProfilePageCode,
    slug: string,
): Array<{ label: string; url: string }> {
    return (IDOL_PROFILE_EXTRA_STORY_PAGES[`${page}:${slug}`] ?? []).flatMap((item) => {
        const url = storyDetailUrl(baseUrl, item.projectCode, item.name);
        if (!url) return [];
        return [{
            label: item.label,
            url: item.cardId ? `${url}#story-card-${item.cardId}` : url,
        }];
    });
}

/** 展示名官译覆盖（只用于 name_cn 展示）。 */
export function officialDisplayName(page: IdolProfilePageCode, slug: string, nameCn: string): string {
    return IDOL_PROFILE_OFFICIAL_CN_NAMES[`${page}:${slug}`] ?? nameCn;
}

export function lookupAliases(page: IdolProfilePageCode, slug: string): readonly string[] {
    return IDOL_PROFILE_LOOKUP_ALIASES[`${page}:${slug}`] ?? [];
}

/** 比较用规范化：NFKC、统一中点、去空白、大小写不敏感。 */
export function comparableName(value: string | null | undefined): string {
    if (!value) return "";
    return value
        .normalize("NFKC")
        .replace(/[・･·•]/g, "·")
        .replace(/\s+/g, "")
        .toLowerCase();
}

/** 去掉括号后缀（如 `秋月凉（DS）` -> `秋月凉`），用于 /profile 的宽松比较。 */
export function baseName(value: string): string {
    return value.replace(/[（(][^（）()]*[）)]\s*$/u, "").trim();
}

export function canonicalAgency(value: string): string {
    const key = value.trim().normalize("NFKC").toLowerCase();
    return IDOL_PROFILE_AGENCY_ALIASES[key] ?? IDOL_PROFILE_AGENCY_ALIASES[value.trim()] ?? "";
}
