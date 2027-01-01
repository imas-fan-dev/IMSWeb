import type { IdolProfilePageCode } from "@imsweb/contracts/idol-profiles/runtime";

/** 个人介绍的 tab（franchise）分组：876 Dearly Stars 归入 vα-liv tab，与旧站一致。 */
export const IDOL_PROFILE_TAB_BY_PAGE: Record<IdolProfilePageCode, string> = {
    cg: "cg",
    ml: "ml",
    sc: "sc",
    sdm: "sdm",
    gk: "gk",
    va: "va",
    "765": "765",
    "876": "va",
    "961": "961",
};

/** 站内剧情站使用的项目代码（用于 /profile 反查与 project_code 字段）。 */
export const IDOL_PROFILE_PROJECT_CODE_BY_PAGE: Record<IdolProfilePageCode, string> = {
    cg: "cg",
    ml: "ml",
    sc: "sc",
    sdm: "sidem",
    gk: "gk",
    va: "876",
    "765": "765",
    "876": "876",
    "961": "",
};

/**
 * 页面 agency 别名：`/profile?agency=` 可接受的剧情站项目代码或中文名，
 * 规范化后映射到的项目代码。
 */
export const IDOL_PROFILE_AGENCY_ALIASES: Record<string, string> = {
    "765": "765",
    "765pro": "765",
    "765as": "765",
    本家: "765",
    ml: "ml",
    百万现场: "ml",
    cg: "cg",
    灰姑娘女孩: "cg",
    sc: "sc",
    闪耀色彩: "sc",
    gk: "gk",
    学园偶像大师: "gk",
    sidem: "sidem",
    sdm: "sidem",
    "876": "876",
    "876pro": "876",
    "961": "961",
    "961pro": "961",
    va: "va",
    "vα-liv": "va",
};

/** 仅属于某页面、但没有主库剧情条目的额外 agency（如 vα-liv 无剧情站页面）。 */
export const IDOL_PROFILE_EXTRA_AGENCIES: Partial<Record<IdolProfilePageCode, readonly string[]>> = {
    va: ["va"],
};

/** 无可见剧情页的企划：story_url 固定为空字符串，不出站到剧情站。 */
export const IDOL_PROFILE_PAGES_WITHOUT_STORY: ReadonlySet<IdolProfilePageCode> = new Set(["va"]);

export interface IdolProfileTabDisplay {
    name: string;
    nameCn: string;
    shortName: string;
    color: string;
    groupLabel: string;
    sortOrder: number;
    /** 765 本家排在最前，961 排在最后。 */
    position: "first" | "middle" | "last";
}

/** tab 展示信息（替代旧 franchises / registry 中的静态元数据）。 */
export const IDOL_PROFILE_TAB_DISPLAY: Record<string, IdolProfileTabDisplay> = {
    "765": {
        name: "765プロダクション",
        nameCn: "765 本家",
        shortName: "765",
        color: "#e22b30",
        groupLabel: "765 ALLSTARS",
        sortOrder: 0,
        position: "first",
    },
    cg: {
        name: "Cinderella Girls",
        nameCn: "灰姑娘女孩",
        shortName: "CG",
        color: "#4c8ed9",
        groupLabel: "",
        sortOrder: 1,
        position: "middle",
    },
    ml: {
        name: "Million Live!",
        nameCn: "百万现场",
        shortName: "ML",
        color: "#f4a340",
        groupLabel: "",
        sortOrder: 2,
        position: "middle",
    },
    sc: {
        name: "Shiny Colors",
        nameCn: "闪耀色彩",
        shortName: "SC",
        color: "#78c9e8",
        groupLabel: "",
        sortOrder: 3,
        position: "middle",
    },
    sdm: {
        name: "SideM",
        nameCn: "SideM",
        shortName: "SideM",
        color: "#49a66f",
        groupLabel: "",
        sortOrder: 4,
        position: "middle",
    },
    gk: {
        name: "Gakuen Idolmaster",
        nameCn: "学园偶像大师",
        shortName: "学园",
        color: "#e74252",
        groupLabel: "",
        sortOrder: 5,
        position: "middle",
    },
    va: {
        name: "vα-liv",
        nameCn: "876 PRODUCTION",
        shortName: "876",
        color: "#b743d7",
        groupLabel: "vα-liv",
        sortOrder: 6,
        position: "middle",
    },
    "961": {
        name: "961プロダクション",
        nameCn: "961 · 星耀季节",
        shortName: "961",
        color: "#8a6a2c",
        groupLabel: "",
        sortOrder: 0,
        position: "last",
    },
};

/** 列表缩略图优先级：依次取第一个存在的素材类型。 */
export const IDOL_PROFILE_THUMB_PRIORITY: Record<IdolProfilePageCode, readonly string[]> = {
    cg: ["thumb", "main", "sd"],
    ml: ["main", "card"],
    "765": ["thumb", "portrait"],
    sc: ["official_main", "official_main_pc", "official_card"],
    sdm: ["thumb", "mobile", "up"],
    gk: ["thumb", "default"],
    va: ["costume_thumb", "costume"],
    "876": ["thumb", "portrait"],
    "961": ["thumb", "portrait"],
};

/** 列表摘要取文：依次取第一个存在的文本类型（中文译文）。 */
export const IDOL_PROFILE_EXCERPT_TYPES: Record<IdolProfilePageCode, readonly string[]> = {
    cg: ["introduction", "catchphrase"],
    ml: ["copytext", "serif"],
    "765": ["copytext", "serif"],
    sc: ["introduction", "catchphrase"],
    sdm: ["introduction", "catchphrase"],
    gk: ["description", "line"],
    va: ["introduction", "catchphrase"],
    "876": ["introduction", "catchphrase"],
    "961": ["introduction", "catchphrase"],
};

/**
 * 官译展示覆盖：只影响主库 `name_cn` 的展示（详情与列表），不改主库值，
 * 也不影响出站剧情链接（出站必须使用 wiki_entries 的有效显示名）。
 */
export const IDOL_PROFILE_OFFICIAL_CN_NAMES: Record<string, string> = {
    "gk:kotone": "藤田言音",
    "sc:luca": "斑鸠琉花",
};

/** 反查时额外接受的旧称 / 别名（只用于 /profile 解析，不用于出站）。 */
export const IDOL_PROFILE_LOOKUP_ALIASES: Record<string, readonly string[]> = {
    "gk:kotone": ["藤田琴音", "藤田言音"],
    "sc:luca": ["斑鸠路加", "斑鸠琉花"],
    "876:ryo": ["秋月凉（DS）"],
};

export interface IdolProfileExtraStoryPage {
    label: string;
    projectCode: string;
    name: string;
    cardId: number | null;
}

/**
 * 额外的剧情页按钮：键为 `<page>:<slug>`。这是领域内的静态联动表，
 * 与主库剧情条目无关（例如 MLTD 百万联动卡剧情页）。
 */
export const IDOL_PROFILE_EXTRA_STORY_PAGES: Record<string, readonly IdolProfileExtraStoryPage[]> = {
    "cg:shiki": [{ label: "百万联动卡剧情", projectCode: "ml", name: "346", cardId: 2913 }],
    "cg:frederica": [{ label: "百万联动卡剧情", projectCode: "ml", name: "346", cardId: 2912 }],
    "961:leon": [{ label: "百万卡剧情", projectCode: "ml", name: "玲音", cardId: null }],
    "961:shika": [{ label: "百万卡剧情", projectCode: "ml", name: "诗花", cardId: null }],
};

/** SideM 组合名的剧情页按单元进入；其余角色名去掉空白后用于 story 参数。 */
export const IDOL_PROFILE_SIDEM_PROJECT_CODE = "sidem";
