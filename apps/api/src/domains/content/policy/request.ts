import type { Context } from 'hono';
import type { AppEnvironment } from '@/app';
import type { ValidatedRequestInput } from '@/middleware/request-validation';
import type {
    AdminPolicyDeleteRequest,
    AdminPolicyParams,
    AdminPolicyUpdateRequest
} from '@imsweb/contracts/policy';

export type AdminPolicyParamsContext = ValidatedRequestInput<'param', AdminPolicyParams>;

export type AdminPolicyUpdateRequestContext = Context<
    AppEnvironment,
    string,
    AdminPolicyParamsContext & ValidatedRequestInput<'json', AdminPolicyUpdateRequest>
>;

export type AdminPolicyDeleteRequestContext = Context<
    AppEnvironment,
    string,
    AdminPolicyParamsContext & ValidatedRequestInput<'json', AdminPolicyDeleteRequest>
>;
