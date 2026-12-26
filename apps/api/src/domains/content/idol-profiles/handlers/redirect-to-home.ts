import type { Context, Env } from "hono";
import {
    idolProfileSettings,
    type IdolProfileServicesResolver,
} from "@/domains/content/idol-profiles/catalog-access";
import {
    profileLandingHtml,
} from "@/domains/content/idol-profiles/template-pages";

export function createHandleRedirectToHome<E extends Env>(resolve: IdolProfileServicesResolver<E>) {
    return async (context: Context<E>): Promise<Response> => {
        const settings = idolProfileSettings(await resolve(context));
        if (settings.disableOutboundNavigation || !settings.infoHomeUrl) {
            return context.html(profileLandingHtml(), 200, { "Cache-Control": "no-store" });
        }
        return context.redirect(settings.infoHomeUrl, 302);
    };
}
