import type { Context, Env } from "hono";
import type {
    IdolProfileLookupQuery,
    IdolProfileRegistryResponse,
} from "@imsweb/contracts/idol-profiles";
import type { ErrorResponse } from "@imsweb/contracts/common";
import {
    idolProfileCatalog,
    type IdolProfileServicesResolver,
} from "@/domains/content/idol-profiles/catalog-access";
import { validatedQuery } from "@/domains/content/idol-profiles/request-input";

export function createHandleGetIdolRegistry<E extends Env>(resolve: IdolProfileServicesResolver<E>) {
    return async (context: Context<E>): Promise<Response> => {
        const { key } = validatedQuery<IdolProfileLookupQuery, E>(context);
        const registry = await idolProfileCatalog(await resolve(context)).registry();
        context.header("Cache-Control", "public, max-age=60");
        const wanted = key?.trim();
        if (!wanted) {
            const payload: IdolProfileRegistryResponse = { profiles: registry };
            return context.json(payload);
        }
        const entry = registry.find((item) => item.key === wanted);
        if (!entry) {
            return context.json({ error: "Idol not found" } satisfies ErrorResponse, 404);
        }
        const payload: IdolProfileRegistryResponse = entry;
        return context.json(payload);
    };
}
