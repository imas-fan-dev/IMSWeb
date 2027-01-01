import type { Context, Env } from "hono";
import { idolProfilePath } from "@imsweb/contracts/paths";
import {
    idolProfileSettings,
    type IdolProfileServicesResolver,
} from "@/domains/content/idol-profiles/catalog-access";
import {
    contentTypeFor,
    isWebAssetPath,
    safeRelativePath,
    suffixOf,
    toArrayBuffer,
} from "@/domains/content/idol-profiles/asset-paths";
import { remainderAfter } from "@/domains/content/idol-profiles/request-input";
import {
    IDOL_PROFILE_HTML_CSP,
    rewriteProfileCss,
    rewriteProfileHtml,
} from "@/domains/content/idol-profiles/template-pages";

const WEB_PREFIX = idolProfilePath("/web/");

/** `/idols/web/*`：静态模板资源。路径穿越返回 403；不在白名单（含 `.json`）返回 404。 */
export function createHandleServeWebAsset<E extends Env>(resolve: IdolProfileServicesResolver<E>) {
    return async (context: Context<E>): Promise<Response> => {
        const relative = safeRelativePath(remainderAfter(context, WEB_PREFIX));
        if (!relative) return context.text("Forbidden", 403);
        if (!isWebAssetPath(relative)) return context.text("Not Found", 404);
        const services = await resolve(context);
        const file = await services.idolProfileTemplates?.read(relative);
        if (!file) return context.text("Not Found", 404);
        const suffix = suffixOf(relative);
        const headers = {
            "Content-Type": contentTypeFor(relative),
            "Cache-Control": suffix === ".css" || suffix === ".js" || suffix === ".html"
                ? "no-cache"
                : "public, max-age=604800",
        };
        if (suffix === ".html") {
            const html = rewriteProfileHtml(new TextDecoder().decode(file.body), idolProfileSettings(services));
            return context.body(new TextEncoder().encode(html).buffer as ArrayBuffer, 200, {
                ...headers,
                "Content-Security-Policy": IDOL_PROFILE_HTML_CSP,
            });
        }
        if (suffix === ".css") {
            const css = rewriteProfileCss(new TextDecoder().decode(file.body));
            return context.body(new TextEncoder().encode(css).buffer as ArrayBuffer, 200, headers);
        }
        return context.body(toArrayBuffer(file.body), 200, headers);
    };
}
