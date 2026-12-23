import type {
    IdolProfileDetailResponse,
    IdolProfileListResponse,
    IdolProfileRegistryEntry,
} from "@imsweb/contracts/idol-profiles";
import type { IdolProfilePageCode } from "@imsweb/contracts/idol-profiles/runtime";
import type { IdolProfileRepository } from "@/ports/repositories/idol-profiles";
import type { IdolProfileRuntimeConfig } from "@/ports/runtime-services";
import {
    buildSnapshot,
    type IdolProfileSnapshot,
} from "@/domains/content/idol-profiles/index-projection";
import { buildDetailPayload } from "@/domains/content/idol-profiles/detail-projection";

/** 修订指纹的最短复查间隔：间隔内复用上一次指纹，避免每个请求都查询数据库。 */
const REVISION_CHECK_INTERVAL_MS = 5_000;

export interface IdolProfileCatalog {
    index(): Promise<IdolProfileListResponse>;
    registry(): Promise<IdolProfileRegistryEntry[]>;
    snapshot(): Promise<IdolProfileSnapshot>;
    detail(
        page: IdolProfilePageCode,
        slug: string,
    ): Promise<IdolProfileDetailResponse | null>;
}

interface Generation {
    revision: string;
    snapshot: Promise<IdolProfileSnapshot>;
}

/**
 * 基于数据库修订指纹的快照缓存。修订变化即整体重建；失效只依赖 revision，
 * 不读取 archive_meta。加载失败时不缓存，下次请求重试。
 */
export function createRevisionCatalog(
    repository: IdolProfileRepository,
    settings: IdolProfileRuntimeConfig,
    now: () => number = Date.now,
): IdolProfileCatalog {
    let checked: { at: number; revision: string } | null = null;
    let generation: Generation | null = null;

    async function currentRevision(): Promise<string> {
        if (checked && now() - checked.at < REVISION_CHECK_INTERVAL_MS) {
            return checked.revision;
        }
        const revision = await repository.findRevision();
        checked = { at: now(), revision };
        return revision;
    }

    async function current(): Promise<Generation> {
        const revision = await currentRevision();
        if (generation && generation.revision === revision) return generation;
        const next: Generation = {
            revision,
            snapshot: repository
                .listPages()
                .then((records) => buildSnapshot(records, settings))
                .catch((error: unknown) => {
                    if (generation === next) generation = null;
                    throw error;
                }),
        };
        generation = next;
        return next;
    }

    async function snapshot(): Promise<IdolProfileSnapshot> {
        return (await current()).snapshot;
    }

    return {
        snapshot,
        async index() {
            return (await snapshot()).index;
        },
        async registry() {
            return (await snapshot()).registry;
        },
        async detail(page, slug) {
            const loaded = await snapshot();
            const record = loaded.byKey.get(`${page}:${slug}`);
            if (!record) return null;
            return buildDetailPayload(record, settings, loaded);
        },
    };
}
