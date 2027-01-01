import type { Context, Env } from "hono";
import {
    idolProfileSettings,
    type IdolProfileServicesResolver,
} from "@/domains/content/idol-profiles/catalog-access";
import {
    IDOL_PROFILE_HTML_CSP,
    profileLandingHtml,
    rewriteProfileHtml,
} from "@/domains/content/idol-profiles/template-pages";

export function createHandleRedirectToHome<E extends Env>(resolve: IdolProfileServicesResolver<E>) {
    return async (context: Context<E>): Promise<Response> => {
        const services = await resolve(context);
        const settings = idolProfileSettings(services);
        const indexFile = await services.idolProfileTemplates?.read("index.html");
        if (indexFile) {
            const html = rewriteProfileHtml(
                new TextDecoder().decode(indexFile.body),
                settings,
            );
            return context.html(html, 200, {
                "Cache-Control": "no-cache",
                "Content-Security-Policy": IDOL_PROFILE_HTML_CSP,
            });
        }
        if (settings.disableOutboundNavigation || !settings.infoHomeUrl) {
            return context.html(profileLandingHtml(), 200, {
                "Cache-Control": "no-store",
                "Content-Security-Policy": IDOL_PROFILE_HTML_CSP,
            });
        }
        return context.redirect(settings.infoHomeUrl, 302);
    };
}
