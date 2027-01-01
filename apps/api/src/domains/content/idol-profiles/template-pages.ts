import { IDOL_PROFILE_PATH_PREFIX } from "@imsweb/contracts/paths";
import type { IdolProfileRuntimeConfig } from "@/ports/runtime-services";

const ARCHIVE_HTML_LINK = /((?:href|src)=")(\/(?:web\/|images\/))/g;
const ARCHIVE_HOME_HTML_LINK = /href="(\/\?tab=[^"]+)" data-archive-home-link/g;
const INFO_HOME_HTML_LINK = /href="\/" data-info-home-link/g;
const ARCHIVE_CSS_LINK = /(url\(["']?)(\/(?:web|images)\/)/g;

export const IDOL_PROFILE_HTML_CSP = [
    "default-src 'self'",
    "img-src 'self' data:",
    "style-src 'self' 'unsafe-inline'",
    "script-src 'self'",
    "font-src 'self' data:",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "frame-ancestors 'none'",
].join("; ");

function escapeAttribute(value: string): string {
    return value
        .replace(/&/g, "&amp;")
        .replace(/"/g, "&quot;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
}

/**
 * 重写 9 家个人介绍 HTML：静态路径加 `/idols` 前缀，首页链接指向 INFO_HOME_URL；
 * 关闭出站导航时首页链接保留但不可点击。
 */
export function rewriteProfileHtml(page: string, settings: IdolProfileRuntimeConfig): string {
    let output = page.replace(ARCHIVE_HTML_LINK, `$1${IDOL_PROFILE_PATH_PREFIX}$2`);
    output = output.replace(
        ARCHIVE_HOME_HTML_LINK,
        `href="${IDOL_PROFILE_PATH_PREFIX}$1" data-archive-home-link`,
    );
    output = output.replace(
        "<html ",
        `<html data-archive-prefix="${IDOL_PROFILE_PATH_PREFIX}" `,
    );
    if (settings.disableOutboundNavigation) {
        output = output.replace(
            INFO_HOME_HTML_LINK,
            'role="link" aria-disabled="true" data-info-home-link',
        );
        output = output.replace("<html ", "<html data-outbound-navigation-disabled ");
        output = output.replace(
            "</head>",
            '<style>a[aria-disabled="true"]{opacity:.55;cursor:not-allowed;transform:none}</style>\n</head>',
        );
    } else {
        output = output.replace(
            INFO_HOME_HTML_LINK,
            `href="${escapeAttribute(settings.infoHomeUrl)}" data-info-home-link`,
        );
    }
    if (settings.infoHomeUrl) {
        output = output.replace(
            "<html ",
            `<html data-info-home-url="${escapeAttribute(settings.infoHomeUrl)}" `,
        );
    }
    return output;
}

export function rewriteProfileCss(css: string): string {
    return css.replace(ARCHIVE_CSS_LINK, `$1${IDOL_PROFILE_PATH_PREFIX}$2`);
}

/** 找不到个人介绍时的兜底页（HTML 404）。 */
export function profileNotFoundHtml(
    requestedName: string,
    settings: IdolProfileRuntimeConfig,
): string {
    const homeAction =
        settings.disableOutboundNavigation || !settings.infoHomeUrl
            ? ""
            : `<div class="actions"><a class="btn" href="${escapeAttribute(settings.infoHomeUrl)}">返回资讯站</a></div>`;
    return (
        '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">' +
        '<meta name="viewport" content="width=device-width,initial-scale=1">' +
        "<title>未找到个人介绍</title>" +
        "<style>" +
        "body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;" +
        "font-family:system-ui,-apple-system,sans-serif;background:#f7f5f2;color:#232229}" +
        ".card{max-width:420px;width:100%;background:#fff;border:1px solid #e5e1da;" +
        "border-radius:14px;padding:28px 24px;box-shadow:0 8px 30px rgba(0,0,0,.06);text-align:center}" +
        "h1{margin:0 0 10px;font-size:20px}p{margin:0 0 20px;color:#5c5866;line-height:1.6}" +
        ".actions{display:flex;gap:10px;justify-content:center;flex-wrap:wrap}" +
        ".btn{display:inline-flex;align-items:center;padding:9px 16px;border-radius:8px;" +
        "text-decoration:none;font-size:14px;font-weight:600;background:#232229;color:#fff}" +
        "</style></head><body><main class=\"card\">" +
        "<h1>暂未找到个人介绍</h1>" +
        `<p>还没有「${escapeAttribute(requestedName)}」的个人介绍页，你可以返回资讯站继续浏览。</p>` +
        `${homeAction}` +
        "</main></body></html>"
    );
}

/** `/idols` 根路径在出站导航关闭时的说明页。 */
export function profileLandingHtml(): string {
    return (
        '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">' +
        '<meta name="viewport" content="width=device-width,initial-scale=1">' +
        "<title>偶像个人介绍</title>" +
        "<style>" +
        "body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;" +
        "font-family:system-ui,-apple-system,sans-serif;background:#f7f5f2;color:#232229}" +
        ".card{max-width:420px;width:100%;background:#fff;border:1px solid #e5e1da;" +
        "border-radius:14px;padding:28px 24px;box-shadow:0 8px 30px rgba(0,0,0,.06);text-align:center}" +
        "h1{margin:0 0 10px;font-size:20px}p{margin:0;color:#5c5866;line-height:1.6}" +
        "</style></head><body><main class=\"card\">" +
        "<h1>偶像个人介绍</h1>" +
        "<p>请从交流站剧情页或具体偶像介绍链接进入对应角色页面。</p>" +
        "</main></body></html>"
    );
}
