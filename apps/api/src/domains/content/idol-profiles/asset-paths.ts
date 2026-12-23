import type { IdolProfileAssetRecord } from "@/ports/repositories/idol-profiles";
import { idolProfilePath } from "@imsweb/contracts/paths";

export const IDOL_PROFILE_OBJECT_PREFIX = "idol-profiles/";

const CONTENT_TYPES: Record<string, string> = {
    ".css": "text/css; charset=utf-8",
    ".gif": "image/gif",
    ".html": "text/html; charset=utf-8",
    ".ico": "image/x-icon",
    ".jpeg": "image/jpeg",
    ".jpg": "image/jpeg",
    ".js": "text/javascript; charset=utf-8",
    ".mp3": "audio/mpeg",
    ".mp4": "video/mp4",
    ".ogg": "audio/ogg",
    ".otf": "font/otf",
    ".png": "image/png",
    ".svg": "image/svg+xml",
    ".ttf": "font/ttf",
    ".webm": "video/webm",
    ".webp": "image/webp",
    ".woff": "font/woff",
    ".woff2": "font/woff2",
};

/** 静态模板可直接透传的后缀；`.json` 明确禁用。 */
const WEB_SUFFIXES: ReadonlySet<string> = new Set([
    ".css", ".gif", ".html", ".ico", ".jpeg", ".jpg", ".js", ".mp3", ".mp4",
    ".ogg", ".otf", ".png", ".svg", ".ttf", ".webm", ".webp", ".woff", ".woff2",
]);

const IMAGE_SUFFIXES: ReadonlySet<string> = new Set([".gif", ".jpeg", ".jpg", ".png", ".svg", ".webp"]);

/** Hono 的 body 只接受 ArrayBuffer；按视图范围复制出独立缓冲区。 */
export function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
    return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

export function suffixOf(relativePath: string): string {
    const index = relativePath.lastIndexOf(".");
    return index < 0 ? "" : relativePath.slice(index).toLowerCase();
}

export function contentTypeFor(relativePath: string): string {
    return CONTENT_TYPES[suffixOf(relativePath)] ?? "application/octet-stream";
}

export function isWebAssetPath(relativePath: string): boolean {
    return WEB_SUFFIXES.has(suffixOf(relativePath));
}

export function isImageAssetPath(relativePath: string): boolean {
    return IMAGE_SUFFIXES.has(suffixOf(relativePath));
}

/**
 * 把路由通配参数规范为安全的相对路径：拒绝空段、`.`/`..`、反斜杠与控制字符。
 * 返回 null 表示路径不安全。
 */
export function safeRelativePath(raw: string): string | null {
    let decoded: string;
    try {
        decoded = decodeURIComponent(raw);
    } catch {
        return null;
    }
    if (!decoded) return null;
    if (/[\\\u0000-\u001f]/.test(decoded)) return null;
    const segments = decoded.split("/");
    if (segments.some((segment) => !segment || segment === "." || segment === "..")) {
        return null;
    }
    return segments.join("/");
}

/** 对象键 `idol-profiles/<rest>` -> 站内图片地址 `/idols/images/<rest>`。 */
export function publicImagePath(objectKey: string | null | undefined): string {
    if (!objectKey?.startsWith(IDOL_PROFILE_OBJECT_PREFIX)) return "";
    const rest = objectKey.slice(IDOL_PROFILE_OBJECT_PREFIX.length);
    return idolProfilePath(`/images/${rest}`);
}

/** 对象键 -> 物理存储键（`idol-profiles/` 前缀保留）。 */
export function storageKeyForImage(relativePath: string): string {
    return `${IDOL_PROFILE_OBJECT_PREFIX}${relativePath}`;
}

export function assetsOfType(
    assets: readonly IdolProfileAssetRecord[],
    assetType: string,
): IdolProfileAssetRecord[] {
    return assets
        .filter((asset) => asset.assetType === assetType)
        .sort((a, b) => a.sortOrder - b.sortOrder || a.assetKey.localeCompare(b.assetKey));
}

export function firstAssetPath(
    assets: readonly IdolProfileAssetRecord[],
    assetType: string,
): string {
    return publicImagePath(assetsOfType(assets, assetType)[0]?.objectKey);
}

export function assetPaths(
    assets: readonly IdolProfileAssetRecord[],
    assetType: string,
): string[] {
    return assetsOfType(assets, assetType).map((asset) => publicImagePath(asset.objectKey));
}
