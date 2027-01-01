import type { Context, Env } from "hono";
import type { IdolProfileLookupQuery } from "@imsweb/contracts/idol-profiles";
import {
    idolProfileCatalog,
    idolProfileSettings,
    type IdolProfileServicesResolver,
} from "@/domains/content/idol-profiles/catalog-access";
import { detailPath } from "@/domains/content/idol-profiles/detail-fields";
import { validatedQuery } from "@/domains/content/idol-profiles/request-input";
import { resolveProfileTarget } from "@/domains/content/idol-profiles/profile-lookup";
import {
    IDOL_PROFILE_HTML_CSP,
    profileNotFoundHtml,
} from "@/domains/content/idol-profiles/template-pages";

export function createHandleLookupProfile<E extends Env>(resolve: IdolProfileServicesResolver<E>) {
    return async (context: Context<E>): Promise<Response> => {
        const query = validatedQuery<IdolProfileLookupQuery, E>(context);
        const services = await resolve(context);
        const snapshot = await idolProfileCatalog(services).snapshot();
        const target = resolveProfileTarget(snapshot, query);
        if (target) {
            return context.redirect(detailPath(target.pageCode, target.slug), 302);
        }
        const requested = query.idol || query.key || query.catalog_id || "目标偶像";
        return context.html(
            profileNotFoundHtml(requested, idolProfileSettings(services)),
            404,
            {
                "Cache-Control": "no-store",
                "Content-Security-Policy": IDOL_PROFILE_HTML_CSP,
            },
        );
    };
}
