import { registerCommunityContentRoutes } from '@/domains/content/community-content/routes';
import {
    apiPath,
    platformAuthPath,
    siteContentPath,
    wikiPath,
} from "@imsweb/contracts/paths";
import type { ErrorResponse } from '@imsweb/contracts/common';
import type {
    HealthLiveResponse,
    HealthReadySuccessResponse,
    HealthReadyUnavailableResponse
} from '@imsweb/contracts/system';
import type { WikiTestResponse } from '@imsweb/contracts/wiki';
import { Hono, type Context, type Next } from "hono";
import { cors } from "hono/cors";
import { requestId, type RequestIdVariables } from "hono/request-id";
import { secureHeaders } from "hono/secure-headers";
import { jsonBodyLimit } from "@/middleware/json-body-limit";
import {
    isDynamicBusinessRequest,
    requestRateLimit,
    validatedRequestPath,
} from "@/middleware/rate-limit";
import type {
    RuntimeServices,
    ResolveServices,
} from "@/ports/runtime-services";
import type { BackofficeJwtClaims, PlatformJwtClaims } from "@/ports/security";
import type { PlatformAccountWithProfile } from "@/ports/repositories";
import { requestCompletionLogger } from "@/middleware/request-observability";
import { isSensitiveRequestPath } from "@/middleware/static-path-policy";
import { registerAuditRoutes } from "@/domains/admin/audit/routes";
import { registerAdminAccountRoutes } from "@/domains/admin/admin-accounts/routes";
import { registerAdminPlatformUserRoutes } from "@/domains/admin/platform-users/routes";
import { registerAdminStationMessageRoutes } from "@/domains/admin/station-messages/routes";
import { registerAdminNamecardCharacterRoutes } from "@/domains/admin/namecard-characters/routes";
import { registerAdminNamecardUnitRoutes } from "@/domains/admin/namecard-units/routes";
import { registerAdminNamecardTagRoutes } from "@/domains/admin/namecard-tags/routes";
import { registerAdminCatalogRoutes } from "@/domains/admin/catalog/routes";
import { registerAboutRoutes } from "@/domains/content/about/routes";
import { registerPolicyRoutes } from "@/domains/content/policy/routes";
import { registerBackofficeAuthRoutes } from "@/domains/admin/backoffice-auth/routes";
import { registerBrandAssetRoutes } from "@/domains/content/brand-assets/routes";
import { registerChronicleRoutes } from "@/domains/content/chronicle/routes";
import { registerEditorialRoutes } from "@/domains/content/editorial/routes";
import { registerEventRoutes } from "@/domains/content/events/routes";
import { registerFudabaRoutes } from "@/domains/community/fudaba/routes";
import { registerInformationRoutes } from "@/domains/content/information/routes";
import { registerHomepageLinkRoutes } from "@/domains/content/homepage-links/routes";
import { registerBirthdayRoutes } from '@/domains/content/birthdays/routes';
import { registerKomaRoutes } from "@/domains/content/koma/routes";
import { registerLiveScheduleRoutes } from "@/domains/content/live-schedule/routes";
import { registerMediaRoutes } from "@/domains/delivery/media/routes";
import { registerNamecardRoutes } from "@/domains/community/namecards/routes";
import { handleExchangeSharePage } from "@/domains/community/namecards/exchange/handlers/share-page-html";
import { registerNewsRoutes } from "@/domains/content/news/routes";
import { registerProducerMapRoutes } from "@/domains/content/producer-map/routes";
import { registerPlatformAccountSecurityRoutes } from "@/domains/identity/platform-account-security/routes";
import { registerPlatformAuthRoutes } from "@/domains/identity/platform-auth/routes";
import { registerPlatformProfileRoutes } from "@/domains/identity/platform-profile/routes";
import { registerSiteRoutes } from "@/domains/delivery/site/routes";
import { registerSitePackageRoutes } from "@/domains/delivery/site-packages/routes";
import { registerWikiRoutes } from "@/domains/content/wiki/routes";
import { registerIdolProfileRoutes } from "@/domains/content/idol-profiles/routes";

export interface AppEnvironment {
    Bindings: object;
    Variables: RequestIdVariables & {
        services: RuntimeServices;
        backofficeUser?: BackofficeJwtClaims;
        backofficeAuthSource?: "authorization" | "cookie" | "legacy-cookie";
        platformUser?: PlatformJwtClaims;
        platformSessionExpiresAt?: number;
        platformAccount?: PlatformAccountWithProfile;
        platformAuthSource?: "authorization" | "cookie";
    };
}

export type ImsHonoApp = Hono<AppEnvironment>;

function allowedCorsOrigin(origin: string): string | null {
    try {
        const parsed = new URL(origin);
        const localHost = ["127.0.0.1", "::1", "localhost"].includes(
            parsed.hostname,
        );
        if (localHost && ["http:", "https:"].includes(parsed.protocol)) {
            return origin;
        }
        // The packaged mobile client. Tauri serves the bundle from a custom
        // scheme on Apple platforms and from tauri.localhost elsewhere; neither
        // shape matches the loopback rule above.
        //
        // No credentials are granted to these origins: the app authenticates
        // with a Bearer token, so cookies never need to cross the boundary.
        const tauriScheme =
            parsed.protocol === "tauri:" && parsed.hostname === "localhost";
        const tauriHost =
            parsed.hostname === "tauri.localhost" &&
            ["http:", "https:"].includes(parsed.protocol);
        return tauriScheme || tauriHost ? origin : null;
    } catch {
        return null;
    }
}

export interface CreateHonoAppOptions {
    requestLogging?: boolean;
}

export async function handleSensitiveRequestPath(
    c: Context<AppEnvironment>,
    next: Next,
): Promise<Response | void> {
    let rawPath: string;
    try {
        rawPath = new URL(c.req.raw.url).pathname;
    } catch {
        return c.text("Forbidden", 403);
    }
    if (isSensitiveRequestPath(rawPath)) {
        return c.text("Forbidden", 403);
    }
    await next();
}

export async function handleApplicationNotFound(c: Context<AppEnvironment>): Promise<Response> {
    const assets = c.get("services").staticAssets;
    const response = assets
        ? await assets.fetch(c.req.raw)
        : c.text("Not Found", 404);
    // 扫码落地页不索引：令牌是私下出示的凭据，不能被搜索结果和预览缓存。
    if (!/^\/exchange\/scan\/[0-9a-f]{64}\/?$/i.test(c.req.path)) {
        return response;
    }
    const headers = new Headers(response.headers);
    headers.set('X-Robots-Tag', 'noindex, nofollow');
    return new Response(response.body, { status: response.status, headers });
}

export function createHonoApp<
    Bindings extends object = Record<string, unknown>,
>(
    resolveServices: ResolveServices<Bindings>,
    options: CreateHonoAppOptions = {},
): ImsHonoApp {
    const app = new Hono<AppEnvironment>();

    app.use("*", requestId({ limitLength: 128 }));
    app.use("*", requestCompletionLogger(options.requestLogging === true));
    app.use("*", async (c, next) => {
        if (
            c.req.path === apiPath("/health/live") ||
            c.req.path === wikiPath("/test")
        ) {
            return next();
        }
        let runtime: RuntimeServices;
        try {
            runtime = await resolveServices(c.env as Bindings);
        } catch (error) {
            if (c.req.path === apiPath("/health/ready")) {
                if (options.requestLogging) {
                    console.warn(
                        JSON.stringify({
                            event: "health_readiness_failed",
                            requestId: c.get("requestId"),
                            error:
                                error instanceof Error
                                    ? error.message
                                    : String(error),
                        }),
                    );
                }
                return c.json({ status: "unavailable" }, 503);
            }
            throw error;
        }
        c.set("services", runtime);
        await next();
    });

    app.use("*", handleSensitiveRequestPath);

    // Path-less middleware runs on every route. Origins are not wildcarded:
    // allowedCorsOrigin echoes back only loopback and packaged-client origins,
    // and no credentials are granted because the app carries a bearer token.
    app.use(cors({ origin: allowedCorsOrigin }));
    app.use(
        "*",
        secureHeaders({
            crossOriginEmbedderPolicy: false,
            crossOriginResourcePolicy: "cross-origin",
            strictTransportSecurity: "max-age=31536000; includeSubDomains",
            xFrameOptions: false,
        }),
    );
    app.use("*", async (c, next) => {
        await next();
        let pathname = "";
        try {
            pathname = new URL(c.req.raw.url).pathname;
        } catch {
            pathname = "";
        }
        if (
            pathname !== siteContentPath() &&
            !pathname.startsWith(siteContentPath("/")) &&
            !c.res.headers.has("X-Frame-Options")
        ) {
            c.header("X-Frame-Options", "SAMEORIGIN");
        }
    });
    app.use(platformAuthPath("/*"), async (c, next) => {
        await next();
        c.header("Cache-Control", "private, no-store");
        c.header("Vary", "Authorization, Cookie", { append: true });
    });
    app.use("*", requestRateLimit());
    app.use("*", jsonBodyLimit());
    app.use("*", async (c, next) => {
        const pathname = validatedRequestPath(c);
        const runtime = c.get("services");
        if (isDynamicBusinessRequest(c.req.method, pathname)) {
            if (runtime.objectCleanup) {
                await runtime.objectCleanup.run();
            } else {
                if (runtime.compensation && runtime.storage) {
                    await runtime.compensation
                        .run(runtime.storage, 3)
                        .catch((error) => console.warn(error));
                }
                await runtime.objectDeletions
                    ?.run(3)
                    .catch((error) => console.warn(error));
            }
        }
        await next();
    });

    app.get(apiPath("/health/live"), (c) => c.json(
        { status: "ok" } satisfies HealthLiveResponse
    ));
    app.get(apiPath("/health/ready"), async (c) => {
        const health = c.get("services").health;
        if (!health) {
            return c.json(
                { status: "unavailable" } satisfies HealthReadyUnavailableResponse,
                503
            );
        }
        try {
            await health.check();
            return c.json({ status: "ok" } satisfies HealthReadySuccessResponse);
        } catch (error) {
            if (options.requestLogging) {
                console.warn(
                    JSON.stringify({
                        event: "health_readiness_failed",
                        requestId: c.get("requestId"),
                        error:
                            error instanceof Error
                                ? error.message
                                : String(error),
                    }),
                );
            }
            return c.json(
                { status: "unavailable" } satisfies HealthReadyUnavailableResponse,
                503
            );
        }
    });

    // Kept as a compatibility probe for existing clients.
    app.get(wikiPath("/test"), (c) => c.json(
        { status: "ok" } satisfies WikiTestResponse
    ));

    registerAboutRoutes(app);
    registerPolicyRoutes(app);
    registerProducerMapRoutes(app);
    registerCommunityContentRoutes(app);
    registerKomaRoutes(app);
    registerBrandAssetRoutes(app);
    registerBackofficeAuthRoutes(app);
    registerPlatformAuthRoutes(app);
    registerPlatformProfileRoutes(app);
    // After the profile domain: its `/me/*` private-response middleware must be
    // registered before these routes match.
    registerPlatformAccountSecurityRoutes(app);
    registerAdminAccountRoutes(app);
    registerAdminPlatformUserRoutes(app);
    registerAdminStationMessageRoutes(app);
    registerAdminNamecardCharacterRoutes(app);
    registerAdminNamecardUnitRoutes(app);
    registerAdminNamecardTagRoutes(app);
    registerAdminCatalogRoutes(app);
    registerNamecardRoutes(app);
    registerEventRoutes(app);
    registerFudabaRoutes(app);
    registerEditorialRoutes(app);
    registerNewsRoutes(app);
    registerHomepageLinkRoutes(app);
    registerBirthdayRoutes(app);
    registerInformationRoutes(app);
    registerLiveScheduleRoutes(app);
    registerMediaRoutes(app);
    registerAuditRoutes(app);
    registerChronicleRoutes(app);
    registerSitePackageRoutes(app);
    registerSiteRoutes(app);
    registerWikiRoutes(app, (c) => c.get("services"));
    // 个人介绍（/idols）挂在 wiki 之后；其中的通配路由只匹配 /idols 前缀。
    registerIdolProfileRoutes(app, (c) => c.get("services"));

    // 站点分享页（不在 apiPath 下）：动态路径没法预渲染，所以在 Hono 层接住，
    // 由 handler 往 SPA 空壳里注入逐页 OGP 标签。必须排在 notFound 之前。
    app.get("/exchange/card/:slug", handleExchangeSharePage);
    app.get("/exchange/:handle", handleExchangeSharePage);

    app.notFound(handleApplicationNotFound);

    app.onError((error, c) => {
        const candidate = Number(
            (error as Error & { status?: unknown }).status,
        );
        const status =
            Number.isInteger(candidate) && candidate >= 400 && candidate <= 599
                ? candidate
                : 500;
        if (status >= 500 && options.requestLogging) {
            console.error(
                JSON.stringify({
                    event: "http_request_error",
                    requestId: c.get("requestId"),
                    method: c.req.method,
                    path: c.req.path,
                    status,
                    error: error.message,
                    stack: error.stack,
                }),
            );
        }
        const body = {
            error: status >= 500 ? "Internal server error" : error.message,
        } satisfies ErrorResponse;
        return new Response(
            JSON.stringify(body),
            {
                status,
                headers: { "Content-Type": "application/json; charset=UTF-8" },
            },
        );
    });

    return app;
}
