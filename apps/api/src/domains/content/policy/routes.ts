import {
    adminPolicyCreateRequestSchema,
    adminPolicyParamsSchema,
    adminPolicyDeleteRequestSchema,
    adminPolicyOrderRequestSchema,
    adminPolicyRegistrationRequestSchema,
    adminPolicyUpdateRequestSchema
} from '@imsweb/contracts/policy';
import { adminApiPath, apiPath } from '@imsweb/contracts/paths';
import type { ImsHonoApp } from '@/app';
import { backofficeAuth, backofficeCsrf, opOnly } from '@/middleware/hono-auth';
import { jsonSchemaValidator, paramSchemaValidator } from '@/middleware/request-validation';
import { handleListPublicPolicies } from '@/domains/content/policy/handlers/list-public-policies';
import { handleListRegistrationPolicies } from '@/domains/content/policy/handlers/list-registration-policies';
import { handleGetAdminPolicies } from '@/domains/content/policy/handlers/get-admin-policies';
import { handleCreateAdminPolicy } from '@/domains/content/policy/handlers/create-admin-policy';
import { handleUpdateAdminPolicy } from '@/domains/content/policy/handlers/update-admin-policy';
import { handleDeleteAdminPolicy } from '@/domains/content/policy/handlers/delete-admin-policy';
import { handleReorderAdminPolicies } from '@/domains/content/policy/handlers/reorder-admin-policies';
import { handleSetRegistrationPolicies } from '@/domains/content/policy/handlers/set-registration-policies';

const validation = { malformedMessage: '请求正文必须为 JSON' };

export function registerPolicyRoutes(app: ImsHonoApp): void {
    const base = adminApiPath('/policy');
    app.get(apiPath('/policy'), handleListPublicPolicies);
    app.get(apiPath('/policy/registration'), handleListRegistrationPolicies);

    app.get(base, backofficeAuth, opOnly, handleGetAdminPolicies);
    app.post(
        base,
        backofficeAuth,
        opOnly,
        backofficeCsrf,
        jsonSchemaValidator(adminPolicyCreateRequestSchema, validation),
        handleCreateAdminPolicy
    );
    app.put(
        `${base}/order`,
        backofficeAuth,
        opOnly,
        backofficeCsrf,
        jsonSchemaValidator(adminPolicyOrderRequestSchema, validation),
        handleReorderAdminPolicies
    );
    app.put(
        `${base}/registration`,
        backofficeAuth,
        opOnly,
        backofficeCsrf,
        jsonSchemaValidator(adminPolicyRegistrationRequestSchema, validation),
        handleSetRegistrationPolicies
    );
    app.put(
        `${base}/:id`,
        backofficeAuth,
        opOnly,
        backofficeCsrf,
        paramSchemaValidator(adminPolicyParamsSchema, { invalidMessage: '条款 ID 无效' }),
        jsonSchemaValidator(adminPolicyUpdateRequestSchema, validation),
        handleUpdateAdminPolicy
    );
    app.delete(
        `${base}/:id`,
        backofficeAuth,
        opOnly,
        backofficeCsrf,
        paramSchemaValidator(adminPolicyParamsSchema, { invalidMessage: '条款 ID 无效' }),
        jsonSchemaValidator(adminPolicyDeleteRequestSchema, validation),
        handleDeleteAdminPolicy
    );
}
