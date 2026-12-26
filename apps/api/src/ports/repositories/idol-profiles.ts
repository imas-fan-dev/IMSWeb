import type {
    IdolProfilePageCode,
} from "@imsweb/contracts/idol-profiles/runtime";

/** 主库 catalog 角色档案与个人介绍扩展表的一行（不含子表）。 */
export interface IdolProfilePageRecord {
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
    extraLinks: IdolProfileExtraLinkRecord[];
    extraData: Record<string, unknown>;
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
    /** 该角色在可见剧情站中的主页面所属项目代码与显示名（无可见剧情页时为 null）。 */
    storyProjectCode: string | null;
    storyName: string | null;
    /** SideM 组合归属的可见剧情页（按 display_order 取第一个）。 */
    unitStoryName: string | null;
}

export interface IdolProfileExtraLinkRecord {
    linkType: string;
    label: string;
    url: string;
}

export interface IdolProfileFactRecord {
    fieldKey: string;
    sortOrder: number;
    valueJa: string | null;
    valueCn: string | null;
}

export interface IdolProfileTextRecord {
    textType: string;
    textKey: string;
    sortOrder: number;
    titleJa: string | null;
    titleCn: string | null;
    bodyJa: string | null;
    bodyCn: string | null;
}

export interface IdolProfileAssetRecord {
    assetType: string;
    assetKey: string;
    sortOrder: number;
    labelJa: string | null;
    labelCn: string | null;
    objectKey: string;
}

export interface IdolProfileDetailRecord extends IdolProfilePageRecord {
    facts: IdolProfileFactRecord[];
    texts: IdolProfileTextRecord[];
    assets: IdolProfileAssetRecord[];
}

/**
 * 偶像个人介绍的只读仓储。
 *
 * 只包含可见页面（`catalog_character_profile_pages.is_visible`）；story 字段
 * 来自主库 `wiki_entries`（且所属项目剧情开关开启），SideM 组合归属来自
 * `catalog_group_members` + `catalog_group_project_profiles`。
 */
export interface IdolProfileRepository {
    /** 轻量修订指纹：页面、角色档案、剧情条目、组合归属或扩展子表任一变化即改变。 */
    findRevision(): Promise<string>;
    /** 全部可见页面（含子表），按企划与页面顺序返回。 */
    listPages(): Promise<IdolProfileDetailRecord[]>;
    findPage(
        pageCode: IdolProfilePageCode,
        slug: string,
    ): Promise<IdolProfileDetailRecord | null>;
}
