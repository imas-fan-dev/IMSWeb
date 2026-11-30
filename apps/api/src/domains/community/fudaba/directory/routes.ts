import { namecardCharacterCandidatesQuerySchema } from '@imsweb/contracts/fudaba/characters';
import { handleListCharacterCandidates } from '@/domains/community/fudaba/directory/handlers/list-character-candidates';
import { fudabaWallQuerySchema } from '@imsweb/contracts/fudaba/wall';
import { handleGetFudabaWall } from '@/domains/community/fudaba/directory/handlers/get-wall';
import {
    fudabaCardIdParamsSchema,
    fudabaCardMediaParamsSchema,
    fudabaCardQuerySchema,
    fudabaMediaQuerySchema,
    fudabaEmptyQuerySchema,
    fudabaMapQuerySchema,
    fudabaOfficeQuerySchema,
    fudabaOfficeSlugParamsSchema,
    fudabaReactionRequestSchema,
} from '@imsweb/contracts/fudaba';
import { optionalPlatformAuth, platformAuth, backofficeAuth, currentBackofficeOp } from '@/middleware/hono-auth';
import {
    requireFudabaMap,
    requireFudabaPublicRead
} from '@/domains/community/fudaba/access-policy';
import {
    createHandleFudabaCardReaction,
    handleListFudabaCardReactions
} from '@/domains/community/fudaba/directory/handlers/card-reactions';
import { handleGetFudabaMapConfig } from '@/domains/community/fudaba/directory/handlers/get-map-config';
import { handleGetNamecardCharacterCatalog } from '@/domains/community/fudaba/directory/handlers/get-namecard-character-catalog';
import { handleGetFudabaPublicOffice } from '@/domains/community/fudaba/directory/handlers/get-public-office';
import { handleListFudabaMapOffices } from '@/domains/community/fudaba/directory/handlers/list-map-offices';
import { handleListFudabaPublicCards } from '@/domains/community/fudaba/directory/handlers/list-public-cards';
import { handleServeExchangeCardMedia } from '@/domains/community/fudaba/directory/handlers/serve-public-card-media';
import { handleListFudabaPublicOffices } from '@/domains/community/fudaba/directory/handlers/list-public-offices';
import { handleListFudabaOfficeSeries, handleListFudabaOwnerSeries, handleListFudabaPublicSeries } from '@/domains/community/fudaba/directory/handlers/list-public-series';
import { jsonSchemaValidator, paramSchemaValidator, querySchemaValidator } from '@/middleware/request-validation';
import {
    createCapabilityRouter,
    type ImsCapabilityRouter
} from '@/routing/capability-router';

export function fudabaDirectoryRoutes(): ImsCapabilityRouter {
    const routes = createCapabilityRouter();
    routes.get(
        '/series',
        requireFudabaPublicRead,
        optionalPlatformAuth,
        querySchemaValidator(fudabaEmptyQuerySchema),
        handleListFudabaPublicSeries
    );
    routes.get(
        '/office-series',
        requireFudabaPublicRead,
        optionalPlatformAuth,
        querySchemaValidator(fudabaEmptyQuerySchema),
        handleListFudabaOfficeSeries
    );
    routes.get(
        '/offices',
        requireFudabaPublicRead,
        optionalPlatformAuth,
        querySchemaValidator(fudabaOfficeQuerySchema),
        handleListFudabaPublicOffices
    );
    routes.get(
        '/offices/:officeSlug/wall',
        requireFudabaPublicRead,
        optionalPlatformAuth,
        paramSchemaValidator(fudabaOfficeSlugParamsSchema),
        querySchemaValidator(fudabaWallQuerySchema),
        handleGetFudabaWall
    );
    routes.get(
        '/offices/:officeSlug',
        requireFudabaPublicRead,
        optionalPlatformAuth,
        paramSchemaValidator(fudabaOfficeSlugParamsSchema),
        querySchemaValidator(fudabaEmptyQuerySchema),
        handleGetFudabaPublicOffice
    );
    routes.get(
        '/cards',
        requireFudabaPublicRead,
        optionalPlatformAuth,
        querySchemaValidator(fudabaCardQuerySchema),
        handleListFudabaPublicCards
    );
    routes.get(
        '/cards/:cardId/media/:side',
        requireFudabaPublicRead,
        // 原卡被持有者下线（`hidden`）后不再公开放行，但**已经收到这张卡的人**仍要能看图（doc §5）。
        optionalPlatformAuth,
        paramSchemaValidator(fudabaCardMediaParamsSchema),
        querySchemaValidator(fudabaMediaQuerySchema),
        handleServeExchangeCardMedia
    );
    routes.get(
        '/cards/:cardId/reactions',
        requireFudabaPublicRead,
        paramSchemaValidator(fudabaCardIdParamsSchema),
        handleListFudabaCardReactions
    );
    routes.get(
        '/characters',
        requireFudabaPublicRead,
        optionalPlatformAuth,
        querySchemaValidator(fudabaEmptyQuerySchema),
        handleGetNamecardCharacterCatalog
    );
    routes.get(
        '/characters/candidates',
        requireFudabaPublicRead,
        optionalPlatformAuth,
        querySchemaValidator(namecardCharacterCandidatesQuerySchema),
        handleListCharacterCandidates
    );
    routes.post(
        '/cards/:cardId/reactions',
        requireFudabaPublicRead,
        paramSchemaValidator(fudabaCardIdParamsSchema),
        jsonSchemaValidator(fudabaReactionRequestSchema, { acceptMislabeledJson: true }),
        createHandleFudabaCardReaction(1)
    );
    routes.delete(
        '/cards/:cardId/reactions',
        requireFudabaPublicRead,
        paramSchemaValidator(fudabaCardIdParamsSchema),
        jsonSchemaValidator(fudabaReactionRequestSchema, { acceptMislabeledJson: true }),
        createHandleFudabaCardReaction(-1)
    );
    routes.get(
        '/map/config',
        requireFudabaPublicRead,
        requireFudabaMap,
        optionalPlatformAuth,
        querySchemaValidator(fudabaEmptyQuerySchema),
        handleGetFudabaMapConfig
    );
    routes.get(
        '/map/offices',
        requireFudabaPublicRead,
        requireFudabaMap,
        optionalPlatformAuth,
        querySchemaValidator(fudabaMapQuerySchema),
        handleListFudabaMapOffices
    );
    routes.get('/me/series', platformAuth, querySchemaValidator(fudabaEmptyQuerySchema), handleListFudabaOwnerSeries);
    routes.get('/me/office-series', platformAuth, querySchemaValidator(fudabaEmptyQuerySchema), handleListFudabaOfficeSeries);
    return routes;
}

export function fudabaAdminDirectoryRoutes(): ImsCapabilityRouter {
    const routes = createCapabilityRouter();
    routes.get('/map/config', backofficeAuth, currentBackofficeOp,
        querySchemaValidator(fudabaEmptyQuerySchema), handleGetFudabaMapConfig);
    routes.get('/office-series', backofficeAuth, currentBackofficeOp,
        querySchemaValidator(fudabaEmptyQuerySchema), handleListFudabaOfficeSeries);
    return routes;
}
