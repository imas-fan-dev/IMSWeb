import {
    adminKomaComicParamsSchema,
    adminKomaTranslationParamsSchema,
    komaSeriesParamsSchema,
} from '@imsweb/contracts/koma';
import { adminApiPath, apiPath } from '@imsweb/contracts/paths';
import type { ImsHonoApp } from '@/app';
import { komaEditors } from '@/domains/content/koma/editor-policy';
import { handleDeleteKomaComic } from '@/domains/content/koma/handlers/delete-koma-comic';
import { handleDeleteKomaTranslation } from '@/domains/content/koma/handlers/delete-koma-translation';
import { handleGetAdminKoma } from '@/domains/content/koma/handlers/get-admin-koma';
import { handleGetKoma } from '@/domains/content/koma/handlers/get-koma';
import { handleSaveKomaComic } from '@/domains/content/koma/handlers/save-koma-comic';
import { handleSaveKomaTranslation } from '@/domains/content/koma/handlers/save-koma-translation';
import { backofficeAuth, backofficeCsrf } from '@/middleware/hono-auth';
import { paramSchemaValidator } from '@/middleware/request-validation';

export function registerKomaRoutes(app: ImsHonoApp): void {
    app.get(
        apiPath('/koma/:series'),
        paramSchemaValidator(komaSeriesParamsSchema),
        handleGetKoma,
    );
    app.get(
        adminApiPath('/koma/:series'),
        backofficeAuth,
        komaEditors,
        paramSchemaValidator(komaSeriesParamsSchema),
        handleGetAdminKoma,
    );
    app.put(
        adminApiPath('/koma/:series/translations/:comicId'),
        backofficeAuth,
        komaEditors,
        backofficeCsrf,
        paramSchemaValidator(adminKomaTranslationParamsSchema),
        handleSaveKomaTranslation,
    );
    app.delete(
        adminApiPath('/koma/:series/translations/:comicId'),
        backofficeAuth,
        komaEditors,
        backofficeCsrf,
        paramSchemaValidator(adminKomaTranslationParamsSchema),
        handleDeleteKomaTranslation,
    );
    app.put(
        adminApiPath('/koma/:series/comics/:kind/:number'),
        backofficeAuth,
        komaEditors,
        backofficeCsrf,
        paramSchemaValidator(adminKomaComicParamsSchema),
        handleSaveKomaComic,
    );
    app.delete(
        adminApiPath('/koma/:series/comics/:kind/:number'),
        backofficeAuth,
        komaEditors,
        backofficeCsrf,
        paramSchemaValidator(adminKomaComicParamsSchema),
        handleDeleteKomaComic,
    );
}
