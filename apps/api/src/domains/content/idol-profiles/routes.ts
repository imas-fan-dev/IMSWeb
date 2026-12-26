import type { Env, Hono } from "hono";
import {
    idolProfileDetailQuerySchema,
    idolProfileLookupQuerySchema,
    idolProfilePageParamSchema,
} from "@imsweb/contracts/idol-profiles";
import { idolProfilePath } from "@imsweb/contracts/paths";
import {
    paramSchemaValidator,
    querySchemaValidator,
} from "@/middleware/request-validation";
import type { IdolProfileServicesResolver } from "@/domains/content/idol-profiles/catalog-access";
import { createHandleRedirectToHome } from "@/domains/content/idol-profiles/handlers/redirect-to-home";
import { createHandleListIdols } from "@/domains/content/idol-profiles/handlers/list-idols";
import { createHandleGetIdolRegistry } from "@/domains/content/idol-profiles/handlers/get-idol-registry";
import { createHandleGetIdolDetail } from "@/domains/content/idol-profiles/handlers/get-idol-detail";
import { createHandleLookupProfile } from "@/domains/content/idol-profiles/handlers/lookup-profile";
import { createHandleServeProfilePage } from "@/domains/content/idol-profiles/handlers/serve-profile-page";
import { createHandleServeWebAsset } from "@/domains/content/idol-profiles/handlers/serve-web-asset";
import { createHandleServeProfileImage } from "@/domains/content/idol-profiles/handlers/serve-image";

export function registerIdolProfileRoutes<E extends Env>(
    app: Hono<E>,
    resolveServices: IdolProfileServicesResolver<E>,
): void {
    const pageParam = paramSchemaValidator(idolProfilePageParamSchema, { invalidStatus: 404 });
    const lookupQuery = querySchemaValidator(idolProfileLookupQuerySchema);

    app.get(idolProfilePath(), createHandleRedirectToHome(resolveServices));
    app.get(`${idolProfilePath()}/`, createHandleRedirectToHome(resolveServices));
    app.get(idolProfilePath("/api/idols"), createHandleListIdols(resolveServices));
    app.get(idolProfilePath("/api/registry"), lookupQuery, createHandleGetIdolRegistry(resolveServices));
    app.get(idolProfilePath("/profile"), lookupQuery, createHandleLookupProfile(resolveServices));
    app.get(
        idolProfilePath("/:page/api/idol"),
        pageParam,
        querySchemaValidator(idolProfileDetailQuerySchema),
        createHandleGetIdolDetail(resolveServices),
    );
    app.get(idolProfilePath("/:page/idol"), pageParam, createHandleServeProfilePage(resolveServices));
    app.get(idolProfilePath("/:page/idol.html"), pageParam, createHandleServeProfilePage(resolveServices));
    app.get(idolProfilePath("/web/*"), createHandleServeWebAsset(resolveServices));
    app.get(idolProfilePath("/images/*"), createHandleServeProfileImage(resolveServices));
}
