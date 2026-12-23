import type {
    IdolProfileAssetRecord,
    IdolProfileDetailRecord,
    IdolProfileExtraLinkRecord,
    IdolProfileFactRecord,
    IdolProfilePageRecord,
    IdolProfileRepository,
    IdolProfileTextRecord,
} from "@/ports/repositories/idol-profiles";
import type { IdolProfilePageCode } from "@imsweb/contracts/idol-profiles/runtime";
import type { ManagedSqlDatabase } from "@/infra/db/sql/database";
import { queryAll, queryOne } from "@/infra/db/sql/query";

interface PageRow {
    pageId: number;
    pageCode: IdolProfilePageCode;
    slug: string;
    officialId: number | null;
    nameRead: string | null;
    nameRomaji: string | null;
    cvCn: string | null;
    accentColor: string | null;
    profileColor: string | null;
    nameOutline: boolean;
    attribute: string | null;
    attributeCn: string | null;
    extraLinks: Array<{ link_type: string; label: string; url: string }> | null;
    extraData: Record<string, unknown> | null;
    sortOrder: number;
    characterProfileId: number;
    catalogCharacterId: number;
    projectCode: string;
    nameJa: string | null;
    nameCn: string;
    cvName: string | null;
    representativeColor: string | null;
    birthMonth: number | null;
    birthDay: number | null;
    profileUrl: string | null;
    category: string;
    storyProjectCode: string | null;
    storyName: string | null;
    unitStoryName: string | null;
}

type ChildRow<Record> = Record & { pageId: number };

// 剧情条目只取「可见且所属项目剧情开关开启」的条目；同一角色取第一个。
// SideM 组合归属直接走 catalog_group_members，不从素材路径猜测。
const PAGE_SELECT = `
SELECT pg.id AS "pageId", pg.page_code AS "pageCode", pg.slug, pg.official_id AS "officialId",
    pg.name_read AS "nameRead", pg.name_romaji AS "nameRomaji", pg.cv_cn AS "cvCn",
    pg.accent_color AS "accentColor", pg.profile_color AS "profileColor",
    pg.name_outline AS "nameOutline", pg.attribute, pg.attribute_cn AS "attributeCn",
    pg.extra_links AS "extraLinks", pg.extra_data AS "extraData", pg.sort_order AS "sortOrder",
    cp.id AS "characterProfileId", cp.character_id AS "catalogCharacterId",
    pr.code AS "projectCode", cp.name_ja AS "nameJa", cp.name_cn AS "nameCn",
    cp.cv_name AS "cvName", cp.representative_color AS "representativeColor",
    cp.birth_month AS "birthMonth", cp.birth_day AS "birthDay", cp.profile_url AS "profileUrl",
    cp.category,
    story.project_code AS "storyProjectCode", story.local_name_cn AS "storyName",
    unit.local_name_cn AS "unitStoryName"
FROM catalog_character_profile_pages pg
JOIN catalog_character_project_profiles cp ON cp.id = pg.character_profile_id
JOIN projects pr ON pr.id = cp.project_id
LEFT JOIN LATERAL (
    SELECT sp.code AS project_code, we.local_name_cn
    FROM wiki_entries we
    JOIN projects sp ON sp.id = we.project_id
    JOIN wiki_project_settings ws ON ws.project_id = we.project_id AND ws.is_enabled
    WHERE we.character_profile_id = cp.id AND we.deleted_at IS NULL AND we.is_visible
    ORDER BY we.display_order, we.id
    LIMIT 1
) story ON TRUE
LEFT JOIN LATERAL (
    SELECT we.local_name_cn
    FROM catalog_group_members gm
    JOIN catalog_group_project_profiles gpp
        ON gpp.group_id = gm.group_id AND gpp.project_id = cp.project_id
    JOIN wiki_entries we
        ON we.group_profile_id = gpp.id AND we.project_id = gpp.project_id
    JOIN wiki_project_settings ws ON ws.project_id = we.project_id AND ws.is_enabled
    WHERE gm.character_id = cp.character_id AND we.deleted_at IS NULL AND we.is_visible
    ORDER BY gm.display_order, gm.group_id, we.id
    LIMIT 1
) unit ON TRUE
`;

// 修订指纹：页面、角色档案、剧情条目、组合归属、剧情开关或扩展子表的任何变化都会改变它。
// 只读聚合，不依赖 archive_meta。
const REVISION_SQL = `
SELECT md5(concat_ws('|',
    (SELECT coalesce(string_agg(id || ':' || revision || ':' || updated_at::text, ',' ORDER BY id), '')
        FROM catalog_character_profile_pages),
    (SELECT coalesce(string_agg(id || ':' || revision || ':' || updated_at::text, ',' ORDER BY id), '')
        FROM catalog_character_project_profiles),
    (SELECT coalesce(string_agg(id || ':' || project_id || ':' || coalesce(character_profile_id, 0) || ':'
        || coalesce(group_profile_id, 0) || ':' || local_name_cn || ':' || is_visible || ':'
        || coalesce(deleted_at::text, ''), ',' ORDER BY id), '')
        FROM wiki_entries),
    (SELECT coalesce(string_agg(group_id || ':' || project_id || ':' || revision, ',' ORDER BY group_id, project_id), '')
        FROM catalog_group_project_profiles),
    (SELECT count(*) || ':' || coalesce(max(group_id), 0) FROM catalog_group_members),
    (SELECT count(*) || ':' || coalesce(max(id), 0) FROM catalog_character_profile_facts),
    (SELECT count(*) || ':' || coalesce(max(id), 0) FROM catalog_character_profile_texts),
    (SELECT count(*) || ':' || coalesce(max(id), 0) FROM catalog_character_profile_assets),
    (SELECT coalesce(string_agg(ws.project_id || ':' || ws.is_enabled, ',' ORDER BY ws.project_id), '')
        FROM wiki_project_settings ws)
)) AS revision
`;

function pageFrom(row: PageRow): IdolProfilePageRecord {
    const extraLinks: IdolProfileExtraLinkRecord[] = (row.extraLinks ?? []).map((link) => ({
        linkType: link.link_type,
        label: link.label,
        url: link.url,
    }));
    return {
        pageId: row.pageId,
        pageCode: row.pageCode,
        slug: row.slug,
        officialId: row.officialId,
        nameRead: row.nameRead,
        nameRomaji: row.nameRomaji,
        cvCn: row.cvCn,
        accentColor: row.accentColor,
        profileColor: row.profileColor,
        nameOutline: row.nameOutline,
        attribute: row.attribute,
        attributeCn: row.attributeCn,
        extraLinks,
        extraData: row.extraData ?? {},
        sortOrder: row.sortOrder,
        characterProfileId: row.characterProfileId,
        catalogCharacterId: row.catalogCharacterId,
        projectCode: row.projectCode,
        nameJa: row.nameJa,
        nameCn: row.nameCn,
        cvName: row.cvName,
        representativeColor: row.representativeColor,
        birthMonth: row.birthMonth,
        birthDay: row.birthDay,
        profileUrl: row.profileUrl,
        category: row.category,
        storyProjectCode: row.storyProjectCode,
        storyName: row.storyName,
        unitStoryName: row.unitStoryName,
    };
}

function groupByPage<Child extends { pageId: number }>(rows: readonly Child[]): Map<number, Child[]> {
    const grouped = new Map<number, Child[]>();
    for (const row of rows) {
        const bucket = grouped.get(row.pageId);
        if (bucket) bucket.push(row);
        else grouped.set(row.pageId, [row]);
    }
    return grouped;
}

function withChildren(
    page: IdolProfilePageRecord,
    children: {
        facts?: IdolProfileFactRecord[];
        texts?: IdolProfileTextRecord[];
        assets?: IdolProfileAssetRecord[];
    },
): IdolProfileDetailRecord {
    return {
        ...page,
        facts: children.facts ?? [],
        texts: children.texts ?? [],
        assets: children.assets ?? [],
    };
}

/** catalog_character_profile_* 扩展表的只读 SQL 实现。 */
export class SqlCatalogCharacterProfileRepository implements IdolProfileRepository {
    constructor(private readonly database: ManagedSqlDatabase) {}

    async findRevision(): Promise<string> {
        const row = await queryOne<{ revision: string }>(this.database, REVISION_SQL);
        return row?.revision ?? "";
    }

    async listPages(): Promise<IdolProfileDetailRecord[]> {
        const [pages, facts, texts, assets] = await Promise.all([
            queryAll<PageRow>(
                this.database,
                `${PAGE_SELECT} WHERE pg.is_visible ORDER BY pg.page_code, pg.sort_order, pg.slug`,
            ),
            queryAll<ChildRow<IdolProfileFactRecord>>(
                this.database,
                `SELECT f.page_id AS "pageId", f.field_key AS "fieldKey", f.sort_order AS "sortOrder",
                    f.value_ja AS "valueJa", f.value_cn AS "valueCn"
                 FROM catalog_character_profile_facts f
                 JOIN catalog_character_profile_pages pg ON pg.id = f.page_id
                 WHERE pg.is_visible
                 ORDER BY f.page_id, f.sort_order, f.field_key`,
            ),
            queryAll<ChildRow<IdolProfileTextRecord>>(
                this.database,
                `SELECT t.page_id AS "pageId", t.text_type AS "textType", t.text_key AS "textKey",
                    t.sort_order AS "sortOrder", t.title_ja AS "titleJa", t.title_cn AS "titleCn",
                    t.body_ja AS "bodyJa", t.body_cn AS "bodyCn"
                 FROM catalog_character_profile_texts t
                 JOIN catalog_character_profile_pages pg ON pg.id = t.page_id
                 WHERE pg.is_visible
                 ORDER BY t.page_id, t.text_type, t.sort_order, t.text_key`,
            ),
            queryAll<ChildRow<IdolProfileAssetRecord>>(
                this.database,
                `SELECT a.page_id AS "pageId", a.asset_type AS "assetType", a.asset_key AS "assetKey",
                    a.sort_order AS "sortOrder", a.label_ja AS "labelJa", a.label_cn AS "labelCn",
                    a.object_key AS "objectKey"
                 FROM catalog_character_profile_assets a
                 JOIN catalog_character_profile_pages pg ON pg.id = a.page_id
                 WHERE pg.is_visible
                 ORDER BY a.page_id, a.asset_type, a.sort_order, a.asset_key`,
            ),
        ]);
        const factsByPage = groupByPage(facts);
        const textsByPage = groupByPage(texts);
        const assetsByPage = groupByPage(assets);
        return pages.map((row) => {
            const page = pageFrom(row);
            return withChildren(page, {
                facts: factsByPage.get(row.pageId),
                texts: textsByPage.get(row.pageId),
                assets: assetsByPage.get(row.pageId),
            });
        });
    }

    async findPage(
        pageCode: IdolProfilePageCode,
        slug: string,
    ): Promise<IdolProfileDetailRecord | null> {
        const row = await queryOne<PageRow>(
            this.database,
            `${PAGE_SELECT} WHERE pg.is_visible AND pg.page_code = ? AND pg.slug = ?`,
            [pageCode, slug],
        );
        if (!row) return null;
        const [facts, texts, assets] = await Promise.all([
            queryAll<IdolProfileFactRecord>(
                this.database,
                `SELECT field_key AS "fieldKey", sort_order AS "sortOrder",
                    value_ja AS "valueJa", value_cn AS "valueCn"
                 FROM catalog_character_profile_facts
                 WHERE page_id = ? ORDER BY sort_order, field_key`,
                [row.pageId],
            ),
            queryAll<IdolProfileTextRecord>(
                this.database,
                `SELECT text_type AS "textType", text_key AS "textKey", sort_order AS "sortOrder",
                    title_ja AS "titleJa", title_cn AS "titleCn",
                    body_ja AS "bodyJa", body_cn AS "bodyCn"
                 FROM catalog_character_profile_texts
                 WHERE page_id = ? ORDER BY text_type, sort_order, text_key`,
                [row.pageId],
            ),
            queryAll<IdolProfileAssetRecord>(
                this.database,
                `SELECT asset_type AS "assetType", asset_key AS "assetKey", sort_order AS "sortOrder",
                    label_ja AS "labelJa", label_cn AS "labelCn", object_key AS "objectKey"
                 FROM catalog_character_profile_assets
                 WHERE page_id = ? ORDER BY asset_type, sort_order, asset_key`,
                [row.pageId],
            ),
        ]);
        return withChildren(pageFrom(row), { facts, texts, assets });
    }
}
