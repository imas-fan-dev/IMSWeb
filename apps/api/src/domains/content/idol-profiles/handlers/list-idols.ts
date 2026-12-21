import type { Context, Env } from "hono";
import type { IdolProfileListResponse } from "@imsweb/contracts/idol-profiles";
import {
    idolProfileCatalog,
    type IdolProfileServicesResolver,
} from "@/domains/content/idol-profiles/catalog-access";

export function createHandleListIdols<E extends Env>(resolve: IdolProfileServicesResolver<E>) {
    return async (context: Context<E>): Promise<Response> => {
        const catalog = idolProfileCatalog(await resolve(context));
        context.header("Cache-Control", "public, max-age=60");
        const payload: IdolProfileListResponse = await catalog.index();
        return context.json(payload satisfies IdolProfileListResponse);
    };
}
