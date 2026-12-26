import type { IdolProfileDetailRecord } from "@/ports/repositories/idol-profiles";
import type { IdolProfileSnapshot } from "@/domains/content/idol-profiles/index-projection";
import {
    IDOL_PROFILE_EXTRA_AGENCIES,
    IDOL_PROFILE_EXTRA_STORY_PAGES,
} from "@/domains/content/idol-profiles/page-catalog";
import {
    baseName,
    canonicalAgency,
    comparableName,
    lookupAliases,
} from "@/domains/content/idol-profiles/story-links";
import { displayNameCn } from "@/domains/content/idol-profiles/detail-fields";

export interface ProfileLookupQuery {
    agency?: string;
    idol?: string;
    key?: string;
    catalog_id?: string;
}

function agenciesOf(record: IdolProfileDetailRecord): Set<string> {
    const agencies = new Set<string>();
    const add = (value: string | null | undefined) => {
        const canonical = canonicalAgency(value ?? "");
        if (canonical) agencies.add(canonical);
    };
    add(record.projectCode);
    add(record.storyProjectCode);
    for (const agency of IDOL_PROFILE_EXTRA_AGENCIES[record.pageCode] ?? []) add(agency);
    for (const page of IDOL_PROFILE_EXTRA_STORY_PAGES[`${record.pageCode}:${record.slug}`] ?? []) {
        add(page.projectCode);
    }
    return agencies;
}

function namesOf(record: IdolProfileDetailRecord): Set<string> {
    const raw = [
        record.nameCn,
        displayNameCn(record),
        record.nameJa,
        record.storyName,
        ...lookupAliases(record.pageCode, record.slug),
    ];
    const names = new Set<string>();
    for (const value of raw) {
        if (!value) continue;
        names.add(comparableName(value));
        names.add(comparableName(baseName(value)));
    }
    names.delete("");
    return names;
}

/**
 * 反查 `/idols/profile` 的目标页面。所有匹配都基于主库外键与已出站的剧情身份
 * （agency + 名称），不做全表模糊猜名。
 */
export function resolveProfileTarget(
    snapshot: IdolProfileSnapshot,
    query: ProfileLookupQuery,
): IdolProfileDetailRecord | undefined {
    const key = query.key?.trim();
    if (key) return snapshot.byKey.get(key);
    const catalogId = query.catalog_id?.trim();
    if (catalogId) {
        const id = Number(catalogId);
        return snapshot.records.find((record) => record.catalogCharacterId === id);
    }
    const canonical = canonicalAgency(query.agency ?? "");
    const wanted = comparableName(query.idol);
    if (!canonical || !wanted) return undefined;
    const byName = snapshot.records.find(
        (record) => agenciesOf(record).has(canonical) && namesOf(record).has(wanted),
    );
    if (byName) return byName;
    if (canonical === "sidem") {
        // SideM 剧情页按组合单元进入：打开该单元的第一位成员。
        return snapshot.records.find(
            (record) =>
                record.pageCode === "sdm" &&
                comparableName(record.unitStoryName) === wanted,
        );
    }
    return undefined;
}
