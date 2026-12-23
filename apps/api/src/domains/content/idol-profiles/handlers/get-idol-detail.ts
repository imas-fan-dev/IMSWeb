import type { Env } from "hono";
import type {
    IdolProfileDetailQuery,
    IdolProfileDetailResponse,
    IdolProfilePageParam,
} from "@imsweb/contracts/idol-profiles";
import type { ErrorResponse } from "@imsweb/contracts/common";
import {
    idolProfileCatalog,
    type IdolProfileServicesResolver,
} from "@/domains/content/idol-profiles/catalog-access";
import { DEFAULT_DETAIL_ID } from "@/domains/content/idol-profiles/detail-projection";
import { validatedParam, validatedQuery } from "@/domains/content/idol-profiles/request-input";
import type { Context } from "hono";

export function createHandleGetIdolDetail<E extends Env>(resolve: IdolProfileServicesResolver<E>) {
    return async (context: Context<E>): Promise<Response> => {
        const { page } = validatedParam<IdolProfilePageParam, E>(context);
        const { id } = validatedQuery<IdolProfileDetailQuery, E>(context);
        const catalog = idolProfileCatalog(await resolve(context));
        const slug = (id ?? DEFAULT_DETAIL_ID[page] ?? "").trim();
        const detail: IdolProfileDetailResponse | null = slug ? await catalog.detail(page, slug) : null;
        if (!detail) {
            return context.json({ error: "Idol not found" } satisfies ErrorResponse, 404);
        }
        context.header("Cache-Control", "public, max-age=60");
        return context.json(detail satisfies IdolProfileDetailResponse);
    };
}
