import type { Context, Env } from "hono";
import { idolProfilePath } from "@imsweb/contracts/paths";
import type { IdolProfileServicesResolver } from "@/domains/content/idol-profiles/catalog-access";
import {
    contentTypeFor,
    isImageAssetPath,
    safeRelativePath,
    storageKeyForImage,
    toArrayBuffer,
} from "@/domains/content/idol-profiles/asset-paths";
import { remainderAfter } from "@/domains/content/idol-profiles/request-input";
import type { StoredObject } from "@/ports/object-storage";

const IMAGE_PREFIX = idolProfilePath("/images/");
const RASTER_SUFFIX = /\.(png|jpe?g)$/i;

/**
 * `/idols/images/*`：从主站对象存储读取 `idol-profiles/` 下的图片。
 * 图片已统一转成 WebP，资料里仍登记旧的 `.png/.jpg/.jpeg` 名，所以先取 WebP，
 * 省掉每张图一次落空的存储查询。
 */
export function createHandleServeProfileImage<E extends Env>(resolve: IdolProfileServicesResolver<E>) {
    return async (context: Context<E>): Promise<Response> => {
        const relative = safeRelativePath(remainderAfter(context, IMAGE_PREFIX));
        if (!relative) return context.text("Forbidden", 403);
        if (!isImageAssetPath(relative)) return context.text("Not Found", 404);
        const storage = (await resolve(context)).storage;
        if (!storage) return context.text("Not Found", 404);
        const candidates = RASTER_SUFFIX.test(relative)
            ? [`${relative}.webp`, relative.replace(RASTER_SUFFIX, ".webp"), relative]
            : [relative];
        for (const candidate of candidates) {
            const object = await storage.get(storageKeyForImage(candidate));
            if (object) return imageResponse(context, object, candidate);
        }
        return context.text("Not Found", 404);
    };
}

function imageResponse<E extends Env>(
    context: Context<E>,
    object: StoredObject,
    relative: string,
): Response {
    const etag = object.etag ? `"${object.etag.replace(/^"|"$/g, "")}"` : undefined;
    const headers: Record<string, string> = {
        "Content-Type": object.contentType || contentTypeFor(relative),
        "Cache-Control": "public, max-age=604800",
    };
    if (etag) {
        headers.ETag = etag;
        if (context.req.header("If-None-Match") === etag) {
            return context.body(null, 304, headers);
        }
    }
    return context.body(toArrayBuffer(object.body), 200, headers);
}
