import type { IdolProfileDetailResponse } from "@imsweb/contracts/idol-profiles";
import type { IdolProfilePageCode } from "@imsweb/contracts/idol-profiles/runtime";
import type { IdolProfileDetailRecord } from "@/ports/repositories/idol-profiles";
import type { IdolProfileRuntimeConfig } from "@/ports/runtime-services";
import type { IdolProfileSnapshot } from "@/domains/content/idol-profiles/index-projection";
import {
    cgDetail,
    gkDetail,
    home765Detail,
    mlDetail,
    scDetail,
    sdmDetail,
    vaDetail,
} from "@/domains/content/idol-profiles/detail-profile-pages";
import { dsDetail, ds961Detail } from "@/domains/content/idol-profiles/detail-showcase-pages";

type DetailBuilder = (
    record: IdolProfileDetailRecord,
    settings: IdolProfileRuntimeConfig,
    snapshot: IdolProfileSnapshot,
) => IdolProfileDetailResponse;

const BUILDERS: Record<IdolProfilePageCode, DetailBuilder> = {
    cg: (record, settings) => cgDetail(record, settings),
    ml: (record, settings, snapshot) => mlDetail(record, settings, snapshot),
    "765": (record, settings, snapshot) => home765Detail(record, settings, snapshot),
    sc: (record, settings) => scDetail(record, settings),
    gk: (record, settings) => gkDetail(record, settings),
    sdm: (record, settings) => sdmDetail(record, settings),
    va: (record, settings) => vaDetail(record, settings),
    "876": (record, settings) => dsDetail(record, settings),
    "961": (record, settings) => ds961Detail(record, settings),
};

/** 旧站 `/765/api/idol` 等接口在缺省 id 时的默认角色。 */
export const DEFAULT_DETAIL_ID: Partial<Record<IdolProfilePageCode, string>> = {
    "765": "haruka",
    gk: "saki",
    sdm: "toma",
};

export function buildDetailPayload(
    record: IdolProfileDetailRecord,
    settings: IdolProfileRuntimeConfig,
    snapshot: IdolProfileSnapshot,
): IdolProfileDetailResponse {
    return BUILDERS[record.pageCode](record, settings, snapshot);
}
