import type { Context, Env } from "hono";
import type { RuntimeServices, IdolProfileRuntimeConfig } from "@/ports/runtime-services";
import type { IdolProfileRepository } from "@/ports/repositories/idol-profiles";
import {
    createRevisionCatalog,
    type IdolProfileCatalog,
} from "@/domains/content/idol-profiles/revision-catalog";

export type IdolProfileServicesResolver<E extends Env> = (
    context: Context<E>,
) => RuntimeServices | Promise<RuntimeServices>;

export const DEFAULT_IDOL_PROFILE_SETTINGS: IdolProfileRuntimeConfig = {
    infoHomeUrl: "/",
    storyDetailBaseUrl: "/story",
    disableOutboundNavigation: false,
    namecardWallUrlTemplate: "",
};

export function idolProfileSettings(services: RuntimeServices): IdolProfileRuntimeConfig {
    return { ...DEFAULT_IDOL_PROFILE_SETTINGS, ...services.config?.idolProfile };
}

const catalogs = new WeakMap<IdolProfileRepository, IdolProfileCatalog>();

/** 每个仓储实例共享一个修订缓存，避免每个请求重建快照。 */
export function idolProfileCatalog(services: RuntimeServices): IdolProfileCatalog {
    const repository = services.idolProfiles;
    if (!repository) throw new Error("idolProfiles repository is unavailable");
    let catalog = catalogs.get(repository);
    if (!catalog) {
        catalog = createRevisionCatalog(repository, idolProfileSettings(services));
        catalogs.set(repository, catalog);
    }
    return catalog;
}
