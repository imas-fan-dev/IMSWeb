import type { Context, Env } from "hono";
import type { IdolProfilePageParam } from "@imsweb/contracts/idol-profiles";
import {
    idolProfileSettings,
    type IdolProfileServicesResolver,
} from "@/domains/content/idol-profiles/catalog-access";
import { validatedParam } from "@/domains/content/idol-profiles/request-input";
import {
    IDOL_PROFILE_HTML_CSP,
    rewriteProfileHtml,
} from "@/domains/content/idol-profiles/template-pages";

/** `/idols/:page/idol` 与 `/idols/:page/idol.html`：读取静态模板并重写路径与首页链接。 */
export function createHandleServeProfilePage<E extends Env>(resolve: IdolProfileServicesResolver<E>) {
    return async (context: Context<E>): Promise<Response> => {
        const { page } = validatedParam<IdolProfilePageParam, E>(context);
        const services = await resolve(context);
        const file = await services.idolProfileTemplates?.read(`${page}/idol.html`);
        if (!file) return context.text("Not Found", 404);
        const html = rewriteProfileHtml(
            new TextDecoder().decode(file.body),
            idolProfileSettings(services),
        );
        return context.html(html, 200, {
            "Cache-Control": "no-cache",
            "Content-Security-Policy": IDOL_PROFILE_HTML_CSP,
        });
    };
}
